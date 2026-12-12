# ANTARES Paciente — Guía de Agentes (frontend)

> **Contexto compartido del workspace**: lee `../.coppadresd-context/` (estado actual, arquitectura, decisiones, ítems abiertos, runbook y checklist TestFlight) ANTES de modificar código. Branch de release/TestFlight: `main` (hoy == `dev`, commit f34bc86). Última verificación: 2026-09-30.

App móvil **React 19 + Ionic 8.8 + Capacitor 8 + Vite + TS** del programa COPP-ADRESD. En transición demo→producción: auth, citas, perfil, programa, tests de salud, nutrición/Food AI, chat IA, comunidad y push YA consumen el backend real (vía Gateway `:5080`, JWT `aud=app`); quedan módulos mock listados en `docs/integracion/01-FASE-0-AUDITORIA.md`.

## Integración con el backend (LEER PRIMERO para tareas de conexión)

- **Plan maestro por fases**: `docs/integracion/00-PLAN-MAESTRO.md` — orden por dependencias, DoD por fase.
- **Auditoría FASE 0** (mapa APP↔API↔BD↔ERP, gaps, mocks, seeds, riesgos): `docs/integracion/01-FASE-0-AUDITORIA.md`.
- **Contrato de trabajo**: `../PROMPT_INICIAL_APP.md` (una fase a la vez, STOP para validación, seeds idempotentes en el backend, Grill Me para reglas de negocio).

## Regla principal

**Este es un proyecto Ionic React.** Antes de cualquier cambio: cargar la skill `ionic-rules` (reglas globales + regla PRIORITARIA Ionic-first + BEFORE CODING + Definition of Done) y `ionic-architecture` (estructura). Si la tarea toca componentes visuales, formularios, navegación, overlays, responsive o tema, cargar la skill correspondiente (abajo).

**Regla prioritaria (resumen):** antes de crear cualquier elemento de UI con HTML nativo, CSS custom o librería externa → verificar si Ionic tiene equivalente (matriz de decisión en `ionic-components`). Si existe → usarlo. No aplica a: decorativos, gráficos bespoke, componentes de dominio, layouts de identidad (detalle en `ionic-components` §Excepciones).

## Skills del proyecto (`.agents/skills/`)

| Skill                 | Cuándo                                                                                                    |
| --------------------- | --------------------------------------------------------------------------------------------------------- |
| `ionic-rules`         | SIEMPRE — reglas globales, Ionic-first, BEFORE CODING, Definition of Done                                 |
| `ionic-architecture`  | SIEMPRE antes de trabajo sustancial                                                                       |
| `ionic-components`    | antes de crear CUALQUIER elemento visual — matriz de decisión Ionic                                       |
| `reusable-components` | antes de crear cualquier componente — clasificación Ionic/Domain/Layout/Primitive + anti-duplicación      |
| `ionic-forms`         | formularios, inputs, validación, estados, teclado móvil                                                   |
| `ionic-navigation`    | cambiar pantallas, tabs — estado de UI vs navegación real (router = MIGRACIÓN FUTURA)                     |
| `ionic-overlays`      | modales, toasts, alerts, loading, popover, action sheet                                                   |
| `ionic-responsive`    | cualquier pantalla nueva (mobile-first, tablet, safe areas, gestos)                                       |
| `ionic-theme`         | colores, design system + convivencia con Ionic/Framer Motion, dark mode                                   |
| `i18n-translations`   | agregar cualquier texto visible — t() + es.json + en.json; correr `npm run i18n:check` antes de commitear |
| [`app-store-compliance`](.agents/skills/app-store-compliance/SKILL.md) | revisiones y envíos a App Store o Google Play, y cambios que afecten permisos, datos, SDK, IA, salud, cuenta, pagos o ficha de tienda |

## Estado real vs estado recomendado (no confundir)

