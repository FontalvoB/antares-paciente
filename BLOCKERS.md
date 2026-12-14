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

## 2026-12-11 · P1 protocol S4 · pedido de assets (no bloquea)
- **Qué falta**: ilustraciones 3D pastel (misma familia que `src/assets/modules/`, WebP con alfa, 512 px) para dos pasos del protocolo que no tienen imagen:
  - `step-emotional.webp` — chequeo emocional (p. ej. una carita/sol suave o un corazón con nube, sin rostro humano).
  - `step-chest.webp` — el cofre del día, cerrado; y si se puede `step-chest-open.webp`, abierto con brillo.
- **Mientras tanto**: Ejercicio usa `modules/exercise-*`, Dieta `modules/meal-*` según la hora, Vitales `explore/vitals.webp`; Emocional y Cofre siguen con el SVG propio.
- **Estado**: RESUELTO (2026-12-11, commit 54b0d1f0: `step-emotional.webp`, `step-chest.webp`, `step-chest-open.webp` en `src/assets/modules/`).

## 2026-12-11 · P1 protocol S4 · pedido de asset (no bloquea)
- **Qué falta**: `src/assets/modules/step-vitals.webp` con fondo transparente (misma familia 3D pastel), p. ej. un reloj con pulso o un corazón con línea de ritmo.
- **Mientras tanto**: se usa `explore/vitals.webp` (foto con fondo) recortada en círculo.
- **Estado**: RESUELTO (2026-12-12, asset en 9ef71bc6; el paso Vitales lo usa y se retiró el recorte en círculo).

## 2026-12-11 · P1 protocol S5 · gap de API (no bloquea)
- **Qué falta**: `GET /api/v1/people/me/protocol-rewards` no trae `nextLevelAt` (solo `level` y `levelName`). El `xp.nextLevelAt` de `/program/me/snapshot` es de otro sistema de puntos y no cuadra con `balance`.
- **Mientras tanto**: «Tu constancia» muestra nivel («2 · Brote») sin barra hacia el siguiente; la adherencia de 7 días es la cifra central.
- **Qué se necesita**: que el backend agregue `nextLevelAt` (puntos del siguiente nivel) a `protocol-rewards`; la barra se añade sin más cambios de diseño.
- **Estado**: RESUELTO (2026-12-12): la API real sí trae `nextLevelAt` (verificado por el orquestador: 5000 con balance 4025, nivel 4 «Disciplinado»); faltaba en el tipo. «Tu constancia» muestra la barra hacia el siguiente nivel.

## 2026-12-11 · P3 exercise E3 · pedido de asset (no bloquea)
- **Qué falta**: segundo cuadro con movimiento visible para `walk`, `ellip` y `hill` (hoy `-a` y `-b` son casi iguales: el fundido no muestra nada). `bike-b` está encuadrado más arriba/a la derecha que `bike-a`: el fundido «salta»; regenerarlo con el mismo encuadre y la pierna en la otra fase del pedaleo.
- **Mientras tanto**: se muestran tal cual (la tarjeta y la sesión guiada funcionan; solo se pierde la sensación de movimiento). `rdl-b`, `drow`, `step-b` y `press-b` se ven aceptables.
- **Estado**: RESUELTO (2026-12-12): el orquestador renovó en `agent/ios-ui` los cuadros de `walk` (paso corto → zancada, misma vista lateral) y de `ellip`, `hill` y `bike` con encuadre fijo; integrados en `agent/ios-exercise`. `bike` se mueve poco, pero ya no salta.

## 2026-12-12 · P3b · exercise · Verificación transversal

En la ejecución de seis archivos de pruebas pasaron 46 de 47 casos, incluidos todos los de Ejercicio. Falló la identidad en español de `src/i18n/__tests__/catalog.test.ts:62`. La clave `{level} · {name}` de Protocolo ya contenía un espacio no separable en su valor en `aadb3efc`. El responsable de Protocolo debe revisar el catálogo compartido. El escáner de traducciones no encontró claves ausentes.

## 2026-12-12 · V · Vita · Prueba de todos los controles en iOS

- Resueltos los bloqueos iniciales de Git y CoreSimulator. En el simulador de Vita se recorrieron con AXe Inicio, Nutrición, Ejercicio, Perfil y Protocolo en Safari con datos sintéticos. Capturas locales en `screenshots/2026-12-12/vita-ios-*`.
- **Resuelto el acceso**. En agent-shell-large se verificó el panel autenticado en los cinco módulos, con la misma cuenta al relanzar la app. El integrador conserva la verificación de agent-small y de voz real en iPhone.
- La primera ejecución general de Vitest se interrumpió tras varios fallos de PanicOverlay. El registro mostró un TypeError en imOk al leer catch y varias pruebas superaron los cinco segundos. En la repetición aislada, con un trabajador y tiempo máximo de 60 segundos, pasaron las 56 pruebas de PanicOverlay. También pasaron las 43 de Vita, AppDock y VoiceOrb. La suite general quedó incompleta.

## 2026-12-12 · Vita V7 · Rendimiento en iPhone 13 mini

**Pendiente de rendimiento.** El orquestador habilitó el iPhone 13 mini F824BF61-9FF0-4C47-93C1-A3D374E6A0F4. Se midió Safari con una copia de producción y datos locales de prueba. El obstáculo actual es que los dos lienzos visibles no sostienen 60 fps. El simulador estuvo bajo carga concurrente, por lo que no se puede atribuir la caída solo al orbe ni extrapolarla a un iPhone físico.

- Se contaron las llamadas a requestAnimationFrame y los repintados de cada lienzo durante ventanas de 8 segundos. Con la perla de Inicio y del dock simultáneas se observaron 20–30 fps, frente a 59,65 en una ventana con ambos lienzos ocultos y sin repintados. En otra prueba con ambos ocultos Safari cayó a 25,73 fps.
- Se redujeron los puntos del contorno pequeño, los cálculos por punto y el área pintada por los gradientes. En las ocho ventanas siguientes, cada lienzo repintó entre 11,80 y 31,25 veces por segundo. La frecuencia de Safari fue de 11,68 a 31,12 fps. Esta medición no demuestra una mejora.
- Falta repetir con el Mac sin otras compilaciones o en un iPhone de prueba y perfilar los lienzos si la diferencia persiste. No se modificó la actividad de otros agentes.
- Con Reducir movimiento, las imágenes de los lienzos permanecieron idénticas al comparar dos muestras separadas por 900 ms en Inicio y Perfil, a 375 y 440 puntos. El toque siguió abriendo y cerrando el chat. El botón conserva el nombre «Abrir conversación con Vita» y la descripción «Vita, tu acompañante. Toca para hablar.». Capturas en `screenshots/2026-12-12/vita-unified-*` y `vita-v7-perf-*`.

### Verificación cruzada del montaje de Vita

Las cinco pruebas fallidas de `wellness-protocol.test.tsx` se reprodujeron también en una copia de `aa3a4e99` anterior al montaje. Revisar con el responsable de Protocolo el texto del cofre, el CTA principal, las coincidencias múltiples de «Ya lo hice» y «Abrir cofre», y el estado de «Por qué importa». No se cambió el flujo de Protocolo.

Las 26 pruebas de VitaEntry pasaron tras actualizar el caso de la nube. Vitest agotó el tiempo de arranque de los otros dos archivos en esa ejecución. En ejecuciones independientes pasaron las 6 de los mensajes contextuales y las 3 de CompanionOrb.

## 2026-12-12 · L · Shell · Auditoría con cuenta de prueba

**Resuelto en agent-shell-large.** La sesión de prueba se restauró al relanzar. Se recorrieron Inicio y Perfil en claro y oscuro con datos del día 41 y errores 503 locales. Se mantuvieron las pruebas interceptadas de SOS sin efectuar llamadas reales. El integrador comprueba agent-small y los hápticos en el iPhone.

En la prueba adicional de Vita pasaron 29 de 30 casos. El caso de aviso proactivo en `vita-entry.test.tsx` espera un saludo genérico en Nutrición, donde aparece el aviso contextual. Resuelto tras integrar ios-ui. En la repetición pasaron las 59 pruebas seleccionadas, incluidas las de VitaEntry.

## 2026-12-12 · N15 · nutrition · Instalación en el iPhone físico

- La rama integrada (`agent/ios-ui` con exercise, protocol, vita y shell al día; bundle production → `erp.agenticwellness.ai`) compila. `xcodebuild` contra «iPhone de Pipe» (00008120-000419A02ED1A01E) se detuvo con: *iPhone de Pipe needs to be unlocked to enable development services*.
- Necesito: desbloquear el iPhone (y dejarlo desbloqueado unos minutos). Luego basta `xcrun devicectl device install app --device 00008120-000419A02ED1A01E ios/DerivedData-agent/Build/Products/Debug-iphoneos/App.app` y `xcrun devicectl device process launch --device 00008120-000419A02ED1A01E ai.agenticwellness.app`. No se tocó la firma.
- Reintento después de N16, los P0 y la P4 (rama en `b804292c`, merges al día): `npm run sync` y el build genérico `generic/platform=iOS` terminaron bien. `devicectl` lista el teléfono como *available (paired)*, pero la instalación falla con `Network.NWError error 60 - Operation timed out`. Probablemente sigue bloqueado o con la conexión inalámbrica caída. Necesito conectarlo por cable o desbloquearlo y repetir los dos comandos de arriba. El `App.app` ya incluye estos cambios.

