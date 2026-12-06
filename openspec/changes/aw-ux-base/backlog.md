# Backlog de experiencia (auditoría 06-12-2026)

Evidencia: Playwright, Chromium móvil emulado con toques, 390×844 y 320×640,
API simulada (sesión de paciente sin plan vinculado). Capturas en el scratchpad
de la sesión (`ux-before/`, `ux-after/`, `ux-after-inv/`).

## Medidas

Build de producción (`vite build`), servido con `vite preview`, CPU 4× más lenta.
Corridas intercaladas base (`dev`, a37bf6f) / rama, 3 rondas, mediana de 3 cada una:

| Medida                                        | Base `dev`              | Rama                              |
| --------------------------------------------- | ----------------------- | --------------------------------- |
| JS total (raw / gzip)                         | 6 069 832 / 1 669 583 B | 6 072 584 / 1 670 747 B (+0,07 %) |
| Chunk de entrada `index-*.js` (gzip)          | 554 997 B               | 556 042 B                         |
| CSS total (raw)                               | 988 697 B               | 995 533 B                         |
| Inicio visible (proxy de primera interacción) | 1503 / 1511 / 1577 ms   | 1435 / 1457 / 1481 ms             |
| Toque en "Actividad" → muro pintado           | 277 / 282 / 287 ms      | 302 / 290 / 289 ms                |
| Long tasks durante la carga                   | 992 / 951 / 1033 ms     | 970 / 980 / 1016 ms               |

Sin regresión medible. El cuello de botella es el JS inicial: 1,3 MB gzip
transferidos antes de Inicio (`index` 555 KB, `ionic` 250 KB, `three` 248 KB,
`I18nContext` 231 KB, `voice` 152 KB).

## Pantallas sin salida e incoherencias de "volver" (antes de esta rebanada)

| Pantalla                      | Hallazgo                                                                                                      | Estado                                        |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Todas las no raíz             | Sin historial: "volver" iba a un destino fijo, no al origen                                                   | Resuelto (pila + volver común)                |
| Nutrición (desde menú)        | "Volver al protocolo" aunque se entró desde Inicio                                                            | Resuelto                                      |
| Seis textos distintos         | "Volver", "Volver a Inicio", "Volver al inicio", "Volver al perfil", "Volver al protocolo", "Volver a la app" | Unificado en barra común (salvo los de abajo) |
| Sin gesto ni atrás de Android | Un usuario de iPhone/Android no podía volver con el gesto habitual                                            | Resuelto (gesto de borde + `ionBackButton`)   |
| Perfil                        | Sin volver (solo menú)                                                                                        | Resuelto (chevron compacto)                   |
| Comunidad                     | "Volver a la app" flotante abajo a la izquierda, propio del módulo                                            | Pendiente (P1)                                |
| Muro de consentimiento        | "Volver" propio a Inicio                                                                                      | Se mantiene (es una decisión, no navegación)  |
| Cerrar el día / Ejercicio     | CTA "Volver al inicio / al protocolo" al terminar                                                             | Se mantienen (acción de cierre de flujo)      |

## Lo roto / dudoso encontrado

- "Tu Plan de Bienestar" desde el menú abre una vista cuyo `h1` es "¡Hola, Paciente!": se lee como Inicio duplicado.
- Comunidad sin backend: estado de error "Ups, algo salió mal" con la cabecera atenuada y FAB activo encima.
- Ejercicio, Signos vitales y Cerrar el día muestran el muro "Datos sensibles" en cada sesión nueva (esperado), pero sin indicar desde qué módulo se llegó.
- Avisos de React por claves duplicadas en Inicio cuando paciente y organización comparten id (dato de prueba, conviene endurecer las keys).

## Priorizado

| Prioridad | Tarea                                                                                                            | Impacto                               | Esfuerzo |
| --------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------- | -------- |
| P0        | Validación nativa de rebanadas A/B (Android atrás + gesto iOS) con sesión real                                   | Confirma lo entregado en dispositivo  | S        |
| P0        | Carga diferida de `three` (248 KB gz) y `voice` (152 KB gz) fuera del arranque                                   | −25 % JS inicial, Inicio antes        | M        |
| P1        | Comunidad: sustituir el "Volver a la app" flotante por el volver común; revisar su barra de tabs propia          | Consistencia, un solo patrón          | S        |
| P1        | "Tu Plan de Bienestar": título propio o fusionar con Inicio                                                      | Evita pantalla duplicada              | S        |
| P1        | Adoptar `ScreenState` en Comunidad, Medicamentos y Nutrición (vacío/error/carga)                                 | Estados que dicen qué hacer           | M        |
| P1        | Barra de tabs del paciente (Inicio, Nutrición, Ejercicio, Perfil) en lugar de solo menú "…"                      | Descubribilidad                       | M        |
| P1        | Migrar cabeceras de módulos (`wp-hero`, `wx-hero`, `wn-header`, `wy-header`, `medications-header`) a `AppHeader` | Mismas cabeceras, radios y tipografía | M        |
| P2        | Partir `I18nContext` (231 KB gz) por idioma                                                                      | −100 KB gz                            | M        |
| P2        | Sustituir hex sueltos de módulos por `--ui-*` (empezar por `wellness-home.css` y `global.css` de bienestar)      | Paleta única                          | L        |
| P2        | Transición de pantalla común con `--motion-enter` en `Screen` (hoy 200 ms propio)                                | Motion coherente                      | S        |
| P2        | Endurecer keys de listas de clínicas/personas                                                                    | Consola limpia                        | S        |
