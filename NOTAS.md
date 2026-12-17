# EXPLORA-CARDS · notas (17-12-2026)

Pedido de Luis: cada módulo de Explora es su propia tarjeta-imagen, como las tiendas de Rappi (tarjeta con esquinas
redondeadas y el nombre debajo). No se toma marca, color ni badges de Rappi. Capturas en `screenshots/2026-12-17/explora-cards/`
(`explora-antes-*` / `explora-despues-*`, WebKit 390 y 375, claro/oscuro, texto normal/grande; `simulador-despues-*` en agent-large).

| Listo cuando | Evidencia |
|---|---|
| Sin contenedor blanco común; 3 columnas, 12 módulos en el orden de #210, gap 12 pt | `explora-despues-390-webkit-light.png`; `home-explora-review.mjs` (orden, 4 filas, alturas iguales) |
| Tarjeta cuadrada, radio `--ui-radius-md`, tinte del acento (`MODULE_MARKS` → `--ui-module-*-soft`) en degradado, claro y oscuro | `explora-despues-390-webkit-{light,dark}.png` |
| Objeto perlado al 76 % del lado | mismas capturas; `--hm2-art-fill` |
| Nombre debajo, fuera de la tarjeta, 2 líneas reservadas | `home-quick-actions.test.tsx` (objeto → tarjeta → nombre) |
| Un solo botón ≥ 44 pt con el mismo aria-label; tarjeta e imagen `aria-hidden` | review (≥ 44, nombres por rol), vitest home/explore 265/265 |
| Al tocar escala 0,97; con Reducir movimiento solo se atenúa | CSS `prefers-reduced-motion`; no se pudo capturar el estado presionado |
| 375 px y texto grande sin deformar; 320 px sin desborde | `explora-despues-375-webkit-*-texto-grande.png`; review a 320 px |
| «Ver todo ›» y Próximamente sin cambios; espacio para Vita | review (Ver todo ≥ 44, 3 Avisar, última tarjeta sobre el dock) |

Auditoría independiente: 84 → 90 tras una ronda (topes del degradado al 70 % de superficie en claro; en oscuro cada tinte
se acerca a `--ui-surface-raised` para que los 12 se lean como familia; valores nombrados). Ronda corta del orquestador: filo 1px
del tono del módulo (14 % claro, 22 % oscuro) y brillo superior en oscuro → 93. El auditor pidió quitar la sombra en claro (borde
+ sombra + radio va contra DESIGN.md) y se quitó. Confirmación final del mismo auditor sobre c0549808: **95/100**, sin
hallazgos por encima de bajo.

Siguiente tarea (no se abrió en esta ronda):
- Con texto grande a 375 px, «medicamen-tos» ocupa 3 líneas y esa fila crece. Opción: nombre corto «Medicamentos».
- El arte de nutrición, medicamentos y comunidad mide 184–192 px. A unos 80 pt en @3x se ve algo blando: vale la pena exportarlo a 256 px o más.

# HOME-EXPLORA · notas (17-12-2026)

## Dirección elegida

Explora funciona como un **catálogo de módulos al estilo Rappi**: el título a la izquierda, «Ver todo ›» a la derecha y una
sola superficie blanca (oscura en modo oscuro) con 12 casillas en 3 columnas. Cada casilla tiene su objeto del set perlado
(`profile-plan` y `quick-access`) y su nombre debajo. No hay disco, borde ni sombra por casilla: el arte es lo que se recuerda
y la superficie agrupa. **Próximamente** va debajo, en las tarjetas grandes del rail con «Avisar», porque lo que no existe
todavía no debe competir con lo que el paciente puede usar hoy.

**Para ahora** se queda solo con **Tu plan de hoy** (o el onboarding). Así el primer CTA de Inicio es el siguiente paso del plan.

## Decisiones

- Orden de la rejilla: `HOME_MODULES` en `explore/capabilities.ts`. Nombres propios de Inicio: `HOME_MODULE_LABEL`.
  «Conectar dispositivo» abre `wellness-vitals`; dentro, el módulo se sigue llamando Signos vitales.
