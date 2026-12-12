# TASKS.md — fuente de verdad del agente builder

Formato (una línea por tarea, la primera `- [ ]` es la siguiente):

```
- [ ] P1 · protocol · Título corto — criterio de hecho verificable (pantalla, tamaño, modo)
- [x] P1 · protocol · … — commit abc1234 · capturas screenshots/2026-12-11/protocol-hoy-*
- [!] P2 · nutrition · … — BLOQUEADA: ver BLOCKERS.md
```

Prioridad: `P0` = hallazgo alto del revisor / app rota · `P1` = Protocolo · `P2` = Nutrición ·
`P3` = Ejercicio · `P4` = resto de módulos e inconsistencias globales.
Un módulo a la vez: no se empieza P2 hasta que P1 esté completo y verificado (salvo P0).

## P0 — Revisión (las añade el revisor)

## P1 — Protocolo

## P2 — Nutrición

## P3 — Ejercicio

## P4 — Resto / global

## 2026-12-12 16:50 — AUDITORÍA DE RENDIMIENTO (pedido del usuario: «siento la app lenta»)
- [!] P0 · review · PERF Auditoría medida, no opinada — sobre agent/ios-ui: (1) confirmar que el bundle que se instala en el iPhone es build de producción minificado (vite build, sin sourcemaps inline, sin StrictMode doble render ni logs de debug); (2) tamaño de chunks y carga inicial, rutas sin lazy, imágenes sin optimizar (las 3D de Perfil R5: webp/avif y tamaño correcto); (3) React Profiler / why-did-you-render en Inicio, Perfil, Nutrición y chat de Vita: componentes que re-renderizan en cada tick (orbe, reloj, contexto global); (4) Safari Web Inspector Performance en el simulador: long tasks al abrir la app, cambiar de tab, abrir hojas y enviar a Vita; (5) costo de backdrop-filter/blur y sombras. Entrega una tabla con medición, causa y archivo, y asigna cada hallazgo como P0 al dueño (shell: orbe/cabecera/Navbar/hojas; exercise: chat y voz; protocol: Perfil/Protocolo; builder: build y bundle). No cambies código de producto.
  - Evidencia y P0 asignados en PERF-2026-12-12.md. Pendientes Safari y verificación del paquete instalado, ver BLOCKERS.md.