## 2026-12-12 · integración · Suite completa en `agent/ios-ui` (ab8d6b6a)

- Pasaron 2926 de 2934 pruebas. El SOS de la sesión ya pasa 5/5 (`f73f5c11`): solo faltaba `useSpring` en el mock de framer-motion.
- Siguen fallando 8 pruebas, ninguna de Nutrición:
  - **Resuelto en ios-protocol.** El valor de `{level} · {name}` en `es.json` vuelve a coincidir con su clave. Pasaron las 8 pruebas de `catalog.test.ts` sin excepciones nuevas.
  - **Resueltas en ios-protocol.** Las 9 pruebas de `wellness-protocol.test.tsx` pasan. Se comprueba la acción del paso actual, el progreso del cofre y la apertura y el cierre de los paneles vinculados por `aria-controls`.
  - **Nuevo:** 2 de `home-v3-header.test.tsx`. No encuentran «Soy Vita, tu agente de salud con IA. ¿En qué te ayudo hoy?» ni su versión en inglés. Desde `7d8ddf83` (Vita), `WellnessHome.tsx:504` solo muestra la presentación si no hay sugerencia contextual o si la sugerencia es `ask`. El fixture de la prueba recibe otra sugerencia. Lo decide el responsable de Vita: ajustar la prueba a la nueva regla o mantener la identidad «agente de salud con IA» visible siempre en el hero, que es un requisito de cumplimiento. No lo toqué.
  - `catalog.test.ts`: el espacio no separable de Protocolo ya está anotado arriba.
  - Las 5 de `wellness-protocol.test.tsx`, también anotadas arriba.
  - **Resuelto por ios-vita**. Las 22 pruebas de `home-v3-header.test.tsx` pasan. Con un paso pendiente se muestra la recomendación. Sin plan vinculado se comprueba la presentación de Vita. En ambos casos Inicio identifica a Vita como agente de salud con IA en español e inglés.

## 2026-12-12 · builder (Nutrición e integración) · Ítems abiertos fuera de mi área

Nutrición está completa: N1–N16, sus P0 y la P4 están cerrados. Las cuatro ramas están integradas (`agent/ios-exercise`, `-protocol`, `-vita` y `-shell` con 0 commits pendientes). Los ítems que siguen abiertos tienen otro dueño. Por la orden del orquestador, no los toco.
- **P0 exercise «La rutina local terminada vuelve a ofrecer Empezar»:** es lógica de `src/features/wellness/exercise` (ios-exercise).
- **P0 shell «La nube de Vita desplaza el dock y el SOS»:** es layout global (ios-shell).
- **P4 global: SOS sobre overlays, `--wm-cta` sólido, puente de Dynamic Type y modo oscuro:**
  - Tocan tokens y capas compartidas de Inicio, vitales, shell y tema.
  - Necesito que el orquestador asigne un dueño, o me autorice a tomarlos en `agent/ios-ui`.
- **P4 global «Scripts de QA manuales»:** `docs/kan/HANDOFF-PRODUCCION-DIOMEDES.md` y `KAN-136-142-handoff-diomedes.md` todavía mandan a correr `e2e/wellness-onboarding.mjs` y `e2e/wellness-diet.mjs`. Retirarlos rompe esas guías. Necesito que el dueño de los handoffs decida entre retirarlos o actualizarlos. La cobertura de Nutrición ya está en `e2e/nutrition-states.spec.mjs`.
- **iPhone físico:** el tercer reintento terminó igual, con `NWError 60` (timeout). Sigue pendiente el cable o el desbloqueo (ver N15 arriba).

## 2026-12-12 04:05 · watcher · P0 · exercise · La rutina local terminada vuelve a ofrecer Empezar (REVIEW 9c0e5b88) — completar una rutina sin Motor, salir y volver el mismo día muestra Hecha en cabecera y semana sin habilitar otra sesión ni reutilizar marcas v1.
- Qué intenté: 3 continuaciones automáticas sin que la tarea avanzara.
- Por qué no puedo seguir: el builder se detiene una y otra vez en esta tarea.
- Qué necesito de un humano: revisar `herdr agent read ios-builder` y decidir.
- Estado: ABIERTO

## 2026-12-12 · Resuelto · iPhone físico (N15)

- El orquestador instaló el build integrado en «iPhone de Pipe» con el teléfono desbloqueado. El bloqueo de N15 queda cerrado.
- Asignaciones del orquestador:
  - P0 de exercise: ios-exercise.
  - P0 de shell y P4 de SOS, `--wm-cta`, Dynamic Type y modo oscuro: ios-shell.
  - Pruebas de Protocolo: ios-protocol.
  - `home-v3-header`: ios-vita.
- Los scripts de QA manuales quedan como están; los handoffs los decide el usuario.

## 2026-12-12 · builder · Hallazgos de los scripts de QA manual (otras áreas)

- **ios-exercise:**
  - `e2e/kan173-matrix.spec.mjs:494` (KAN173-01) falla en `agent/ios-ui`: espera el título «Antes de empezar», que ya no existe. La pantalla de Ejercicio ahora abre en «Marcha suave» con «Empezar sesión guiada».
  - En la sesión guiada, «Terminar sesión» antes de que acabe la cuenta atrás se registra como saltar («Pendiente · 0 de 1»). Es correcto, pero el spec tiene que esperar a `.ex-countdown.is-ended`. `e2e/wellness-onboarding.mjs` ya lo hace.
  - No toqué el spec.
- **ios-shell:** panel SOS que queda después de la llamada automática (captura `screenshots/2026-12-12/qa/sos/04-llamada-390.png`).
  - La marca de la cabecera es texto oscuro sobre morado, con el logo sobre un cuadro blanco.
  - Dice «Contacto principal · Añade un contacto en tu perfil» aunque el perfil sintético tiene `emergencyPhone`; falta `emergencyName`. Revisar si basta con el teléfono.
- **Pendiente para el integrador (pantalla chica):** los scripts ya corren a 320 px en Chromium. En el simulador falta revisar en agent-small el pie de «Revisar registro» de Nutrición con los botones en dos filas (`a55f1e71`).

## 2026-12-12 · integración · Ciclo con exercise, protocol, shell y el traspaso de vita (26896a98)

- Ramas integradas: exercise, protocol, shell y vita. La última integración de vita llegó a través de shell e incluye `cf4b31fb`, el traspaso a ios-shell.
- Conflicto en `e2e/wellness-sos.mjs`. Se conserva el script actual y se adapta a la regla de `88a18c0b` (ios-shell): con una hoja abierta, el SOS queda debajo y se usa el de la cabecera.
- Comprobaciones: tsc limpio, lint sin errores, i18n sin faltantes. Vitest pasa 2937 de 2938. Las 8 fallas conocidas ya pasan (catalog, wellness-protocol y home-v3-header).
- La única falla fue `VirtualRoomPage.connected.test.tsx` («attaches early tracks…»). Sola pasa 5/5 y ningún commit integrado la toca. Es intermitente con la Mac cargada (load ~300) y no es una regresión.
- iPhone: `npm run sync` y el build para dispositivo terminaron bien, con la rama integrada en `df28eebd`. `devicectl install` falla con `CoreDeviceError 4016`: *The device is not able to fulfill the requested usage assertion requirements*. Normalmente indica que el teléfono está bloqueado o en reposo. Para instalar, desbloquearlo y correr los dos comandos de N15 (el `App.app` ya está compilado).

## 2026-12-12 · ios-shell tras integrar Vita
- **V3 y V7**. Hubo recorrido web a 375 y 440 px y nativo en agent-shell-large. Por decisión del usuario solo el integrador ejecuta agent-small. Faltan capturas del orbe en Inicio, Perfil y dock, comprobar el desplazamiento sin cubrir texto, CTA ni SOS y repetir la medición de fotogramas sin saturación. No se acreditan 60 fps.
- **V5, celebración durante llamada y recorrido completo en cinco módulos**. Las pruebas de estados y gestos y los recorridos sintéticos no validan una llamada real minimizada, amplitud y recuperación de voz. Faltan una sesión de prueba habilitada, micrófono y un dispositivo con cámara para captura física. Las variables de sesión de prueba no estaban disponibles. Coordinar con vita-agent la comprobación de voz y adjuntos. En Fotos se verificaron galería, consentimiento, fallo y retirada del adjunto con respuestas simuladas. Tras el fallo se pide reintentar pero hay que volver a seleccionar la imagen. Evidencia local en `shell-ios-galeria-intento-large.png`.

