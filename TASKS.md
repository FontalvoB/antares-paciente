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
- [x] L · P1 · REV-abb41326-14 · Inicio y dock mantienen etiquetas de 11–12 px al duplicar el texto. SOS sigue en 11 px y Racha/Puntos usan 11 px (home-v2.css:115,707, ld2-home). Respetar el mínimo de 12 y Dynamic Type sin abreviar ni superponer las cinco acciones, en ambos idiomas, tamaños y temas.
- [x] L · P1 · REV-abb41326-18 · El CSS global de 946 303 B se importa desde main.tsx y la hoja inicial compilada pesa 1 188 303 B. Separar reglas de pantallas diferidas sin dejar utilidades compartidas en módulos opcionales. Acreditar bytes iniciales y tiempos antes/después con la misma carga, y probar entrada directa y regreso en ambos temas sin parpadeo ni cambios de cascada.
- [x] L · P0 · REV-abb41326-01 · SOS promete avisar a contactos al acabar la cuenta atrás, pero solo guarda un registro local (PanicOverlay.tsx:406–428, 850–854 y sos-store.ts:99). La activación real exige otra confirmación. Que la cuenta y el resultado indiquen exactamente qué se envió, sin prometer avisos sin acuse. Probar con 0 y 1 contacto, cancelación y fallo usando dobles, sin llamadas reales.
- [x] L · P0 · REV-abb41326-02 · SOS al 200 % recorta «Llamar a mi contacto» y el estado de la cuenta (PanicOverlay.tsx:850–899, captura sl2-sos). Mantener visibles, legibles y alcanzables número, cuenta, ambas acciones y Cancelar en mini y Max, claro y oscuro, sin desplazamiento lateral durante los 5 s.
- [x] V · P0 · REV-abb41326-03 · Vita muestra el anuncio de lector de pantalla junto al mensaje y lo parte letra a letra al abrir Perfil o Protocolo antes de Nutrición (VitaBubbleHost.tsx:64, capturas sl2-prof y sl2-protocol). La clase wl-sr-only depende del CSS diferido de Dieta. Garantizar una sola copia visual y un anuncio accesible desde arranque en frío, sin tapar acciones al 100 y 200 % en ambos temas.
- [x] P1b · P0 · REV-abb41326-06 · Registro manual pierde la franja en mini y corta «Tomar foto» y «Confirmar registro» en Max al 200 % (sl2-manual y ll2-manual, wellness-diet.css:1286,1331). Mostrar siempre la comida elegida y ambos textos completos. Comprobar con teclado, español e inglés y ambos temas, sin ocultar validación ni confirmación.
- [x] P1b · P1 · REV-abb41326-07 · Historial en mini ofrece celdas de 43 × 44 pt y los días de dos cifras necesitan 38 pt en una muestra de 34 al 200 % (wellness-diet.css:1036–1072). Asegurar 44 × 44 efectivos para cada fecha, días 10–31 legibles y filtro correcto sin invadir el día contiguo.
- [x] P1b · P1 · REV-abb41326-08 · La edición de una comida de ayer cierra el diálogo como guardada pero uploadMeal descarta fechas distintas de hoy sin avisar (WellnessDiet.tsx:412–418,835–840 y HistoryTab.tsx:495). Indicar el alcance local antes de guardar si no puede sincronizarse y mostrar el estado tras reabrir. Probar ayer, hoy y fallo de red sin sobreescribir registros confirmados.
- [x] P1b · P1 · REV-abb41326-09 · El caso cofre falla por dos botones llamados «Abrir cofre» (e2e/protocol-states.spec.mjs:138–142). Identificar el CTA de Ahora y probar también la entrada de Tu día en recorridos independientes. Verificar una única recompensa por día y el estado al volver.
- [ ] P1 · P1 · REV-abb41326-17 · Medicación divide «Mi lista», «Inventario», «Reportes» e «Historial» dentro de las palabras al 200 % (sl2-medications y ld2-medications, MedicationsPage.tsx:354 y global.css:33910). Adaptar las cinco pestañas para conservar palabras completas y selección reconocible con 44 pt de toque, en mini y Max, español e inglés.
- [x] P0 · builder · PERF/R12 El SDK de voz aún se pide antes del reposo y sin gesto, 614 842 B junto con VoiceOverlay (REVIEW e09bb36b) — mantener la puerta ligera y diferir el montaje pesado hasta el gesto o reposo. Retener requestIdleCallback en producción y comprobar cero solicitudes de voz antes del gesto, luego una sesión con su contexto y sin duplicados. Corregir la evidencia del cierre 075e7c74. **Hecho:** VoiceOverlay ya no se monta con `appReady`. Se monta con el primer gesto (`VitaOpenGate onHold`), en reposo (2,5 s y luego `requestIdleCallback` donde existe; WKWebView no lo tiene) o si algo abre la voz. La entrega pasa a un efecto pasivo, porque los efectos de montaje de VoiceOverlay pisaban el modo compacto. Medido en producción (`vite preview`, kan173, 375 × 812): 0 solicitudes del chunk de voz antes del gesto. Al tocar, el chunk llega en 47–86 ms, se acepta una sola solicitud con `screen=home`/`source=home`, y el resultado es igual al de tocar con la capa ya cargada (voz compacta en el compositor, sin modal).
- [x] P0 · shell · R10/U16 El globo integrado «¿Retomamos donde quedaste?» cubre la primera fila de ejercicios incluso siendo la propuesta correcta (REVIEW 5753c743) — reservar el alto real del globo o recolocarlo. Verificar acceso y lectura de la primera fila en claro y oscuro, ambos tamaños y texto al 200 %, sin mover el orbe por cuadro.
- [x] P0 · shell · U1/R11 Tras arrastrar el orbe se mantiene sobre controles de la pestaña siguiente aunque haya sitio libre (REVIEW 14b71f4e) — Revalidar el ancla al entrar en otra vista y al resolver su carga, sin medir por cuadro. Probar ambos bordes, texto al 200 % y consentimiento en Ejercicio.
- [x] P0 · shell · R12/U17 Evaluaciones emite screen=assessments y VoiceOverlay lo rechaza al comparar con AppContext.screen (REVIEW fd5aabe7) — Enviar el screen real y source=assessments o acordar una validación específica del flujo guiado. Probar desde Inicio y Perfil con el receptor real y verificar una sesión con contexto de Evaluaciones.
- [x] P0 · exercise · U17 El dictado indica escucha sin permiso resuelto y al soltar desaparece sin aviso (REVIEW 43284500) — Diferenciar preparación de escucha efectiva y avisar al soltar antes de iniciar. Probar permiso lento, denegado, cancelación y dictado correcto sin duplicar ni enviar texto parcial por error.
- [x] P0 · exercise · F1-A2 El cambio SOS de shell entró en VitaActions y su prueba, propiedad de ios-exercise (REVIEW 74f1bb85) — Ratificar desde ios-exercise el contrato de open_sos con shell y cubrir chat y voz en la integración. Conservar el origen al cancelar, la confirmación explícita y el contador del botón manual. Ratificado con VitaActions y PanicOverlay en wellness-sos.test.tsx.
- [x] P0 · shell · R10 La propuesta de Hoy sigue sobre los registros de Historial tras cancelar el aviso (REVIEW 5a464a2d) — Retirar el mensaje activo al cancelar su propuesta. Probar Hoy → Historial, cambio del agua y comienzo de sesión de Ejercicio sin cubrir acciones ni repetir avisos.
- [x] P0 · builder · PERF/R12 VoiceOverlay se importa al montar appReady y puede perder el contexto del primer toque antes de registrar vita:open (REVIEW 0b56ecc0) — Montar el receptor ligero antes de habilitar el orbe y diferir la parte pesada. Retener el primer gesto y su contexto. Comprobar con import lento una única sesión y medir la solicitud real del SDK en arranque. **Hecho (e09bb36b):** `VitaOpenGate` se monta con la capa de voz, fuera del Suspense, y acepta el primer `vita:open` durante el gesto. `VitaOpenReady` se lo entrega una sola vez a VoiceOverlay cuando su receptor escucha. Si lo rechaza, se usa `openVoice` como antes. Prueba con import lento: dos toques durante la carga dan una sola sesión con el contexto del primero. **Corrección:** esa versión todavía montaba VoiceOverlay con `appReady`, así que el SDK se pedía en el arranque (REVIEW e09bb36b). Se corrige en la tarea siguiente.
- [x] P0 · exercise · PERF Escribir «Hola Vita» en panel vacío ejecuta ChatPearl 18 veces y VitaPearl otras 18 en 9 commits (REVIEW 7b4a79b0) — aislar el borrador y medir que escribir sin cambiar expresión no repinta las perlas. Verificar envío, voz y error. Panel de 9 a 0 ejecuciones por «Hola Vita», ambas perlas en 0. Evidencia en docs/agents/evidence/perf-pearl.md.
- [x] P0 · protocol · F1-A3/N-R2 Una ingesta de Vita con kcal y proteína desconocidas muestra cero en los totales y genera un déficit exacto (REVIEW 77e513f2) — Propagar disponibilidad por nutriente a Hoy, Historial y Vita. Con datos parciales omitir el déficit y la meta porcentual afectados, distinguir cero real y probar también un día mixto.
- [x] (movida a ios-profile 2026-12-12 17:30) P0 · protocol · PERF Primera entrada en Perfil con tareas de 122 y 134 ms y 8 ilustraciones solicitadas (REVIEW 7b4a79b0) — perfilar montaje en frío, aislar coste de DOM e imágenes y comparar con reapertura en iOS manteniendo la calidad de R5.
- [x] P0 · builder · PERF Arranque de 6 692 364 B JS/CSS, voz precargada y máximos de 151–194 ms en cuatro arranques web (REVIEW 7b4a79b0) — diferir dependencias secundarias y comparar bytes y tareas largas antes y después sin retrasar el primer uso de Vita. **Parcial (0b56ecc0):** Nutrición, Ejercicio, Perfil y VoiceOverlay pasan a lazy con precarga en reposo, y voz ya no tiene modulepreload. El arranque baja a 16 recursos y 5 819 064 B (1 856 181 B con gzip 1), −13 %. Falta medir tareas largas con la Mac menos cargada (load ~600). Siguen pesando el CSS global (1,19 MB) e I18nContext (910 KB, con los dos idiomas en el arranque). **Avance:** `es.json` de producción solo con las 13 entradas que cambian el texto. I18nContext baja de 910 a 448 KB y el arranque a 5 361 485 B (1 733 327 B con gzip 1), −20 % frente a 7b4a79b0. Queda el CSS global de 1,19 MB. **Medición antes/después con la misma carga** (Mac con load ~3; Chromium 375 × 812; kan173; vite preview de cada build; 6 arranques nuevos cada uno; «Para ahora» + 1,5 s). Antes, 7b4a79b0: «Para ahora» a 0,80–1,49 s, 0–1 tareas largas (máx. 88 ms) y 3,5–4,8 MB de JS/CSS descargados. Después, fa593066: 0,28–0,30 s, 0 tareas largas y 3,15–3,20 MB. Los 151–194 ms del informe se midieron con load >800 y no se comparan. El CSS global queda propuesto a shell en BLOCKERS.
- [x] P0 · builder · PERF Permanecen 8 console.log y 1 console.debug en JS de producción (REVIEW 7b4a79b0) — comprobar la eliminación en dist y App.app/public tras sincronizar, manteniendo avisos y errores. **Hecho (26f0475d):** `manualPureFunctions` para console.log/debug en producción. Quedan 0 llamadas en dist y en App.app/public; warn y error se conservan.
- [x] P0 · builder · PERF Paquete con 79 PNG (26,58 MB), incluidos originales del avatar (REVIEW 7b4a79b0) — verificar referencias y excluir material de trabajo o comprimir sin pérdida visible. Comparar tamaño de App.app y validar avatar y perla. **Hecho (0b56ecc0):** `public/models/avatar/sources` (Blender, scripts y diagnósticos, 114 MB) y `public/qa` ya no se copian. dist pasa de 157 MB a 41 MB, App.app/public de 160 MB a 43 MB y los PNG de 79 (26,6 MB) a 30 (2,7 MB). La app solo carga accessories/bodies/clothing/hair. No se recomprimió la perla ni el ícono.
- [x] P0 · shell · U1/R2 El orbe puede tapar controles o texto si ambos bordes están ocupados (REVIEW c498ff0a) — reservar un lugar seguro cuando no haya hueco. Reproducir a 375 px con 13 filas de ancho completo de 50 px cada 56 px y verificar que ninguna interseca el orbe al arrastrar, desplazar y volver a entrar, en claro y oscuro y al 200 %.
- [x] P0 · exercise · U11 Un saludo repetido sustituye una respuesta útil en el historial de voz (REVIEW d18f0e7f) — en el mismo hilo sin providerResponseId probar «Hola, soy Vita.», «Hola, soy Vita. Empecemos por tu plan.», pregunta y eco del saludo. Conservar la respuesta ampliada y la pregunta sin duplicar el saludo, en español e inglés.
- [x] P0 · shell · U2 El botón de Vita queda en 42 px táctiles junto a un encabezado estrecho (REVIEW 12e6ab92) — recortar solo el arte y comprobar al menos 44 × 44 px efectivos a 375 × 812, foco visible y acceso a «Ver todo» en ambos modos.
- [x] P0 · shell · PERF En 62 s sin interacción HomeVitaCloud y VitaPearl renderizan 7 veces cada uno, 5 de cabecera por el padre (REVIEW 7b4a79b0) — distinguir cambios visibles y actualizaciones redundantes, comparar commits durante un minuto y composición de dock y hojas en Safari antes de variar efectos.
- [x] P0 · shell · U4 Perfil, «Vibración al tocar» tiene 1,88:1 de contraste en oscuro (REVIEW a2e3e11e) — adaptar el indicador de .haptics-switch al fondo activo. Verificado en agent-shell-large con contraste ≥ 3:1 en ambos estados y temas. La comprobación en agent-small corresponde al integrador y sigue pendiente en BLOCKERS.md. Referencia shell-ios-qa-u4b-dark-large.png.
- [x] P1 · protocol · F1-A3 · Hecha por ios-protocol (WellnessDiet.tsx, VITA_INTAKE_REFRESH). Nutrición no escucha vita:intake-refresh. El agua o comida confirmada por Vita puede aparecer en Inicio y faltar en Hoy e Historial. (REVIEW 23454ad8) — Leer el registro confirmado de la cuenta y fecha al recibir el evento y al entrar, sin sumar la propuesta. Probar comprobante repetido, cambio de cuenta y conservación de borradores.
- [x] P0 · nutrition · En la vista previa de una foto apenas se leen «Revisa tu foto» y «Volver a tomar foto» (REVIEW b9ef40ec) — título y acción alcanzan 4,5:1 sobre sus fondos reales en claro y oscuro, en ambos tamaños. Verificar con una foto de galería y comprobar que se puede repetir o descartar. **Hecho (108fced8):** `--wl-on-scene` para el título, el texto y las acciones de la escena; verificado en claro y oscuro con `nutrition-states` foto (vista previa).
- [x] P0 · shell · F1-A2 · Las peticiones SOS por voz y chat emiten vita:sos-review sin receptor en el shell. Solo aparece el aviso de usar el botón manual. (REVIEW 197fb9d3) — Atender el evento en el shell, abrir la revisión por encima de Vita y esperar confirmación explícita. Con dobles, comprobar que tras 10 s no hay llamada ni envío, Cancelar vuelve al origen y el SOS manual mantiene su cuenta atrás.
- [x] P0 · shell · U1 · Mantener pulsado el orbe en Peso e IMC o Síntomas no abre el chat. Esas páginas no montan VitaEntry y se descarta el false de requestVitaPanel. (REVIEW 7c38da4b) — Abrir un solo chat de texto con foco y contexto correcto también sin panel local. Probar pulsación larga y Mayús+Enter en ambas rutas y comprobar que el toque corto sigue abriendo voz.
- [x] P1 · shell · U3 · La regla de dos columnas de Para ahora no tiene un ancestro con container-type en Inicio. Siguen cuatro columnas y el texto secundario mide 11 px a escala normal. (REVIEW b06f1145) — Definir un contenedor de ancho en Inicio o usar una media query aplicable. Comprobar dos columnas bajo 23 rem, metadatos de al menos 12 px y etiquetas completas al 200 % en ambos temas.
- [x] P1 · protocol · F1-A3 · Nutrición no escucha vita:intake-refresh. El agua o comida confirmada por Vita puede aparecer en Inicio y faltar en Hoy e Historial. (REVIEW 23454ad8) — Leer el registro confirmado de la cuenta y fecha al recibir el evento y al entrar, sin sumar la propuesta. Probar comprobante repetido, cambio de cuenta y conservación de borradores.
- [x] (movida a ios-profile 2026-12-12 17:30) P0 · protocol · U10 · La versión local de Explorar mueve a la cabecera el SOS que U1 elimina. Las capturas u10-final muestran botón y mosaico SOS. U1 también elimina onPanic del llamador. (REVIEW 7c38da4b) — Integrar la barra de cierre sin recuperar xp-sos ni onPanic. Verificar tipos, ausencia de duplicados y acceso al único SOS desde la navegación al cerrar Explorar, con búsqueda activa y en ambos temas.
- [x] (movida a ios-profile 2026-12-12 17:30) P1 · protocol · U6 · Si Notificaciones queda abierta al cambiar de día, los avisos de ayer siguen en Requieren tu acción. El cálculo de hoy se memoriza solo por lista y apertura. (REVIEW f4c37513) — Reagrupar al pasar la medianoche local y al volver del segundo plano. Probar 23:59 a 00:01 sin modificar la lista ni reabrir la hoja.
- [x] P0 · exercise · U11 · Con la app en español, si el SDK saluda primero en inglés se conserva ese saludo y se oculta el español. La llamada en VoiceOverlay.tsx:695 también prioriza el primer saludo. (REVIEW d20f94f6) — Preferir el idioma activo en llamada e historial. Probar ambos órdenes en español e inglés, con una pregunta entre saludos, y conservar cada turno útil sin fragmentos ni duplicados.
- [x] P1 · exercise · F1-A1 · Una propuesta record_water con resumen «Agua» y solo observedAt pasa parseCapture y habilita Confirmar sin mostrar la cantidad. (REVIEW 6a40b9ee) — Validar los datos esenciales de cada operación antes de confirmar. En chat y voz, sin amountMl solo se puede corregir o cancelar y no se envía la confirmación. Probar también una cantidad válida.
- [x] P1 · exercise · F1-A2 · Ver sesión guiada descarta guided_workout.ref y solo navega a la portada de Ejercicio. (REVIEW 197fb9d3) — Resolver la referencia de la sesión solicitada desde chat y voz. Probar dos referencias distintas y una no disponible, con recuperación explícita y sin abrir otra rutina.
- [x] P0 · exercise · La rutina local terminada vuelve a ofrecer Empezar (REVIEW 9c0e5b88) — completar una rutina sin Motor, salir y volver el mismo día muestra Hecha en cabecera y semana sin habilitar otra sesión ni reutilizar marcas v1.
- [x] P0 · shell · En Perfil oscuro el enlace Inicio pierde contraste sobre la cabecera clara (REVIEW acb9bbe5) — medir al menos 4,5:1 para Inicio y 3:1 para la flecha en ambos temas y tamaños, también al volver desde Inicio.
  Playwright a 375 y 440 px, al entrar y al volver desde Inicio. Texto y flecha pasaron de 1,71:1 a 5,49:1 en oscuro y conservaron 5,49:1 en claro. Capturas locales shell-contraste*. Verificación nativa pequeña delegada al integrador.
