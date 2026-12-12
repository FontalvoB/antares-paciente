#!/usr/bin/env bash
# Arranca los agentes iOS en herdr: workspace "ios" con
#   ios-builder  (Claude Code, worktree builder, rama agent/ios-ui)
#   ios-reviewer (Codex gpt-6.2-astra, worktree reviewer, rama agent/ios-review)
#   ios-watch    (scripts/agents-watch.sh, empuja al builder y despierta al revisor)
# y mantiene la Mac despierta (caffeinate -dimsu) mientras haya agentes vivos.
#
# Uso:
#   scripts/agents-up.sh            # arranque normal: cada agente recibe su prompt de prompts/
#   scripts/agents-up.sh --test     # prueba: prompts cortos (leer su prompt + compilar una vez), sin watcher
#   scripts/agents-down.sh          # detener todo
#
# Credenciales de la cuenta de prueba (NUNCA en el repo): exporta AGENT_TEST_EMAIL y
# AGENT_TEST_PASSWORD, o guárdalas en ~/.config/agentic-ios/credentials.env (chmod 600):
#   AGENT_TEST_EMAIL=...
#   AGENT_TEST_PASSWORD=...
set -euo pipefail

TEST=0
[[ "${1:-}" == "--test" ]] && TEST=1

HERE="$(cd "$(dirname "$0")/.." && pwd)"
COMMON_GIT="$(git -C "$HERE" rev-parse --path-format=absolute --git-common-dir)"
WT_PARENT="${AGENTS_WT_PARENT:-$(dirname "$HERE")}"
BUILDER="${AGENTS_BUILDER_DIR:-$WT_PARENT/antares-paciente-ios-builder}"
REVIEWER="${AGENTS_REVIEWER_DIR:-$WT_PARENT/antares-paciente-ios-reviewer}"
CODEX_MODEL="${CODEX_MODEL:-gpt-6.2-astra}"
RUNTIME="$BUILDER/.agents/runtime"
mkdir -p "$RUNTIME"
log() { printf '[agents-up] %s\n' "$*" | tee -a "$RUNTIME/watch.log"; }
jq_py() { python3 -c "import json,sys; d=json.load(sys.stdin); print($1)"; }

for d in "$BUILDER" "$REVIEWER"; do
  [[ -d "$d" ]] || { echo "Falta el worktree $d (ver SETUP_LOG.md)"; exit 1; }
done
command -v herdr >/dev/null || { echo "herdr no está instalado"; exit 1; }
herdr status server >/dev/null 2>&1 || { echo "El servidor de herdr no corre: abre 'herdr' una vez"; exit 1; }

# Credenciales: entorno → archivo privado del usuario.
CRED_FILE="${AGENT_CRED_FILE:-$HOME/.config/agentic-ios/credentials.env}"
if [[ -z "${AGENT_TEST_EMAIL:-}" && -f "$CRED_FILE" ]]; then
  set -a; # shellcheck disable=SC1090
  source "$CRED_FILE"; set +a
fi
if [[ -z "${AGENT_TEST_EMAIL:-}" || -z "${AGENT_TEST_PASSWORD:-}" ]]; then
  echo "AVISO: sin AGENT_TEST_EMAIL/AGENT_TEST_PASSWORD el builder solo verá la pantalla de entrada." >&2
fi

if herdr workspace list | jq_py "any(w['label']=='ios' for w in d['result']['workspaces'])" | grep -q True; then
  echo "Ya existe un workspace 'ios' en herdr. Detén con scripts/agents-down.sh o ciérralo antes."; exit 1
fi

log "Creando workspace ios"
WS_JSON=$(herdr workspace create --cwd "$BUILDER" --label ios --no-focus \
  --env "AGENT_TEST_EMAIL=${AGENT_TEST_EMAIL:-}" --env "AGENT_TEST_PASSWORD=${AGENT_TEST_PASSWORD:-}")
WS=$(echo "$WS_JSON" | jq_py "d['result']['workspace']['workspace_id']")
P_BUILDER=$(echo "$WS_JSON" | jq_py "d['result']['root_pane']['pane_id']")
herdr pane rename "$P_BUILDER" ios-builder >/dev/null
P_REVIEWER=$(herdr pane split "$P_BUILDER" --direction right --cwd "$REVIEWER" --no-focus \
  --env "AGENT_TEST_EMAIL=${AGENT_TEST_EMAIL:-}" --env "AGENT_TEST_PASSWORD=${AGENT_TEST_PASSWORD:-}" \
  | jq_py "d['result']['pane']['pane_id']")
herdr pane rename "$P_REVIEWER" ios-reviewer >/dev/null
echo "$WS" > "$RUNTIME/workspace_id"
log "workspace=$WS builder=$P_BUILDER reviewer=$P_REVIEWER"
sleep 2  # deja que las shells muestren su prompt

pane_agent_status() { # pane → estado del agente que lo ocupa (o vacío)
  herdr agent list | python3 -c "
import json,sys
for a in json.load(sys.stdin)['result']['agents']:
    if a['pane_id']=='$1': print(a['agent_status'])"
}