- **ESTADO ACTUAL (verificado):** navegación por state machine en `AppContext` (`flow` + `screen`), SIN react-router (instalado ^7.18.2 pero sin imports). Solo `IonApp`, `IonIcon`, `setupIonicReact({mode:'ios'})`, CSS bundles y variables `--ion-*`. Todo lo demás es HTML/CSS custom (botones, inputs, toasts, overlays, tabs).
- **ESTADO RECOMENDADO:** todo desarrollo NUEVO con componentes Ionic (matriz en `ionic-components`): `IonButton`, `IonInput`, `IonSelect`, `IonModal`, `IonToast`, `IonAlert`, `IonLoading`, `IonTabs`, `IonList`, `IonProgressBar`, `IonDatetime`, etc.
- **MIGRACIÓN FUTURA (NO ejecutar):** router (`IonReactRouter`/`IonRouterOutlet`), migración del custom existente, dark mode, estados empty/error, persistencia. Requieren autorización explícita.
- **Datos**: mezcla real+mock — ver tabla de mocks en `docs/integracion/01-FASE-0-AUDITORIA.md` §1 (Home/History/BodyProfile/Onboarding aún usan `src/data/`). NO inventar endpoints: reutilizar los existentes o proponer gap al plan.
- **Dark mode**: no existe. **Estados empty/error**: no existen (crearlos en código nuevo).
- **Design system**: tokens en `src/theme/variables.css`, estilos en `src/theme/global.css`. Fuentes Inter + Space Grotesk. Framer Motion para animación de contenido — NO para reemplazar comportamiento Ionic.

## Commands

```bash
npm run dev        # http://localhost:5173
npm run build      # tsc -b && vite build
npm run lint       # oxlint
npm run sync       # build + npx cap sync
```

## Modos de build iOS (development vs production)

El backend al que apunta la app lo decide **Vite al compilar**, no el instalador:

|           | `development` (device contra el Mac)           | `production` (TestFlight / release)              |
| --------- | ---------------------------------------------- | ------------------------------------------------ |
| Comando   | `npm run sync:dev`                             | `npm run sync`                                   |
| Modo Vite | `vite build --mode development`                | `vite build` (production)                        |
| Env       | `.env.development` → `http://10.50.30.99:5080` | `.env.production` → `https://erp.coppadresd.com` |
| Datos     | pacientes demo + seeds locales                 | datos reales (sin usuarios demo)                 |
| iOS extra | ATS + permiso de red local (solo dev)          | ninguno (https)                                  |

Verificación rápida de qué quedó embebido:

```bash
rg -o "10\.50\.30\.99:5080|erp\.coppadresd\.com" dist/assets/*.js | sort -u
```

**Credenciales demo contra el gateway local** (verificadas, `application: "app"`):
`32534534` / `Demo1234!` (paciente.prueba@mediquer.com) y `1000000001` / `Demo1234!`
(Juan Pérez). `Test@1234` del `.http` está obsoleto. Reset de una cuenta:
`POST /api/auth/internal/seed-demo-password` `{email,password}` con `X-Internal-Key`
(solo Development).

**Extras iOS del modo development** (no commitear; agregar localmente a
`ios/App/App/Info.plist` para probar http en el device, con el teléfono en la
misma red que el Mac):

```xml
<key>NSAppTransportSecurity</key>
<dict>
	<key>NSAllowsArbitraryLoads</key><true/>
	<key>NSAllowsLocalNetworking</key><true/>
</dict>
<key>NSLocalNetworkUsageDescription</key>
<string>Copp Adresd se conecta al servidor de desarrollo en tu red local durante las pruebas.</string>
```

Antes de archivar para TestFlight **revertir ese bloque** y validar con
`npm run release:check` (falla si el ATS de desarrollo sigue presente).

**Permisos nativos que deben estar commiteados en `Info.plist`** (aplican a dev
y a TestFlight; el CLI de Capacitor 8 **no** aplica `ios.infoPlist`, así que el
plist es la fuente operativa):