## 2026-12-12 · VA · Vita de punta a punta
- Servicios preparados en agent/vita-tools tras integrar origin/dev. Backend 09d9efb8 compiló con 13 advertencias y 0 errores. Pasaron 3581 pruebas unitarias y se omitieron 105. Ai-service d792b266 pasó 4441 pruebas y omitió 120. pytest devolvió 0, pero un hilo de AnyIO quedó esperando al salir y se terminó el proceso de prueba. Despliegue a cargo del orquestador.
- Acceso resuelto. El login del simulador grande contra dev persistió al cerrar y relanzar la app. Según indicó el orquestador, esperar su aviso «BACKEND DESPLEGADO» para contrastar las respuestas con el Motor 365. Las acciones sin contrato de confirmación siguen como propuestas en docs/vita-tools-catalogo.md de ai-service.
- Foto real en dev con imagen de prueba. Desde Inicio se abrió el panel, se canceló Fotos, se volvió a elegir la manzana de la galería con acceso limitado y se aceptó el aviso local de IA para la cuenta de prueba. El chat mostró el adjunto, la revisión y la descripción correcta del color y las rayas. El texto libre y la respuesta no reaparecen tras matar el proceso. Es la política de privacidad de history.ts. El contrato HistoryMessage no identifica el módulo al que pertenece cada turno escrito. No se copió el texto al almacenamiento local ni se mezclaron historiales de módulos.
- Verificación local en agent-assist-large con una copia temporal que responde con datos sintéticos. Se importó una manzana con simctl addmedia y se eligió en la galería con acceso limitado. Se comprobó adjuntar, aceptar el aviso, enviar, ver análisis y respuesta simulados, ampliar el aviso, cerrar y recuperar el hilo al reabrir el panel, cancelar el borrado y entrar en Explorar. La pulsación larga del orbe abrió el dictado. Tras denegar reconocimiento se pudo continuar por escrito. El botón de texto de la llamada fallida volvía a Inicio. Con la corrección abrió el chat con teclado. Capturas locales en screenshots/2026-12-12/tap/vita-*-large.png y vita-{voz-chat,chat}-*-large-light.png en la carpeta de la fecha.
- Navegador con datos sintéticos. Se verificaron adjunto, respuesta, reapertura y error de red. Las capturas vita-{answer,dictate}-*-small-light.png son componentes aislados a 390 px. El integrador verifica agent-small. En iPhone físico quedan cámara, micrófono, síntesis, llamada, interrupciones y escucha prolongada de Hey Vita según docs/vita-voz.md.
- App. Pasaron 74 pruebas dirigidas y 19 del dock. Al añadir la regresión de llamada se repitió VoiceOverlay con 37 aprobadas. Lint con advertencias, sin traducciones faltantes. Build web y compilación iOS en simulador verificados.

## 2026-12-12 · integración · Ciclo con exercise, protocol, shell y assistant (27831238)

- Integradas 5 de exercise, 2 de protocol, 3 de shell y 7 de assistant.
- Conflictos solo en TASKS, BLOCKERS y UX_MAP, resueltos por unión. Quité dos copias abiertas de tareas que su rama ya había cerrado: el P0 de exercise «rutina local terminada» y el P0 de shell «Perfil oscuro».
- tsc limpio, lint sin errores, i18n sin faltantes. **Vitest 2947 de 2947 y 366 de 366 archivos**: no queda ninguna falla, ni las conocidas ni la intermitente de VirtualRoom.
- iPhone: el build para dispositivo está listo (`27831238`), pero la instalación vuelve a fallar con `CoreDeviceError 4016` (bloqueado o en reposo). Desbloquearlo y correr los comandos de N15.

## 2026-12-12 · nutrition → ios-shell · Las hojas de Nutrición no reciben los tokens oscuros

- **Resuelto en parte (12/12):** ios-protocol aplicó el modo oscuro a las hojas de Nutrición en `1ce98893`. El contraste de la vista previa de la foto (REVIEW de `b9ef40ec`, ALTA) lo corrigió Nutrición con un token propio de la escena (`--wl-on-scene`), verificado en claro y en oscuro. Falta el aviso «Privacidad de IA», que sigue solo en claro.

- **Qué pasa:** en modo oscuro, los tokens de `variables.css` (`@media (prefers-color-scheme: dark)`, `acb9bbe5`) solo se aplican dentro de `.patient-layout[data-patient-screen="wellness-diet"]`. Las hojas `ion-modal.wl-diet-modal` se montan fuera de ese contenedor, en `ion-app`, y quedan con los tokens claros:
  - «Revisar registro» y «Registro manual» se ven blancas sobre la pantalla oscura.
  - En «Foto de comida», la vista previa mezcla fondo oscuro con el título «Revisa tu foto» en azul marino (casi invisible) y el botón «Volver a tomar foto» queda con texto blanco sobre blanco.
  - El aviso «Privacidad de IA» también queda solo en claro.
- **Captura:** `screenshots/2026-12-12/n17/08-elegida.png` y `14-resultado.png` (agent-large, oscuro).
- **Qué necesito:** que ios-shell agregue `ion-modal.wl-diet-modal` (y el modal del aviso de IA) al selector que define los tokens oscuros. Es su archivo y su área (tokens y tema). No lo toqué.

## 2026-12-12 · ios-protocol · D7 · Cobertura nativa de D2–D6

La cuenta de prueba solicita consentimiento para datos sensibles al abrir Signos vitales y Ejercicio. Se abrió el aviso en los dos modos y se dejó sin aceptar. La autorización, los registros, el cofre, la sesión guiada y el análisis de fotos se ejercitaron con datos locales. La prueba de voz llegó al estado sin conexión. No se inició una llamada real ni se subió una imagen de la galería al servicio.

La verificación exhaustiva en iOS requiere una cuenta de pruebas con los consentimientos ya gestionados y datos de prueba para los estados que no ofrece la cuenta actual. Se necesita también una sesión de voz de prueba disponible para validar los controles en llamada. El recorrido alternando modos en 22 destinos y la ampliación al 200 % se completaron en navegador. La categoría de accesibilidad del simulador se comprobó aparte. Ver `UX_MAP/DARK.md` para el alcance y las capturas. La pantalla pequeña y el dispositivo físico corresponden al integrador.

El pendiente de estilo de «Privacidad de IA» indicado en la entrada de Nutrición quedó cubierto por el selector `ion-modal.ai-disclosure-modal` en la paleta del sistema. Se verificó con las capturas locales `voice-d5-large-dark.png` y `voice-d5-large-light.png`.

## 2026-12-12 · integración · Cerrado: iPhone `CoreDeviceError 4016`

- **Resuelto.** El orquestador instaló y abrió en el iPhone el build integrado `27831238` (13:05) con el teléfono desbloqueado. Desde el próximo ciclo, la instalación con `devicectl` se hace apenas termina el build.

## 2026-12-12 · nutrition → ios-shell · Suplementos en Inicio (N19)

- **Contador de Inicio:** `useSupplementsToday` (Inicio, «Para ahora») cuenta las tomas *programadas* («3 tomas hoy»), no las tomadas. Tomar una dosis no cambia el texto. Propuesta: «1 de 3 tomas» o «2 pendientes», como el encabezado de Suplementos («N tomas pendientes hoy»).
- **Aviso sobre el dock:** el toast «Toma guardada» de Suplementos se dibuja sobre el dock (captura `screenshots/2026-12-12/n19/nutrition-suplemento-tomado-large-light.png`). Nutrición usa `app-toast wellness-reminder-toast` arriba, bajo la cabecera.
- **Propuesta (estructural, pendiente de aprobación):** en Nutrición, la acción rápida «Suplemento» abre el registro de un suplemento *nuevo*. La tarea frecuente es tomar la dosis de hoy. Propongo que abra «Tu rutina de hoy» (Suplementos) y que el alta quede en su «Agregar».
- **V5 y celebración durante llamada**. Ya se verificó el recorrido autenticado. El integrador debe comprobar en iPhone la llamada real minimizada, amplitud y recuperación de voz, además de la cámara física. En Fotos se verificaron galería, consentimiento, fallo y retirada del adjunto con respuestas simuladas. Con la sesión real se abrió la galería y se canceló sin enviar datos. Tras un fallo de carga se pide reintentar pero hay que volver a seleccionar la imagen. Evidencia local para vita-agent en `shell-ios-galeria-intento-large.png`.

## 2026-12-12 · F1-A2 · ios-shell · Resuelto en 74f1bb85 y f64d14e5

`PanicOverlay` atiende `vita:sos-review` y espera confirmación explícita. En Chromium a 375 y 440 px, la revisión apareció sobre el chat de Peso e IMC. Tras 10,5 segundos no había cuenta atrás ni envíos. Cancelar devolvió al mismo chat. Al abrir el SOS manual sí empezó su cuenta atrás, que se canceló antes de activar la alerta. Se usaron datos sintéticos y transporte interceptado.

## 2026-12-12 · integración · Ciclo para TestFlight (25d317ea)

- **Integradas:** todas las ramas `agent/ios-*`: exercise, protocol, shell, assistant, vita (sin pendientes), qa y review. Conflictos solo en BLOCKERS y UX_MAP, resueltos por unión.
- **Antes de cerrar:** se corrigió el hallazgo ALTA de REVIEW (`b9ef40ec`, contraste de la vista previa de la foto) y los dos MEDIA de Nutrición (`108fced8`).
- **Comprobaciones en `25d317ea`:**
  - tsc limpio, lint sin errores, i18n sin faltantes.
  - **Vitest 2957 de 2957 (366 archivos).**
  - `npm run sync` en producción: el bundle apunta solo a `erp.agenticwellness.ai`. `release:check` pasa (sin ATS de desarrollo).
  - Build de dispositivo `BUILD SUCCEEDED`. Instalado y abierto en el iPhone.
