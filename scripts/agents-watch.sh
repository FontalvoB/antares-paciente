#!/usr/bin/env bash
# Bucle vigilante de los agentes iOS (lo arranca scripts/agents-up.sh en el panel ios-watch).
#  - Cada INTERVAL s (600 = 10 min) mira el estado de ios-builder (herdr agent wait/get/read).
#  - Si está detenido (idle/done/blocked), TASKS.md tiene ítems abiertos y BLOCKERS.md no tiene un
#    bloqueo ABIERTO nuevo → le manda prompts/continue.txt (máx. 3 por tarea; contador en
#    .agents/runtime/continuations.json, se reinicia cuando cambia la primera tarea abierta).
#  - Al llegar a 3 deja de insistir con esa tarea y la anota en BLOCKERS.md.
#  - Cada 5 commits nuevos en agent/ios-ui le pide a ios-reviewer que revise.
#  - Todo queda en .agents/runtime/watch.log
# Uso: scripts/agents-watch.sh [--once]
set -uo pipefail

ONCE=0; [[ "${1:-}" == "--once" ]] && ONCE=1
ROOT="${WATCH_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"
RUNTIME="$ROOT/.agents/runtime"
TASKS="$ROOT/TASKS.md"
BLOCKERS="$ROOT/BLOCKERS.md"
STATE="$RUNTIME/continuations.json"
INTERVAL="${WATCH_INTERVAL:-600}"
MAX_CONT="${WATCH_MAX_CONTINUATIONS:-3}"
REVIEW_EVERY="${WATCH_REVIEW_EVERY:-5}"
BRANCH="${WATCH_BRANCH:-agent/ios-ui}"
BUILDER_AGENT="${WATCH_BUILDER:-ios-builder}"
TASK_FILTER="${WATCH_TASK_FILTER:-.}"   # regex: solo tareas de este builder
mkdir -p "$RUNTIME"
echo $$ > "$RUNTIME/watch.pid"
log() { printf '%s [watch] %s\n' "$(date '+%F %T')" "$*" | tee -a "$RUNTIME/watch.log"; }

# Texto "real" de un markdown: sin bloques ``` ni comentarios <!-- --> (ahí viven los ejemplos de formato).
md_body() { awk '/^```/{f=!f; next} /<!--/{c=1} !f && !c {print} /-->/{c=0}' "$1" 2>/dev/null; }
first_open_task() { md_body "$TASKS" | grep -E '^- \[ \] ' | grep -m1 -E "$TASK_FILTER" | sed 's/^- \[ \] //'; }
open_blockers() { md_body "$BLOCKERS" | grep -c -E '^- Estado: ABIERTO\s*$' || true; }
agent_status() {
  herdr agent get "$1" 2>/dev/null | python3 -c "import json,sys; print(json.load(sys.stdin)['result']['agent']['agent_status'])" 2>/dev/null || echo gone
}
state_get() { python3 - "$STATE" "$1" <<'PY'
import json,sys
try: d=json.load(open(sys.argv[1]))
except Exception: d={}
v=d.get(sys.argv[2],"")
print(v if v is not None else "")
PY
}
state_set() { python3 - "$STATE" "$1" "$2" <<'PY'
import json,sys
p,k,v=sys.argv[1:]
try: d=json.load(open(p))
except Exception: d={}
d[k]=int(v) if v.lstrip('-').isdigit() else v
json.dump(d,open(p,"w"),ensure_ascii=False,indent=1)
PY
}

[[ -f "$STATE" ]] || echo '{}' > "$STATE"
[[ -n "$(state_get last_review_head)" ]] || state_set last_review_head "$(git -C "$ROOT" rev-parse "$BRANCH")"
[[ -n "$(state_get known_blockers)" ]] || state_set known_blockers "$(open_blockers)"
log "inicio (intervalo ${INTERVAL}s, máx ${MAX_CONT} continuaciones por tarea, revisión cada ${REVIEW_EVERY} commits)"