- `NSBluetoothAlwaysUsageDescription` + `NSBluetoothPeripheralUsageDescription`
  — sin ellas iOS **termina la app** al escanear/conectar el wearable.
- Cámara, micrófono y fotos (ya presentes).

Pendiente cuando la app deba recibir push en device/TestFlight: capability
_Push Notifications_ + _Background Modes ▸ Remote notifications_ en Xcode y la
APNs key en App Store Connect; sin eso `PushNotifications.register()` falla en
silencio (hoy no hay `App.entitlements`).

**Recarga en vivo** (opcional, dev): `npm run dev` + `CAP_LIVE_RELOAD=1 npx cap sync ios`
(el device carga `http://10.50.30.99:5173`; requiere los extras iOS de arriba).

**Deploy a TestFlight (automatizado)**: push/merge a `dev` dispara
`.github/workflows/ios-testflight.yml` (lint/tests/i18n/build → firma con
fastlane Match → archive Release → IPA → upload a App Store Connect). Manual
local: `bundle exec fastlane ios beta` (dry run sin upload:
`bundle exec fastlane ios build`; primera firma: `bundle exec fastlane ios
signing`). El build number se calcula solo (último de TestFlight + 1); la
versión comercial se cambia a mano en Xcode. Guía completa: `docs/IOS_CICD_TESTFLIGHT.md`.

**Checklist TestFlight manual (fallback sin CI)**: `git pull` en main →
`yarn install` → `npm run sync` → subir `CURRENT_PROJECT_VERSION`
(`cd ios/App && xcrun agvtool new-version -all N`) → Xcode: scheme `App`, Any
iOS Device, Product ▸ Archive ▸ Distribute App ▸ App Store Connect ▸ Upload →
esperar _Processing_ en TestFlight → grupo de testers.

## BEFORE CODING (obligatorio)

Antes de escribir código de UI: 1) leer AGENTS.md, 2) cargar skills relevantes, 3) buscar componentes existentes en `src/components/`, 4) buscar equivalente Ionic (matriz en `ionic-components`), 5) revisar design system (`ionic-theme`), 6) revisar patrones existentes, 7) solo después implementar. Verificar con la Definition of Done de `ionic-rules`.

## Flujo

La entrada usa correo y contraseña. Una cuenta nueva se vincula a la compra con el enlace de bienvenida o el código de activación. El flujo pagado verifica los consentimientos de cuenta y continúa al cuestionario antes de Inicio. No usa identificación, confirmación de seguro ni DocuSign.

La recuperación usa un enlace al correo. El código por identificación solo se ofrece temporalmente cuando el build usa `VITE_LEGACY_ID_RECOVERY=true`. No usar este mecanismo para iniciar sesión ni para crear una cuenta.

## Docs

- `docs/auditoria.md` — auditoría completa + catálogo de componentes Ionic (leer antes de migrar algo).

---

## iOS: compilar, correr y probar (verificado 2026-12-11)

Stack: Ionic 8 + React 19 + Vite + **Capacitor 8 con Swift Package Manager** (sin Pods).
Proyecto `ios/App/App.xcodeproj`, scheme `App`, bundle id **`ai.agenticwellness.app`**,
Team `XZSSM34MU6` (firma automática; no tocar).

```bash
scripts/ios-run.sh                         # web build + cap sync + xcodebuild + lanzar en agent-large
scripts/ios-run.sh --sim small             # iPhone 13 mini (pantalla chica)
scripts/ios-run.sh --skip-web              # solo recompilar nativo
scripts/ios-run.sh --appearance dark --shot screenshots/$(date +%F)/x-dark.png
```

Pasos internos (por si hay que hacerlos a mano):
1. `yarn install --frozen-lockfile` (igual que el CI).
2. `npm run sync` = `tsc -b && vite build` + `npx cap sync` + `npm run protect:ios-spm`.
   El bundle production apunta a **`https://erp.agenticwellness.ai`** (`.env.production`, versionado, solo `VITE_*` públicas).