start_agent() { # nombre kind pane args...
  local name="$1" kind="$2" pane="$3"; shift 3
  local out i screen
  if out=$(herdr agent start "$name" --kind "$kind" --pane "$pane" --timeout 60000 -- "$@" 2>&1); then
    log "$name arrancó"; return 0
  fi
  echo "$out" | grep -q agent_not_ready || { log "agent start $name: $out"; return 1; }
  # Diálogo de arranque. El aviso de actualización de Codex se omite (no cambia nada);
  # la confianza en la carpeta se pide UNA vez por repo y la decide el humano.
  for i in $(seq 1 36); do
    screen=$(herdr pane read "$pane" --source visible --lines 40 2>/dev/null || true)
    if echo "$screen" | grep -q "Update available"; then herdr pane send-keys "$pane" esc >/dev/null; sleep 3; continue; fi
    if [[ "$(pane_agent_status "$pane")" =~ ^(idle|done|working)$ ]] && ! echo "$screen" | grep -qiE "trust this folder|Trust and continue"; then
      herdr agent rename "$pane" "$name" >/dev/null 2>&1 || true
      log "$name listo"; return 0
    fi
    (( i == 1 )) && log "$name espera que confirmes un diálogo (abre 'herdr' → workspace ios → panel $name). Espero hasta 3 min."
    sleep 5
  done
  log "$name sigue sin estar listo"; return 2
}

# Modo auto (decisión del usuario 2026-12-11): un clasificador aprueba lo seguro; las reglas deny de
# .claude/settings.json siguen activas. Sin esto el builder se detiene en cada comando compuesto.
start_agent ios-builder claude "$P_BUILDER" --permission-mode "${BUILDER_PERMISSION_MODE:-auto}" || true
start_agent ios-reviewer codex "$P_REVIEWER" \
  -m "$CODEX_MODEL" -s workspace-write -a never --add-dir "$BUILDER" --add-dir "$COMMON_GIT" || true

# Mantener la Mac despierta mientras haya agentes vivos.
nohup bash -c '
  caffeinate -dimsu & C=$!
  echo $C > "'"$RUNTIME"'/caffeinate.pid"
  while herdr agent get ios-builder >/dev/null 2>&1 || herdr agent get ios-reviewer >/dev/null 2>&1; do sleep 60; done
  kill $C 2>/dev/null; rm -f "'"$RUNTIME"'/caffeinate.pid"
' >/dev/null 2>&1 &
echo $! > "$RUNTIME/keepawake.pid"
log "caffeinate activo mientras vivan los agentes"

if [[ $TEST -eq 1 ]]; then
  B_PROMPT="MODO PRUEBA DE ARRANQUE. Lee prompts/ios-builder.txt, AGENTS.md y DESIGN.md (no empieces la auditoría). Después ejecuta una sola vez: scripts/ios-run.sh --skip-web --shot screenshots/setup/agent-test-build.png. Responde en una línea: 'BUILD_OK <ruta de la captura>' o 'BUILD_FAIL <error>'. No hagas commits ni edites archivos."
  R_PROMPT="MODO PRUEBA DE ARRANQUE. Lee prompts/ios-reviewer.txt, AGENTS.md y DESIGN.md. No escribas ni hagas commits. Ejecuta el comando git log del prompt y responde en una línea: 'REVIEWER_OK <N commits pendientes de revisar>'."
else
  B_PROMPT="$(cat "$BUILDER/prompts/ios-builder.txt")"
  R_PROMPT="$(sed "s#<BUILDER_WORKTREE>#$BUILDER#g" "$REVIEWER/prompts/ios-reviewer.txt")"
fi

herdr agent send-keys ios-reviewer ctrl+u >/dev/null 2>&1 || true   # Codex puede restaurar un borrador viejo
herdr agent prompt ios-builder "$B_PROMPT" >/dev/null && log "prompt enviado a ios-builder" || log "no se pudo enviar el prompt a ios-builder"
herdr agent prompt ios-reviewer "$R_PROMPT" >/dev/null && log "prompt enviado a ios-reviewer" || log "no se pudo enviar el prompt a ios-reviewer"

if [[ $TEST -eq 0 ]]; then
  P_WATCH=$(herdr pane split "$P_REVIEWER" --direction down --cwd "$BUILDER" --no-focus | jq_py "d['result']['pane']['pane_id']")
  herdr pane rename "$P_WATCH" ios-watch >/dev/null
  herdr pane run "$P_WATCH" "scripts/agents-watch.sh" >/dev/null
  log "watcher corriendo en el panel ios-watch ($P_WATCH)"
fi

cat <<EOF
Listo. Workspace herdr 'ios' ($WS).
  Ver:      herdr   (y elige el workspace ios)   ·   herdr agent read ios-builder --lines 80
  Estado:   herdr agent list
  Log:      tail -f $RUNTIME/watch.log
  Detener:  scripts/agents-down.sh
EOF