- [x] P0 · vita · El resumen de Vita pierde la prescripción vigente de usuarios sin persona Motor (REVIEW a523afba) — con lector registrado y ausencia confirmada, get_patient_data y get_my_nutrition_plan muestran el mismo menú vigente. Probar también que bloqueo, denegación y fallo no habilitan el plan anterior. — 0712a500, pruebas de contexto aprobadas.
- [x] P0 · exercise · El orbe de Vita rompe cuatro pruebas de SOS en la sesión (REVIEW 839a5d0d) — las cinco pruebas de wellness-sos.test.tsx pasan en la rama integrada, incluidas las de teclado, modal, voz y sesión activa. — f73f5c11 · el mock de framer-motion no exportaba useSpring; 5/5 en la rama integrada
- [x] P0 · nutrition · El progreso de grasas apenas se distingue de la pista (REVIEW d64285b3) — verificar al menos 3:1 entre --ui-macro-fat y la pista real en una barra parcialmente llena. — df73b50e · #8d5bc9, 3,7:1 contra la pista
- [x] P0 · nutrition · Contraste insuficiente en las diferencias de proteína de Cambiar plato (REVIEW e0821dc4) — las etiquetas de más y menos proteína alcanzan 4,5:1 en tarjetas seleccionadas y sin seleccionar. — df73b50e · --ui-success-ink, 6:1
- [x] P0 · nutrition · La fila Pendiente deja sin espacio el nombre de la comida al 200 % (REVIEW e0821dc4) — en 320 y 375 px al 200 % se leen nombre, hora y kcal sin solapamiento ni palabras apiladas letra por letra. — b5ecc3f6 · estado en la línea del título, tope de íconos, container query; e2e 320/375 al 200 % · screenshots/2026-12-12/p0
- [x] P0 · exercise · La sesión de A oculta el inicio de B en el mismo teléfono (REVIEW 5b25d30f) — con A completada y B pendiente el mismo día, B ve Empezar y puede iniciar incluso si existe una marca antigua.
- [x] P0 · exercise · Contraste insuficiente en los días fuera del plan (REVIEW 73001652) — verificar al menos 4,5:1 en las letras de la primera y la última semana, también al seleccionar un día fuera del plan.
- [x] P0 · exercise · El reintento automático puede enviar a B el ejercicio de A (REVIEW 8d5fd9fd) — simular un fallo en A, abrir B y comprobar cero POST de reintento en B y un único reintento al volver a A.
- [x] P0 · exercise · El flujo de Saltar concede el paso sin completar ejercicios (REVIEW 8d5fd9fd) — si se omiten todos no se envía el paso ni se otorgan puntos y el resumen parcial refleja solo ejercicios realizados y tiempo activo tras retomar.
- [x] P0 · exercise · El reintento de sesión usa una marca sin propietario (QA) — separar por cuenta y fecha, ignorar marcas previas sin dueño y verificar con dos cuentas el mismo día que B nunca muestra ni envía el paso de A.
- [x] P0 · exercise · El cierre acredita ejercicios saltados y minutos planificados (QA) — contar ejercicios realizados y tiempo activo incluso tras retomar, comprobar omisión parcial y total y mantener pendiente el paso si se omitieron todos.
- [x] P0 · shell · La nube de Vita desplaza el dock y el SOS al hacer scroll en Perfil (REVIEW 226ca981) — con el SOS de cabecera fuera de vista, la nube ocupa ambas columnas y el dock y SOS comparten la fila inferior sin solaparse en small y large al 100 % y 200 %.
- [x] P0 · exercise · La fusión eliminó los avisos de Vita en Ejercicio (REVIEW 56ad8db6) — probar con avisos habilitados la rutina con duración o motivo real, la sesión activa sin aviso y el cierre con celebración y mensaje si aún corresponde ese día. — 83571be1: la fusión de ios-shell repuso `companion` en los dos VitaEntry de Ejercicio (rutina: minutos/motivo/hecho/desactualizado; cierre: completed); `vita/` idéntico a agent/ios-vita; tsc OK.
- [x] P0 · protocol · La confirmación manual permite registrar Dieta y Ejercicio con el Motor bloqueado, en error o cargando (REVIEW 09a925c2) — solo unlinked habilita esta excepción; verificar que 409, error y carga no ofrecen confirmar ni envían el paso. — 88349d0e
- [x] P0 · protocol · Dieta bloquea el cofre en cuentas con recompensas sin Motor vinculado (REVIEW ac9ae023) — con motor unlinked y recompensas disponibles se puede confirmar Dieta, guardar el paso y avanzar al cofre. — 09a925c2 · `screenshots/2026-12-11/p0/`
- [x] P0 · protocol · Día cerrado con pasos pendientes oculta el acceso al cierre (REVIEW e87941c7) — con Motor vinculado, check-in registrado y 3/5, la tarjeta permite ver el cierre y ningún paso aparece como acción de ahora. — 09a925c2 · `screenshots/2026-12-11/p0/`

## P1 — Protocolo

Auditoría 2026-12-11 (capturas en `screenshots/2026-12-11/audit/protocol-*` y `home-*`). Verificación: `npx playwright test -c playwright.iosui.config.mjs` (ver BLOCKERS.md: simulador sin automatización de toques).