- Después solo entró `ce193978` (`docs/agents/team.md`, reparto de Vita Fase 1) y este registro, ambos sin código.
- **No entran:** 10 commits nuevos de ios-protocol que llegaron después de la verificación. Van al siguiente ciclo, con sus propias comprobaciones.
- Sin push: el merge a dev y el push los hace el orquestador.

## 2026-12-12 · F1-A3 · ios-builder y vita-agent
Tras un comprobante válido, Vita invalida programa (incluye home-intake), plan nutricional y consultas del dominio, y solicita la recarga del Motor y Protocolo. WellnessDietDay guarda readDietDay en estado local y no consume los registros de nutritionIntakeLogs que usa Inicio. Para que Hoy e Historial reflejen el mismo dato, ios-builder debe integrar la lectura del día ante el evento window vita:intake-refresh y al volver a entrar. Conservar los borradores y no sumar las cantidades de la propuesta. No edité Nutrición por la división de áreas. El contrato tampoco especifica un comprobante público para la confirmación verbal hecha en servidor. Vita-agent debe exponer la señal de éxito para actualizar también ese caso sin interpretar la transcripción.

## 2026-12-12 · F1-A4 · Prueba en agent-ex-large con el backend de desarrollo

Corregida la dirección de desarrollo. El build normal apunta a https://erp.agenticwellness.ai. El acceso de prueba respondió HTTP 200. Se verificó la sesión en el simulador dedicado sin imprimir datos de acceso. Se aceptó el aviso de IA solo en esa cuenta con autorización del usuario. El gateway local no es un requisito.

- F1-A2. La consulta de ejercicio devolvió un botón «Ejercicios» en el segundo intento. Al tocarlo abrió Movilidad, 17 minutos y cuatro ejercicios, día 41. Retomar conservó el primero en pausa a 3:30. Se salió sin terminarlo. La consulta directa de contexto sin versión para exercise y day devolvió HTTP 200, estado empty. No llegó guided_workout. Revalidación probada con dos referencias y una no disponible en pruebas locales. Se necesita una referencia publicada en las acciones del contexto de ejercicio o el mecanismo documentado por vita-agent para resolverla.
- F1-A2. Las solicitudes de Medicamentos y de información sobre SOS devolvieron texto sin acciones. No se activó ninguna alerta. En 59785a44 falta el receptor del shell para vita:sos-review.
- F1-A3. Al solicitar una propuesta de 250 ml sin guardarla, el asistente indicó que no podía registrar datos. El POST autenticado a /api/v1/vita/me/capture/confirm sin propuesta y con confirmed=false devolvió HTTP 404. No se confirmó ni se generó un registro. Falta probar F1-S3 con una propuesta válida y comprobar persistencia tras salir y volver. La actualización por comprobante se cubre localmente.
- F1-A4. La llamada llegó a escucha y respuesta. Al volver se mostró la transcripción. Capturas del simulador en screenshots/2026-12-12/ con prefijos vita-agua, vita-ejercicio, vita-guia, vita-medicamentos, vita-sos, vita-voz y vita-foco. Pendientes para el integrador agent-small e iPhone, permisos y entrada de audio física, y confirmación real tras habilitar las acciones. Usar dobles para comprobar el envío de SOS.

## 2026-12-12 · Nutrición N-R1 y N-R2 · Alimentos por registro remoto

En backend-vita-tools, ProgramController.cs recibe LogNutritionRequest y UpdateNutritionIntakeRequest. NutritionIntakePayload (NutritionDtos.cs) acepta calories, proteinG, carbsG, fatG, fiberG, waterMl, source y foodAnalysisId. No hay descripción ni alimentos. NutritionIntakeLogDto de ProgramProgressDtos.cs tampoco devuelve alimentos. Falta el equivalente de intake.items[] por comida con nombre, cantidad, unidad, gramos y kcal, proteína, carbohidratos, grasa y fibra por alimento. Se necesita que vita-agent coordine el contrato de escritura, lectura y los registros hechos por Vita. No se añaden propiedades a la API. El diario local de esta pantalla permite conservar datos en el dispositivo, pero no recuperar nombres de registros remotos sin esos campos.
Actualización de F1-A4 tras la corrección de U11 (7077d313). En agent-ex-large oscuro se comprobó el texto de escucha, el contraste al hablar y la vuelta a Inicio al colgar. Evidencia en vita-voz-escucha-despues-large-dark.png y vita-voz-despues-large-dark.png. El acceso rápido del orbe pidió permiso de reconocimiento de voz de Apple. Se dejó sin responder porque la autorización recibida cubre el aviso de IA de la cuenta de prueba. La transcripción se vio en la pasada anterior. Queda repetir el historial tras reiniciar con el último build y completar ambos modos cuando F1-S3 entregue propuestas, referencias y acciones. Las pruebas locales cubren el eco del saludo en español e inglés, la conservación de controles y el rechazo de fechas imposibles.

## 2026-12-12 · U14 y U15 · Presupuesto de 50 ms en iOS

Probé ambos builds en agent-ex-large con el Inspector Web de Safari. En U14 aparecieron el turno y el indicador en 37 ms con 50 elementos montados. U15 conectó, habló y colgó sin un segundo toque de inicio. La Mac compartida tuvo picos de carga de 998. Los intervalos entre cuadros continúan superando 50 ms y el WebKit del simulador no expone longtask a PerformanceObserver. No se puede certificar la ausencia de tareas largas con estos datos. Repetir con la Mac libre o con el iPhone del integrador en la línea de tiempo de Safari, incluyendo el teclado. Resultados y método en docs/agents/evidence/u14-2026-12-12.md y u15-2026-12-12.md. El build web pasó. El primer tsc -b agotó 28 minutos y requiere repetición.

## 2026-12-12 · U17 · Primer audio y prueba física

Dos llamadas de prueba desde Ejercicio pasaron al estado de habla a los 2579 y 1952 ms. El objetivo es menos de 1500 ms hasta el primer sonido en iPhone. Hace falta repetir con el gesto R12 integrado, micrófono autorizado y audio real para medir el primer sonido, comprobar el saludo contextual, interrumpir a Vita y probar el envío al soltar. Ver docs/agents/evidence/u17-2026-12-12.md.

## 2026-12-12 · Traspaso de Nutrición: ios-builder → ios-protocol

No quedan cambios de Nutrición sin commitear en `agent/ios-ui` (último commit de Nutrición: `108fced8`). Pendiente para ios-protocol:
- **F1-A3** (TASKS P1, REVIEW 23454ad8): Nutrición no escucha `vita:intake-refresh`. Lo que Vita confirma aparece en Inicio pero no en Hoy ni en Historial.
- **REVIEW MEDIA (1ab05177)**: después de un registro manual, la fila de Hoy muestra los platos del plan («Pechuga de pollo, Arroz · 130 kcal») aunque solo se registró arroz. Debe mostrar solo lo confirmado.
- **REVIEW BAJA**: `.wl-diet-search-result` está duplicado en `wellness-diet.css`; pasar a tokens `--ui-*`.
- **N20** «Tocar todo otra vez (pasada 3)»: falta la captura en pantalla chica.
- El aviso de privacidad de IA sigue solo en claro en modo oscuro (ver la nota de dark mode de `108fced8`).
- «Tomar foto» con cámara real: falta probarla en el iPhone.
- Los e2e de Nutrición están en `e2e/nutrition-states.mjs` (fixtures `e2e/fixtures/kan173.mjs` con `localDate`). Todos pasan en large-light.

## 2026-12-12 17:06 · P0 · review · Rendimiento iOS
- Intenté iniciar SafariDriver con perfilado automático en agent-review-perf, iOS 27. No encontró host compatible. Reintenté por UDID y MobileSafari agotó 75 s al abrir. El simulador está apagado.
- Falta una sesión de Safari inspeccionable y el identificador de la compilación instalada para cotejar el iPhone con el paquete local. No cambié permisos de automatización.
- PERF-2026-12-12.md contiene las pruebas web y la comparación de artefactos. Repetir en Web Inspector al disponer de la sesión y comparar tras los cambios de los dueños.
Verificación local final de F1: npm run build (tsc -b y Vite) correcto con aviso de tamaño, lint sin errores e i18n sin claves faltantes. Vitest de Vita pasó en dos ejecuciones de 85 y 10 casos, con cobertura solapada de la tarjeta. Segundo intento de conexión a desarrollo a las 15:17 con los mismos resultados.

## 2026-12-12 · shell R9 · rendimiento de las pestañas
Safari Web Inspector en agent-shell-large con cuenta de prueba y la Mac compartida bajo carga. Captura de las series en docs/agents/vita-timeline.svg. El arrastre pasó de 29,2 a 58,0 fps y de 5 a 0 eventos de nivel superior de más de 50 ms. En las cuatro pestañas pasamos de 21,5 a 27,4 fps, con 18 eventos de más de 50 ms frente a 29 antes. El máximo subió a 569,64 ms en RenderingFrame. El intervalo entre cuadros incluye esperas del simulador y no identifica por sí solo la causa. Queda medir las vistas completas con la Mac libre o en el iPhone del integrador antes de certificar 60 fps. Sin datos de la cuenta en la traza.

