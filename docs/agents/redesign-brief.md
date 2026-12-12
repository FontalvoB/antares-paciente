CAMBIO DE RUMBO DEL USUARIO (prioridad máxima, reemplaza el enfoque de retoques de P1–P3):

El usuario dice textual: "esos módulos no se ven intuitivos y son feos, ni siquiera yo los entiendo. Busco un cambio real:
que para el usuario sea más entendible, intuitivo y fluido; agrega íconos, imágenes, algo llamativo e intuitivo. Revisa
todos los estados. Si necesitas ver los diseños con diferentes datos o estados del usuario, arréglalo."

Qué hacer, módulo por módulo (Protocolo → Nutrición → Ejercicio), sin acoplar:
1. Termina el commit en curso. Luego, para el módulo actual, usa la skill `flow-to-ux` y escribe/actualiza `UX_MAP.md`:
   qué intenta lograr el usuario hoy, entidades, estados (vacío/carga/error/parcial/completo, día 1 vs día 40, racha 0 vs
   racha alta, plan vencido), acciones y en qué orden. Una persona nueva debe entender en 3 segundos "qué hago ahora y por qué".
2. Rediseña la pantalla completa a partir de ese mapa (no retoques sueltos): jerarquía nueva, un CTA claro, lenguaje
   simple, íconos (IonIcon/ionicons, nunca emojis), ilustraciones o imágenes con personalidad (SVG propios en
   `src/assets/`, o imágenes de comida/ejercicio libres de derechos guardadas en el repo con su licencia anotada),
   microinteracciones sobrias. Referencias por módulo en DESIGN.md (Apple Fitness/Oura para Protocolo, Yazio/Lifesum
   para Nutrición, Nike Training Club/Fitbod para Ejercicio). Respeta los PROHIBIDO de DESIGN.md y el modo oscuro.
3. Reescribe las tareas abiertas de ese módulo en TASKS.md como pasos del rediseño (las de retoque que queden absorbidas,
   márcalas [x] con "absorbida por rediseño").
4. Estados: amplía los fixtures de Playwright (`e2e/fixtures/`) para cubrir cada estado del UX_MAP y captura todos;
   además verifica en el simulador real con datos reales.

SIMULADOR YA DESBLOQUEADO (resuelve tu bloqueo de BLOCKERS.md, márcalo RESUELTO):
- agent-large y agent-small ya tienen sesión iniciada con la cuenta de prueba (persiste entre lanzamientos).
- Toques: XcodeBuildMCP trae AXe en
  /Users/fyatech/.npm/_npx/99336612077b7094/node_modules/xcodebuildmcp/bundled/axe
  El WebView no expone accesibilidad: usa coordenadas en puntos (`axe tap -x X -y Y --udid UDID`), `axe swipe`,
  `axe screenshot`. Calcula X,Y desde la captura (large 440×956 pt, small 375×812 pt).
- Escribir texto: el teclado del simulador es español y `axe type` cambia "@"; usa `printf %s "$TEXTO" | xcrun simctl pbcopy UDID`
  y pega con `axe key-combo --modifiers 227 --key 25 --udid UDID`. Nunca imprimas la contraseña.
- Datos reales de hoy en la cuenta: plan día 40, 3/5 pasos, comidas des/alm/mer + 1750 ml de agua, 7420 pasos, plan
  nutricional de 30 días (vencido el 2026-12-04), recompensas nivel 2. Para estados que la cuenta no tenga, usa fixtures;
  no crees ni modifiques datos del backend.