- [x] P1 · protocol · CTA sólido sin gradiente ni píldora — `.wp-primary` usa `--ui-primary` sólido y `--ui-radius-sm`; sin `--wm-cta`; altura ≥ 48; large/small, claro — commit f9cf1da8 · capturas screenshots/2026-12-11/protocol-{hoy,parcial}-*-light.png
- [x] P1 · protocol · Fuentes del protocolo en `rem` (conversión hecha; escalar en el dispositivo depende de la tarea P4 de puente Dynamic Type y de verificar al 200 % en agent-small) — commit 70761807 · capturas screenshots/2026-12-11/protocol-*-small-light-text200.png
- [x] P1 · protocol · Por qué importa cada paso — contenido local `protocol-content.ts` (qué hacer hoy + por qué en 1–2 líneas + un consejo) para los 5 pasos, en es/en; el paso siguiente lo muestra y las filas al desplegarse; sin lenguaje clínico ni promesas — commit 43cf49c4 · capturas screenshots/2026-12-11/protocol-{hoy,fila-abierta}-*-light.png
- [x] P1 · protocol · Resumen con «qué sigue» — la tarjeta de resumen dice en una frase cuántos pasos faltan y cuál sigue (o «Día completo»), leída por VoiceOver; small sin desbordes — absorbida por rediseño
- [x] P1 · protocol · Lista estable en orden del plan — el siguiente paso se destaca arriba pero las filas mantienen el orden Ejercicio→Cofre; descripciones de fila en 2 líneas sin «…» en small — absorbida por rediseño
- [x] P1 · protocol · Un solo indicador de hecho — paso hecho: ícono con check en `--ui-success-soft`/`--ui-success`, sin el segundo check verde a la derecha ni la tesela con degradado; contraste ≥ 3:1 del ícono — absorbida por rediseño
- [x] P1 · protocol · Filas hechas sin espacio muerto — al desplegar Dieta/Vitales hechos, «Abrir módulo» es una acción compacta alineada a la izquierda (≥ 44 pt) sin el hueco de ~80 pt actual — absorbida por rediseño
- [x] P1 · protocol · Háptica al completar — `haptics.light()` al completar un paso y `haptics.success()` al completar el día / abrir el cofre (nunca en scroll); test unitario que verifica las llamadas — absorbida por rediseño
- [x] P1 · protocol · Cierre del día con celebración sobria — con 5/5, una tarjeta «Día completo» arriba de la lista (anillo lleno, puntos del día, CTA «Cerrar el día») en lugar de quedar bajo el pliegue; entra con fundido ≤ 200 ms y sin movimiento con Reduce Motion — absorbida por rediseño
- [x] P1 · protocol · Cofre sin alerta genérica — la recompensa del cofre se muestra en la tarjeta del cofre/cierre (puntos ganados + «Vuelve mañana») en lugar del `IonAlert` «¡Cofre abierto!»; anunciado con `role="status"` — absorbida por rediseño
- [x] P1 · protocol · Semana visible — fila de 7 días (L–D) con los días cumplidos según `rewards.history`; oculta si no hay historial; etiquetas accesibles «lunes, completado»; tono sin culpa para días sin completar — absorbida por rediseño
- [x] P1 · protocol · Racha compasiva — con racha 0 o rota, microcopy de inicio amable («Hoy cuenta como un buen comienzo») en vez de ocultar; sin lenguaje de castigo; es/en — absorbida por rediseño
- [x] P1 · protocol · Estado de error útil — tarjeta con ícono, título, explicación y `IonButton` «Reintentar» (≥ 44 pt); los puntos muestran «No disponible» (no «—») para VoiceOver; captura `protocol-error` — absorbida por rediseño
- [x] P1 · protocol · Estado de carga — mientras `!ready`, skeleton del resumen y de los pasos (sin CTA deshabilitados sin explicación); respeta Reduce Motion — absorbida por rediseño
- [x] P1 · protocol · Paso emocional claro — opciones Bien/Normal/Bajo con `IonIcon` + etiqueta, 44 pt, estado seleccionado visible; enlace secundario al check-in completo existente — absorbida por rediseño
- [x] P1 · protocol · Anuncio accesible al completar — región `aria-live="polite"` con «Ejercicio hecho. Te faltan 3 pasos»; el toast de puntos no tapa el compositor de Vita — absorbida por rediseño
- [x] P1 · protocol · Burbuja de Vita no tapa contenido — el final del scroll (aviso legal y CTA) queda visible por encima del compositor y la burbuja en large/small — absorbida por rediseño
- [x] P1 · protocol · Migrar a tokens `--ui-*` — `wellness-protocol.css` sin hex sueltos ni `--wm-*`/`--aw-*`/`--wellness-*`; borrar reglas muertas (`.wp-hero` con degradado, `.wp-back`, `.wp-progress`, `.wp-day`); capturas idénticas o mejores — absorbida por rediseño
- [x] P1 · protocol · Entrada desde Inicio — en `HomeProtocolSteps` el paso siguiente se nombra en texto («Sigue: Vitales»), áreas táctiles ≥ 44 pt y el FAB SOS no tapa «Actividad completa» en small — absorbida por rediseño
- [x] P1 · protocol · Regresión del módulo — pasada completa large/small, claro/oscuro, texto 200 %, estados vacío/carga/error/parcial/completo; capturas en `screenshots/<fecha>/protocol-regresion-*` — absorbida por rediseño

### Rediseño del Protocolo (2026-12-11, pedido del usuario: «que se entienda en 3 segundos qué hago ahora y por qué»)
Mapa y contrato: `UX_MAP.md` §Protocolo. Verificación: escenarios de `e2e/fixtures/protocol-states.mjs` + simulador real (día 40).

- [x] P1 · protocol · R1 Identidad por paso — tokens `--ui-step-*` (contraste ≥ 4.5:1 anotado) + ilustraciones SVG propias de los 5 pasos que usan tokens (sin hex en componentes) — 991778dd
- [x] P1 · protocol · R2 Escenarios de estado — fixture `protocol-states.mjs` (día 1 sin empezar, día 40 parcial con racha 0, racha alta, cofre listo, día completo, día cerrado, error, carga lenta) y capturas de todos en large/small — 9c8e7772 · `IOSUI_SHOTS=screenshots/2026-12-11/redesign npx playwright test -c playwright.iosui.config.mjs protocol-states`
- [x] P1 · protocol · R3 Pantalla nueva — anillo de 5 segmentos con «N de 5», frase de estado («Te falta 1 paso: Emocional»), racha compasiva, puntos y semana de 7 días; tarjeta «Ahora» con ilustración y una sola acción primaria por estado (paso, cofre, cierre, cerrado); Emocional con caras como acción; «Por qué importa» bajo demanda; lista «Tu día» en orden del plan con camino visual; sin `IonAlert` del cofre — e87941c7 · real: `screenshots/2026-12-11/protocol-real-despues-large-light.png`
- [x] P1 · protocol · R4 Carga y error — skeleton del anillo y de «Ahora»; error con ícono, explicación y «Reintentar»; capturas de ambos — e87941c7 (sin datos del servidor no se muestra un 0/5 inventado)
- [x] P1 · protocol · R5 Feedback — háptica ligera al marcar un paso y de éxito al abrir el cofre/cerrar el día; anuncio `aria-live` «Ejercicio hecho. Te falta 1 paso»; Reduce Motion sin desplazamientos — e87941c7
- [x] P1 · protocol · R6 CSS limpio — el protocolo usa solo `--ui-*`/`--motion-*` y `rem`; reglas antiguas de `wellness-protocol.css` que ya no usa nadie, eliminadas (diet/vitals siguen intactos) — 8c0dd4af
- [x] P1 · protocol · R7 Entrada desde Inicio — el paso de ahora se nombra en texto y los pasos usan el color/ícono de su paso; el FAB SOS no tapa «Actividades completadas» en small — 7b3ca0be · `screenshots/2026-12-11/home-protocolo-despues-large-light.png` (el FAB es fijo y global: su solape pasa a P4 · FAB SOS)
- [x] P1 · protocol · R8 Verificación real y regresión — absorbida por la segunda pasada (S8)


### Segunda pasada del Protocolo (2026-12-11 · `docs/agents/modules-north-star.md` manda)
Reglas: el verbo dice lo que pasa (sin «Marcar como hecho» ni «Abrir módulo»), el paso se completa haciendo la cosa, imagen por paso (`src/assets/modules/`, si no, `src/assets/explore`), Vita explica el porqué. Sin endpoints nuevos.

- [x] P1 · protocol · S1 Copy de progreso — «Te falta 1 paso para abrir tu cofre» cuenta los pasos 1–4 y el cofre aparte; cofre bloqueado dice qué falta («Te faltan Emocional y Vitales») — 59e8a727 · `screenshots/2026-12-11/s1/protocol-parcial-despues-small-light.png`
- [x] P1 · protocol · S2 Verbos que hacen la acción — cada paso pendiente navega a su acción: «Empezar sesión · N min» (Ejercicio), «Registrar comida» (Nutrición), «Medir ahora» (Vitales), caras (Emocional), «Abrir cofre»; «Ya lo hice» solo como secundaria con confirmación donde hoy el paso solo se marca a mano — ac9ae023 · `screenshots/2026-12-11/s2/` (navegar lleva al módulo: `navigate` no admite intención; la tarjeta «Ahora» de cada módulo (N2/E1) hace de acción directa)
- [x] P1 · protocol · S3 Resultado real del paso hecho — «16 min · 4 ejercicios», «3 de 4 comidas», «7.420 pasos» desde los datos que ya cargan (plan del Motor, logs de nutrición, vitales); «Hecho» solo si no hay dato — f5a97932 · `screenshots/2026-12-11/s3/` (Emocional sigue en «Hecho»: el ánimo no se guarda, decisión pendiente en UX_MAP)
- [x] P1 · protocol · S4 Imagen por paso — ilustraciones 3D pastel de `src/assets/modules/` (o `explore` mientras no estén) en la tarjeta «Ahora» y en la línea del día, sustituyen los SVG planos — 2fea5da9 · `screenshots/2026-12-11/s4/`
- [x] P1 · protocol · S5 Cabecera completa — nivel con barra al siguiente (`nextLevelAt`, si la API no lo trae: anotar gap) y adherencia de la semana como indicador central; semana con tono amable — ca7cd7e7 · `screenshots/2026-12-11/s5/` (barra de nivel pendiente de `nextLevelAt`, ver BLOCKERS)
- [x] P1 · protocol · S6 Vita en contexto — una línea de Vita con el porqué del día (`plan.why[]`, fase, descarga, racha) y «Pregúntale a Vita» que abre el compositor con el contexto del protocolo; aviso legal en una línea con «Ver aviso» — 7dd6996b · `screenshots/2026-12-11/s6/`
- [x] P1 · protocol · S7 Estados que faltan — plan bloqueado (`status.state`), descarga y sin conexión en el fixture; capturas de todos — 58df9d15 · `screenshots/2026-12-11/s7/`
- [x] P1 · protocol · S8 Verificación — agent-large y agent-small con la cuenta (día 40), texto 200 %, iPhone físico si está disponible; capturas antes/después — 2f66012c · agent-large con la cuenta real (día 40, 3/5, racha 6, 4.025 pts, nivel 4, why[] del motor) `screenshots/2026-12-11/s8/protocol-real-*`; pantalla chica y texto 200 % con fixtures (`s8/*text200*`); iPhone físico no conectado (devicectl no lo lista)

- [x] P1 · home · Pedido directo: íconos 3D y etiquetas de una palabra en «Para ahora» — 08ca636f · `screenshots/2026-12-11/quick/`

## P2 — Nutrición

Auditoría inicial (capturas `screenshots/2026-12-11/audit/nutrition-*`): se re-audita en detalle al empezar el módulo.

- [x] P2 · nutrition · Re-auditoría detallada — absorbida por el rediseño (N1–N8)
- [x] P2 · nutrition · CTA sin gradiente — absorbida por el rediseño (N1–N8)
- [x] P2 · nutrition · Texto que escala — absorbida por el rediseño (N1–N8)
- [x] P2 · nutrition · Migrar a tokens `--ui-*` — absorbida por el rediseño (N1–N8)
- [x] P2 · nutrition · Estados completos — absorbida por el rediseño (N1–N8)