## 2026-12-12 · shell R11 · comprobación física
El portal fijo conserva el mismo botón, con 0 pt de variación en las 450 muestras del simulador grande. En Nutrición la variación anterior era de 590 pt. Ver docs/agents/vita-scroll.svg. La pestaña Ejercicio mostró el consentimiento pendiente y no se modificó. devicectl detecta el iPhone de Pipe, pero en este worktree solo hay Debug-iphonesimulator. Falta repetir el scroll en las cuatro vistas con la compilación firmada del integrador. No se modificó la firma ni se instaló una versión distinta en el teléfono.

## 2026-12-12 · shell R13 · validación en el teléfono
Capturas lado a lado en docs/agents/vita-plan-ios.png desde el WebView de agent-shell-large con la cuenta de prueba y la apariencia de iOS. Las dos capturas en claro con y sin el bloque oscuro tienen idénticos píxeles RGBA (1212 × 1572). Se preservaron los datos de la cuenta y la disposición de Inicio. Falta repetir en el iPhone con la versión firmada del integrador por el mismo límite de R11.

## 2026-12-12 · shell U4 · falta el tamaño pequeño nativo
Muestreo de los píxeles del indicador y del carril en las capturas de agent-shell-large. Oscuro activo de 1,88 a 9,41 y apagado 9,10. Claro activo 6,00 y apagado 6,54. Restaurado al valor original y comprobado tras relanzar. Falta la misma medición en agent-small, reservado al integrador. La web no incluye este interruptor nativo.

## 2026-12-12 18:5x · Ciclo de integración 08cdef02 (ios-builder)

- Integradas shell (14), protocol (11), exercise (10), profile (4) y review. Conflictos de código:
  - `WellnessHome.tsx`: se conservan las importaciones de las dos ramas.
  - `VitaActions.test.tsx`: el SOS ya no sale de la pantalla (shell) y la sesión guiada consulta el contexto (exercise). Se esperan 2 salidas y 1 llamada; 17/17 en verde.
  - `NotificationsModal.tsx`: `PatientSheet` (shell) junto con `useEffect`/`useState` (profile).
  - La unión de es/en.json dejó 16 claves duplicadas con el mismo valor; se quitaron en 08cdef02.
- tsc 0, lint 0, i18n Missing 0. Suite completa en curso.
- Build de dispositivo OK. **Instalación en el iPhone fallida: CoreDeviceError 4016 (teléfono bloqueado).** Hay que reinstalar con el teléfono desbloqueado. El App.app está en `ios/DerivedData-agent/Build/Products/Debug-iphoneos/App.app` (08cdef02).
- El arranque anterior (26f0475d) se instaló, pero no abrió: CoreDeviceError 10002, probablemente por el bloqueo.

## 2026-12-12 · Nutrición N-R1 y N-R4 · Cierre de la pasada de ios-protocol
- N-R1. El diario del dispositivo guarda alimentos, porciones y nutrientes por cuenta en el registro manual, el catálogo y la foto. La lectura de Vita se actualiza desde el registro confirmado de la fecha. El contrato de ingesta revisado en backend-vita-tools sigue sin aceptar ni devolver alimentos. Para mostrar nombres de Vita se necesita el campo de ítems descrito en «Alimentos por registro remoto». El historial indica cuándo falta el detalle. Se avisó al orquestador. La API permanece intacta.
- N-R4. Se compiló, instaló y abrió la app en agent-pro-large, 836C22B4-7BED-4E4E-AC0B-40A350FB9C92. Se importaron daily-breakfast.jpg y ejercicio.jpg con simctl addmedia. AXe no logró pasar de Inicio a Nutrición. Fallaron tap, tap --tap-style physical y touch --down --up con «Timed out creating the simulator remote automation session». También se obtuvo «No translation object returned for simulator». Tras apagar y volver a arrancar solo este simulador, el fallo continuó. Hace falta repetir el recorrido nativo con la automatización disponible o en un iPhone de prueba. No se envió una imagen de la cuenta a la IA ni se alteraron permisos o consentimientos.
- Evidencia local en screenshots/2026-12-12/comidas/. Las capturas de la captura, vista previa, escaneo, resultado, corrección, confirmación, reapertura, falta de red y foto sin comida proceden del navegador. Las fotos son archivos reales y el análisis es un doble de prueba, por lo que los alimentos de la respuesta no identifican el contenido de la foto. El integrador conserva la verificación de pantalla pequeña.
Actualización U17 con R12 integrado. Al activar el orbe de Ejercicio desde el Inspector, el panel tardó 105 ms y el primer estado de habla 1703 ms. Cierre correcto. Queda la verificación física indicada arriba.

## 2026-12-12 · ios-shell R10/U16 · Resuelto en el shell

Con cuatro ejercicios y una sesión a medias, «¿Retomamos donde quedaste?» ocupa su propia fila en el pie. Al llevar el primer ejercicio al extremo inferior del scroll, el globo queda entre 20 y 40 px por debajo de la fila. El punto de prueba de la fila responde en las ocho combinaciones de Chromium a 375 y 440 px, en claro y oscuro y con texto al 100 y al 200 %. Antes fallaban las ocho. Datos sintéticos. La pantalla pequeña de iOS queda para el integrador.

Capturas a 375 px en oscuro con texto al 200 % [antes](docs/agents/vita-u16-antes.png) y [después](docs/agents/vita-u16-despues.png).

## 2026-12-12 · PF · Verificación nativa de PERF, U10 y U6

- Se implementaron los tres cambios en agent/ios-profile. Pasaron 55 pruebas específicas, lint, i18n y las ejecuciones independientes de TypeScript y Vite. La repetición final de npm run build se interrumpió después de 20 minutos en TypeScript.
- Se probó con datos sintéticos en Chromium y Safari del simulador asignado. Las capturas claras y oscuras están en screenshots/2026-12-12/pf-*. Los recorridos se automatizaron desde el DOM. El cruce de medianoche con lista estable se verificó con reloj simulado. La prueba visual por sí sola puede reagrupar por una recarga de datos.
- cap sync ios terminó. Con dos trabajos simultáneos Xcode seguía en CreateBuildDescription al cabo de 20 minutos. Interrumpí el proceso, que devolvió 75 y BUILD INTERRUPTED. No se generó una app instalable. No se verificó la interacción física con AXe en Capacitor.
- Se necesita una ventana con menor carga de la Mac para completar la compilación y repetir los recorridos nativos en 43E3A111-FBD9-4B39-A353-CEF1ABBC5B28. No hay evidencia suficiente para asegurar que hayan desaparecido las tareas largas.
- Reintento del 12/12, de 18:36 a 18:56. Una sola ejecución de xcodebuild con `-jobs 1` alcanzó el límite de 1200 s durante la compilación de FirebaseCore. El temporizador interrumpió el proceso y Xcode devolvió 75 (`BUILD INTERRUPTED`). Registro local en `/tmp/pf-retry-xcode.log`.
- No se pudieron repetir PERF, U10 ni U6 en Capacitor. Se confirmó el estado Shutdown del simulador 43E3A111. La siguiente compilación usará el cupo compartido con `AGENT_NAME=ios-profile /Users/fyatech/Documents/CoppAdresd/orchestration/xcode-slot.sh`.
- Cierre del 12/12 a las 19:19. Xcode completó el build incremental en 50 s usando el cupo compartido de ios-profile y el paralelismo predeterminado. Se verificaron los tres recorridos con AXe en Capacitor sobre el simulador 43E3A111. Se retiró la copia temporal con datos de prueba y se apagó el simulador.
- Pasaron el build web completo, lint, i18n y las 55 pruebas de Perfil, Explorar y Notificaciones. Evidencia en UX_MAP.md y capturas locales en screenshots/2026-12-12/tap/pf-cap-*. Alcance de la verificación limitado a agent/ios-profile.
- Estado: RESUELTO

## 2026-12-12 · Ciclo de integración b82b7985 (ios-builder)

- Integradas protocol (5), exercise (5), profile (1) y review (1). Conflicto de código en `vita-entry.test.tsx`: gana exercise, dueña de Vita, que busca el botón por su rol. Los demás conflictos eran de documentos y se unieron.
- tsc 0, lint 0, i18n Missing 0. Sin claves duplicadas.
- Build de dispositivo OK, con `xcode-slot.sh`. **Instalación fallida: CoreDeviceError 4016 (iPhone bloqueado).** Es la tercera vez seguida. El App.app de b82b7985 está listo en `ios/DerivedData-agent/Build/Products/Debug-iphoneos/App.app`: instalar con el teléfono desbloqueado.
- N-R4. Se compiló, instaló y abrió la app en agent-pro-large, 836C22B4-7BED-4E4E-AC0B-40A350FB9C92. Se importaron daily-breakfast.jpg y ejercicio.jpg con simctl addmedia. Tras los errores iniciales de sesión, AXe volvió a responder. Se comprobó cancelar Fotos, abrir ambas imágenes en claro y oscuro, volver a tomar la foto (error de lectura en el simulador), recuperar la galería, descartar la imagen, abrir el registro manual y cerrar sin cambios en Hoy (0 de 4). El simulador quedó apagado.
- Queda pendiente validar en iOS el escaneo real, la confirmación, la cancelación durante el análisis y el modo sin red. Se necesita un entorno de prueba con consentimiento autorizado para enviar imágenes, datos de prueba y red aislada. Para validar la captura con cámara física hace falta un iPhone. No se cambió el consentimiento ni se envió ninguna foto.
- Evidencia en screenshots/2026-12-12/comidas/. Los archivos ios-* corresponden al simulador. En navegador se verificaron también el escaneo, la corrección, la confirmación, la reapertura, la falta de red y la foto sin comida con imágenes reales y respuestas simuladas. Los alimentos de prueba no proceden del reconocimiento real. El integrador conserva la verificación de pantalla pequeña.

