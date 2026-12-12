# BLOCKERS.md

Solo bloqueos reales que necesitan a un humano. Formato:

```
## 2026-12-11 14:05 · P1 · protocol · <tarea>
- Qué intenté:
- Por qué no puedo seguir:
- Qué necesito de un humano:
- Estado: ABIERTO | RESUELTO
```

<!-- El watcher (scripts/agents-watch.sh) considera "bloqueo nuevo" cualquier sección con `Estado: ABIERTO`
     añadida desde su última revisión. -->

## 2026-12-11 21:40 · todas · verificación en simulador con sesión iniciada
- Qué intenté: `scripts/ios-run.sh` compila e instala bien en `agent-large` (captura del login OK). Para iniciar sesión
  y navegar busqué herramientas de toque: XcodeBuildMCP solo expone el flujo `simulator` (sin `tap`/`type_text`;
  el flujo `ui-automation` no está habilitado), no hay Simulator.app en `/Applications/Xcode.app`, ni `idb`/`axe`/`cliclick`.
  La sesión se restaura con una cookie HttpOnly de refresh, así que inyectarla en el WebView sería un truco frágil.
- Por qué no puedo seguir: no puedo iniciar sesión ni llegar a Protocolo/Nutrición/Ejercicio en el simulador.
- Mientras tanto: capturas antes/después con `playwright.iosui.config.mjs` (Chromium, 440×956 y 375×812, safe areas
  de iPhone emuladas, claro/oscuro, texto 200 %) sobre el fixture local `e2e/fixtures/kan173.mjs`; el build nativo se
  sigue compilando y lanzando con `scripts/ios-run.sh` para detectar roturas de compilación.
- Qué necesito de un humano: habilitar la automatización de UI de XcodeBuildMCP (p. ej. en `.mcp.json`,
  `"env": { "XCODEBUILDMCP_ENABLED_WORKFLOWS": "simulator,ui-automation" }`) y reiniciar la sesión del agente, o
  instalar `axe`/`idb`. Opcional: iniciar sesión una vez en `agent-large` y `agent-small`.
- Estado: RESUELTO (2026-12-11: sesión iniciada en agent-large/agent-small; toques con AXe del paquete de XcodeBuildMCP)