3. `xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug -destination 'platform=iOS Simulator,id=<UDID>' -derivedDataPath ios/DerivedData-agent build`
4. `xcrun simctl install <UDID> ios/DerivedData-agent/Build/Products/Debug-iphonesimulator/App.app && xcrun simctl launch <UDID> ai.agenticwellness.app`

Simuladores dedicados (no uses los de otras sesiones): **`agent-large`** (iPhone 18 Pro Max) y
**`agent-small`** (iPhone 13 mini, la pantalla más chica de iOS 27; no hay SE). `ios-run.sh` los crea si faltan.
XcodeBuildMCP (`.mcp.json`) sirve para compilar y lanzar. Para tocar la UI usa el AXe que trae incluido
(`~/.npm/_npx/*/node_modules/xcodebuildmcp/bundled/axe`): el WebView no expone accesibilidad, así que se toca por
coordenadas en puntos (`axe tap -x X -y Y --udid UDID`, `axe swipe`). El teclado del simulador es español: para texto usa
`xcrun simctl pbcopy` + `axe key-combo --modifiers 227 --key 25` (⌘V).

**Cuenta de prueba**: el email y la contraseña llegan en las variables `AGENT_TEST_EMAIL` y
`AGENT_TEST_PASSWORD` (las exporta `scripts/agents-up.sh`). Nunca las escribas en archivos,
commits ni capturas versionadas. La sesión queda guardada en el simulador después del primer login.

Verificación web rápida (antes de ir al simulador): `npm run lint && npx tsc -b && npm test && npm run i18n:check`.

`npx cap sync` reescribe `android/app/src/main/res/values/strings.xml`: no lo commitees (`ios-run.sh` lo restaura).

iPhone físico: `xcrun devicectl list devices` → `iPhone de Pipe` (`00008120-000419A02ED1A01E`).
Instalar: compilar con `-destination 'platform=iOS,id=<UDID>'` (Debug-iphoneos) y luego
`xcrun devicectl device install app --device <UDID> <App.app>` + `xcrun devicectl device process launch --device <UDID> ai.agenticwellness.app`.
Si falla por firma: **para** y escríbelo en BLOCKERS.md (no toques firma).

## Modo autónomo

- **`TASKS.md` es la fuente de verdad.** Trabajas el primer ítem abierto (`- [ ]`) de arriba hacia abajo.
- **Un mensaje sin llamada a herramienta termina el turno y detiene el trabajo.** Por eso no termines el
  turno para resumir, para ofrecer continuar ni para listar decisiones que no bloquean nada. Las notas de
  estado van junto con la siguiente llamada a herramienta.
- Solo te detienes si (a) `TASKS.md` está completo **y verificado**, o (b) hay un **bloqueo real**, que se
  escribe en `BLOCKERS.md` (fecha, tarea, qué intentaste, qué necesitas de un humano). Si una tarea se
  bloquea, la marcas `- [!]`, la anotas y sigues con la siguiente.
- **Prohibido**: `git push` (a cualquier rama; merge/push a `dev` dispara TestFlight), modificar `main` o `dev`,
  tocar firma, certificados, perfiles, llavero o secretos (`.env*`), subir a App Store Connect (`fastlane`,
  `altool`), borrar ramas, `git reset --hard`.
- **Todo cambio visual** se verifica con captura **antes y después** en `screenshots/<YYYY-MM-DD>/`
  (`<modulo>-<pantalla>-<antes|despues>-<large|small>-<light|dark>.png`).
- **Commits pequeños y convencionales** (`fix(protocol): …`, `feat(nutrition): …`, `style(exercise): …`),
  uno por tarea. Un módulo a la vez: no acoples cambios de varios módulos en un mismo commit.
- Diseño: `DESIGN.md` manda. Revisión cruzada: `REVIEW.md` (la escribe el revisor; tú solo resuelves).