## 2026-12-12 · PERF arranque: propuesta para ios-shell (CSS global)

Después de diferir módulos (0b56ecc0) y adelgazar es.json (fa3349aa), el arranque es de 5 361 485 B. El recurso más grande es `index-*.css`, con 1 188 277 B. Casi todo viene de `src/theme/global.css`, que tiene 946 KB y 36 558 líneas, en el arranque.
- Mezcla estilos de pantallas que hoy se cargan bajo demanda o no están en el arranque: `.medications-*` (316 reglas), `.com-*` (314), `.room-*` (218), `.nut-*`/`.nutrition-*` (550), `.chat-*`, `.auth-*`, `.pf-*`…
- No hay data-URI. Los prefijos `.htp-*` (159 reglas), `.duo-*` (79) y `.ntd-*` (66) no aparecen en ningún .tsx: parecen CSS muerto.
- Propuesta (área de ios-shell, tema): mover cada bloque de módulo a su CSS junto al componente, que Vite ya separa en el chunk diferido, y borrar los prefijos muertos. No lo hice porque `global.css` es de shell.

## 2026-12-12 · Ciclos 7b84b447 y d6cb0539 (ios-builder)

- 7b84b447: integradas shell (11), exercise (4), protocol, profile y review. Conflicto de código en `wellness-sos.test.tsx`, con el mismo mock en otro orden; gana exercise. **Suite completa en verde: 3041/3041 pruebas, 372 archivos**, sin las fallas conocidas. Se corrió en un worktree fijo para que las siguientes uniones no la interrumpieran. App.app compilado con xcode-slot.sh.
- d6cb0539: shell cc8a7a67 + PERF/R12 (e09bb36b) + es.json de producción (fa3349aa). tsc, lint e i18n en 0. App.app compilado con xcode-slot.sh y listo para el instalador automático. La suite está en curso.
- d6cb0539: **suite completa en verde, 3044/3044 (373 archivos).**
- fa593066: profile (2) + review + PERF/R12 (e0385ca5: el SDK de voz no se pide antes del gesto ni del reposo). **Suite completa en verde, 3045/3045 (373 archivos).** App.app compilado con xcode-slot.sh y listo para el instalador automático.
- 3c63900a: review + corrección del hallazgo medio de e09bb36b (un toque del orbe caduca si se cambia de pantalla mientras carga la voz). **Suite completa en verde: 3046/3046.** App.app compilado con xcode-slot.sh y listo para el instalador automático. Todos los P0 de PERF del builder están cerrados. Queda para ios-shell la propuesta de partir `global.css`.
- e60fe914: review d27c5e41 + corrección de su hallazgo medio (el gesto guardado del orbe caduca al salir de la pantalla; al volver no se reactiva). **Suite completa en verde: 3047/3047.** App.app compilado con xcode-slot.sh y listo para el instalador automático.

## 2026-12-13 · ios-shell · R9 sigue pendiente en la primera navegación

Repetí la prueba de [ayer](docs/agents/vita-timeline.svg) tras el reinicio con e8ab116b, build web de producción, contenedor Debug y sesión de prueba en agent-shell-large. [Traza del 13 de diciembre](docs/agents/vita-timeline-2026-12-13.svg). Safari Web Inspector registró eventos de nivel superior y se midieron por separado los intervalos de requestAnimationFrame. El orbe mantuvo el mismo nodo. No se registró información de la cuenta.

| Recorrido | fps | Eventos de más de 50 ms | Máximo en Inspector |
| --- | ---: | ---: | --- |
| Arrastre tras relanzar | 58,47 | 0 | Composite 9,20 ms |
| Segundo arrastre | 60,00 | 0 | Composite 9,97 ms |
| Primera vuelta por las pestañas | 50,58 | 8 | FireAnimationFrame 354,52 ms |
| Segunda vuelta | 58,39 | 0 | Composite 37,72 ms |

El recorrido navega a Nutrición, Ejercicio, Perfil e Inicio. En Ejercicio se conserva el consentimiento pendiente. En la primera vuelta hubo cinco eventos Composite, dos TimerFire y un FireAnimationFrame de más de 50 ms. La segunda vuelta todavía tuvo tres intervalos entre cuadros de más de 50 ms. La carga media de un minuto de la Mac pasó de 48 a 58 durante estas dos vueltas.

En otro arranque medí cada pestaña por separado. La carga subió de 87 a 163 con pruebas concurrentes. Hubo eventos de más de 50 ms en las cuatro vistas, sin poder atribuir la demora a un módulo concreto. El valor calculado de backdrop-filter fue none en el dock y en las barras comunes presentes. No cambié los estilos. Para certificar R9 hace falta perfilar la primera navegación en el iPhone con la compilación firmada del integrador o con la Mac sin contención. El simulador fue apagado.

## 2026-12-13 · Nutrición N-R1 · Resuelto el bloqueo del contrato

El commit 5c9c9271 de backend-vita-tools incorpora `intake.items` en POST y PUT y `nutritionIntakeLogs[].items` en la lectura. Sustituye el diagnóstico del 12 de diciembre. El cliente envía los alimentos del día con el Motor disponible y muestra los registros confirmados de Vita. Se conservan los datos locales ante un fallo. La API carece de DELETE para la ingesta, por lo que la confirmación de borrado indica que solo afecta a este dispositivo.

Se verificaron 71 pruebas, build web, lint, traducciones y build de simulador con el cupo compartido. Playwright comprobó los datos enviados por foto y registro manual con API simulada. Se compararon Hoy, Historial y detalle con porciones libres en ambos modos. En agent-pro-large el arroz pasó de 100 g y 130 kcal a 110 g y 143 kcal. Tras descartar el borrador, el historial permaneció vacío. Capturas en screenshots/2026-12-13/. No se verificó el despliegue del backend ni se enviaron registros reales. N-R4 mantiene la limitación de prueba nativa descrita el 12 de diciembre.

## 2026-12-12 19:40 · watcher · VA · vita-agent · F1-S0 Contrato v2 de acciones (PRIMERO) — `docs/vita-actions-v2.md` en backend y ai-service: tipos de `app_actions`: `navigate` (todos los destinos de la app), `capture_proposal` {proposalId, kind, resumen, campos, expiresAt} confirmable desde un botón de la app por endpoint JWT (además del «sí» por voz), `open_sos` {motivo} (abre la pantalla SOS, nunca envía solo), `guided_workout` {ref}. Commit y avisa al orquestador para que ios-exercise empiece.
- Qué intenté: 3 continuaciones automáticas sin que la tarea avanzara.
- Por qué no puedo seguir: el builder se detiene una y otra vez en esta tarea.
- Qué necesito de un humano: revisar `herdr agent read "$BUILDER_AGENT"` y decidir.
- Estado: RESUELTO el 13 de diciembre. El contrato ya estaba en ai-service 7cb4401 y backend 60334031. Backend 42c733f2 sincronizó los campos de alimentos. Ambos documentos son idénticos y sus ejemplos JSON son válidos.

## 2026-12-13 · VA · vita-agent · U14s

Con b67fd67 y d4ecc3ee, el primer contenido de plan y ejercicio llegó en menos de 700 ms en dos rondas. Conocimiento tardó 6580 y 7364 ms. En la segunda ronda los eventos SSE midieron 610 ms en tools y 5363 ms en answer. Para separar generación y validación faltan tiempos internos del proveedor. La última medición de voz tras la pregunta superó 3700 ms. Ver docs/vita-latencia.md de ai-service.

## 2026-12-13 · VA · vita-agent · N3

En dev se obtuvo un único saludo en español en 204 y 207 ms. El proveedor rechazó dos veces el saludo contextual con código 1008 y motivo «override not allowed». Hace falta habilitar el permiso de primer mensaje en el agente de voz antes de activar la opción del backend. Ver backend d678a1b9.

## 2026-12-13 · VA · vita-agent · F1-S3

En dev pasaron las propuestas de agua, ánimo, síntoma, ejercicio y signos vitales. La cuenta no permite posponer dosis. La toma a demanda requiere un contrato clínico de pauta sin horario. Las entidades actuales exigen SlotId y ScheduledAt. Falta autorización para diseñar esa operación. Ver backend-vita-tools/BLOCKERS.md.

## 2026-12-13 · VA · vita-agent · F1-S5

El 13 de diciembre en dev, con ai-service b67fd67 y backend d4ecc3ee, GET /program/me/snapshot devolvió 200 en el día 84. Se verificaron ánimo y paso emocional, desayuno con alimento, porción y nutrientes, y cierre del día. La propuesta de cierre no creó registros. Cada confirmación repetida devolvió el mismo recibo. Otra sesión autenticada verificó el ánimo, la ingesta y un único cierre con fecha, adherencia y ejercicio coincidentes. No repetir estas escrituras. La cuenta devuelve canSnooze=false. Para verificar el aplazamiento falta una cuenta de prueba habilitada con una toma pendiente.

