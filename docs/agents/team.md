# Equipo de agentes y reglas comunes (2026-12-12)

## Quién hace qué

La división sigue un criterio: un agente por área que NO comparte archivos ni contexto con otra. Lo que comparte
archivos (dock, theme, SOS, Inicio) va en un solo agente.

| Agente | Modelo | Rama | Área (archivos que le pertenecen) |
|---|---|---|---|
| ios-builder | Claude | agent/ios-ui | Solo integración (desde el 12/12 Nutrición pasa a ios-protocol): une las ramas cada ~30 min, corre tsc/lint/test e instala en el iPhone del usuario en cada ciclo |
| ios-exercise | Codex 6.3-Astra | agent/ios-exercise | Ejercicio (`src/features/wellness/exercise/`) y, desde la Fase 1 de Vita (12/12), la parte de Vita en la app: `src/components/chat/`, `src/services/chat/`, `src/utils/vitaActions.ts` y `VoiceOverlay` |
| ios-protocol | Codex 6.3-Astra | agent/ios-protocol | Protocolo y «Tu día» con sus 5 pasos (vitales, emocional, cofre) y, desde el 12/12, Nutrición (foto de comida y su análisis con IA, registro manual, agua, suplementos) |
| ios-shell | Codex 6.3-Astra | agent/ios-shell | Shell global: header, dock, safe areas, SOS, tokens/tema, modo oscuro, Dynamic Type, Inicio, el orbe de Vita (aspecto, animación, nubecita acompañante) en toda la app y, desde R4 (12/12), el patrón único de hoja (R4); las hojas de Notificaciones y Bandeja pasan a ios-profile |
| vita-agent | Codex 6.3-Astra | agent/vita-tools (ai-service y backend) | Vita en el servidor (Fase 1 aprobada, 12/12): herramientas del agente, ai-service y backend. Ya no toca la app; `agent/ios-assistant` queda sin trabajo nuevo |
| ios-profile | — | agent/ios-profile (worktree antares-paciente-ios-nutrition) | Perfil, Explorar, Notificaciones y Bandeja (desde el 12/12) |
| ios-reviewer | Codex 6.3-Astra | agent/ios-review | Revisión de código Y de experiencia de todas las ramas |

Contratos entre áreas: el orbe (ios-shell) expone `onPress`, `onLongPress` y un estado
`idle|listening|thinking|speaking`; ios-exercise (Vita en la app) los usa y no cambia su aspecto. Un módulo que necesite algo del
shell lo pide en el BLOCKERS.md de su worktree; no edita archivos de otra área.

## Reglas para todos

1. **Tocar todo** (`docs/agents/interaction-bar.md`): ninguna tarea está hecha sin tocar en el simulador cada
   botón, fila, expandido, sheet, tab y enlace del área, en estado ideal y en al menos un estado vacío o de error,
   y juzgar lo que aparece.
2. **Flujos completos, no solo pantallas**: recorre cada flujo de principio a fin como un usuario real, incluidos
   los que usan cámara o fotos. En el simulador no hay cámara: agrega fotos de prueba a la galería con
   `xcrun simctl addmedia <UDID> <foto.jpg>` y usa «elegir de la galería». Revisa cada paso: permiso, captura o
   elección, «analizando» (con progreso y tiempo esperado), resultado (editable, con íconos y datos claros),
   error de análisis (con reintento y alternativa manual), sin conexión y cancelar. Lo que dependa de la cámara
   real anótalo para verificar en el iPhone.
3. **Comportamiento, no solo aspecto**: después de cada acción comprueba que el estado cambió donde debe (la
   misma pantalla, Inicio, Protocolo, la racha y los puntos) y que al volver a entrar persiste.
4. **Experiencia**: moderna, clara, con íconos e imágenes del repo, animaciones de 200–300 ms, háptico al
   completar, textos cortos y humanos, un CTA principal por vista. Lo que se vea básico, plano o confuso es una
   tarea.
5. Las reglas de siempre: nunca `git push`, nada en main/dev, firma, `.env*` ni App Store Connect; commits pequeños
   con captura antes/después; un área por commit.
6. **Higiene de la máquina** (decisión del usuario, 2026-12-12; la Mac llegó a carga ~900 con 8 simuladores y
   procesos huérfanos de 21 h): **al terminar cada tarea** (nunca en medio), cierra lo que TÚ lanzaste para ella y
   ya no necesitas: `~/.config/agent-kit/cleanup.sh` (lista) y `--kill` (cierra huérfanos y colgados de TU
   worktree: pruebas, Playwright/Chrome headless, node/vite, xcodebuild, log stream, grabaciones), y apaga con
   `xcrun simctl shutdown` los simuladores que encendiste y ya no usas. Los procesos de otro agente que sigue
   trabajando no se tocan nunca, aunque parezcan quietos: los cierra él al terminar. Tampoco procesos del sistema
   ni apps.