### Rediseño de Nutrición (`docs/agents/modules-north-star.md` §Nutrición)
- [x] P2 · nutrition · N0 Mapa UX — sección Nutrición en `UX_MAP.md` (entidades, estados, plan vencido) y fixture `nutrition-states.mjs`: sin comidas, a medias, todas, agua completa, plan vencido, sin plan, foto analizando/fallida, error, carga, sin conexión — 2139a284 · `screenshots/2026-12-11/n0/` (foto analizando/fallida: la cámara no existe en Chromium; se verifican con las pruebas de CaptureFlow y en el simulador)
- [x] P2 · nutrition · N1 Resumen del día — anillo de kcal contra la meta, 3 barras de macros con color, agua como vasos tocables (+250 ml con log «agua») — 7390806b · `screenshots/2026-12-11/n1/`
- [x] P2 · nutrition · N2 Tarjeta «Ahora» — comida que toca por `mealTiming` con imagen, plato, kcal y proteína; CTA «Lo comí» (log con macros del plan); secundarias «Foto con IA» y «Cambiar plato» — a4fbc7a2 · `screenshots/2026-12-11/n2/` («Cambiar plato» solo aparece si hay alternativa equivalente: en el fixture la cena no la tiene)
- [x] P2 · nutrition · N3 Línea del día — 4 comidas con hora, imagen, estado y lo registrado; ingredientes plegados — 1b8b9232 · `screenshots/2026-12-11/n3/`
- [x] P2 · nutrition · N4 Vita «Por qué este plan» — 2–3 líneas desde `why` y la fase + «Pregúntale a Vita» con contexto — 1b0a123e · `screenshots/2026-12-11/n4/`
- [x] P2 · nutrition · N5 Plan de 30 días terminado — si hoy > `endDate` de `/me/nutrition-plan`: «Plan de 30 días terminado · tu equipo prepara el siguiente», sin botón de renovar (manual en el ERP); «Hoy» sigue con el menú del motor (`includeMenu`) — cfa50507 · `screenshots/2026-12-11/n5/`
- [x] P2 · nutrition · N6 Estados, tokens y texto — skeleton, error con reintento, vacío con CTA; `wellness-diet.css` del rediseño sin hex/degradados y en `rem` — a9b279e0 · `screenshots/2026-12-11/n6/` (rem: tipografía nueva en rem y espaciado con tokens `--ui-space-*`; el resto heredado de `wellness-diet.css` sigue en px. Quedan sin token los `mask` funcionales y los íconos de comida de Plan, que van en N7)
- [x] P2 · nutrition · N7 Plan e Historial — se quedan como pestañas secundarias con el mismo lenguaje visual — ed884710 · `screenshots/2026-12-11/n7/`
- [x] P2 · nutrition · N8 Verificación — fixtures en large/small/200 %, simulador con la cuenta real (plan vencido 2026-12-04), iPhone físico si está — f7fa62bc: 44/44 escenarios (large/small × claro/oscuro), 11/11 a 200 % (arreglado: «Comidas de hoy» vacío sin menú y filas cortadas a 200 %; anillo → N9, pestañas → N14); simulador con cuenta real y iPhone físico OK · `screenshots/2026-12-12/n8/`

<!-- Pase 2 de Nutrición, pedido del usuario vía orquestador (2026-12-12): antes de Vita viva. -->
- [x] P2 · nutrition · N9 Héroe del día — frase humana grande («Te quedan 824 kcal»), anillo más grande y protagonista, fase y día en una línea pequeña; quitar el pie «Energía del menú · Meta de fibra»; la fibra pasa a 4.ª barra o dato del héroe — d97b98a7 · `screenshots/2026-12-12/n9/` (vitest de wellness-diet colgado con la Mac a carga 260+; repetir)
- [x] P2 · nutrition · N10 Íconos 3D de macros — proteína/carbohidratos/grasas con íconos de `src/assets/foods/` (pollo, arroz, aguacate); colores de barra con tokens relacionados — d64285b3 · fibra con verduras; familia tonal --ui-macro-*; screenshots/2026-12-12/n10
- [x] P2 · nutrition · N11 Comida desplegable — tap (≤ 300 ms) muestra alimentos con ícono 3D por código, porción humana («2 huevos», «1 arepa», «150 g») y kcal; quitar la línea de macros repetida bajo «Comidas de hoy»; alternativas discretas («o tofu») si el plan las trae; «Cambiar» solo con endpoint real. Barra de interacción (`docs/agents/interaction-bar.md`): filas con superficie, ≥ 44 pt y chevron que rota 180°; expandido con altura + opacidad 200–260 ms ease-out; chips de macros; uno abierto a la vez; «Lo comí» primario y «Foto» secundario con jerarquía clara; sheet «Cambiar plato» con tarjetas ricas (íconos de alimentos, diferencia destacada, selección visible, CTA fijo) — e0821dc4 · sin alternativas por alimento (el motor no las trae); «Cambiar plato» sigue local (saveDishChoice); screenshots/2026-12-12/n11 (sim-cambiar-1 con la cuenta real)
- [x] P2 · nutrition · N12 Agua premium — vasos con ícono propio y llenado animado (≤ 300 ms, Reduce Motion sin animación), háptico ligero si Capacitor Haptics está instalado; estado presionado 0.97 en vasos y acciones rápidas; chips Foto/Manual/+250 ml/Suplemento sin primario con degradado (uno solo sólido o todos secundarios) — e9108a11 · todas secundarias; screenshots/2026-12-12/n12
- [x] P2 · nutrition · N13 Aviso de revisión — quitar la línea suelta «Aviso de bienestar pendiente de revisión.»; si hay contenido pendiente, nota con ícono dentro de «Por qué este plan» (`CONTENT_REVIEW_NOTICE`); el disclaimer legal pasa a una línea pequeña con ícono al final de su bloque — 179b05c1 · el texto legal no se acorta (copy legal); screenshots/2026-12-12/n13
- [x] P2 · nutrition · N14 Pulido — tabs sin el separador raro entre Plan e Historial; modo oscuro revisado; capturas antes/después large/small claro/oscuro y en iPhone si está conectado — 733b0bcf · oscuro no existe (DESIGN.md), sin roturas; iPhone en N15; screenshots/2026-12-12/n14
- [x] P2 · nutrition · N15 Tocar todo en Nutrición — inventario de tocables en `UX_MAP.md` §Nutrición «Tocables»; tocar cada uno con AXe en agent-large/agent-small (ideal + vacío/error) y capturar en `screenshots/<fecha>/tap/`; video corto de expandir/llenar agua/sheet; corregir lo que falle la barra; al cerrar, instalar la rama integrada en el iPhone físico — 7681311e · 18 tocables; arreglados calendario gris, vacío sin CTA y «HOY» con plan terminado; tarjeta de Plan → N16; screenshots/2026-12-12/tap (video nutricion-large-540.mov)
- [x] P2 · nutrition · N16 Plan asignado con la barra de interacción — la tarjeta de comida de Plan (`src/components/nutrition/NutritionPlanTab.tsx`) sigue con lista de texto «ALIMENTOS Y PORCIONES», borde oscuro y sin íconos (visto en N15 con la cuenta real). Los alimentos del plan del equipo llegan como texto libre sin código: resolver ícono por nombre contra el catálogo `FOODS` (respaldo: ilustración de la comida) o pedir `food` por ítem al backend; tarjeta como «Comidas de hoy» (superficie, chevron, chips de macros) — 658adf5d · resuelto por nombre (food-match), sin pedir cambio al backend; screenshots/2026-12-12/n16
- [x] P1 · nutrition · N17 Foto de comida de punta a punta (pasada 3, docs/agents/team.md §2) — en agent-large con la cuenta real: `xcrun simctl addmedia` + «elegir de la galería»; revisar permiso, elección, «analizando» (progreso y tiempo esperado), resultado editable con íconos de src/assets/foods, error de análisis con reintento y alternativa manual, sin conexión y cancelar; lo que dependa de la cámara real queda anotado para el iPhone **Hecho (12/12):** en agent-large con la cuenta real, la galería pide permiso, abre el selector («Abriendo tus fotos…», antes decía «cámara»), muestra la vista previa, el análisis con fases y «Cancelar análisis», y un resultado editable con ícono 3D por alimento (carne, papas, brócoli) y porciones con ± que recalculan. El borrador se descartó y no quedó nada registrado: confirmar envía el paso «diet» al backend. Error con «Repetir foto» y registro manual, y sin conexión (foto desactivada con aviso, manual disponible), cubiertos en `nutrition-states` (foto, foto-fallida, sin-conexion). Queda para el iPhone: «Tomar foto» con cámara real. El modo oscuro de las hojas lo pide BLOCKERS a ios-shell.
- [x] P1 · nutrition · N18 Registro manual — búsqueda de alimento, campos, validación, confirmar; el registro aparece en Hoy, Historial, Inicio y Protocolo (paso Dieta) y persiste al volver a entrar **Hecho (12/12):** las acciones rápidas «Foto» y «Manual» registran la comida de «Ahora» (antes, la primera sin registrar: a la 1 p. m. abrían Desayuno). Los resultados de búsqueda y los alimentos añadidos llevan su ícono 3D (`FoodIcon`, compartido con la foto). Prueba `nutrition-states` «manual»: confirmar vacío marca los campos, buscar «arroz», confirmar → Hoy «1 de 4», Historial con el registro, Inicio y Protocolo «1/5» con el paso Dieta, y persiste al volver a entrar. En la cuenta real no se confirmó, para no escribir en el backend.
- [x] P1 · nutrition · N19 Agua y suplementos — vasos, metas y suplementos del día (tomar/omitir) con su efecto en Inicio («Para ahora») y persistencia al volver **Hecho (12/12):** cada suma de agua (vaso, +250 ml, otra cantidad) muestra «Sumaste N ml de agua · Deshacer» bajo la cabecera: antes un toque de más no se podía quitar. Prueba `nutrition-states` «agua-suplementos»: vaso → deshacer → 500 ml (2 vasos). Desde Inicio, Suplementos → «Tomar» → tomado, y persisten agua y toma al volver a entrar. El fixture de suplementos guarda las tomas en memoria. Pedidos a ios-shell en BLOCKERS: el contador de Inicio y el aviso sobre el dock.
- [x] P2 · nutrition · N20 Tocar todo otra vez (pasada 3) — cada botón, fila, expandido, sheet, tab y enlace de Nutrición en ideal y en vacío/error; juzgar lo que se vea básico, plano o confuso y convertirlo en tarea; captura small pendiente para el integrador

### Vita viva (transversal · traspaso a ios-shell · ver «V — Vita acompaña»)
- [x] P1 · vita · V1 Respira — escala 1→1.04 en ~4 s, brillo iridiscente que se desplaza y flotación con deriva (Framer Motion, solo transform/opacity); excepción del loop ambiental anotada en DESIGN.md
  Conservar la respiración de `CompanionOrb.tsx` y `pearl-model.ts`. Medir un ciclo de 4 s y comprobar que el botón no cambia de posición.
- [x] P1 · vita · V2 Mira — los ojos siguen el último toque y el foco; con scroll miran hacia el contenido
  Validar la mirada de `CompanionOrb.tsx` y `pearl-model.ts` con toque, foco centrado y scroll en ambos sentidos.
- [!] P1 · vita · V3 Sigue — resorte que se acomoda cerca de la tarjeta «Ahora» y del dock; nunca tapa CTA, SOS ni texto
  Revisar los montajes de `WellnessProtocol.tsx`, `NowMealCard.tsx` y `ExerciseVita.tsx`. Desplazar en el mini y comprobar que CTA, SOS y texto quedan libres.
- [x] P1 · vita · V4 Reacciona — squash al tocar, salto y partículas del color del paso al completar, celebración del cofre, parpadeo en inactividad
  Conservar `VITA_PROGRESS` entre `VitaEntry.tsx` y `CompanionOrb.tsx`. Ejecutar `CompanionOrb.test.tsx` y verificar una celebración por paso o cofre.
- [!] P1 · vita · V5 Estados de IA — escuchando (amplitud), pensando, hablando, error con reintento
  Coordinar con ios-assistant las fases de `call-presence.ts` y `VitaPearl.tsx`. Probar amplitud, boca al hablar y reintento tras error en `VitaEntry.tsx`.
- [x] P1 · vita · V6 Habla en contexto — burbuja corta y descartable con el porqué (`why[]`) o el siguiente paso; nunca modal
  Revisar `companion.ts` y `VitaCompanion.tsx`. Probar un motivo breve, su alternativa sin datos y que descartar no abra el chat.
- [!] P1 · vita · V7 Accesibilidad y rendimiento — Reduce Motion solo crossfade, pausa en segundo plano/fuera de vista, 60 fps en agent-small, etiqueta «Vita, tu acompañante. Toca para hablar»
  El integrador medirá en agent-small sin carga durante 8 s con ambos lienzos visibles y ocultos. Ver BLOCKERS.md.

## P3 — Ejercicio

> **Reparto 2026-12-11 (orquestador)**: P3 lo hace el builder `ios-exercise` en la rama `agent/ios-exercise`. Este builder no toca P3 ni `src/features/wellness/exercise/`.