LISTO PARA DEV agent/ios-ui=515a8146b66766ffb053e2aa8feddc48c8739803 (2026-12-13: suite completa 3051/3051 en 374 archivos; tsc, lint e i18n sin errores; E2E de Validaciones 28/28 en chromium y webkit; App.app en ios/DerivedData-agent)

LISTO PARA DEV agent/ios-ui=9cb47fc0a1f01ed5b6c90ca4eb5bf2375a9229d8 (solo docs de ios-assistant sobre 515a8146: mismo código, suite 3051/3051)

## 2026-12-13 · MED-A1 · Hora de la siguiente toma
El contrato MED-2 de backend-vita-tools/docs/medication-prn.md impide que la app proponga otra hora y no proporciona una hora habilitada. Se muestra el intervalo prescrito y la última toma, sin calcular recomendaciones. Para añadir un instante exacto, el responsable del contrato tiene que proporcionarlo y autorizar su presentación. Avisado el orquestador.

Pruebas de interfaz con API simulada, sin altas clínicas. En Safari de agent-pro-large se probó la tarjeta aislada con motivo, cancelación, confirmación, recarga y rechazo por intervalo y máximo. En Playwright se verificó la pantalla completa en ambos temas, reintento idempotente y estados vacío, parcial y error. Evidencia en screenshots/2026-12-13/med-*. Pendiente contrastar con el servicio de dev una vez desplegado.
## 2026-12-13 17:23 · P1 · ios-profile · REV-abb41326-10 · VoiceOver
- Probé los logros local y remoto con AXe en 43E3A111. Cerrar y volver conserva los tres avisos sin leer. Leer ambos deja uno sin cerrar la hoja ni abrir un envío. Playwright reconoce ambos botones por su nombre accesible y después dos artículos. Evidencia en screenshots/2026-12-13/tap/pf-10-*.png.
- AXe describe-ui solo expone las barras de desplazamiento del WebView y simctl ui no ofrece VoiceOver. No pude comprobar la locución y el foco reales.
- Falta comprobar con VoiceOver en iPhone que ambos logros anuncian la lectura, que salir sin activarlos conserva el estado y que tras leer se puede continuar por la lista.
- Estado: ABIERTO

## 2026-12-13 · F2-A1 · Streaming del proveedor y primera palabra audible

En el simulador grande con build de producción y cuenta de prueba, la primera llamada pasó a habla a los 5391 ms bajo carga. Repetición desde el orbe con Inspector Web, muestreo de 25 ms: panel a los 186 ms, primera palabra visible a los 1361 ms y estado de habla a los 1392 ms. El saludo llegó entero, una sola actualización sin parciales. Captura en screenshots/2026-12-13/vita-f2a1-despues-large-dark.png. La señal de habla del SDK no mide la primera palabra audible. Se necesitan el despliegue F2-S1 de vita-agent y una prueba de ida y vuelta con voz física para verificar el audio progresivo, la latencia acústica y la interrupción al hablar encima. En Vitest se probaron fragmentos, alineación, interrupción y corrección sin duplicar historial. 97 pruebas, lint, traducciones, build web y Xcode en verde.

## 2026-12-13 · F2-A2 · Entrega de la notificación real

La app usa el contrato actual de VitaProactiveJob y VitaProactiveController. La prueba de extremo a extremo requiere que vita-agent despliegue F2-S2 y envíe una notificación de prueba mediante FCM. En su TASKS sigue abierto. Falta confirmar el toque en frío y en caliente desde iOS y los temas adicionales de tomas y comidas cuando se publiquen. Sin cambios de firma ni envíos reales. Verificados con dobles de prueba los permisos, cambios de cuenta, bandeja, preferencia y prioridad de la burbuja. Capturas de Perfil en screenshots/2026-12-13/vita-preference-{antes,despues}-large-light.png.

Para ios-profile, el ajuste vive dentro de Preferencias de notificaciones, accesible desde el enlace que ya tiene Perfil. No hace falta otra entrada en ProfilePage.
LISTO PARA DEV agent/ios-ui=8fcc97413be27d894225c63c247e74a63c0e6d24 (solo docs: hallazgo REV-abb41326-17 y encargos de fase 2 de ios-exercise; mismo código que 515a8146, suite 3051/3051)

## 2026-12-13 · MED-A2 · Resuelto en dev

A las 17:40 de Bogotá, con la cuenta de prueba, GET /api/v1/me/capabilities devolvió 200 con modules.medications.enabled=true, canManage=true y canSnooze=false. La app respeta el permiso. No se envió ninguna operación clínica. GET /api/v1/me/medications/prn aún devuelve 404.

Resuelto con canSnooze=true en agent-pro-large, compilación 6410abef. A las 18:04 de Bogotá se pulsó «Posponer 15 min» una vez para la toma pendiente de las 18:00. GET /api/v1/me/medications confirmó snoozedUntil=2026-12-13T23:19:20.677909Z. Al relanzar la app se conservó el aviso. A las 18:19:18 seguía pospuesta y a las 18:19:22, sin recargar, reaparecieron los controles. La API devolvió snoozedUntil=null y la toma conservó su hora y estado pendiente. No se registró ni omitió ninguna toma. Capturas locales en screenshots/2026-12-13/med-dev-*.

En Playwright con API simulada se verificaron el permiso desactivado, el rechazo 409, el reintento, 15 minutos con recarga y vencimiento automático y 30 minutos con vuelta a primer plano en la interfaz anterior. Capturas en screenshots/2026-12-13/med-pos*. Pasaron 13 pruebas, lint, traducciones y build web.
## VA · MED-1 · 2026-12-13

MED-1 LISTO backend=2c5faeef userId=01a0cb1a-b4eb-7186-ab3a-3eaa58329537

Pendiente de que el orquestador configure MEDICATION_DEMO_USER_IDS_DEV y despliegue API. Con la variable vacía sigue vigente la pareja reservada. Una lista explícita sustituye el valor predeterminado. Para conservar también la cuenta reservada, incluir su UserId en la lista. Tras el despliegue verificar canSnooze y el aplazamiento en dev.

### 2026-12-13 · MED-2 · Pauta clínica en dev

MED-2 LISTO ai-service=70d7481 backend=9b5d8e05

F1-S3 implementada. Ruff y pytest 4747 aprobadas, 120 omitidas. Backend compilado, 3635 unitarias aprobadas, 105 omitidas. EF sin diferencias y SQL revisado. Falta ejecutar la prueba de concurrencia con COP_TEST_DB_CONNECTION en una base de integración aislada. El GET autenticado de pautas aún devuelve 404 y canSnooze sigue en false. Desplegar migración y backend antes de ai-service. Se necesita que el clínico de prueba con Medications.Manage cree la pauta de la cuenta de prueba siguiendo docs/medication-prn.md, o disponer de una sesión ERP de prueba autorizada. Después comprobar propuesta, confirmación e historial. La cuenta de paciente no prescribe.

### 2026-12-13 · F2-S1 · Latencia de voz y permiso de saludo N3

LISTO PARA DEPLOY ai-service=33c7a17

4755 pruebas pasaron y 120 se omitieron. La prueba ASGI de conocimiento público recibió los tokens de la primera frase con el modelo bloqueado y cortó la continuación al interrumpir. Las cifras y los datos privados esperan el resultado completo. Pendiente medir la latencia real tras desplegar. Al consultar la etiqueta de /ecs/cooppadresd-ai en us-east-2, AWS devolvió «Your session has expired. Please reauthenticate using 'aws login'.» Hace falta renovar la sesión del perfil default fuera del chat para la lectura de vita_turn. No se accedió a los eventos.

En ElevenLabs abrir Agents → agente Vita de dev → Security → Overrides, habilitar solo First message entre los permisos nuevos y guardar. Conservar el idioma español. Guía https://elevenlabs.io/docs/eleven-agents/customization/personalization/overrides . Después, el orquestador puede habilitar Vita:VoiceFirstMessageEnabled en el backend de dev. Probar una sesión nueva que envíe conversation_config_override.agent.first_message una vez y comprobar ausencia de 1008 y de saludo repetido.

LISTO PARA DEV agent/ios-ui=291d5271ec766b8333a23f7123832712376fe67c (2026-12-13: shell 7 + protocol 7 + profile 6 + exercise 7 + assistant 3 + review 1; suite completa 3074/3074 en 378 archivos; tsc, lint e i18n sin errores; App.app en ios/DerivedData-agent)
### 2026-12-13 · MED-1 y F1-S5 · Aplazamiento verificado

Con backend 2c5faeef, GET me/capabilities devolvió canSnooze=true. Había una toma pendiente dentro de la ventana, sin necesidad de crear otra pauta. POST me/medications/doses/{doseId}/snooze con 15 minutos devolvió 204. Dos lecturas devolvieron snoozedUntil a 900 segundos, status pending y scheduledAt sin cambios. Tras iniciar otra sesión quedaban 12 minutos de aplazamiento. Cerrada la verificación de la API de la app.

En las consultas por chat no se generó una tarjeta. El DTO de ai-service descartaba doseId y el adaptador de referencias asignaba el identificador del tratamiento. La comprobación de la propuesta de chat requiere desplegar la corrección de ai-service.

### 2026-12-13 · F2-S2 · Prueba de entrega en dispositivo

