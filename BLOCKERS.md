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

## 2026-12-12 17:06 · P0 · review · Rendimiento iOS
- Intenté iniciar SafariDriver con perfilado automático en agent-review-perf, iOS 27. No encontró host compatible. Reintenté por UDID y MobileSafari agotó 75 s al abrir. El simulador está apagado.
- Falta una sesión de Safari inspeccionable y el identificador de la compilación instalada para cotejar el iPhone con el paquete local. No cambié permisos de automatización.
- PERF-2026-12-12.md contiene las pruebas web y la comparación de artefactos. Repetir en Web Inspector al disponer de la sesión y comparar tras los cambios de los dueños.
- Estado: ABIERTO