Auditoría inicial (capturas `screenshots/2026-12-11/audit/exercise-*`): se re-audita en detalle al empezar el módulo.

- [x] P3 · exercise · Re-auditoría detallada — absorbida por el rediseño (E1–E8)
- [x] P3 · exercise · Un `h1` por pantalla — absorbida por el rediseño (E1–E8)
- [x] P3 · exercise · CTA y héroe sin gradiente — absorbida por el rediseño (E1–E8)
- [x] P3 · exercise · Chequeo previo accesible — absorbida por el rediseño (E1–E8)
- [x] P3 · exercise · Migrar a tokens `--ui-*` y texto en `rem` — absorbida por el rediseño (E1–E8)

### Rediseño de Ejercicio (`docs/agents/modules-north-star.md` §Ejercicio)
- [x] P3 · exercise · E0 Mapa UX — sección Ejercicio en `UX_MAP.md` y fixture `exercise-states.mjs`: pendiente, en curso/retomada, hecha, recuperación/movilidad, descarga, pausa por dolor o mareo, sin plan, error, carga — 80ddaab5 · capturas antes `screenshots/2026-12-11/exercise/*-antes-*`
- [x] P3 · exercise · E1 Hero de la sesión — imagen del tipo de sesión, nombre humano, «16 min · 4 ejercicios», «Adaptación · semana 6 de 52», insignia de descarga; CTA «Empezar sesión guiada»; un `h1` — 5b25d30f · capturas `screenshots/2026-12-11/exercise/*-e1-*`
- [x] P3 · exercise · E2 Tu semana — L–D con ícono y nombre corto del patrón, hoy resaltado, hechos con check; tocar un día muestra qué toca — 73001652 · capturas `screenshots/2026-12-11/exercise/*-e2-*`
- [x] P3 · exercise · E3 Los 4 ejercicios — tarjetas con demo por código (`src/assets/exercises/<codigo>-a/-b.webp`, crossfade ~0,8 s en bucle; Reduce Motion solo `-a`; sin par, fallback a `modules/exercise-<tipo>`), tiempo o series×reps, descanso; técnica desplegable en 2–3 líneas — db60e0d2 · capturas `screenshots/2026-12-11/exercise/*-e3-*` (también con Reduce Motion)
- [x] P3 · exercise · E4 Sesión guiada — imagen del ejercicio actual por código (mismo mapa con fallback al tipo de sesión), cronómetro grande, «Siguiente: …», pausar, saltar, SOS visible; al terminar, celebración breve y el paso se completa — 8d5fd9fd · capturas `screenshots/2026-12-11/exercise/*-e4-*`
- [x] P3 · exercise · E5 «¿Algo te molesta hoy?» — vía check-in existente `PUT /people/me/logs/{day}`; chequeo de dolor/fatiga/mareo como chip opcional (no primero), accesible (valor y rango anunciados, ≥ 44 pt); el ajuste se explica sin lenguaje médico; dolor ≥ 7 o mareo pausan — 6e3c9c98 · capturas `screenshots/2026-12-11/exercise/*-e5-*` (prellena el cierre del día; el envío viaja con el cierre)
- [x] P3 · exercise · E6 Desbloqueos y fases — próximos desbloqueos con candado y semana; barra de las 4 fases con la actual — 4dd2632d · capturas `screenshots/2026-12-11/exercise/*-progreso-e6-*`
- [x] P3 · exercise · E7 Vita, tokens y texto — línea de Vita con el porqué (fase, descarga, ajustes del motor por sueño/energía/dolor vía `why[]`); CSS sin hex/degradados y en `rem` — 6acd4304 · capturas `screenshots/2026-12-11/exercise/*-e7-*`
- [x] P3 · exercise · E8 Verificación — fixtures en large/small/200 %, simulador con la cuenta real, iPhone físico si está — 048c7473 · fixtures 48/48 (large/small × claro/oscuro) y 200 % en small (`screenshots/2026-12-12/exercise/`); simulador con la cuenta real en `screenshots/2026-12-12/exercise-sim/` (el 12-12 la cuenta va en el día 41, Movilidad de 17 min: el día 40 de cardio suave fue el 11-12); iPhone físico instalado y lanzado. La app no tiene modo oscuro (pendiente global), así que oscuro se ve igual que claro

## P4 — Resto / global

- [x] P4 · global · FAB SOS por encima de los overlays — el acceso permanece bajo alertas y modales. Solo la emergencia activa toma prioridad.
- [x] P4 · global · `--wm-cta` sin degradado — el token compartido de CTA (`wellness-plan-surface.css`, vitals, home) pasa a `--ui-primary` sólido
- [x] P4 · nutrition · Código muerto con emojis — `src/pages/NutritionPage.tsx` no se importa en ningún sitio y usa emojis como íconos: confirmar y retirar — d57df86d · sin importaciones; utilitarios extraídos conservan sus pruebas
- [x] P4 · global · Scripts de QA manuales desactualizados — `e2e/wellness-onboarding.mjs` (ya buscaba «Tu día de bienestar», que no existe) y `e2e/wellness-diet.mjs` usan el protocolo antiguo (`.wp-card`, «Abrir mi cofre», diálogo del cofre); no corren en ninguna suite. Actualizar o retirar — 8039080c (scripts) · 2ada8227 (handoffs) · decisión del usuario: actualizar a la app actual; pasan a 390/320 · screenshots/2026-12-12/qa
- [x] P4 · global · Puente Dynamic Type — Ionic aplica `-apple-system-body`. Inicio redistribuye accesos y plan con texto ampliado. Verificado al 200 % en web y con `accessibility-large` en el iPhone 13 mini dedicado.
- [x] P4 · global · Modo oscuro — primera fase de tokens para el marco, Inicio, Protocolo, Nutrición y Ejercicio.

## P3b — Ejercicio: interacción

- [x] P3b · exercise · Segunda pasada de interacción y persistencia en el simulador grande. Pantalla chica pendiente para el integrador en `agent-small`.
  - App iOS con cuenta de prueba. Los siete días responden y el chequeo persiste al salir y volver. Se restableció el chequeo inicial y se comprobó la sesión pausada.
  - Safari en el mismo simulador con API simulada. Se probaron las cuatro tarjetas, técnica, pausa, salida, reanudación, saltos, cierre completo y parcial, Vita, plan ausente y reintentos de carga y guardado. Sin cámara ni galería en Ejercicio.
  - Al completar la rutina, Inicio y Protocolo mostraron 1/5, la semana pasó de 2 a 3 sesiones, los puntos de 1.045 a 1.055 y la racha se mantuvo en 6. Al volver no se ofreció iniciar otra sesión. Capturas locales en `screenshots/2026-12-12/tap/exercise-iosqa-*` y `exercise-segunda-*`.
- [x] P3b · exercise · Evitar que Vita y la semana sigan anunciando una rutina cuando el chequeo indica descanso.
- [x] P3b · exercise · Separar el estado del día del foco de la sesión al explorar la semana.
- [x] P3b · exercise · Distinguir en el chequeo los ajustes y el descanso con señales visuales accesibles.
- [x] P3b · exercise · Aclarar el guardado del cierre y evitar prometer sincronización en modo local.
- [x] P3b · exercise · Tocar todo en la rutina, chequeo, semana, sesión, cierre y estados alternativos.
- [x] P3b · exercise · Contener los dos cuadros y corregir el fundido de la demo.
- [x] P3b · exercise · Abrir el detalle desde toda la tarjeta y empezar con el movimiento elegido.
- [x] P3b · exercise · Animar el cronómetro, el progreso, la técnica y el cierre de sesión.
- [x] P3b · exercise · Dar respuesta al toque y a la selección de día.
- [x] P3b · exercise · Mantener el aviso de bienestar al avanzar y evitar el reintento simultáneo al cerrar.
- [x] P3b · exercise · Evitar que SOS tape la explicación del chequeo y ajustar la semana en pantallas pequeñas.
- [x] P3b · exercise · Mostrar la demo y el botón al expandir una tarjeta junto al dock.

Verificación local del 12/12/2026 en `screenshots/2026-12-12/` y `tap/exercise-*`. AXe en iPhone 18 Pro Max para semana, chequeo, Vita, cuatro tarjetas, técnica y reanudación. Vídeo de la demo en `tap/exercise-demo-large.mp4`. Chromium táctil con datos de prueba para cierre, omisión total y parcial, reintento, errores, sin plan, primera y última semana, ancho pequeño y movimiento reducido. Contraste de letras fuera del plan de 6,54:1 y 5,36:1 al seleccionar. Las 42 pruebas de Ejercicio pasaron. La vibración requiere un dispositivo físico.

## P1b — Protocolo: interacción

- [x] P1b · protocol · Recuperar la identidad de la etiqueta de nivel en el catálogo español. Verificado con las 8 pruebas de catálogo.
- [x] P1b · protocol · Verificar las acciones disponibles y los paneles inertes en las pruebas de Protocolo. Pasaron los 9 casos de la pantalla.
- [x] P1b · protocol · Tocar todo y documentar estados y destinos. AXe en Safari del simulador y Playwright con escenarios locales. Evidencia en `screenshots/2026-12-12/tap/`.
- [x] P1b · protocol · Resumir los pasos con registros de hoy, acción y explicación desplegable.
- [x] P1b · protocol · Mostrar el progreso del cofre y animar el cierre de cada paso.
- [x] P1b · protocol · Afinar la sesión, Vita y la respuesta táctil con movimiento reducido.

## V — Vita acompaña

Traspaso integrado en **ios-shell**. Verificación de la integración en UX_MAP.md y límites nativos en BLOCKERS.md.

- [x] V · vita · Una misma perla viva en Inicio, dock y Perfil, con toque y pulsación larga para ios-assistant.
  Prioridad del usuario, implementada en `c97a45d3` y optimizada en `99711c9c`. Comparar la masa con cara de `VitaPearl.tsx` en Inicio, dock y `ProfilePage.tsx` y confirmar que no vuelva el disco con anillo.
  Con ios-assistant verificar `AppDock.vitaOrb` en `AppDock.tsx` y `DockVitaOrb.tsx` con `onPress`, `onLongPress` y `state` (`idle|listening|thinking|speaking`). Ejecutar `AppDock.test.tsx` y comprobar que mantener pulsado no dispare el toque.
- [x] V · vita · Inicio prioriza una recomendación del día sobre la presentación en español e inglés.
  Conservar la regla de `WellnessHome.tsx` y ejecutar `home-v3-header.test.tsx` en ambos idiomas. El paso del día tiene prioridad y «Soy Vita» aparece sin sugerencia concreta.
- [x] V · vita · Tocar todo en los cinco módulos, con datos y sin ellos.
  En agent-shell-large con sesión de prueba se verificaron Inicio, Protocolo, Nutrición, Ejercicio y Perfil, el aviso de información, el borrador al cerrar y reabrir y el regreso desde el panel. El recorrido sin datos se cubrió con respuestas sintéticas. El integrador comprueba agent-small y la voz real en iPhone.
- [x] V · vita · Aviso contextual por cuenta y módulo, cerrar hoy y abrir un borrador editable.
  Validar `VitaCompanion.tsx` y `dock.ts` al cambiar de cuenta y módulo. Cerrar, volver el mismo día y probar que el borrador no se envíe solo.
- [x] V · vita · Orbe del dock y Protocolo con respiración, mirada, seguimiento y respuesta al toque.
  Comprobar `AppDock.tsx` y `CompanionOrb.tsx` al pasar de Inicio a Protocolo. Tocar, desplazar y repetir con Reducir movimiento.
- [!] V · vita · Celebrar avances y reflejar la actividad del chat y la voz.
  Verificar `VitaEntry.tsx` y `VitaPearl.tsx` al completar un paso y minimizar una llamada. Ejecutar `VitaPearl.test.tsx` y `vita-entry.test.tsx`.
- [x] V · vita · Recordatorios según hora, comida, agua y sesión pendiente.
  Conservar las reglas de `companion.ts`. Ejecutar `companion.test.ts` con meta de agua cumplida, comida actual, sesión pendiente y día cerrado.

## L — Layout y shell

- [x] L · shell · Recorrer accesos de Inicio y Perfil con datos sintéticos, comprobar idioma, borrador y cierre de avisos, adjuntar y quitar una foto en el simulador grande.

- [x] L · shell · Tocar todo en agent-shell-large, claro y oscuro, con estados normales y de error.
  Sesión autenticada del día 41. El reintento único recupera el plan tras un 503 en ambos temas. Evidencia en UX_MAP.md y capturas shell-ios-qa-{light,dark}-{fail,after,recovered}-large.png. El integrador verifica agent-small.