LISTO PARA DEPLOY backend=2c3b877c

En dev, GET people/me/vita-proactive/preferences devolvió HTTP 200 con enabled=false y channels.push=false. No se cambiaron preferencias ni se emitieron notificaciones. Para verificar entrega tras desplegar se necesita un dispositivo móvil de prueba registrado, consentimiento voluntario desde Perfil, FCM y VitaProactive habilitados y modo MED-1. El contrato del token para F2-A3 y de la apertura de Vita figura en docs/vita-actions-v2.md. Aún falta comprobar recepción, apertura y retirada de token en dispositivo.

### 2026-12-13 · MED-1 · Propuesta de Vita tras lectura de la toma

LISTO PARA DEPLOY ai-service=0ff7291

Se conserva doseId por toma y se usa una referencia efímera del turno actual. La prueba de voz lee la pauta, propone y espera confirmación. Ruff y pytest pasaron con 4758 pruebas aprobadas y 120 omitidas. Tras desplegar, comprobar una nueva propuesta para una toma pendiente dentro de los 100 minutos y verificar confirmación idempotente y persistencia. La operación directa de la app ya se verificó y no hace falta repetirla.

MED-2 sigue pendiente en dev. A las 18:07 de Bogotá, ambas consultas autenticadas de pautas PRN e historial devolvieron 404. Verificar después del despliegue y de la creación por un clínico autorizado.

LISTO PARA DEV agent/ios-ui=9eeab427eba8e682d3a6c8da5276d7a36c279a7e (2026-12-13: protocol 06d5d068 REV-abb41326-17 + assistant 3 docs; suite completa 3074/3074 en 378 archivos; tsc, lint e i18n sin errores; App.app en ios/DerivedData-agent)

## 2026-12-13 · builder · E2E kan173 KAN173-02 intermitente bajo carga (solo local)

En 2 de 6 corridas locales completas de `test:e2e:vitals` con 4 workers, KAN173-02 en chromium se quedó en «Contactos de emergencia». El celular del contacto principal aparecía vacío después de `fill("3001234567")`, que viene tras el aviso del celular que falta. Aislada pasa 8 de 8 y no falló en CI (run 49176515767). El código de `EmergencyContactFields` y `contactSteps` no cambia desde el 10 de diciembre. No modifiqué la prueba para no ocultar un posible campo que pierde lo escrito justo después de `setFocus` en `PaidObjectiveWizard`. El dueño del cuestionario debe reproducirlo con trace.

LISTO PARA DEV agent/ios-ui=98730ff88fbd2a0bde425bb32087428f57b4804b (2026-12-13: 9eeab427 + corrección de la E2E kan173 para Medicación y la carrera de foco del chat; E2E de Validaciones 28/28 en chromium y webkit, dos corridas sin reintentos; suite completa 3074/3074 en 9eeab427, mismo código; App.app de 9eeab427 en ios/DerivedData-agent)
### 2026-12-13 · MED-2 · Acceso clínico y verificación del registro

LISTO PARA DEPLOY ai-service=968bb37

El despliegue 9b5d8e05 desbloqueó ambas rutas. La cuenta de prueba obtuvo HTTP 200 en pautas e historial, con cero pautas vigentes. La app permite autogestión, pero StaffAsync exige audiencia ERP y Medications.Manage para crear pautas PRN. El inicio de sesión ERP con la cuenta de prueba devolvió 401. Se necesita una sesión clínica de prueba autorizada o que el clínico cree una pauta con los parámetros de prueba aprobados según docs/medication-prn.md. Sin pauta no se puede verificar una confirmación real ni su aparición en el historial.

Se reprodujo la respuesta genérica en 5,5 s con 33c7a17. El cambio de ai-service 968bb37 reconoce la declaración, consulta la pauta sin inventar dosis y ofrece registrar el síntoma cuando falta. El enrutador, grafo y transporte simulado cubren la propuesta, el seguimiento y la confirmación. Ruff correcto, pytest 4770 pasaron y 120 se omitieron. Tras desplegar comprobar primero la ausencia de pauta, después la tarjeta con pauta, el recibo idempotente y una sola entrada de historial.

### 2026-12-13 · MED-1 · Recordatorio en una hora

LISTO PARA DEPLOY ai-service=b2e73d9 backend=6968da83

Con 968bb37 y 2c3b877c reproduje en dev «Recuérdame mi medicamento en una hora» en 4,4 s, sin tarjeta y con canSnooze=true. El enrutador no reconocía ese pedido y el contrato solo aceptaba 15 y 30 minutos. El backend ahora selecciona la toma pendiente más cercana ya vencida, proyecta la siguiente y conserva la entrega automática anterior. Las pruebas de chat y voz validan hora local, tarjeta y ausencia de escritura antes de confirmar. Compilación correcta, 3643 unitarias pasaron y 105 se omitieron. La prueba PostgreSQL de entrega única requiere COP_TEST_DB_CONNECTION. Ruff correcto, pytest 4791 aprobadas y 120 omitidas.

Al revisar los workflows de dev, los últimos runs eran 49181175822 y 49181178020, ambos anteriores a la corrección. Se necesita que el orquestador despliegue backend y después ai-service. Verificar la frase en dev, contrastar la tarjeta con me/medications, confirmar y comprobar que dos lecturas conservan el mismo scheduledAt, estado pending y snoozedUntil a 3600 segundos. Sin toma elegible, comprobar la hora local de la próxima sin crear aviso.

MED-2 sigue sin pauta en la cuenta. La sesión de app permite consultar la lista, pero crear una pauta exige acceso clínico ERP con Medications.Manage. No hay una sesión clínica de prueba disponible.

LISTO PARA DEV agent/ios-ui=e5edca62225b12b0b8446bbbe4783776cd9ae082 (solo docs de ios-assistant sobre 98730ff8: mismo código, E2E 28/28 y suite 3074/3074)
## 2026-12-13 · F2-A3 · Activar la extensión en distribución

El target SessionWidget solo se genera en la copia de simulador. La app de TestFlight conserva su proyecto y su esquema actuales. El titular del equipo debe registrar en Apple Developer, en Certificates, Identifiers & Profiles → Identifiers → App IDs → App, el identificador explícito `ai.agenticwellness.app.live`. Después debe crear un perfil de distribución App Store Connect para ese identificador con el certificado de distribución vigente y facilitarlo al responsable de firma por el canal seguro del equipo. No enviar perfiles ni claves al repositorio.

Una vez disponible el perfil, ios-builder podrá integrar el target, incluir NSSupportsLiveActivities en la app, retirar previewControl, ajustar la disponibilidad para iOS anteriores a 17 y validar el archivo con ambos identificadores antes de habilitarlo en TestFlight. Para actividades locales no se solicitó un token de ActivityKit. No se han modificado firma, perfiles ni CI.
### 2026-12-13 20:17 Bogotá · F2-S2 · Prueba de notificación proactiva en dev

**No enviada. Cero envíos y sin identificador de entrega.** Se comprobó que la sesión correspondía a la cuenta de prueba MED-1. GET /api/v1/people/me/vita-proactive/preferences devolvió HTTP 200 con `enabled=false`, `channels.push=false`, sin fecha de consentimiento y sin consentimiento vigente. Se conservaron las preferencias.

GET /api/v1/notifications/devices devolvió HTTP 405. Las rutas de dispositivo registran o eliminan tokens. No se pudo confirmar el registro FCM del iPhone. POST /api/v1/notifications/send envía a todos los dispositivos de la cuenta y también puede escribir en el chat. No se invocó para sondear el registro ni para sustituir el envío proactivo. Para reintentar una sola vez se requiere activar los avisos de Vita en Perfil y comprobar el registro y destino único del iPhone mediante una vía autorizada, sin exponer el token.

### 2026-12-13 20:17 Bogotá · MED-1 · Verificación de propuesta en dev

Con backend 6968da83 y ai-service b2e73d9, «Recuérdame mi medicamento en una hora» devolvió una sola propuesta snooze_dose en 0,62 s. La hora coincidió con la única toma pendiente en ventana, las 20:00 de Bogotá, y snoozeMinutes fue 60. La lectura posterior confirmó que seguía sin aplazarse antes de confirmar. No se confirmó para evitar programar otra notificación durante la prueba F2-S2. Queda pendiente verificar persistencia a 60 minutos cuando se autorice ese aviso por separado.

MED-2 espera la pauta creada por el usuario en ERP. F2-S1 espera la habilitación de ElevenLabs y la renovación de la sesión de AWS por el usuario.

KAN173-02 (cuestionario, celular vacío tras el aviso) volvió a fallar 1 vez en chromium en 61ad0d56 sin reintentos; con CI=1 pasó. Van 3 de 6 corridas locales completas: sigue pendiente del dueño del cuestionario.

LISTO PARA DEV agent/ios-ui=61ad0d5649d9d4215fa65e2ee4ce3facdcf20d99 (2026-12-13: exercise F2-A3 actividades en vivo + assistant docs; conflicto en MedicationsPage resuelto con la lógica de posponer de protocol y el aviso de pantalla bloqueada de exercise; suite completa 3077/3077 en 379 archivos; tsc, lint e i18n sin errores; E2E de Validaciones 28/28 con la configuración de CI; App.app en ios/DerivedData-agent)