- AWA-217 (#208) ya está en `dev` (7349d085). La rama se rebasó encima y la casilla 6 se llama «Salud» y abre `wellness-health`. Conserva el arte de la báscula y el dato (IMC, kg o «Peso inicial»), y su nombre accesible es «Salud. IMC …».
- Los 4 accesos que estaban en Para ahora conservan su lógica: permisos de síntomas, Suplementos/Producto/Comida, IMC y `aria-busy`.
  También conservan su `data-quick` (lo usan los e2e) y su nombre accesible con el estado («… 3 tomas hoy»).
- Comunidad aparece como casilla, porque `withCommunity` la habilita para el paciente. La sección Comunidad de Inicio no cambia.
- **Nombres**: parten solo entre palabras. Hay guion automático únicamente si la columna es más angosta que la palabra más larga
  (container query en `rem`, que sigue al texto grande). Antes, `balance` con guiones siempre activos partía «Conec-tar».
  Además, el botón ya no recorta la tinta de «m» y «s» (`overflow: visible` en `::part(native)`, iOS no usa ripple).
- **Altura** (390 px, `e2e/home-explora-review.mjs`): Inicio pasa de 1417 a 1578 px (+161) y de 1703 a 1817 con texto grande (+114).
  La primera versión sumaba +217/+242. Para compactarla, el arte bajó de 52 a 44 pt y se ajustó el relleno.
  Lo que queda es el costo de 4 filas en lugar de 1 + 1. Cada casilla mide 84 pt de alto (≥ 44 pt táctiles).

## Autoauditoría ux-engineer (una pasada)

| Criterio | Nota | Evidencia |
|---|---|---|
| Jerarquía y CTA único | 10 | Para ahora = plan; Explora = catálogo; «Ver todo» es un enlace secundario |
| Consistencia con tokens | 10 | `--ui-space-*`, `--ui-surface`, `--ui-radius-*`, `--ui-text-label`; sin valores mágicos nuevos |
| Accesibilidad | 9.5 | ≥ 44 pt, `aria-label` con el estado, foco visible de 2 px, «Ver todo en Explorar», orden de tabulación en el orden de lectura |
| Texto grande / pantalla chica | 9.5 | Rejilla 3×4 sin desbordes a 320 px con texto al 130 %. El e2e mide la tinta real con `Range` |
| Claro / oscuro | 10 | Capturas `screenshots/2026-12-17/home-explora/*-dark*` |
| Estados | 9.5 | Carga (`aria-busy` y deshabilitado), sin módulo (Comida), sin permiso (síntomas al cierre) |
| Vita / dock | 10 | La última tarjeta queda por encima del dock al final del scroll (e2e) |
| **Total** | **96/100** | |

Lo pendiente, que no se arregló en esta tarea: en Chromium headless no hay diccionario de guiones en español. El guion a
texto muy grande solo se ve en WebKit/iOS. En Chromium la palabra se parte sin guion, pero nunca se desborda.

## Verificación

- `tsc -b`, `lint` (solo avisos previos), `i18n:check`, `npm test` (405 archivos, 3544 pruebas) y `build`.
- e2e: `home-explora-review.mjs` ✔ · `kan173-matrix` (chromium) 10/10 ✔ · vita-evals `run.mjs` 348/348 ✔
  · `awa-214-221-home-v3.mjs`: la rejilla pasa a 320, 375, 390, 411, 768 y 1200 px, y a 320 px con texto al 130 %.
- Fallos e2e preexistentes, no investigados según REGLAS-RONDA § Eficiencia:
  - `awa-214-221` en Brújula (`toHaveAttribute`).
  - `home-layout-review` en `.hm2-wt-goal-range` (página de Peso).
  - awa199 01-04/06/07.
  - pase2 (selector de Vita).
  Arreglé de paso dos selectores obsoletos que impedían llegar a las comprobaciones de la rejilla:
  - `nav.hm2-compass` en awa-214-221.
  - El nombre «Registrar suplemento o medicamento» (AWA-233) en home-layout-review.
- Después del rebase sobre 7349d085: `tsc -b`, lint, `i18n:check`, `npm test` (410 archivos, 3586 pruebas), build, `home-explora-review` y `kan173-matrix` (10/10) pasan en verde. `awa-214-221` solo falla en Brújula, que es preexistente.
- WebKit a 375×667, claro y oscuro, con texto normal y grande: `HOME_EXPLORA_ENGINE=webkit HOME_EXPLORA_SIZE=375x667 node home-explora-review.mjs after ../dist <dir>` pasa todas las comprobaciones. Inicio mide 1570 px, o 1873 con texto grande.
- iosui (`protocol-states`, `nutrition-states`, `ios-ui-shots`): 132 pasan y 16 fallan. Los 16 son las mismas 4 pruebas × 4 proyectos de `ICONOS/NOTAS.md`, que fallan igual en dev: `ios-ui-shots:154` y `:175`, y `nutrition-states:328` y `:66`. Ningún fallo toca «Ver todo en Explorar» ni `[data-quick]`.
- Simulador: no se capturó. Este entorno no tiene `AGENT_TEST_EMAIL`/`AGENT_TEST_PASSWORD`.

## Rebases sobre AWA-217 (#208) y MODULE_MARKS (#209)

- **Salud (#208):** la casilla 6 pasó de «Peso» a «Salud» y abre `wellness-health`. El alias de `wellness-weight` sigue en dev (`d7c47e9f`).
- **Tamaño y alineación:** a pedido del orquestador, los objetos perlados miden 54 pt y cada etiqueta reserva dos líneas (`min-block-size: 2lh`). Así las filas quedan alineadas aunque una etiqueta ocupe una sola línea (`42ce697f`).
- **Objeto 3D (#209):** la prueba `explore-capabilities-art` exige un objeto por módulo, igual que en Explorar. `home-modules.ts` usa ahora `capability.art.src` y ya no importa `profile-plan/*`. Por eso Conectar dispositivo muestra el reloj y Cambiar objetivo la bolsa, los mismos de Explorar. Lo revisé en la captura WebKit a 390 px (`d77ca2cb`).
- **Verificación después del último rebase:** pasan `tsc -b`, lint, build, vitest de shell, home, explore y explore-capabilities-art, y `home-explora-review` en WebKit a 390 y 375 px, en claro y oscuro, con texto normal y grande.

## Siguiente tarea sugerida

- Captura final en simulador (`agent-large`) cuando haya credenciales.