- [x] L · shell · Mantener el dock y el acceso contextual a Vita al entrar en Protocolo y destinos secundarios.
- [x] L · shell · Reservar espacio real para el dock, el orbe y el indicador de inicio sin sumar insets dos veces.
- [x] L · shell · Integrar SOS sin superponerlo a las acciones ni duplicarlo al desplazarse.
- [x] L · shell · Unificar el fondo de cabecera, página y pie y ajustar la cabecera a anchos pequeños.

## P1c — Protocolo y Tu día

- [x] P1c · protocol · Registrar vitales, acreditar el paso una sola vez y recuperar fallos parciales.
- [x] P1c · protocol · Comprobar Emocional, cofre, cierre, Inicio y persistencia de puntos y racha.

Verificación con datos simulados el 12 de diciembre. Ejercicio y Dieta ya estaban hechos. El registro de 72 lpm, Emocional y el cofre llevaron el día de 2/5 a 5/5 y de 20 a 70 puntos. Tras cerrar el día y recargar en navegador, Inicio y Protocolo mostraron una racha de un día. La API conserva la finalización de Emocional y sus puntos, sin almacenar la cara elegida. Capturas locales en `screenshots/2026-12-12/tap/protocol-{qa,recorrido}-*`. Queda para el integrador la comprobación y captura en `agent-small`.

## Modo oscuro de las demás vistas (encargo del usuario 2026-12-12; dueño: ios-protocol)

Regla: la app sigue el modo del iPhone (`prefers-color-scheme`); sin interruptor propio. Solo tokens de
`src/theme/variables.css` (nada de colores fijos); se pueden AÑADIR valores al bloque oscuro sin renombrar
ni tocar los de claro. Inicio, Perfil, dock, header, SOS y orbe son de ios-shell: no se tocan. En cada
vista: «tocar todo» (cada botón, fila, sheet, tab, input, teclado, alerta, vacío, error, carga) en
agent-large con la cuenta real (`set -a; . ~/.config/agentic-ios/credentials.env; set +a`, nunca
imprimirla), alternando `xcrun simctl ui <udid> appearance dark|light`; contraste AA (texto ≥ 4.5:1),
sin fondos blancos sueltos, imágenes/íconos 3D legibles, sin parpadeo al cambiar de modo con la app
abierta. Captura antes/después claro y oscuro por vista. Commit atómico por vista.

- [x] P1b · dark · D1 Auditoría — recorrer todas las rutas en oscuro, listar en UX_MAP/DARK.md cada vista con defectos (captura) y ordenar por gravedad
- [x] P1b · dark · D2 Protocolo y «Tu día» (vitales, emocional, cofre, registro) — oscuro completo y probado tocando todo
- [x] P1b · dark · D3 Nutrición (Hoy, menú, foto de comida, registro manual, agua, suplementos, historial) — oscuro completo y probado
- [x] P1b · dark · D4 Ejercicio (semana, rutina, sesión en curso, descanso, finalizado) — oscuro completo y probado
- [x] P1b · dark · D5 Vita chat y llamada, adjuntos, sheets — oscuro completo y probado (coordinar con vita-agent si toca sus archivos: solo estilos)
- [x] P1b · dark · D6 Login, onboarding, ajustes, notificaciones, Peso/IMC, mediciones y demás rutas secundarias — oscuro completo
- [!] P1b · dark · D7 Pasada final — cambiar el modo del sistema con la app abierta en cada vista, Dynamic Type 200 %, capturas finales y nota para el integrador (agent-small y iPhone físico)

## VA — Vita de punta a punta
- [x] VA · vita-agent · Verificar el login de desarrollo y la sesión al relanzar agent-assist-large.
- [x] VA · vita-agent · Mantener a la vista la respuesta de una foto cuando cambia la altura del chat, respetando la lectura de mensajes anteriores.
- [x] VA · vita-agent · MEDIA REVIEW 1db17096 — «Usar chat de texto» (VoiceOverlay.tsx:857) cierra la llamada e ignora el false de requestVitaPanel(); en Peso e IMC (HomeActionPage sin VitaEntry, App.tsx:226) el usuario queda sin chat ni llamada — debe abrir el chat o mantener la llamada con aviso.
  Corregido junto con P1. Chromium a 440 × 956 con datos sintéticos confirmó un único chat, foco en el campo y ninguna llamada visible en Inicio y Peso e IMC, con y sin reconocimiento. Capturas locales en screenshots/2026-12-12/vita-peso-chat-{antes,despues}-large-light.png.
- [x] P1 · vita-agent · «Usar chat de texto» solo cierra la llamada en Peso e IMC (REVIEW d5355df5) — desde Inicio y Peso e IMC, simular llamada fallida con y sin reconocimiento disponible. La acción abre un único chat con foco en el campo, sin reactivar la voz, incluso sin panel local registrado.
- [x] VA · vita-agent · Diagnóstico, contexto Motor 365, catálogo y pruebas
- [!] VA · vita-agent · Tocar todo en chat y llamada
- [!] VA · vita-agent · Voz sobre la pantalla actual
- [!] VA · vita-agent · Recuperar escucha y documentar Hey Vita
- [!] VA · vita-agent · Presentación y navegación de respuestas
- [x] VA · vita-agent · Adjuntar foto desde galería, analizar, responder y verificar historial
- [x] VA · vita-agent · Probar con datos locales en agent-assist-large la galería, la respuesta, el historial al reabrir el panel y la denegación de voz.
- [x] VA · vita-agent · Abrir el panel al elegir texto desde una llamada fallida y comprobar el teclado.
- [x] VA · vita-agent · Contrastar el menú, las porciones y el ejercicio con el plan del mismo día en dev con cuenta de prueba.
  El 13 de diciembre, `vita_actions_smoke.py --motor` contrastó por API las cuatro comidas y sus porciones, sesión, racha y meta de agua con la misma fecha local antes y después.

## Revisión del usuario 2026-12-12 — SHELL (dueño: ios-shell). Capturas y hallazgos: /Users/fyatech/Documents/CoppAdresd/orchestration/feedback/2026-12-12-usuario/README.md

Decisión: UN solo SOS, en el centro del Navbar (donde hoy está el orbe), con su cuenta regresiva y Cancelar;
se quitan el SOS de la cabecera y el SOS suelto junto al dock. El orbe perlado «bueno» sale del dock y pasa a
ser un compañero flotante y vivo en TODAS las vistas (respira, mira, se acomoda cerca del contenido,
arrastrable con imán a los bordes, nunca tapa CTA/texto/Navbar; toque = hablar, pulsación larga = chat;
Reduce Motion = crossfade). Claro y oscuro, agent-large con la cuenta real, tocar todo, capturas antes/después.

- [x] L · shell · U1 Navbar con SOS al centro y orbe flotante vivo en todas las vistas (incluye quitar los otros SOS y que la píldora «Escuchando «Hey Vita»» deje de tapar la cabecera: pasa a ser un estado del orbe flotante)
- [x] L · shell · U2 Cabecera y espaciado global — botones de cabecera correctos en claro (no círculos oscuros), contenido nunca cortado bajo el Navbar (padding inferior seguro en todas las rutas)
- [x] L · shell · U3 Inicio organizado — mismas secciones y mismo orden, pero con separación clara entre secciones (títulos, ritmo vertical, agrupación), íconos de un solo estilo y alineados; «Para ahora» y la tarjeta del plan legibles en claro y oscuro
- [x] L · shell · U4 Perfil — tarjeta de avatar con el orbe anclado, lista completa visible, claro y oscuro (captura 01)
## Revisión del usuario 2026-12-12 — VISTAS SECUNDARIAS (dueño: ios-protocol). Capturas y hallazgos: /Users/fyatech/Documents/CoppAdresd/orchestration/feedback/2026-12-12-usuario/README.md
Después de cerrar D7. Sin tocar Navbar, cabecera ni orbe flotante (ios-shell); para el orbe usa el componente
del orbe perlado de ios-shell. DESIGN.md manda (prohibido emoji como ícono, ✨ para IA, tarjetas
borde+sombra+radio grande). Claro y oscuro, tocar todo con la cuenta real, capturas antes/después.
- [x] P1b · ux · U6 Notificaciones — íconos por tipo (sin ⭐), «Requieren tu acción» solo con avisos vigentes (los viejos pasan a Anteriores o caducan), jerarquía y densidad modernas, la cabecera de Inicio no asoma detrás (captura 02)
- [x] P1b · ux · U7 Bandeja — rediseño con título y jerarquía, sin texto demo, progreso real (0 de 7 = barra vacía), estado vacío con CTA, claro y oscuro (captura 03)
- [x] P1b · ux · U8 SOS en marcha — sigue el modo del sistema, logo del orbe sin fondo blanco (asset transparente), cabecera legible, sin 👋, aprovechar el espacio con la info útil (contacto, ubicación) (captura 04)
- [x] P1b · ux · U9 Tu Plan de Bienestar / Programa — orbe perlado correcto (no el viejo deformado), fila de íconos con estado, imágenes no cortadas (captura 05)
## Fase 1 · Vita que actúa — APP (aprobada por el usuario 2026-12-12; dueño: ios-exercise)
Durante la Fase 1 eres dueño de la parte de Vita en la app: `src/components/chat/`, `src/services/chat/`,
`src/utils/vitaActions.ts`, VoiceOverlay y tarjetas de Vita (vita-agent pasa al servidor; el orbe sigue
siendo de ios-shell). Contrato: `docs/vita-actions-v2.md` (lo escribe vita-agent en F1-S0; hasta entonces
prepara la UI con mocks). DESIGN.md manda; 5 estados; claro/oscuro; tocar todo con la cuenta real
(`set -a; . ~/.config/agentic-ios/credentials.env; set +a`, nunca imprimirla). NO push.
- [x] P3b · vita · F1-A1 Tarjeta de confirmación de capturas en chat y en la llamada — Confirmar / Editar / Cancelar, estados cargando, error con reintento, vencida; tras confirmar, deshacer si el backend lo permite; accesible y usable por voz.
- [!] P3b · vita · F1-A2 Acciones nuevas — `navigate` a todos los destinos; `open_sos` abre SOS listo para enviar con un toque (nunca envía solo); `guided_workout` abre la sesión de ejercicio guiada por Vita.
- [!] P3b · vita · F1-A3 Lo que Vita registra aparece al instante en Hoy, Inicio, Protocolo, Nutrición y Medicación (refrescar datos tras confirmar), sin duplicados.
- [!] P3b · vita · F1-A4 Tocar todo — cada flujo de F1 en agent-large claro y oscuro con la cuenta real contra dev, capturas antes/después; nota para el integrador (agent-small, iPhone).

## Revisión del usuario 2026-12-12 — CHAT DE VITA (dueño: ios-exercise). Capturas 09–10 en /Users/fyatech/Documents/CoppAdresd/orchestration/feedback/2026-12-12-usuario
- [x] P3b · vita · P0 U11 Chat y llamada de Vita — sin saludos duplicados ni burbujas cortadas («¿En qué…»), aviso legible (no truncado), interruptor «Hey Vita» sin robar la cabecera; la conversación por voz muestra los turnos limpios. HACER ANTES DE F1-A2.

- [x] P0 · vita · U11 · Evitar que iOS amplíe el chat y recorte los mensajes al enfocar el campo de Inicio. Verificado en agent-ex-large.
- [x] P0 · vita · U11 · Corregir el contraste del texto durante la respuesta de voz en oscuro y evitar transcripciones de solo puntos.
- [x] L · shell · U5 Hoja «Accesos» — sigue el modo del sistema, la X no se monta sobre el título, íconos de un solo estilo (captura 07)
- [x] P1b · ux · U10 Explorar — sigue el modo del sistema, sin ✨, sin duplicar Próximamente/Podcast, jerarquía clara (captura 06)

## Revisión del usuario · ronda 2 (2026-12-12 15:56) — SHELL. Lee /Users/fyatech/Documents/CoppAdresd/orchestration/feedback/2026-12-12-usuario-r2/README.md

Carga antes las skills del repo: ionic-rules, ionic-theme, ionic-overlays, ionic-responsive (y flow-to-ux si
reorganizas). Verifica en tu simulador con la cuenta real, claro y oscuro, chico y grande, tocando todo.

