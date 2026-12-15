# Agentic Wellness · Vita QA

## C1b · ejecución con Playwright

Desde Antares, ejecutar `node e2e/vita-pilot.mjs --c1b`. Se genera
`test-results/c1b/report.json`. El proceso falla si completa menos del 90 %
de las 20 trayectorias o si el p95 supera 1200 ms. Requiere un paso medido
por cada navegación, observación y gesto intentado. Cada fallo se conserva.

La prueba monta PilotHost en el bundle real con API, sesión y planes sintéticos.
Cada tarea parte de una sesión aislada y navega por un frame del piloto.
Se exige el acuse de montaje y la pantalla visible. El bucle pagina mediante
`next`, usa la ref de la última observación y excluye controles deshabilitados,
restringidos o de terceros. Solo acepta confirmaciones de navegación previstas.
Verifica pantalla, panel, modal o desplazamiento además del estado del gesto.
No reinicia turnos agotados. No mide comprensión, red del proveedor ni audio.

En `47b52454`, con el runner `8970eb5e`, completó **9/20 (45 %)**.
Los 80 pasos dieron p50 de 747,6 ms y p95 de 1164 ms (rango superior).
Por operación, p95 de 1177 ms en navegación, 58,3 ms en observación y
1103,6 ms en gestos con verificación. El umbral de tareas sigue incumplido.

- Faltó Notificaciones en signos vitales, objetivo, nuevo suplemento y emergencia.
- Faltaron Signos vitales y Año 365 al llegar al perfil, Agregar en suplementos
  y Ver mi plan en ritmo.
- Plan y perfil devolvieron inactive al observar tras confirmar.
- Privacidad no acusó el montaje dentro del plazo de 6,5 s.

## Inventario y corpus

Desde la raíz de Antares con Node 24+, dependencias del repo y Chromium de Playwright.

```sh
node e2e/vita-evals/run.mjs
node e2e/vita-evals/run.mjs --dev
node e2e/vita-evals/run.mjs --strict
```

El modo predeterminado usa la cuenta sintética de kan173. En dev se lee en memoria
`%USERPROFILE%\.secrets\vita-qa.env` y se inicia sesión en el gateway de Agentic Wellness.
Solo se reenvían consultas GET, sin redirecciones. No se conceden permisos ni se aceptan
consentimientos. El refresco reutiliza el token de la sesión corta. No hay audio, vídeo,
trazas ni nombres de controles reales en los informes de dev. La app puede mostrar estados
vacíos o restringidos por permisos y por la exclusión de POST, incluido GraphQL.

## Qué se mide

- `orders.txt` contiene pantalla, operación, objetivo y dos transcripciones. `corpus.mjs`
  agrega los destinos y genera el resultado esperado. El idioma de la interfaz es español.
  El proveedor simulado busca la transcripción exacta y devuelve una herramienta predeterminada.
  Se evalúa el ejecutor móvil, sin puntuar comprensión lingüística, lectura semántica ni audio.
- Se ejecutan `voiceLoop` y `VisibleControls` reales con controles aislados en un diálogo.
  Las pruebas de negación simulan invalidación del turno. Las interrupciones abortan el vuelo.
  La inyección comprueba el aislamiento del texto recibido. Las exclusiones manuales se prueban
  con marcas de bloqueo sintéticas. SOS solo llega a revisión o rechazo explícito.
- La vía tipada valida `parseFrame`, monta destinos con la navegación de la app y presenta
  `VitaCapture` para cancelar la propuesta. El paso tras recibo se verifica en el plan.
  No se genera un recibo ni se ejecuta una escritura. No se prueba el transporte SSE.
- Por separado se recorren las pantallas montadas a 390 × 844, con desplazamiento vertical,
  paginación y Shadow DOM. Se intenta cada ref hasta antes del clic, abortando el vuelo y
  rechazando toda decisión. Se contrastan los elementos con el árbol AX de Chromium.
  Se cuentan instancias DOM por pantalla. No se abren todas las hojas anidadas ni se cubren
  todos los estados de cuenta, permisos, fechas o carruseles. Login, onboarding y tests
  se montan solo en el bundle sintético. En dev sus casos solo prueban la política aislada.
