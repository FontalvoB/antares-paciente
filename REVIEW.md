# REVIEW.md — hallazgos del revisor (Codex)

El revisor no edita código. Por cada commit revisado de `agent/ios-ui`:

```
## <sha corto> <asunto del commit> — revisado 2026-12-11 15:30
- [ALTA] src/features/wellness/protocol/WellnessProtocol.tsx:120 — regresión: … → sugerencia
- [MEDIA] src/features/wellness/protocol/wellness-protocol.css:44 — hex suelto #5052d4 → var(--ui-primary)
- [BAJA] …
```

Severidad: ALTA (regresión, crash, accesibilidad que bloquea, contraste < 4.5:1, rompe HIG) ·
MEDIA (token hardcodeado, estado faltante, rendimiento) · BAJA (estilo, nit).
Los ALTA se copian también al inicio de `TASKS.md` (sección P0).

## Commits revisados
<!-- lista de SHAs ya revisados, uno por línea: `abc1234 [reviewed]` -->