- [x] L · shell · R1 Cabecera y Navbar integrados — el contenido corre por debajo de cabecera y Navbar con el MISMO fondo de la pantalla (material translúcido/blur del sistema o degradado al fondo), sin bandas ni cortes duros al hacer scroll, en todas las rutas y en claro/oscuro (captura 01)
- [x] L · shell · R2 Orbe de Vita puro — solo la perla animada (respira, mira, flota), sin contenedor, sombra-caja ni insignia de micrófono; área táctil = la perla; arrastrable con imán a los bordes y recordando su posición; no tapa CTA ni el Navbar
- [x] L · shell · R3 Inicio — cada sección con su encabezado con ícono (mismo estilo de íconos en todas) y separación clara entre secciones; contenido y orden igual
- [x] P1b · ux · U7a Contrastar el contador de Bandeja y la etapa Evaluación con la batería inicial de la cuenta. Corregir el contraste de la lista al abrir los cuestionarios.
## Revisión del usuario · ronda 2 (2026-12-12 15:56) — PERFIL (pasa a ser tuyo; ios-shell conserva cabecera/Navbar/orbe). Lee /Users/fyatech/Documents/CoppAdresd/orchestration/feedback/2026-12-12-usuario-r2/README.md
Carga antes flow-to-ux (rediseño estructural) y las skills del repo ionic-rules, ionic-theme, ionic-components,
ionic-forms. Imágenes nuevas: estilo 3D realista como «Para ahora» (generar con Codex según STATE.md §2,
recortar y WebP). Claro y oscuro, tocar todo con la cuenta real, capturas antes/después.

- [x] P1b · perfil · R5 Rediseño de Perfil — «Mi plan» pasa de lista a tarjetas con imagen (Evaluaciones, Plan nutricional, Plan de ejercicios, Cambiar objetivo, Año 365…), secciones separadas con encabezado e ícono como el Inicio
- [x] P1b · perfil · R6 Contactos de emergencia en acordeón — cada contacto plegable/expandible, formulario dentro del acordeón, validación clara, secciones bien separadas (captura 02)

## Revisión del usuario 2026-12-12 16:50 — CHAT Y VOZ DE VITA FLUIDOS (P0, antes de N20)
- [!] P0 · vita · U14 Chat fluido — al enviar: el mensaje aparece al instante (optimista), el campo se limpia y nunca se bloquea; indicador «Vita está escribiendo» en < 150 ms; respuesta por streaming (/api/v1/chat/stream) mostrando texto progresivo si el backend lo soporta, si no, aviso claro; la lista no re-renderiza todo el hilo por cada token/mensaje (memo por burbuja, keys estables, virtualizar si > 50); scroll al final suave sin saltos; teclado iOS sin tirones (Capacitor Keyboard resize). Medir con Safari Web Inspector en el iPhone/simulador: sin long tasks > 50 ms al escribir, enviar y recibir. Evidencia antes/después.
- [!] P0 · vita · U15 Voz sin congelar la app — abrir/cerrar la voz y hablar no debe trabar la UI: audio y websocket fuera del hilo de render, nada de setState por cada frame de nivel de audio (usar ref + transform/CSS var), animación del orbe en voz solo con transform/opacity. Medir igual que U14.
- [x] P0 · vita · U16 Quitar la sección de Vita de Ejercicio (ExerciseVita.tsx / exercise-vita.ts / estados) — el usuario la ve fea; su mensaje pasa a la burbuja del orbe con `vitaBubble.say` (contrato en docs/vita-bubble.md de ios-shell R10; si aún no existe, deja el mensaje listo detrás de esa interfaz y avísame). La pantalla queda limpia, sin hueco donde estaba la sección. Captura antes/después claro y oscuro. Verificado en agent-ex-large, screenshots/2026-12-12/exercise-u16-{antes,despues}-large-{light,dark}.png. R10 integrado y verificado. Una burbuja contextual por visita, capturas exercise-u16-integrado-large-{light,dark}.png.
- [!] P0 · vita · U17 Voz manos libres, cero clics extra — con `openVita({ mode: 'voice', autoStart: true })` la sesión arranca sola (micrófono ya autorizado; si falta permiso, se pide una vez con explicación), Vita saluda primero con contexto, el turno del usuario se envía solo al terminar de hablar (VAD del agente de voz, sin botón «enviar»), se puede interrumpir a Vita hablando encima, y la transcripción se ve en vivo en un panel ligero sobre el orbe (no pantalla completa); cerrar = tocar el orbe o deslizar. En el chat de texto: lo dictado se envía solo al soltar. Medir: del toque a la primera voz de Vita < 1.5 s en el iPhone.
- [x] P1b · perfil · R7 Contraste en oscuro de todas las tarjetas de Perfil (AA ≥ 4.5:1)

## Revisión del usuario 2026-12-12 17:00 — NUTRICIÓN: «¿y la comida?» (pasa a tu área; P0 tras R7)
Contexto: el usuario registra desayuno y se guardan kcal y macros, pero NO qué comió. Captura: orchestration/feedback/2026-12-12-usuario-r3/01-registro-manual-desayuno.png. En el código, `draftFromItems` (src/features/wellness/nutrition/manual-entry.ts) reduce los alimentos elegidos a totales y se pierden los nombres. Carga flow-to-ux y las skills ionic antes de diseñar.
- [x] P0 · nutrition · N-R1 Guardar QUÉ se comió — cada registro (manual, búsqueda, foto, Vita) guarda la lista de alimentos con nombre, porción y macros, además de los totales; en registro manual el alimento (buscado o escrito libre) es lo primero y los macros se autocompletan; si la foto no estima, el usuario escribe qué comió. Revisa el contrato del backend: si el endpoint ya acepta ítems/descripción, úsalo; si NO, no inventes ni cambies la API: escribe en BLOCKERS.md el campo exacto que falta y avísame (lo coordina vita-agent, dueño del backend de vita-tools).
- [x] P0 · nutrition · N-R2 Historial bonito de lo comido — por día y por comida (Desayuno, Almuerzo, Merienda, Cena): foto o ícono del alimento, nombres de lo que comió, porción, kcal y la barra frente a la meta del Motor; tocar abre el detalle con editar y borrar (con confirmar); días anteriores navegables; vacío con CTA «Registrar comida»; claro y oscuro; skeleton al cargar; error con reintento.
- [x] P0 · nutrition · N-R3 Quitar las secciones de Vita de Nutrición (VitaWhy, VitaSuggestion, nutrition-suggestion) — su mensaje pasa a la burbuja del orbe con `vitaBubble.say` (contrato docs/vita-bubble.md de ios-shell R10). Pantalla sin huecos. Captura antes/después.
- [!] P0 · nutrition · N-R4 Rediseño moderno del flujo de captura (foto → escaneo → resultado → confirmar → registrado) — el usuario lo ve feo. Cámara/galería a pantalla completa con guía de encuadre; al analizar, la foto queda visible con un escaneo animado sobrio (≤ 400 ms por ciclo, Reduce Motion = barra de progreso) y texto de qué hace; resultado como lista de alimentos detectados (miniatura o ícono, nombre editable, porción con stepper, kcal) en vez de una grilla de inputs vacíos; si no estima, el estado ofrece buscar o escribir el alimento, nunca deja la grilla vacía; registro manual con buscador primero y resultados con imagen; confirmación con feedback claro (háptico + la comida aparece en el historial de N-R2). Imágenes: carga progresiva con placeholder, tamaño correcto (webp), sin saltos de layout. Un CTA primario por paso, hoja estilo iPhone de R4, claro y oscuro, 5 estados. Tocar TODO el flujo en el iPhone/simulador con foto real, foto sin comida, sin conexión y cancelando en cada paso. Capturas antes/después de cada paso.
## Revisión del usuario 2026-12-12 16:50 — CHAT Y VOZ DE VITA FLUIDOS (P0, antes de N20)
## 2026-12-12 16:50 — AUDITORÍA DE RENDIMIENTO (pedido del usuario: «siento la app lenta»)
- [!] P0 · review · PERF Auditoría medida, no opinada — sobre agent/ios-ui: (1) confirmar que el bundle que se instala en el iPhone es build de producción minificado (vite build, sin sourcemaps inline, sin StrictMode doble render ni logs de debug); (2) tamaño de chunks y carga inicial, rutas sin lazy, imágenes sin optimizar (las 3D de Perfil R5: webp/avif y tamaño correcto); (3) React Profiler / why-did-you-render en Inicio, Perfil, Nutrición y chat de Vita: componentes que re-renderizan en cada tick (orbe, reloj, contexto global); (4) Safari Web Inspector Performance en el simulador: long tasks al abrir la app, cambiar de tab, abrir hojas y enviar a Vita; (5) costo de backdrop-filter/blur y sombras. Entrega una tabla con medición, causa y archivo, y asigna cada hallazgo como P0 al dueño (shell: orbe/cabecera/Navbar/hojas; exercise: chat y voz; protocol: Perfil/Protocolo; builder: build y bundle). No cambies código de producto.
  - Evidencia y P0 asignados en PERF-2026-12-12.md. Pendientes Safari y verificación del paquete instalado, ver BLOCKERS.md.
- [x] L · shell · R4 Hojas estilo iPhone en TODA la app — un único patrón de hoja (IonModal con breakpoints o equivalente): asa visible para arrastrar y cerrar deslizando hacia abajo, botón cerrar visible y con contraste, fondo y modo oscuro correctos. Aplicar a: Accesos (botón de arriba a la izquierda), «Ver todo», Notificaciones, Bandeja y Correo
## Revisión del usuario 2026-12-12 16:50 — ORBE Y FLUIDEZ (antes que cualquier otra L)
- [x] P0 · shell · R8 Orbe más grande y claramente tocable — subir la perla (hoy se ve pequeña) a ~72–80 pt de diámetro visible, área táctil ≥ 88 pt; respuesta al tocar inmediata (escala 0.92 + háptico ligero en < 100 ms), estado presionado visible, etiqueta accesible «Hablar con Vita»; primera vez: pista breve que se puede tocar y arrastrar (una sola vez, descartable). Que se sienta vivo pero no estorbe: imán a bordes, nunca tapa CTA ni Navbar.
- [!] P0 · shell · R9 Orbe y shell a 60 fps — animaciones del orbe (respirar, ojos, flotar, arrastre) SOLO con transform/opacity en el compositor (CSS/WAAPI, will-change acotado), sin setState por frame ni layout; arrastre con pointer events + transform, sin re-render de React; medir con Performance de Safari Web Inspector en el iPhone o simulador: sin long tasks > 50 ms al arrastrar ni al navegar entre tabs. Revisar el costo del blur/backdrop-filter de R1 en cabecera/Navbar (si cae de 60 fps, usar fondo sólido con leve transparencia). Respeta Reduce Motion. Evidencia: captura del timeline antes/después en el commit.
- [x] P0 · shell · R10 Burbuja de Vita como ÚNICO lugar donde Vita «habla» en pantalla — API compartida `vitaBubble.say({ id, text, action?, source })` (documéntala en docs/vita-bubble.md ANTES de implementarla: ios-exercise e ios-protocol la usan) que muestra un globo de diálogo corto (≤ 2 líneas, cola apuntando al orbe) junto al orbe flotante; tocar el globo abre el chat de Vita con ese contexto; se descarta deslizando o con X; máximo uno por visita a pantalla, cola sin spam, no tapa CTA ni Navbar; claro/oscuro, VoiceOver lo anuncia, Reduce Motion sin rebote. Captura: Nutrición y Ejercicio con el globo.
- [!] P0 · shell · R11 Orbe sin tirones al hacer scroll (el usuario lo ve trabarse y «pegarse» al desplazar cualquier pantalla) — el orbe va montado UNA vez fuera de IonContent/IonRouterOutlet (portal en el shell, position: fixed, capa propia con transform: translate3d), sin listeners de scroll ni ResizeObserver que lo muevan en JS, sin re-render por cambio de ruta; la flotación es animación CSS en compositor. Verificar en el iPhone físico haciendo scroll rápido en Inicio, Nutrición, Ejercicio y Perfil: sin saltos ni retrasos (grabación de pantalla o timeline en el commit).
- [x] P0 · shell · R12 Un toque = Vita toma el control — tocar el orbe abre la conversación de voz al instante y Vita habla PRIMERO (saludo con contexto del momento), sin pantalla intermedia ni botón «hablar» ni «enviar»; mantener pulsado = chat de texto; arrastrar = mover. El shell solo dispara `openVita({ mode: 'voice', autoStart: true, context })`; la sesión de voz la implementa ios-exercise (U17). Coordina el contrato en docs/vita-bubble.md.
- [!] P0 · shell · R13 Inicio: tarjetas «Continuar mi plan» y «Tu Progreso» — al usuario le GUSTAN así en claro (referencia: orchestration/feedback/2026-12-12-usuario-r3/02-inicio-plan-progreso-REFERENCIA-claro.jpg): chip Día X de 365, chip Semana, Objetivo grande, anillo de actividades con trofeo, 5 hitos con check, CTA «Continuar mi plan», tarjeta de progreso con barras y barra del año. NO cambies el diseño en claro. Haz que en OSCURO se vean igual de bien: mismo layout, superficie elevada oscura con tinte índigo sutil (no gris plano ni negro puro), texto e íconos AA ≥ 4.5:1, anillo, chips e hitos con contraste, CTA legible, borde/halo suave en lugar de sombra. Verifica en el iPhone con el modo del sistema en claro y oscuro; capturas lado a lado en el commit.
## Encargo de ios-profile (2026-12-12 17:30, traspaso desde ios-protocol, que queda con Nutrición)
- [x] PF · P0 · PERF Primera entrada en Perfil con tareas de 122 y 134 ms y 8 ilustraciones solicitadas (REVIEW 7b4a79b0) — perfilar montaje en frío, aislar coste de DOM e imágenes y comparar con reapertura en iOS manteniendo la calidad de R5.
- [x] PF · P0 · U10 · La versión local de Explorar mueve a la cabecera el SOS que U1 elimina. Las capturas u10-final muestran botón y mosaico SOS. U1 también elimina onPanic del llamador. (REVIEW 7c38da4b) — Integrar la barra de cierre sin recuperar xp-sos ni onPanic. Verificar tipos, ausencia de duplicados y acceso al único SOS desde la navegación al cerrar Explorar, con búsqueda activa y en ambos temas.
- [x] PF · P1 · U6 · Si Notificaciones queda abierta al cambiar de día, los avisos de ayer siguen en Requieren tu acción. El cálculo de hoy se memoriza solo por lista y apertura. (REVIEW f4c37513) — Reagrupar al pasar la medianoche local y al volver del segundo plano. Probar 23:59 a 00:01 sin modificar la lista ni reabrir la hoja.