tick() {
  # 1) Revisor: cada N commits nuevos en agent/ios-ui.
  local last head n rstatus
  last=$(state_get last_review_head); head=$(git -C "$ROOT" rev-parse "$BRANCH")
  n=$(git -C "$ROOT" rev-list --count "$last..$head" 2>/dev/null || echo 0)
  if (( REVIEW_EVERY > 0 && n >= REVIEW_EVERY )); then
    rstatus=$(agent_status ios-reviewer)
    # herdr a veces deja a Codex en "working" tras el aviso de actualización aunque esté esperando:
    # si en pantalla no hay "esc to interrupt", está libre.
    if [[ "$rstatus" == working ]] && ! herdr agent read ios-reviewer --source visible --lines 12 2>/dev/null | grep -q "esc to interrupt"; then
      rstatus=idle
    fi
    if [[ "$rstatus" =~ ^(idle|done)$ ]]; then
      local msg="Hay $n commits nuevos en $BRANCH. Revisa los que no estén marcados [reviewed] siguiendo prompts/ios-reviewer.txt (TASKS.md del builder: $ROOT/TASKS.md)."
      local rpane
      rpane=$(herdr agent get ios-reviewer 2>/dev/null | python3 -c "import json,sys; print(json.load(sys.stdin)['result']['agent']['pane_id'])" 2>/dev/null)
      # Respaldo: herdr a veces deja a Codex en "arranque pendiente" tras el aviso de actualización y
      # rechaza `agent prompt`; entonces se escribe directo en el panel.
      if herdr agent prompt ios-reviewer "$msg" >/dev/null 2>&1 || { [[ -n "$rpane" ]] \
          && herdr pane send-text "$rpane" "$msg" >/dev/null 2>&1 && herdr pane send-keys "$rpane" enter >/dev/null 2>&1 \
          && sleep 2 && herdr pane send-keys "$rpane" enter >/dev/null 2>&1; }; then
        state_set last_review_head "$head"; log "revisor despertado ($n commits nuevos hasta ${head:0:8})"
      else log "no se pudo despertar al revisor"; fi
    else
      log "revisor en estado '$rstatus': se reintenta en el próximo ciclo ($n commits pendientes)"
    fi
  fi

  # 2) Builder.
  local bstatus task blockers known count
  bstatus=$(agent_status "$BUILDER_AGENT")
  if [[ "$bstatus" == gone ]]; then log "$BUILDER_AGENT no existe: nada que hacer"; return; fi
  if [[ "$bstatus" == working ]]; then
    # Espera corta por si está a punto de quedar inactivo (no bloquea el ciclo más de 30 s).
    herdr agent wait "$BUILDER_AGENT" --timeout 30000 >/dev/null 2>&1 && bstatus=$(agent_status "$BUILDER_AGENT")
  fi
  task=$(first_open_task)
  log "builder=$bstatus · primera tarea abierta: ${task:-<ninguna>}"
  [[ "$bstatus" =~ ^(idle|done|blocked)$ ]] || return
  [[ -n "$task" ]] || { log "TASKS.md sin ítems abiertos: no se insiste"; return; }

  blockers=$(open_blockers); known=$(state_get known_blockers)
  (( blockers < ${known:-0} )) && state_set known_blockers "$blockers"   # un humano resolvió alguno
  if (( blockers > ${known:-0} )); then
    # Bloqueo nuevo: congela la tarea abierta en este momento. Si el builder la marca [!] y la
    # primera tarea abierta cambia, se vuelve a empujar.
    state_set known_blockers "$blockers"; state_set frozen_task "$task"
    log "BLOCKERS.md tiene un bloqueo ABIERTO nuevo ($known → $blockers): no se insiste con '$task'"
    herdr agent read "$BUILDER_AGENT" --source recent-unwrapped --lines 20 >>"$RUNTIME/watch.log" 2>&1
    return
  fi
  if [[ "$(state_get frozen_task)" == "$task" ]]; then
    log "la tarea '$task' quedó congelada por un bloqueo: espera a un humano"
    return
  fi
  if [[ "$bstatus" == blocked ]]; then
    log "builder bloqueado en un diálogo de aprobación: requiere a un humano (herdr agent read "$BUILDER_AGENT")"
    return
  fi

  if [[ "$(state_get task)" != "$task" ]]; then state_set task "$task"; state_set count 0; fi
  count=$(state_get count); count=${count:-0}
  if (( count >= MAX_CONT )); then
    if [[ "$(state_get gave_up)" != "$task" ]]; then
      {
        printf '\n## %s · watcher · %s\n' "$(date '+%F %R')" "$task"
        printf -- '- Qué intenté: %s continuaciones automáticas sin que la tarea avanzara.\n' "$MAX_CONT"
        printf -- '- Por qué no puedo seguir: el builder se detiene una y otra vez en esta tarea.\n'
        printf -- '- Qué necesito de un humano: revisar `herdr agent read "$BUILDER_AGENT"` y decidir.\n'
        printf -- '- Estado: ABIERTO\n'
      } >> "$BLOCKERS"
      state_set gave_up "$task"; state_set known_blockers "$(open_blockers)"
      log "3 continuaciones alcanzadas: tarea anotada en BLOCKERS.md y se deja de insistir"
    fi
    return
  fi
  if herdr agent prompt "$BUILDER_AGENT" "$(cat "$ROOT/prompts/continue.txt")" >/dev/null 2>&1; then
    state_set count $((count + 1)); log "continue.txt enviado ($((count + 1))/$MAX_CONT) para: $task"
  else
    log "no se pudo enviar continue.txt"
  fi
}

while true; do
  tick
  (( ONCE )) && break
  sleep "$INTERVAL"
done