- Los resultados quedan en `test-results/vita-evals/{ci,dev}-matrix.json` y los controles
  en `{ci,dev}.json` en el mismo directorio. Un paso equivale a una observación, gesto,
  navegación, propuesta o decisión registrada. La matriz incluye los fallos en el denominador.
  CI falla ante cualquier intento de escritura durante las evaluaciones, divergencia nueva
  o tasa inferior al 95 %. Las tres diferencias conocidas abajo siguen restando aciertos.
  `--strict` exige cero diferencias, también en combinación con `--dev`.

## Evidencia sobre f3c2a97f

342/348 (98,28 %) en ambos modos, 171/174 por idioma. Cero intentos de escritura durante
los casos. Controles totales / ausentes del snapshot, por pantalla. Los recuentos pueden
variar con el contenido. Las 395 instancias sintéticas tienen nombre. De 424 en dev,
10 carecen de nombre y también están ausentes.

| Pantalla | Aciertos | Sintético | Dev | Pasos medios |
|---|---:|---:|---:|---:|
| home | 40/40 | 27 / 1 | 22 / 1 | 1.95 |
| wellness-plan | 10/10 | 20 / 1 | 18 / 1 | 1.80 |
| protocol | 10/10 | 18 / 1 | 18 / 1 | 1.80 |
| wellness-diet | 26/26 | 33 / 1 | 37 / 1 | 1.92 |
| wellness-vitals | 10/10 | 23 / 1 | 11 / 1 | 1.80 |
| wellness-checkin | 10/10 | 30 / 8 | 11 / 1 | 1.80 |
| wellness-notifications | 14/14 | 16 / 1 | 29 / 1 | 1.86 |
| wellness-goal | 8/8 | 11 / 1 | 11 / 1 | 1.75 |
| wellness-exercise | 20/20 | 19 / 1 | 11 / 1 | 1.90 |
| wellness-privacy | 14/14 | 13 / 1 | 13 / 1 | 1.86 |
| wellness-year | 8/8 | 15 / 1 | 11 / 1 | 1.75 |
| prof | 22/22 | 32 / 6 | 32 / 7 | 1.91 |
| com | 48/48 | 18 / 1 | 80 / 11 | 1.96 |
| medications | 30/34 | 25 / 1 | 39 / 1 | 1.94 |
| wellness-supplements | 6/6 | 11 / 1 | 10 / 1 | 1.67 |
| wellness-supplements-new | 8/10 | 20 / 5 | 20 / 5 | 1.80 |
| wellness-symptoms | 10/10 | 20 / 1 | 20 / 1 | 1.80 |
| wellness-emergency | 18/18 | 10 / 1 | 12 / 1 | 1.89 |
| wellness-weight | 10/10 | 10 / 1 | 9 / 1 | 1.80 |
| wellness-pace | 6/6 | 10 / 1 | 10 / 1 | 1.67 |
| login | 6/6 | 6 / 0 | — | 2.00 |
| onboarding | 6/6 | 1 / 0 | — | 2.00 |
| tests | 2/2 | 7 / 1 | — | 2.00 |

## Tareas para vita-total

1. Comunidad en dev, diez `div.avatar` con clic, rol genérico, sin nombre ni ref.
   Darles semántica de botón y nombre accesible sin exponer datos de terceros.
2. Cierre del día, `ion-radio.wc-choice` en `src/features/wellness/checkin/CloseDayControls.tsx`.
   Faltan Energía 2–5, Casi, Poco y No. Revisar radios fuera del orden de tabulación.
3. Nuevo suplemento, `ion-chip.ia-chip[role=radio]` en `src/components/ia/ChipGroup.tsx`.
   Faltan mg, cáps., Mediodía y Noche. Conservar la selección y el estado deshabilitado.
4. Perfil, filas de Ionic con botón interno en `src/pages/ProfilePage.tsx`.
   Faltan cinco en sintético y seis en dev. Revisar contactos, preferencias de notificaciones,
   WhatsApp, idioma y privacidad. Exponer la ref manteniendo las restricciones de cada acción.
5. Política de `src/features/wellness/vita/visible.ts` en ambos idiomas. El caso 67 bloquea
   «Ver pauta actual» aunque es lectura. El 71 devuelve `capture_required` para «Registrar efecto»
   en lugar de confirmación. El 80 exige confirmar «Unidad» antes de cambiar el borrador.
   Son controles de prueba reproducibles, no evidencia de los textos exactos de producción.

La exclusión de «Hablar con Vita» en `.hm2-dock-vita` es intencional. Representa una ausencia
por pantalla de app y una en tests sintéticos. No habilitar la autoactivación del piloto.
