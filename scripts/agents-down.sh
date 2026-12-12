#!/usr/bin/env bash
# Detiene lo que arrancó scripts/agents-up.sh: agentes, watcher, caffeinate y el workspace herdr "ios".
set -uo pipefail
HERE="$(cd "$(dirname "$0")/.." && pwd)"
WT_PARENT="${AGENTS_WT_PARENT:-$(dirname "$HERE")}"
BUILDER="${AGENTS_BUILDER_DIR:-$WT_PARENT/antares-paciente-ios-builder}"
RUNTIME="$BUILDER/.agents/runtime"
log() { printf '[agents-down] %s\n' "$*" | tee -a "$RUNTIME/watch.log"; }

for a in ios-builder ios-reviewer; do
  if herdr agent get "$a" >/dev/null 2>&1; then
    herdr agent send-keys "$a" esc >/dev/null 2>&1   # corta el turno en curso
    sleep 1
    herdr agent send-keys "$a" ctrl+c >/dev/null 2>&1
    sleep 1
    herdr agent send-keys "$a" ctrl+c >/dev/null 2>&1
    log "$a detenido"
  fi
done

[[ -f "$RUNTIME/watch.pid" ]] && kill "$(cat "$RUNTIME/watch.pid")" 2>/dev/null && log "watcher detenido"
rm -f "$RUNTIME/watch.pid"
[[ -f "$RUNTIME/keepawake.pid" ]] && kill "$(cat "$RUNTIME/keepawake.pid")" 2>/dev/null
[[ -f "$RUNTIME/caffeinate.pid" ]] && kill "$(cat "$RUNTIME/caffeinate.pid")" 2>/dev/null && log "caffeinate detenido"
rm -f "$RUNTIME/keepawake.pid" "$RUNTIME/caffeinate.pid"

if [[ -f "$RUNTIME/workspace_id" ]]; then
  WS=$(cat "$RUNTIME/workspace_id")
  herdr workspace close "$WS" >/dev/null 2>&1 && log "workspace $WS cerrado"
  rm -f "$RUNTIME/workspace_id"
fi