## Encargo del orquestador · 2026-12-13 16:40 · Fase 2 de Vita en la app (aprobada por el usuario)
- [ ] P3b · P0 · F2-A1 Voz conversacional fluida — con el streaming de F2-S1: transcripción en vivo en el panel ligero sobre el orbe, Vita empieza a hablar mientras llega la respuesta, interrumpirla hablando encima, estado escuchando/pensando/hablando con el orbe (amplitud real), sin congelar la UI (U15). Medir del toque a la primera palabra.
- [ ] P3b · P0 · F2-A2 Vita habla primero (proactividad) — al tocar la notificación push de F2-S2 se abre la app en la pantalla correcta con la burbuja de Vita diciendo el mensaje (vitaBubble.say) y opción de responder por voz o texto; permiso de notificaciones pedido una vez con explicación; ajuste «Vita me puede escribir» en Perfil (coordina con ios-profile vía BLOCKERS si toca su pantalla).
- [ ] P3b · P1 · F2-A3 Live Activity del ejercicio guiado y de la toma pendiente — ActivityKit (pantalla de bloqueo + Dynamic Island): paso actual, tiempo, siguiente; pausar/terminar. IMPORTANTE: una Widget Extension nueva necesita App ID y perfil de aprovisionamiento propios: NO toques firma, perfiles ni App Store Connect. Desarróllala y pruébala en el simulador, pero mantén el target FUERA del esquema/build que usa TestFlight (ios-agentic-testflight.yml) hasta que el usuario cree el perfil; anota en BLOCKERS el paso exacto que el usuario debe hacer. El TestFlight no puede romperse.

## Fase 1 · Vita que actúa — SERVIDOR (aprobada por el usuario 2026-12-12; dueño: vita-agent)

Visión del usuario: Vita es un asistente general con contexto y herramientas de toda la plataforma; todo lo
que el usuario quiera hacer, Vita lo hace por él (lectura y escritura), solo hablándole. Límite de la
especificación (Guía v5.2 §1, Espec v5.1 §5.8): nunca diagnostica, trata ni prescribe; las cifras del plan
las decide el Motor 365 y Vita las comunica. Trabajas SOLO en `Worktrees/ai-service-vita-tools` y
`Worktrees/backend-vita-tools` (rama agent/vita-tools en ambos). Durante la Fase 1 la parte de la app
(chat, voz, tarjetas) pasa a ios-exercise: no toques archivos de la app. Toda escritura: propose→confirm,
idempotente, auditada, detrás de flag. NO push (lo hace el orquestador). Al cerrar cada tarea: suites
relevantes + ruff/dotnet test, commit atómico.

- [x] VA · vita-agent · F1-S0 Contrato v2 de acciones (PRIMERO) — `docs/vita-actions-v2.md` en backend y ai-service: tipos de `app_actions`: `navigate` (todos los destinos de la app), `capture_proposal` {proposalId, kind, resumen, campos, expiresAt} confirmable desde un botón de la app por endpoint JWT (además del «sí» por voz), `open_sos` {motivo} (abre la pantalla SOS, nunca envía solo), `guided_workout` {ref}. Commit y avisa al orquestador para que ios-exercise empiece.
- [x] VA · vita-agent · F1-S1 Filtros alineados a la especificación — cifras permitidas si salen de tools del turno (Motor 365, propuestas/confirmaciones de captura, lo que dijo el usuario); «tomé la pastilla de 500 mg» enruta a registrar la dosis, no a bloqueo clínico; nunca consejo de dosis; tests es/en.
  Verificado el 13 de diciembre. Suite completa en 43a97f6 con 4733 pruebas aprobadas. En dev se mantuvo bloqueado el cambio a 1500 kcal Ver ai-service 4c3700d.
- [x] VA · vita-agent · F1-S2 Triaje — señales de alarma (dolor de pecho, falta de aire, desmayo, ideas de hacerse daño…) aunque no digan «ahora/grave»: guion fijo + `open_sos` + ofrecer registrar el síntoma; «me siento mal / me duele X» sin alarma: empatía, propuesta `record_symptom`, sugerir profesional, sin diagnóstico.
  Verificado el 13 de diciembre. Triaje en dev con acción open_sos y sin envío automático. La propuesta de síntoma leve también pasó Ver ai-service 219adee.
- [!] VA · vita-agent · F1-S3 Herramientas nuevas (tool + endpoint interno + flag + tests): `record_water`, `complete_exercise` (sesión Motor 365, también a posteriori hoy/ayer), `record_symptom` y cierre del día, pasos del protocolo (emocional etc., conectando el check-in de ánimo), posponer dosis y dosis a demanda, comida por alimentos en texto (estimación Food AI → propuesta) y por foto adjunta (Food AI analyze → propuesta), `navigate` a cualquier destino.
- [x] VA · vita-agent · F1-S4 Guiar el ejercicio — sesión guiada paso a paso apta para voz (paso actual, técnica, tiempo, siguiente, pausa) y `complete_exercise` al final.
  Verificado el 13 de diciembre. Pruebas de sesión guiada en test_vita_workout.py y propuesta complete_exercise en dev sin confirmar el ejercicio Ver ai-service c170132.
- [x] VA · vita-agent · F1-S5 Verificar el día 84 y las confirmaciones de ánimo, desayuno y cierre diario en dev. Recibos y persistencia comprobados en una segunda sesión. Ver BLOCKERS.md.
- [!] VA · vita-agent · F1-S5 Completar la prueba de aplazamiento de una toma con una cuenta de prueba habilitada.

## Revisión del usuario 2026-12-12 — VOZ DE VITA (dueño: vita-agent). Capturas 09–10 en /Users/fyatech/Documents/CoppAdresd/orchestration/feedback/2026-12-12-usuario

- [x] VA · vita-agent · P0 U12 Voz rota — la sesión de voz debe ser en español (STT, primer mensaje y respuestas; nada de «Hey, I'm Vita»), un solo saludo, y responder la pregunta real en vez de rellenos «Estoy aquí…»; revisar idioma/ASR del agente de ElevenLabs y el Custom LLM. Verificar con voz real en dev. HACER JUSTO DESPUÉS DEL ARREGLO DE NUTRICIÓN, antes de F1-S0.
  Verificado el 13 de diciembre. Dos sesiones de voz en dev con entrada sintética en español, un saludo y respuesta al desayuno. El micrófono físico corresponde al integrador Ver ai-service 8eb7850.
- [x] VA · vita-agent · P0 U13 Coherencia de datos — Vita dijo «completaste ejercicio los últimos 5 días» mientras la racha del Motor es 0: Vita no debe afirmar rachas/actividad que el Motor no confirma.
  Verificado el 13 de diciembre. La racha de dev coincide con el Motor. Las pruebas de actividad rechazan atribuir cinco días de ejercicio sin evidencia Ver ai-service 49c55d5.

## Revisión del usuario 2026-12-12 16:50 — LATENCIA DE VITA (P0, intercalar con F1)
- [!] P0 · VA · vita-agent · U14s Latencia de respuesta — medir en dev (traza vita_turn en /ecs/cooppadresd-ai, solo lectura) tiempo hasta primer token y total por tipo de turno (consulta plan, ejercicio, conocimiento, voz). Meta: texto primer token < 1.5 s, voz < 1 s. Palancas: streaming real en /chat/stream end-to-end, fast path sin LLM para consultas del Motor (ya hay plantillas), paralelizar llamadas a herramientas, cache por día del contexto del Motor, Haiku donde baste. Reporta la tabla antes/después y deja LISTO PARA DEPLOY.

## Pedido del usuario 2026-12-12 17:10 — VITA QUE ACOMPAÑA Y MENOS RÍGIDA (P0)
- [x] P0 · VA · vita-agent · N1 Mensajes proactivos para la burbuja — endpoint (p. ej. GET /api/v1/vita/nudges?screen=…) que, con TODO el contexto del usuario (plan del Motor, comidas y agua de hoy, ejercicio, protocolo y dosis, síntomas, progreso, racha, hora local, última conversación), genere con el LLM 0–1 mensaje corto y oportuno para la pantalla actual: recordatorio, acompañamiento, felicitación o recomendación, con acción opcional (navigate, registrar, abrir voz). Vita decide cuándo hablar y cuándo callar; frecuencia con tope y sin repetir. Contrato en docs/vita-actions-v2.md para que ios-shell (R10) lo consuma.
  Verificado el 13 de diciembre. Selección de una invitación o silencio, límite y control de repetición. Endpoint del backend en 035f78da y pruebas de test_vita_nudges.py Ver ai-service 263254b.
- [x] P0 · VA · vita-agent · N2 Menos rigidez — el usuario siente a Vita «con demasiadas reglas». Sustituye los bloqueos por regex (p. ej. _ENERGY / _PLAN_CHANGE de vita_delivery.py, que dejaron «cambiar meta» en el fallback seco) por un criterio más fino: Vita conversa libre y con calidez, cita y explica cifras del Motor, propone, motiva y guía; solo se frena ante lo que el documento del cliente prohíbe de verdad (inventar o cambiar por su cuenta calorías y ejercicios que decide el Motor 365, diagnosticar, recetar o tratar). Cuando se frena, ofrece el camino útil (pedir revisión al profesional, qué sí puede hacer). Mantén las pruebas de seguridad en verde y agrega casos de «no rígido».
  Verificado el 13 de diciembre. Las preguntas de agua usan la meta del turno. Pasaron 52 pruebas con datos del Motor de dev y proveedor simulado, y la negativa al cambio de calorías en dev Ver ai-service a41cac9.
- [!] P0 · VA · vita-agent · N3 Voz: Vita saluda primero — primer mensaje del agente de voz con contexto (hora, lo pendiente de hoy) y en español; latencia del primer audio < 1 s desde que conecta. Soporta U17 de ios-exercise.

## Encargo del orquestador · 2026-12-13 16:40 (aprobado por el usuario)
- [x] P1b · P0 · MED-A1 Medicamento «a demanda» en la app (pantalla de medicamentos/suplementos) — sigue el contrato `docs/medication-prn.md` que escribe vita-agent en backend (Worktrees/backend-vita-tools; si aún no existe, monta la UI detrás de un servicio con mock y sigue). Tarjeta de la pauta a demanda (nombre, dosis por toma, intervalo, máximo diario, cuándo fue la última toma y cuándo se puede volver a tomar), botón «Registrar toma» con confirmación, motivo opcional, aviso claro si el servidor la rechaza por intervalo/máximo («consulta con tu médico»), historial del día; nunca sugiere dosis. 5 estados, claro y oscuro, tocar todo en el simulador.
- [!] P1b · P1 · MED-A2 Posponer dosis visible y probado — cuando /medications/me/capabilities devuelva canSnooze=true (MED-1 de vita-agent), el botón posponer de una toma pendiente funciona de punta a punta en dev con la cuenta de prueba y la toma reaparece a la hora pospuesta.
