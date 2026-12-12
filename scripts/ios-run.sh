#!/usr/bin/env bash
# Build web + Capacitor sync + xcodebuild + instalar y lanzar en simulador, sin intervención.
#
# Uso:
#   scripts/ios-run.sh                     # simulador grande, modo claro
#   scripts/ios-run.sh --sim small         # iPhone 13 mini (pantalla chica)
#   scripts/ios-run.sh --sim <UDID>        # cualquier simulador
#   scripts/ios-run.sh --skip-web          # no recompilar web/cap sync (solo cambios nativos)
#   scripts/ios-run.sh --appearance dark   # forzar modo oscuro
#   scripts/ios-run.sh --shot screenshots/2026-12-11/home-dark.png   # captura tras lanzar
#   scripts/ios-run.sh --wait 8            # segundos de espera antes de la captura (default 12)
#
# Simuladores dedicados a agentes (se crean si no existen):
#   agent-large = iPhone 18 Pro Max · agent-small = iPhone 13 mini (iOS 27)
# El bundle de producción apunta a https://erp.agenticwellness.ai (.env.production, versionado).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

SIM="large"; SKIP_WEB=0; APPEARANCE=""; SHOT=""; WAIT=12
while [[ $# -gt 0 ]]; do
  case "$1" in
    --sim) SIM="$2"; shift 2 ;;
    --skip-web) SKIP_WEB=1; shift ;;
    --appearance) APPEARANCE="$2"; shift 2 ;;
    --shot) SHOT="$2"; shift 2 ;;
    --wait) WAIT="$2"; shift 2 ;;
    -h|--help) sed -n 2,16p "$0"; exit 0 ;;
    *) echo "Opción desconocida: $1" >&2; exit 2 ;;
  esac
done

PROJECT="ios/App/App.xcodeproj"
SCHEME="App"
BUNDLE_ID="ai.agenticwellness.app"
DERIVED="ios/DerivedData-agent"
RUNTIME="com.apple.CoreSimulator.SimRuntime.iOS-27-0"
log() { printf '\033[1;34m[ios-run]\033[0m %s\n' "$*"; }

sim_udid() { # nombre → UDID (crea el simulador si falta)
  local name="$1" type="$2" udid
  udid=$(xcrun simctl list devices -j | python3 -c "
import json,sys
d=json.load(sys.stdin)['devices']
print(next((x['udid'] for r in d.values() for x in r if x['name']=='$name' and x.get('isAvailable')),''))")
  if [[ -z "$udid" ]]; then
    log "Creando simulador $name"
    udid=$(xcrun simctl create "$name" "$type" "$RUNTIME")
  fi
  echo "$udid"
}

case "$SIM" in
  large) UDID=$(sim_udid agent-large com.apple.CoreSimulator.SimDeviceType.iPhone-18-Pro-Max) ;;
  small) UDID=$(sim_udid agent-small com.apple.CoreSimulator.SimDeviceType.iPhone-13-mini) ;;
  *) UDID="$SIM" ;;
esac
log "Simulador: $UDID"

if [[ $SKIP_WEB -eq 0 ]]; then
  [[ -d node_modules ]] || { log "yarn install"; yarn install --frozen-lockfile; }
  # `cap sync` reescribe strings.xml de Android; lo restauramos si estaba limpio.
  STRINGS="android/app/src/main/res/values/strings.xml"
  STRINGS_CLEAN=0; git diff --quiet -- "$STRINGS" 2>/dev/null && STRINGS_CLEAN=1
  log "npm run sync (vite build + cap sync + protect:ios-spm)"
  npm run sync >/tmp/ios-run-sync.log 2>&1 || { tail -40 /tmp/ios-run-sync.log; exit 1; }
  [[ $STRINGS_CLEAN -eq 1 ]] && git checkout -- "$STRINGS" 2>/dev/null || true
fi

log "xcodebuild (Debug, simulador)"
if ! xcodebuild -project "$PROJECT" -scheme "$SCHEME" -configuration Debug \
    -destination "platform=iOS Simulator,id=$UDID" -derivedDataPath "$DERIVED" \
    build >/tmp/ios-run-xcodebuild.log 2>&1; then
  grep -E "error:|BUILD FAILED" /tmp/ios-run-xcodebuild.log | head -30
  echo "Log completo: /tmp/ios-run-xcodebuild.log" >&2
  exit 1
fi
APP="$DERIVED/Build/Products/Debug-iphonesimulator/App.app"

log "Arrancando simulador"
xcrun simctl boot "$UDID" 2>/dev/null || true
xcrun simctl bootstatus "$UDID" -b >/dev/null
[[ -n "$APPEARANCE" ]] && xcrun simctl ui "$UDID" appearance "$APPEARANCE"

log "Instalando y lanzando $BUNDLE_ID"
xcrun simctl install "$UDID" "$APP"
xcrun simctl terminate "$UDID" "$BUNDLE_ID" 2>/dev/null || true
xcrun simctl launch "$UDID" "$BUNDLE_ID" >/dev/null

if [[ -n "$SHOT" ]]; then
  mkdir -p "$(dirname "$SHOT")"
  sleep "$WAIT"
  xcrun simctl io "$UDID" screenshot "$SHOT" >/dev/null
  log "Captura: $SHOT"
fi
log "OK"
