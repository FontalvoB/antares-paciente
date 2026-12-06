# Tareas: aw-ux-base

Rama `feat/aw-ux-consistency` (desde `dev`). Sin push, merge ni deploy.

## 1. Base de sistema

- [x] 1.1 Tokens de movimiento `--motion-*` y neutralización con `prefers-reduced-motion` (`src/theme/variables.css`).
- [x] 1.2 Tokens semánticos `--ui-*` como alias de la paleta violeta clara (sin hex nuevos); ámbar oscurecido para texto AA.
- [x] 1.3 Iconografía: `--ui-icon-sm/md`, `--ui-target`, clase `ui-icon-button` con estados pressed/hover/focus/disabled (`src/theme/ui-base.css`).
- [x] 1.4 Primitivos `BackButton`, `AppHeader`, `ScreenState`, `useEdgeSwipeBack`, `useHardwareBack` + `README.md` en `src/components/shell/`.
- [x] 1.5 Tests puros del gesto (`edge-swipe.test.ts`).

## 2. Rebanada A: navegación

- [x] 2.1 Pila de historial pura `src/navigation/back-stack.ts` + tests.
- [x] 2.2 `AppContext`: `goBack`, `canGoBack`, `backTarget`; `navigate` apila; volver a "home" vacía la pila.
- [x] 2.3 Volver común en la barra (`PatientMenu`) para toda pantalla con historial; test `patient-menu-back.test.tsx`.
- [x] 2.4 Gesto de borde izquierdo en `PatientLayout` (iOS y web; Android usa el gesto del sistema).
- [x] 2.5 Atrás de Android vía `ionBackButton` (prioridad 10).
- [x] 2.6 Retirar los "volver" propios con destino fijo de Inicio/Plan, Protocolo, Nutrición, Ejercicio, Signos vitales, Notificaciones, Año 365, Privacidad y Medicamentos (unifica dos patrones en uno).
- [x] 2.7 Inventario de pantallas sin salida en `backlog.md`.

## 3. Rebanada B: orbe

- [x] 3.1 Capa `.perla-volume` en `PerlaOrb` (terminador, caída de borde, rebote, especular) y sombra de contacto más definida.
- [x] 3.2 Retirar el sobre-sombreado propio de Inicio (anillo oscuro plano que producía el efecto "CD").

## 4. Verificación

- [x] 4.1 Web 390/320 con Playwright y toques emulados: capturas antes/después, sin overflow, consola sin errores nuevos, foco visible.
- [x] 4.2 Medidas de bundle y primera interacción antes/después (`backlog.md`).
- [x] 4.3 Gates: `npm test -- --run`, `npm run lint`, `npm run i18n:check`, `npm run build`.
- [x] 4.5 Web con la cuenta real sobre `coppaddresd_qa` (390/320): contenido real, volver y gesto; resultados en `backlog.md`.
- [ ] 4.4 **Pendiente nativo** (sin credenciales; el APK instalado no lleva estos cambios). Para validarlo:

  ```bash
  cd antares-paciente
  npm run build && npx cap sync android
  cd android && ./gradlew installDebug   # emulador antares-qa arrancado
  ```

  Después, con sesión iniciada por el dueño, recorrer con Maestro: Inicio → menú →
  Nutrición → atrás del sistema (debe volver a Inicio); Perfil → Privacidad →
  atrás (Perfil) → atrás (Inicio); en Inicio, atrás debe salir de la app.
  En iOS (`npx cap sync ios` + Xcode): gesto desde el borde izquierdo.
