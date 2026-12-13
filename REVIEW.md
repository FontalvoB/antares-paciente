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

## 2fd11b29 fix(agents): fall back to pane input when waking the reviewer — revisado 2026-12-11 21:48

- [MEDIA] scripts/agents-watch.sh:72 — El respaldo envía un segundo Enter dos segundos después del primero. Si el panel cambia de estado, puede aceptar una opción distinta y el watcher avanza aunque el revisor siga detenido → enviar una sola confirmación y comprobar que el agente recibió la solicitud antes de actualizar last_review_head.

## d08c3457 docs(tasks): auditoría inicial — revisado 2026-12-11 21:48

- [MEDIA] e2e/ios-ui-shots.spec.mjs:156 — NutritionTabs usa historial y el recorrido busca history. El continue omite siempre la captura de Historial y el test pasa → usar historial y esperar el panel seleccionado antes de capturarlo.
- [MEDIA] e2e/ios-ui-shots.spec.mjs:121 — La captura cofre-listo ocurre después del bucle que pulsa también el cofre y puede mostrar la alerta de cofre abierto. Si el botón desaparece antes, el spec guarda igualmente dia-completo → verificar cada estado y capturar el cofre habilitado antes de pulsarlo.

## f9cf1da8 style(protocol): CTA sólido con radio del sistema — revisado 2026-12-11 21:48

- Sin hallazgos.

## bb0c1483 docs(tasks): CTA sólido del protocolo hecho — revisado 2026-12-11 21:48

- Sin hallazgos.

## 70761807 style(protocol): tamaños de texto en rem — revisado 2026-12-11 21:48

- [MEDIA] src/features/wellness/protocol/wellness-protocol.css:480 — Al duplicar el tamaño raíz, la cifra del anillo pasa de 22 a solo 28 px y su etiqueta de 13 a 16 px → escalar también el anillo o situar la etiqueta fuera cuando falte espacio.

## 8c52c7e5 docs(tasks): texto en rem del protocolo hecho; tarea de puente Dynamic Type — revisado 2026-12-11 21:48

- [MEDIA] TASKS.md:22 — La tarea de Dynamic Type figura completada aunque los tamaños usan rem literales y la captura fuerza el tamaño raíz en Chromium. El propio backlog deja pendiente que el WebView responda al ajuste de iOS → registrar como verificada la conversión a rem y mantener pendientes los tokens y la prueba al 200 % en agent-small.

## f9349beb fix(agents): detect an idle reviewer that herdr still reports as working — revisado 2026-12-11 21:48

- [MEDIA] scripts/agents-watch.sh:66 — Un fallo al leer el panel produce el mismo resultado que una lectura sin «esc to interrupt». El watcher puede enviar entrada a un revisor que sigue trabajando → conservar el estado working ante errores y exigir una señal positiva de espera antes de enviar el mensaje.

## 43cf49c4 feat(protocol): explica por qué importa cada paso — revisado 2026-12-11 21:59

- [MEDIA] src/features/wellness/protocol/WellnessProtocol.tsx:348 — Después de marcar un paso, la condición !step.done oculta su explicación y consejo incluso al desplegar la fila. La persona pierde la posibilidad de volver a consultarlos → mostrar StepWhy también en el detalle desplegado del paso hecho y verificar esa transición.

## 0ed94591 docs(tasks): por qué importa cada paso hecho — revisado 2026-12-11 21:59

- [BAJA] TASKS.md:23 — La tarea se marca completa para las filas desplegadas, pero la implementación excluye los pasos hechos → verificar una fila completada y mantener pendiente ese caso hasta corregirlo.

## 83718121 test(protocol): capturas de Historial y del cofre listo fiables — revisado 2026-12-11 21:59

- [MEDIA] e2e/ios-ui-shots.spec.mjs:116 — Mientras falten pasos, el botón se llama «Cofre bloqueado». isEnabled() espera a que aparezca «Abrir mi cofre» antes de que el bucle pueda completar el paso que lo desbloquea. Cada vuelta consume el timeout de acción de 8 s → avanzar mientras haya un paso ordinario visible y reservar toBeEnabled() para la comprobación final.

## 29f2244a docs(agents): redesign brief and simulator touch automation via AXe — revisado 2026-12-11 21:59

- [BAJA] docs/agents/redesign-brief.md:24 — La ruta de AXe fija un identificador de caché de npx propio de una instalación. En otra máquina o tras reinstalar puede dejar de existir → localizar el binario en el paquete instalado y verificar que sea ejecutable antes de usarlo.

## 1faa0163 docs(protocol): mapa UX y plan de rediseño — revisado 2026-12-11 21:59

- [MEDIA] TASKS.md:49 — R5 sustituye la tarea de háptica, pero pierde su criterio de prueba unitaria. Las capturas del simulador tampoco verifican qué llamada háptica se emite → incluir en R5 la prueba que distingue paso ordinario, apertura del cofre y cierre.

## 991778dd feat(protocol): identidad visual por paso — revisado 2026-12-11 22:20

- Sin hallazgos.

## e87941c7 feat(protocol): rediseño de la pantalla del protocolo diario — revisado 2026-12-11 22:20

- [ALTA] src/features/wellness/protocol/WellnessProtocol.tsx:361 — Si el check-in del Motor ya está registrado y quedan pasos pendientes, la cabecera dice «Día cerrado», pero FocusCard recibe el siguiente paso. Muestra una acción deshabilitada y oculta «Ver cierre del día», que antes seguía accesible → priorizar closed en la tarjeta y la lista y probar un día cerrado con 3/5 y Motor vinculado.
- [MEDIA] src/features/wellness/protocol/WellnessProtocol.tsx:904 — La semana se calcula con el lunes del dispositivo, mientras hoy se identifica con la fecha del servidor. Si el teléfono ya está en lunes y el programa sigue en domingo, desaparece hoy y se muestra la semana siguiente → derivar el lunes de todayIso y probar el cambio de semana entre zonas.
- [MEDIA] src/features/wellness/protocol/protocol-screen.css:80 — Al 200 %, los topes de 36 y 16 px impiden duplicar la cifra y la etiqueta del anillo → adaptar el tamaño del anillo o mover el texto al exterior para que ambos escalen.

## 9c8e7772 test(protocol): escenarios de estado y capturas del rediseño — revisado 2026-12-11 22:20

- [MEDIA] e2e/protocol-states.spec.mjs:66 — El escenario de error captura la pantalla y termina incluso si la app muestra 0/5 o un skeleton → esperar el mensaje y Reintentar, y comprobar que el anillo queda oculto.
- [MEDIA] e2e/fixtures/protocol-states.mjs:92 — Cada POST de cierre suma otros 20 puntos, incluso cuando el día ya estaba cerrado. El fixture también admite abrir el cofre antes de los cuatro pasos → reproducir las reglas del contrato y comprobar el saldo al repetir un cierre.

## af1ee565 docs(tasks): rediseño del protocolo R1–R5 hecho — revisado 2026-12-11 22:20

- Sin hallazgos.

## 8c0dd4af style(protocol): retira las reglas del protocolo antiguo — revisado 2026-12-11 22:20

- Sin hallazgos.

## 1220a4f6 docs(agents): product north star for protocol, nutrition and exercise — revisado 2026-12-11 22:20

- Sin hallazgos.

## d2b9ce78 docs(agents): point prompts to the north star — revisado 2026-12-11 22:20

- Sin hallazgos.

## 7b3ca0be feat(home): la entrada al protocolo nombra el paso de ahora — revisado 2026-12-11 22:20

- Sin hallazgos.

## 458e945f docs(tasks): P1–P3 reescritas según el norte de producto — revisado 2026-12-11 22:20

- [MEDIA] TASKS.md:51 — R7 da por transferido a P4 el solape del SOS con «Actividades completadas», pero la tarea P4 solo comprueba alertas y modales. La captura citada es large → conservar una comprobación abierta de Inicio en small con el botón visible y accionable.

## 59e8a727 fix(protocol): el progreso cuenta los pasos para abrir el cofre — revisado 2026-12-11 22:20

- Sin hallazgos.

## 6969bf29 docs(tasks): S1 hecha — revisado 2026-12-11 22:20

- Sin hallazgos.

## ca4c8cfb feat(assets): module illustrations for exercise sessions and meals — revisado 2026-12-11 22:20

- Sin hallazgos.

## ac9ae023 feat(protocol): el verbo de cada paso lleva a su acción — revisado 2026-12-11 22:30

- [ALTA] src/features/wellness/protocol/WellnessProtocol.tsx:84 — Una cuenta con recompensas y sin plan Motor vinculado pierde la vía para completar Dieta. Se elimina la confirmación manual y WellnessDiet solo envía el paso al servidor con motor.kind === "ready". La persona queda sin acceso al cofre → conservar una confirmación secundaria cuando el módulo carezca de vía de registro y probar una cuenta unlinked con recompensas.
- [MEDIA] src/features/wellness/protocol/WellnessProtocol.tsx:793 — «Registrar comida» abre la portada de Nutrición y «Empezar sesión» abre la portada de Ejercicio. El test solo comprueba el identificador de pantalla → abrir la acción anunciada tras los consentimientos aplicables o usar un verbo que describa el destino actual.

## b188e1f6 docs(tasks): S2 hecha; pedido de ilustraciones de emocional y cofre — revisado 2026-12-11 22:30

- [BAJA] TASKS.md:60 — S2 queda cerrada pese a que su nota reconoce que la navegación termina en la portada. Las tareas N2/E1 describen tarjetas de esas portadas → dejar abierta la verificación del recorrido desde Protocolo hasta la acción.

## 2ae590f2 docs(agents): living Vita orb direction — revisado 2026-12-11 22:30

- Sin hallazgos.

## f5a97932 feat(protocol): cada paso hecho muestra su resultado real — revisado 2026-12-11 22:30

- [MEDIA] src/features/wellness/protocol/protocol-results.ts:31 — El resultado atribuye a la persona todos los ejercicios y minutos prescritos aunque haya completado una sesión reducida o haya marcado el paso manualmente antes del cambio → usar el registro de ejecución y mostrar «Hecho» cuando solo se conozca el plan.
- [MEDIA] src/features/wellness/protocol/protocol-results.ts:70 — Se elige la fecha del dispositivo y se descarta la fecha devuelta por fetchVitals. Si el programa y el dispositivo están en días distintos, la fila del protocolo puede mostrar las mediciones o comidas de otro día → usar la fecha del día de recompensas como clave y probar el cruce de medianoche.

## 56465dfb docs(tasks): S3 hecha; tareas de Vita viva antes de Nutrición — revisado 2026-12-11 22:30

- Sin hallazgos.

## 54b0d1f0 feat(assets): emotional and chest step illustrations — revisado 2026-12-11 22:30

- Sin hallazgos.

## 323d6a5b docs(agents): verified backend data sources for nutrition, check-in and exercise — revisado 2026-12-11 22:30

- [BAJA] docs/agents/modules-north-star.md:156 — La fecha de vencimiento permite afirmar que terminó el plan, pero no que el equipo ya prepara el siguiente; la renovación es manual → indicar que terminó y ofrecer el contacto disponible hasta contar con un estado de renovación.

## 2fea5da9 feat(protocol): ilustración 3D por paso — revisado 2026-12-11 22:30

- [MEDIA] src/features/wellness/protocol/step-art.ts:17 — La selección solo reconoce palabras como strength o mobility. Para los códigos F/P/L/J y M/R documentados en CREDITS.md devuelve cardio → mapear explícitamente los códigos del Motor además de los nombres y comprobar al menos F, M y C.

## 1c5070f9 docs(tasks): S4 hecha; datos verificados del backend en N/E — revisado 2026-12-11 22:30

- [MEDIA] TASKS.md:114 — E5 prescribe guardar dolor o mareo previos a la sesión con el PUT de cierre diario. Ese registro también alimenta logStatus y requiere datos de cierre como sueño y energía → mantener el chequeo previo independiente del envío del cierre y verificar que responderlo deja el día abierto.

## ca7cd7e7 feat(protocol): adherencia de 7 días y nivel en «Tu constancia» — revisado 2026-12-11 22:41

- [MEDIA] src/features/wellness/home/useWellnessOverview.ts:28 — Si llega un snapshot cuya fecha o historial no permite calcular la adherencia, se sustituye por la adherencia local. Para cuentas remotas ese historial se inicializa vacío, por lo que la pantalla muestra 0 % como dato real → conservar el resultado indefinido y ocultar la barra o indicar «No disponible».

## 9104c85d docs(tasks): S5 hecha; P0 del revisor — revisado 2026-12-11 22:41

- Sin hallazgos.

## 09a925c2 fix(protocol): día cerrado a medias y cuentas sin plan del Motor — revisado 2026-12-11 22:41

- [ALTA] src/features/wellness/protocol/WellnessProtocol.tsx:179 — La confirmación manual de Dieta y Ejercicio se ofrece también cuando el Motor responde 409 (plan bloqueado), falla o sigue cargando. Si las recompensas ya cargaron, la persona puede confirmar el paso y solicitar puntos en esos estados → habilitar esta excepción solo para unlinked y probar 404, 409, error y carga con recompensas disponibles.

## 89477d8e docs(tasks): P0 del revisor resueltos — revisado 2026-12-11 22:41

- Sin hallazgos.

## 7dd6996b feat(protocol): Vita explica el porqué del día y aviso legal en una línea — revisado 2026-12-11 22:41

- [MEDIA] src/features/wellness/protocol/WellnessProtocol.tsx:177 — La línea de Vita recibe racha y motivo pero desconoce si el día está cerrado. Sin motivo ni descarga y con racha menor de tres invita a empezar otro paso aunque ya se cerró el día → usar el estado de cierre para ofrecer un resumen o suprimir esa invitación.
- [BAJA] e2e/protocol-states.spec.mjs:97 — Los escenarios parcial y racha escriben la captura «vita» en la misma ruta. Al correr ambos queda una sola imagen por dispositivo y apariencia → incluir el escenario en ambos nombres.

## 4bcb4f19 docs(tasks): S6 hecha — revisado 2026-12-11 22:41

- Sin hallazgos.

## fed94012 feat(assets): 3D two-frame demos for the 26 Motor 365 exercises — revisado 2026-12-11 23:02

- Sin hallazgos.

## 58df9d15 feat(protocol): estados del plan (bloqueado, pausa, mantenimiento, sin conexión) — revisado 2026-12-11 23:02

- [MEDIA] src/features/wellness/protocol/WellnessProtocol.tsx:1253 — Con un día en caché, un HTTP 500 también produce stale aunque el teléfono tenga internet. Además, este aviso desplaza al de plan pausado si coinciden ambos estados → indicar que se muestra el último plan disponible, reservar «Sin conexión» para una desconexión confirmada y conservar el estado de pausa.
- [MEDIA] src/features/wellness/protocol/WellnessProtocol.tsx:1250 — El aviso atribuye cualquier 409 a una revisión del equipo. useMotorDay solo identifica ese motivo con content_review_unavailable → usar un mensaje neutro para el bloqueo genérico y mencionar revisión únicamente cuando el código lo confirme.

## b0a1c5d5 docs(tasks): S7 hecha — revisado 2026-12-11 23:02

- Sin hallazgos.

## 88349d0e fix(protocol): «Ya lo hice» en Dieta y Ejercicio solo sin plan vinculado — revisado 2026-12-11 23:02

- [MEDIA] e2e/protocol-states.spec.mjs:112 — La corrección limita la excepción a unlinked, pero la prueba negativa solo comprueba el botón de la tarjeta de Dieta con un 409. Los escenarios error y lento existentes afectan a recompensas, no al Motor → probar fallo y carga del Motor con recompensas disponibles, comprobar también las filas y verificar que no se envía el paso.

## 860e8e17 docs(tasks): P0 de confirmación manual resuelto — revisado 2026-12-11 23:02

- Sin hallazgos.

## ad665efd fix(agents): parameterize the watcher for several builders — revisado 2026-12-11 23:02

- [MEDIA] scripts/agents-watch.sh:135 — WATCH_TASK_FILTER elige la tarea que el watcher contabiliza, pero el mensaje enviado solo pide continuar con la siguiente tarea del backlog. Con dos módulos abiertos el builder puede tomar el de otro mientras se agotan los reintentos del suyo → incluir la tarea filtrada en el mensaje y comprobarlo con dos filtros distintos.
- [MEDIA] scripts/agents-watch.sh:15 — Dos watchers con el mismo WATCH_ROOT y builders distintos comparten PID, contadores, tarea congelada y último commit revisado. Uno puede agotar los reintentos del otro o sobrescribir su progreso → aislar el estado por builder y rama, conservando la ruta actual para la configuración por defecto.
- [BAJA] scripts/agents-watch.sh:127 — Las comillas simples dejan el literal $BUILDER_AGENT en BLOCKERS.md; el comando de diagnóstico depende entonces de una variable interna del watcher → insertar el nombre mediante un argumento %s de printf.

## c8b63928 feat(assets): realistic 3D icons for Home quick actions — revisado 2026-12-11 23:02

- Sin hallazgos.

## 2f66012c fix(protocol): «Tu constancia» legible con texto al 200 % — revisado 2026-12-11 23:23

- [BAJA] src/features/wellness/protocol/WellnessProtocol.tsx:678 — El espacio fijo antes de % también se muestra en inglés («50 %»). El CSS ya mantiene junta la cifra → formatear la fracción con Intl.NumberFormat y el idioma activo.

## 4ed5a53b docs(tasks): S8 hecha, Protocolo completo; Nutrición antes que Vita viva; P3 a ios-exercise — revisado 2026-12-11 23:23

- [MEDIA] TASKS.md:68 — S8 exige agent-small con la cuenta y texto al 200 %, pero la evidencia citada para ese tamaño corresponde a fixtures de Chromium. Eso deja sin comprobar cómo escala el WebView de iOS → mantener pendiente esa parte hasta verificarla en el simulador pequeño con el ajuste del sistema.

## 08ca636f feat(home): íconos 3D y etiquetas de una palabra en «Para ahora» — revisado 2026-12-11 23:23

- [MEDIA] src/features/wellness/home/home-v2.css:685 — A 375 px se mantienen cuatro columnas y se impide partir «Suplementos». Al 200 % esa palabra supera el ancho de su botón y puede quedar recortada → permitir que la cuadrícula pase a dos columnas según el espacio que necesita el texto; comprobar «Suplementos» y «Supplements» al 200 %.

## 35d4ee14 docs(tasks): pedido de «Para ahora» hecho — revisado 2026-12-11 23:23

- Sin hallazgos.

## 2139a284 docs(nutrition): mapa UX y escenarios de Nutrición — revisado 2026-12-11 23:23

- [MEDIA] e2e/nutrition-states.spec.mjs:68 — Los casos de foto pueden pasar sin pulsar el botón y, cuando lo pulsan, no proporcionan una imagen ni esperan la petición de análisis. Así pueden guardar la misma pantalla tanto para analizando como para fallo → suministrar una foto de prueba y esperar el indicador de análisis o el error de la respuesta 502 antes de capturar.
- [MEDIA] e2e/fixtures/nutrition-states.mjs:178 — El fixture devuelve gramos y macros directamente en foods[], pero scanFoods lee portion.estimatedGrams, nutritionStatus y nutrition. El plato simulado pierde su porción y sus valores en el borrador → devolver un FoodAnalysisResult compatible y comprobar los 350 g y las kcal al editar.

## d6839322 docs(tasks): N0 hecha — revisado 2026-12-11 23:23

- Sin hallazgos.

## 7390806b feat(nutrition): agua como vasos tocables en el resumen del día — revisado 2026-12-11 23:56

- [MEDIA] src/features/wellness/nutrition/WellnessDiet.tsx:448 — Un toque actualiza waterMl en localStorage, pero el recorrido de addWaterServing no envía ni encola el log «agua». En otra instalación se pierde ese registro → reutilizar el servicio de hidratación para cuentas conectadas y verificar que un toque produce un único log también al reconectar.
- [MEDIA] src/features/wellness/nutrition/components/WaterCard.tsx:62 — Con una meta superior a 3000 ml, al llegar a doce vasos todos quedan deshabilitados aunque el pie todavía invite a tocar otro. Sin meta sucede tras ocho vasos → mantener disponible la acción de sumar 250 ml mientras se muestre esa instrucción.
- [BAJA] src/features/wellness/nutrition/components/WaterCard.tsx:54 — Un vaso de 250 ml se presenta como 0,3 L por el redondeo a un decimal → mostrar mililitros o conservar la precisión de la cantidad registrada.

## 3274de34 docs(tasks): N1 hecha — revisado 2026-12-11 23:56

- [MEDIA] TASKS.md:84 — N1 figura completa con log «agua», pero la prueba solo comprueba el contador local y el estado visual → mantener pendiente el registro remoto hasta comprobar el envío o encolado del evento.

## a4fbc7a2 feat(nutrition): tarjeta «Ahora» con la comida que toca — revisado 2026-12-11 23:56

- [MEDIA] src/features/wellness/nutrition/components/NowMealCard.tsx:77 — «Revisar foto» queda deshabilitado sin conexión aunque exista un borrador local. openCapture ya distingue la revisión de la captura nueva → habilitar la revisión del borrador sin red, como hace la fila de esa misma comida.

## e8074b21 docs(tasks): N2 hecha — revisado 2026-12-11 23:56

- Sin hallazgos.

## 1b8b9232 feat(nutrition): línea del día con ilustración, hora y estado por comida — revisado 2026-12-11 23:56

- [MEDIA] src/features/wellness/nutrition/components/TodayMealCard.tsx:115 — Para una comida registrada mediante foto, la fila combina los ingredientes del plato planificado con las kcal del registro real. Así atribuye al usuario alimentos que pudo no consumir → usar el nombre del registro confirmado si existe o mostrar solo la hora, las kcal y el estado.
- [MEDIA] src/features/wellness/__tests__/wellness-diet.test.tsx:80 — La prueba pulsa con fireEvent el botón dentro de los detalles, que ahora empiezan cerrados. Puede pasar incluso si la fila no se puede desplegar → abrir la fila con su botón accesible y pulsar «Lo comí» cuando esté visible.

## 664beeab docs(tasks): N3 hecha — revisado 2026-12-11 23:56

- Sin hallazgos.

## 1b0a123e feat(nutrition): Vita explica por qué este plan — revisado 2026-12-11 23:56

- Sin hallazgos.

## 51233f9f docs(tasks): N4 hecha — revisado 2026-12-11 23:56

- Sin hallazgos.

## cfa50507 feat(nutrition): plan de 30 días terminado sin presentarse como vigente — revisado 2026-12-11 23:56

- [MEDIA] src/features/wellness/nutrition/WellnessDiet.tsx:163 — El vencimiento se evalúa con la fecha del dispositivo. Si allí ya pasó medianoche pero aún es endDate en la zona del programa, se anuncia el fin un día antes → comparar con todayLocalDate del plan cuando esté disponible y cubrir ese cruce horario.
- [MEDIA] src/features/wellness/nutrition/components/PlanEndedNotice.tsx:22 — El aviso asegura que hay menú diario incluso si el Motor no tiene plan o no se pudo cargar. El vencimiento tampoco acredita que el equipo esté preparando la renovación → condicionar el mensaje al menú disponible y al estado confirmado de la renovación.

## 7ae153e9 docs(tasks): N5 hecha — revisado 2026-12-11 23:56

- Sin hallazgos.

## a9b279e0 feat(nutrition): estados sin menú con salida y CTA sólidas con tokens — revisado 2026-12-12 00:26

- [MEDIA] src/features/wellness/nutrition/WellnessDiet.tsx:238 — El Motor puede responder correctamente sin mealPlan o con una franja sin opciones. buildPlan devuelve null, pero noMenuState excluye ready: la pantalla deja vacía la lista de comidas sin ofrecer ayuda para recuperar el menú → añadir un estado de menú no disponible que conserve las metas recibidas y probar ambos casos.
- [MEDIA] src/features/wellness/nutrition/components/DietStateCard.tsx:33 — Un 409 genérico muestra «Tu equipo está revisando tu plan» aunque solo el código content_review_unavailable acredita esa causa → reservar el mensaje de revisión para ese código y usar «Plan bloqueado» en los demás casos.
- [BAJA] e2e/nutrition-states.spec.mjs:81 — La espera de la cámara descarta cualquier timeout y guarda la captura aunque no se haya mostrado ni el visor ni el aviso → hacer que la prueba falle si ninguno de los dos estados aparece.

## f235350b docs(tasks): N6 hecha — revisado 2026-12-12 00:26

- Sin hallazgos.

## 9ef71bc6 feat(assets): vitals step illustration and a walking demo with visible stride — revisado 2026-12-12 00:26

- Sin hallazgos.

## ed884710 style(nutrition): Plan con la ilustración de cada comida y ciclo en tono claro — revisado 2026-12-12 00:26

- [BAJA] src/features/wellness/nutrition/wellness-diet.css:1561 — La sombra de la ilustración de Plan duplica el color y los desplazamientos escritos en la regla de Hoy. Ambas vistas deben mantener el mismo tratamiento → compartir un token de sombra para las ilustraciones de comida.

## 822ac4bd docs(tasks): N7 hecha — revisado 2026-12-12 00:26

- Sin hallazgos.

## cbfb317e style(protocol): paso Vitales con su ilustración 3D — revisado 2026-12-12 00:26

- Sin hallazgos.

## e5c9e7a3 docs(tasks): pase 2 de Nutrición N9–N14 antes de Vita viva — revisado 2026-12-12 00:26

- [MEDIA] TASKS.md:98 — N13 pide trasladar el aviso de contenido pendiente a «Por qué este plan», pero esa sección solo se monta si hay menú. Si la revisión deja el catálogo de alimentos sin menú, se perdería precisamente ese aviso → exigir que permanezca visible en la tarjeta de estado cuando falte el menú y probar ese caso.

## 836df749 feat(assets): elliptical, incline walk and bike demos with a fixed frame — revisado 2026-12-12 00:40

- [MEDIA] src/assets/exercises/CREDITS.md:20 — En los dos cuadros de la elíptica el pie delantero permanece delante y el trasero detrás, con las piernas casi idénticas. El fundido apenas muestra la zancada → rehacer ellip-b.webp con los pedales y brazos en la fase opuesta y conservar el encuadre de la máquina.

## 005849a1 feat(protocol): barra hacia el siguiente nivel en «Tu constancia» — revisado 2026-12-12 00:40

- [MEDIA] e2e/fixtures/protocol-states.mjs:84 — En «descarga» el saldo de 2100 supera el umbral simulado de 2000 y el nivel sigue en 2. La vista oculta la barra aunque queda otro nivel → derivar nivel y próximo umbral de la misma tabla y verificar que «descarga» muestra el progreso.
- [BAJA] src/features/wellness/protocol/WellnessProtocol.tsx:747 — Cuando falta un punto se lee «Faltan 1 puntos» y «1 points» → añadir la variante singular en es/en y probar el saldo de 4999 sobre 5000.
- [BAJA] src/features/wellness/protocol/protocol-rewards-api.ts:22 — El commit visual también amplía el tipo de respuesta de la API y el hook de Inicio, aunque conserva las solicitudes existentes → separar la exposición del campo opcional en un commit previo para poder revisar y revertir la presentación por separado.

## 727524f9 feat(assets): 3D food icons for every engine catalog code — revisado 2026-12-12 00:40

- Sin hallazgos.

## f7fa62bc fix(nutrition): N8 sin «Comidas de hoy» vacío y filas legibles a texto 200 % — revisado 2026-12-12 00:47

- [MEDIA] src/features/wellness/nutrition/WellnessDiet.tsx:599 — Si falla la carga del menú después de registrar comidas, el condicional también oculta el recuento, las kcal y los macros que siguen disponibles en log.eaten. Los escenarios de error y sin plan solo prueban registros vacíos → mostrar el resumen cuando haya registros locales, condicionar solo las filas al menú y probar un error con dos comidas guardadas.
- [MEDIA] src/features/wellness/nutrition/wellness-diet.css:1719 — El límite de dos líneas incluye las kcal. En la captura N8 de «parcial» al 200 % el desayuno termina en «Huevo…» y solo se ven las kcal al desplegarlo → limitar únicamente el nombre del plato y permitir que la cifra ocupe su propia línea. Verificar su visibilidad en pantalla pequeña al 200 %.

## 5c72a38c docs(tasks): N8 hecha — revisado 2026-12-12 00:47

- [BAJA] TASKS.md:91 — N8 da por verificadas las filas al 200 %, pero nutrition-completo-dia-texto200-small-light-text200.png aún muestra «Ar…», «Pe…» y horas truncadas, a diferencia de la captura de «parcial» → regenerar las capturas de los 11 escenarios con la misma revisión final y actualizar la nota según el resultado.

## f01038a4 docs(agents): interaction bar and tap-everything verification — revisado 2026-12-12 01:09

- [BAJA] docs/agents/interaction-bar.md:17 — La ruta de captura es idéntica para el estado ideal y el de error o vacío del mismo control. La segunda captura sobrescribe la primera → incluir el estado en el nombre del archivo.
- [MEDIA] docs/agents/interaction-bar.md:25 — La guía permite usar solo el fondo para indicar una pulsación, pero el token --ui-surface-pressed no está definido en src. Al seguir esa opción se pierde la respuesta visual prevista → indicar un token existente como --ui-surface-sunken para filas blancas y --ui-primary-pressed para botones primarios.

## 80ddaab5 docs(exercise): mapa UX de Ejercicio y escenarios Playwright — revisado 2026-12-12 01:45

- Sin hallazgos.

## 5b25d30f feat(exercise): héroe de la sesión con una sola acción y estados del plan — revisado 2026-12-12 01:45

- [ALTA] src/features/wellness/exercise/WellnessExercise.tsx:224 — La tarjeta toma como hecha cualquier sesión con fecha de hoy en wellness.exercise.pending.v1. Al cambiar de cuenta, B pierde el botón de inicio si A ya terminó → leer solo marcas de la cuenta y fecha activas e ignorar las antiguas sin propietario.

## 17808e49 docs(tasks): E0 y E1 de Ejercicio hechas — revisado 2026-12-12 01:45

- Sin hallazgos.

## 73001652 feat(exercise): tu semana de lunes a domingo con el patrón del plan — revisado 2026-12-12 01:45

- [ALTA] src/features/wellness/exercise/exercise-screen.css:276 — Los días fuera del plan siguen siendo botones. Al aplicar opacidad 0,5 a #5d5a7a sobre blanco, las iniciales quedan en 2,22:1 → mantener el texto opaco y atenuar solo el icono o el fondo.
- [MEDIA] src/features/wellness/exercise/exercise-week.ts:27 — Cuando varios patrones coinciden se elige el primero si la pista local no coincide. Por ejemplo, masa y def empiezan por P pero sus días 4 son R y H. Tu semana presenta una de esas opciones como confirmada → mostrar solo los días comunes a los patrones compatibles o identificar la estimación y probar el caso ambiguo.

## 546506b8 docs(tasks): E2 de Ejercicio hecha — revisado 2026-12-12 01:45

- Sin hallazgos.

## f588e77e merge agent/ios-ui en agent/ios-exercise — revisado 2026-12-12 01:45

- Sin hallazgos.

## db60e0d2 feat(exercise): los 4 ejercicios con demo del movimiento y técnica desplegable — revisado 2026-12-12 01:45

- [BAJA] src/features/wellness/exercise/ExerciseList.tsx:27 — Si falla el segundo WebP la animación sigue fundiendo hacia un cuadro roto → usar la misma alternativa que al fallar el primero. Corregido en 748843fd.

## 87666afb docs(tasks): E3 de Ejercicio hecha — revisado 2026-12-12 01:45

- Sin hallazgos.

## c16e4e0f docs(blockers): pedido de demos con movimiento para walk, ellip, hill y bike — revisado 2026-12-12 01:45

- Sin hallazgos.

## 8d5fd9fd feat(exercise): sesión guiada con demo, cronómetro grande y celebración al terminar — revisado 2026-12-12 01:45

- [ALTA] src/features/wellness/exercise/WellnessExercise.tsx:206 — El reintento usa la fecha de una marca global y envía el paso a la cuenta activa. Tras cerrar A y abrir B el mismo día se puede registrar en B una sesión de A → verificar propietario y fecha antes de enviar y eliminar solo la marca confirmada.
- [ALTA] src/features/wellness/exercise/WellnessExercise.tsx:348 — El cierre muestra todos los ejercicios y minutos previstos aunque se salten. La prueba e2e/exercise-states.spec.mjs:114 salta tres, termina el cuarto de inmediato y exige puntos → distinguir omisión y finalización, persistir tiempo activo y recuento y cambiar la prueba para cubrir sesión parcial y omisión total.
- [MEDIA] src/features/wellness/exercise/WellnessExercise.tsx:205 — Al finalizar con recompensas cargadas, finishSession escribe la marca y llama a submitStep. El siguiente render activa también el efecto antes de recibir la respuesta. Un envío puede mostrar error aunque el otro guarde el paso → coordinar ambos caminos con una única solicitud en curso por cuenta y día y probar una respuesta demorada.

## 9536da48 docs(tasks): E4 de Ejercicio hecha — revisado 2026-12-12 01:45

- Sin hallazgos.

## 6e3c9c98 feat(exercise): «¿Algo te molesta hoy?» como chip opcional que ajusta la sesión — revisado 2026-12-12 01:45

- [MEDIA] src/features/wellness/checkin/WellnessCloseDay.tsx:171 — El cambio de Ejercicio también incorpora dolor y síntomas al borrador que se envía en el cierre. El efecto se ejecuta una vez por montaje y el indicador no distingue cuenta ni fecha → separar la integración con Cierre y comprobar con pruebas del formulario que cada cuenta y día reciben solo sus datos y se respetan las ediciones.

## bef54aae docs(tasks): E5 de Ejercicio hecha — revisado 2026-12-12 01:45

- Sin hallazgos.

## 95c0de22 merge agent/ios-ui en agent/ios-exercise — revisado 2026-12-12 01:45

- Sin hallazgos.

## 4dd2632d feat(exercise): tu camino con las 4 fases del año y los próximos desbloqueos — revisado 2026-12-12 01:45

- [MEDIA] src/features/wellness/exercise/ExerciseRoadmap.tsx:41 — El rol img sustituye la lista de fases por un nombre que solo describe la actual y la siguiente. VoiceOver pierde los intervalos de las cuatro fases visibles → conservar la lista semántica, indicar la fase actual con aria-current y ocultar únicamente las barras decorativas.

## 9603d916 docs(tasks): E6 de Ejercicio hecha — revisado 2026-12-12 01:45

- Sin hallazgos.

## 6acd4304 feat(exercise): línea de Vita con el porqué del día y CSS solo con tokens — revisado 2026-12-12 01:45

- [MEDIA] src/features/wellness/exercise/exercise-vita.ts:26 — Se devuelve el primer motivo del Motor antes de consultar el ajuste local. Con un motivo de sueño y una pausa por molestia, Vita omite la razón por la que no aparece Empezar → dar prioridad al descanso o ajuste vigente y probar un día con ambas explicaciones.

## d562db3b docs(tasks): E7 de Ejercicio hecha — revisado 2026-12-12 01:45

- Sin hallazgos.

## 81ec8b3e merge agent/ios-ui en agent/ios-exercise — revisado 2026-12-12 01:45

- Sin hallazgos.

## 6eb1b6ef fix(exercise): separación entre la fase y el CTA del héroe — revisado 2026-12-12 01:45

- Sin hallazgos.

## 11d67062 merge agent/ios-ui en agent/ios-exercise (demos nuevas de walk, ellip, hill y bike) — revisado 2026-12-12 01:45

- [BAJA] BLOCKERS.md:51 — Se cierra el pedido de movimiento de la elíptica aunque los dos cuadros de 836df749 conservan prácticamente la misma posición de las piernas → dejar pendiente la zancada de ellip hasta verificar el cambio de pedales durante el fundido.

## 048c7473 fix(exercise): botones y fases legibles con texto al 200 % — revisado 2026-12-12 01:45

- Sin hallazgos.

## 3d0f7571 docs(tasks): E8 de Ejercicio hecha; P3 completo — revisado 2026-12-12 01:45

- Sin hallazgos.

## aadb3efc Merge branch 'agent/ios-ui' into agent/ios-exercise — revisado 2026-12-12 01:45

- Sin hallazgos.

## 26fc546d docs(exercise): inventariar interacciones y escenarios de la rutina — revisado 2026-12-12 01:45

- Sin hallazgos.

## 83249330 Merge branch 'agent/ios-ui' into agent/ios-exercise — revisado 2026-12-12 01:45

- Sin hallazgos.

## bd83765b docs(protocol): inventariar los controles y recorridos de Tu día — revisado 2026-12-12 01:45

- Sin hallazgos.

## 748843fd fix(exercise): fundir ambas poses transparentes en un marco fijo — revisado 2026-12-12 01:45

- [BAJA] src/features/wellness/exercise/exercise-screen.css:546 — El fundido vuelve a fijar duración y curva en 2s ease-in-out pese a que la guía centraliza el movimiento → definir un token para el ciclo de demostración y reutilizar la curva del sistema.

## 3add12ee feat(exercise): abrir técnica y empezar la rutina desde cada tarjeta — revisado 2026-12-12 01:45

- Sin hallazgos.

## 5de94d27 feat(exercise): animar cuenta atrás y celebrar el cierre con respuesta háptica — revisado 2026-12-12 01:45

- Sin hallazgos.

## be157ceb style(exercise): responder a pulsaciones y cambios de día — revisado 2026-12-12 01:45

- Sin hallazgos.

## 1715add8 feat(protocol): desplegar los pasos con registros diarios y motivos breves — revisado 2026-12-12 01:45

- [MEDIA] src/features/wellness/protocol/protocol-content.ts:23 — El consejo pide elegir una sesión corta, pero Ejercicio solo permite iniciar o retomar la rutina y elegir el movimiento inicial. Cambiar el inicio conserva la vuelta completa → usar un consejo que corresponda a una acción disponible, como pausar y retomar.

## bbf8ac2c feat(protocol): mostrar el avance del cofre y celebrar cada paso confirmado — revisado 2026-12-12 01:45

- Sin hallazgos.

## d97b98a7 feat(nutrition): N9 héroe del día — revisado 2026-12-12 01:45

- [MEDIA] src/features/wellness/nutrition/wellness-diet.css:235 — El héroe nuevo usa separaciones de 14px y 12px 20px y colores heredados --aw-muted y --aw-ink → usar la escala --ui-space-* y los tokens --ui-text-secondary y --ui-text.
- [BAJA] src/features/wellness/nutrition/components/TodaySummary.tsx:168 — Cuando falta la medición de fibra se muestra la meta pero se dibuja la misma barra vacía que para 0 g medidos → ocultar la barra cuando measured sea undefined y conservarla para un cero real.

## dda66960 Merge branch 'agent/ios-exercise' into agent/ios-ui — revisado 2026-12-12 01:45

- Sin hallazgos.

## be07dbad Merge branch 'agent/ios-protocol' into agent/ios-ui — revisado 2026-12-12 01:45

- Sin hallazgos.

## 9e4704f9 docs(vita): registrar el flujo y los controles de acompañamiento — revisado 2026-12-12 02:05

- Sin hallazgos.

## 933d8d4d docs(shell): registrar recorrido y contrato de navegación del paciente — revisado 2026-12-12 02:05

- Sin hallazgos.

## 5165a0d2 feat(vita): animar el orbe del dock con mirada y presencia de voz — revisado 2026-12-12 02:05

- [BAJA] src/components/shell/AppDock.tsx:96 — La nueva descripción accesible del orbe se introduce sin su traducción inglesa. La clave llega en 7d8ddf83 → incluir ambas traducciones en el mismo commit que el atributo para que cada revisión sea utilizable en ES y EN.

## 7d8ddf83 feat(vita): acompañar cada módulo con un aviso contextual y un borrador editable — revisado 2026-12-12 02:05

- [MEDIA] src/features/wellness/vita/VitaCompanion.tsx:22 — El temporizador marca el aviso como visto aunque el módulo solo esté montado en la vista previa inerte de volver. Mantener el gesto más de 650 ms y cancelarlo consume el aviso del destino sin visitarlo → omitir el acompañante cuando ScreenPeekContext esté activo y probar que cancelar el gesto conserva el aviso.

## 08b9ea51 Merge branch 'agent/ios-shell' into agent/ios-vita — revisado 2026-12-12 02:05

- Sin hallazgos.

## edc49f8d fix(shell): conservar el dock y la entrada a Vita en pantallas secundarias — revisado 2026-12-12 02:05

- Sin hallazgos.

## 772a94d0 fix(shell): reservar el pie y el espacio del orbe fuera del scroll — revisado 2026-12-12 02:05

- Sin hallazgos.

## 100d1639 Merge branch 'agent/ios-vita' into agent/ios-shell — revisado 2026-12-12 02:05

- Sin hallazgos.

## da83b81d feat(vita): orientar los ojos hacia el foco y el desplazamiento — revisado 2026-12-12 02:05

- Sin hallazgos.

## 7800d894 fix(vita): alinear recordatorios con la sesión y el paso pendiente — revisado 2026-12-12 02:05

- [MEDIA] src/features/wellness/vita/companion.ts:43 — La alternativa que toma el primer paso pendiente vuelve a sugerir Ejercicio con el plan pausado. Protocolo omite los minutos en pausa, pero pendingSteps sigue incluyendo exercise y ready solo comprueba recompensas → pasar el estado del plan al selector y verificar que en pausa no propone iniciar la sesión.

## 63cb8018 fix(vita): montar una sola nube en el pie compartido y aislar borradores — revisado 2026-12-12 02:05

- [MEDIA] src/features/wellness/vita/VitaEntry.tsx:336 — Perfil lee y deserializa la caché del Motor en cada render, incluso al escribir en el chat cuando el aviso está oculto → diferir la lectura hasta que el aviso sea elegible y reutilizar los datos por cuenta y día hasta que cambie la caché.

## bc593a6f fix(shell): ubicar el SOS de respaldo junto al dock sin cubrir acciones — revisado 2026-12-12 02:05

- Sin hallazgos.

## 9b058c77 fix(shell): extender el lienzo hasta los bordes y armonizar la cabecera — revisado 2026-12-12 02:05

- Sin hallazgos.

## 226ca981 Merge branch 'agent/ios-vita' into agent/ios-shell — revisado 2026-12-12 02:05

- [ALTA] src/theme/patient-layout.css:202 — Al unir el SOS y la nube en el pie, solo .vita-nudge ocupa ambas columnas. Con .vita-companion visible, la barra entra en la columna automática y SOS salta a otra fila. En una reproducción aislada en Chromium a 375 px la nube quedó en 28 px y el pie creció de 96 a 258 px → extender grid-column: 1 / -1 a .vita-companion y probar Perfil con la cabecera fuera de vista.

## 56ad8db6 Merge branch 'agent/ios-vita' into agent/ios-ui — revisado 2026-12-12 02:05

- [ALTA] src/features/wellness/exercise/WellnessExercise.tsx:475 — La resolución del conflicto perdió las props companion de 226ca981 en la rutina y en el cierre de la línea 369. Sin minutos, motivo ni completed, companionMessage devuelve una cadena vacía y Ejercicio tampoco emite la celebración → restituir los datos del plan adaptado y el cierre, omitir la sesión activa y probar el flujo integrado con VitaEntry.
- [MEDIA] src/components/shell/app-dock.css:34 — Tras fusionar el rediseño, la regla que evita reservar dos veces el pie sigue apuntando a .wx-scroll. Ejercicio usa .ex-screen y aún suma 96 px de dock y el área segura a la reserva del marco → usar el selector vigente y comprobar el final de la rutina y de la sesión en pantalla pequeña.

## a36e842d docs(tasks): P0 de Ejercicio del revisor — revisado 2026-12-12 02:05

- Sin hallazgos.

## 8bd8d512 fix(shell): ajustar la reserva del pie al aviso contextual de Vita — revisado 2026-12-12 02:28

- [MEDIA] src/components/shell/app-dock.css:37 — Con una altura de hasta 500 px el CSS oculta el aviso, pero VitaCompanion sigue marcándolo como visto al cabo de 650 ms. Entrar en horizontal y salir del módulo consume el aviso diario sin mostrarlo → condicionar el temporizador y la marca a la visibilidad efectiva del pie y probar la vuelta en vertical.

## 4c904bba Merge branch 'agent/ios-ui' into agent/ios-shell — revisado 2026-12-12 02:28

- Sin hallazgos.

## e37e2417 fix(vita): mantener la nube en su propia fila junto al acceso SOS — revisado 2026-12-12 02:28

- Sin hallazgos.

## 87743770 fix(shell): aplicar la reserva común a la nueva vista de ejercicio — revisado 2026-12-12 02:28

- Sin hallazgos.

## bdfb71e0 Merge branch 'agent/ios-vita' into agent/ios-shell — revisado 2026-12-12 02:28

- Sin hallazgos.

## 8aa3fc50 Merge branch 'agent/ios-ui' into agent/ios-vita — revisado 2026-12-12 02:28

- Sin hallazgos.

## 227e5454 fix(vita): respetar los estados de descanso y sesión terminada del motor — revisado 2026-12-12 02:28

- [MEDIA] src/features/wellness/exercise/WellnessExercise.tsx:479 — En descanso se pasa restNote como motivo y se omiten los minutos. Los textos en español de mareo y dolor alto superan los 82 caracteres que admite companionMessage, por lo que ambos casos devuelven un aviso vacío → pasar un resumen breve localizado del descanso y probar ambos casos sin sugerir que se inicie la sesión.

## 4a71df43 fix(vita): dejar el borrador visible antes de abrir el teclado — revisado 2026-12-12 02:28

- Sin hallazgos.

## 5f270897 fix(shell): alinear el aviso con Vita y conservar los controles a 320 puntos — revisado 2026-12-12 02:28

- [MEDIA] src/theme/patient-layout.css:223 — La reserva de la columna central termina en 359 px. Con SOS, en una prueba aislada del CSS en Chromium a 375 px, el botón de Vita abarca de 119 a 181 px dentro de la barra y Ejercicio empieza en 176 px. A 360 px se solapan 8 px → reservar al menos el ancho del botón central siempre que haya SOS y comprobar los límites a 320, 360 y 375 px.

## c0669cbd Merge branch 'agent/ios-vita' into agent/ios-shell — revisado 2026-12-12 02:28

- Sin hallazgos.

## 83571be1 Merge branch 'agent/ios-shell' into agent/ios-ui — revisado 2026-12-12 02:28

- Sin hallazgos.

## 0c937e5c docs(tasks): P0 del revisor (shell y fusión de Ejercicio) — revisado 2026-12-12 02:28

- Sin hallazgos.

## a3148715 docs(tasks): P0 avisos de Vita en Ejercicio resuelto por la integración — revisado 2026-12-12 02:28

- [BAJA] TASKS.md:17 — El cierre de P0 documenta la recuperación de las propiedades y la comprobación de tipos, pero no aporta evidencia del recorrido con avisos habilitados que exige la tarea → registrar una prueba de rutina, sesión activa y cierre que distinga la celebración del aviso diario.

## efc1987d docs(tasks): N9 hecha, barra de interacción en N11–N13, N15 «tocar todo» y Vita viva reasignada — revisado 2026-12-12 02:28

- [BAJA] TASKS.md:106 — N13 sigue indicando que el aviso de revisión se traslade a «Por qué este plan», sección ausente cuando falta el menú. La tarjeta de estado ya cubre ese caso → explicitar que debe conservar el aviso sin menú y verificar las dos variantes al mover el texto.

## 73a117a2 fix(exercise): conservar el aviso y evitar el doble envío al terminar — revisado 2026-12-12 02:58

- Sin hallazgos.

## 1fb0d4db fix(exercise): mantener visible el aviso del chequeo junto al SOS — revisado 2026-12-12 02:58

- Sin hallazgos.

## aec5457d Merge branch 'agent/ios-ui' into agent/ios-exercise — revisado 2026-12-12 02:58

- Sin hallazgos.

## 54adefb6 fix(protocol): adaptar Vita al progreso y dar respuesta táctil a los controles — revisado 2026-12-12 02:58

- Sin hallazgos.

## 7d5c943a Merge branch 'agent/ios-ui' into agent/ios-protocol — revisado 2026-12-12 02:58

- Sin hallazgos.

## 3a836e88 docs(exercise): registrar verificaciones y fallo previo del catálogo — revisado 2026-12-12 02:58

- Sin hallazgos.

## 3769a717 docs(vita): registrar verificación táctil y pruebas de dispositivo pendientes — revisado 2026-12-12 02:58

- Sin hallazgos.

## 473a8a9b Merge branch 'agent/ios-ui' into agent/ios-exercise — revisado 2026-12-12 02:58

- Sin hallazgos.

## 9067eff2 docs(protocol): registrar la prueba de controles y los estados verificados — revisado 2026-12-12 02:58

- Sin hallazgos.

## dfd90179 Merge branch 'agent/ios-ui' into agent/ios-protocol — revisado 2026-12-12 02:58

- Sin hallazgos.

## 9c0e5b88 fix(exercise): aislar el cierre y su reintento por cuenta y fecha — revisado 2026-12-12 02:58

- [ALTA] src/features/wellness/exercise/WellnessExercise.tsx:237 — En modo local, doneToday queda siempre en falso porque exige server. Después de completar la sesión y volver, la semana muestra el registro local pero la cabecera vuelve a ofrecer Empezar → consultar el historial local de la fecha cuando no hay servidor y conservar la separación por cuenta para el Motor.
- [MEDIA] src/features/wellness/exercise/WellnessExercise.tsx:234 — Si también falla el reintento automático, el error se descarta y la marca pendiente mantiene la cabecera en Hecha sin explicar por qué Protocolo aún no acredita el paso → distinguir sesión local de paso sincronizado, mostrar el fallo y ofrecer reintento manual sin exigir otra sesión.

## 3cbc9cd9 docs(vita): registrar el resultado del reintento aislado de SOS — revisado 2026-12-12 02:58

- Sin hallazgos.

## 053186a8 test(shell): comprobar SOS durante la sesión con el anillo de progreso — revisado 2026-12-12 02:58

- Sin hallazgos.

## 4666900e docs(shell): registrar comprobaciones de navegación y áreas seguras — revisado 2026-12-12 02:58

- Sin hallazgos.

## 676c6af2 Merge branch 'agent/ios-ui' into agent/ios-shell — revisado 2026-12-12 02:58

- Sin hallazgos.

## 07419dde Merge branch 'agent/ios-vita' into agent/ios-shell — revisado 2026-12-12 02:58

- Sin hallazgos.

## ccacc314 fix(exercise): preservar contraste en días fuera del plan — revisado 2026-12-12 02:58

- Sin hallazgos.

## be3b6e48 Merge branch 'agent/ios-ui' into agent/ios-vita — revisado 2026-12-12 02:58

- Sin hallazgos.

## aa3a4e99 Merge branch 'agent/ios-shell' into agent/ios-vita — revisado 2026-12-12 02:58

- Sin hallazgos.

## 2a18b71a fix(exercise): contar tiempo activo y dejar pendiente una rutina omitida — revisado 2026-12-12 02:58

- [MEDIA] src/features/wellness/exercise/GuidedSession.tsx:119 — El último ejercicio aún en curso anuncia «Terminar sesión», igual que cuando el reloj llegó a cero. En el primer caso se omite el movimiento y puede quedar toda la rutina pendiente → distinguir «Omitir y terminar» de «Terminar sesión» en ambos idiomas y probar los dos estados del cronómetro.
- [BAJA] src/features/wellness/exercise/WellnessExercise.tsx:330 — La nueva contabilización admite sesiones v1 previas sin completed ni activeSeconds. Al retomarlas en el último movimiento, el resumen trata los anteriores como omitidos aunque no se conozca su estado → señalar el progreso anterior como desconocido y cubrir una sesión guardada antes de la actualización sin atribuirle movimientos no confirmados.

## 1c494cb1 test(exercise): cubrir reintentos entre cuentas y progreso al retomar — revisado 2026-12-12 02:58

- [BAJA] src/features/wellness/exercise/__tests__/exercise-accounts.test.tsx:70 — La prueba cubre dos cuentas en una sola fecha. Un cambio que quitara la fecha de la clave de reintento seguiría pasando → añadir el día siguiente con la misma cuenta y verificar que no hay POST del día anterior ni se oculta Empezar.

## 97fa923c fix(exercise): alinear el detalle abierto por encima del dock — revisado 2026-12-12 02:58

- Sin hallazgos.

## 9f49468c feat(vita): añade deriva lateral al respirar y da prioridad a la voz — revisado 2026-12-12 02:58

- Sin hallazgos.

## 887292ed fix(vita): dirige la mirada al centro del control enfocado — revisado 2026-12-12 02:58

- Sin hallazgos.

## 839a5d0d feat(vita): acompaña la acción actual con un resorte dentro de la tarjeta — revisado 2026-12-12 02:58

- [ALTA] src/features/wellness/exercise/ExerciseVita.tsx:11 — Montar CompanionOrb introduce useSpring y el doble de framer-motion de wellness-sos.test.tsx no lo exporta. En 053186a8 pasan los cinco casos de SOS y en 045eb28c cuatro fallan antes de probar el acceso de emergencia → conservar useSpring del módulo original o simular solo la ilustración en la suite de SOS, manteniendo las aserciones de interacción.
- [BAJA] src/components/brand/CompanionOrb.tsx:15 — Cada orbe de tarjeta se suscribe a la presencia de llamada aunque inmediatamente descarte el valor por ser inline. El mismo commit acopla el componente a tres módulos → pasar la presencia desde el dock y separar la integración de cada módulo para poder verificar sus pruebas de forma independiente.

## 4808fa9d Merge branch 'agent/ios-ui' into agent/ios-vita — revisado 2026-12-12 02:58

- Sin hallazgos.

## cc33e300 test(vita): comprueba una celebración por paso y por cofre — revisado 2026-12-12 02:58

- Sin hallazgos.

## 5d01ac77 test(vita): verifica fases de voz y amplitud en el dock — revisado 2026-12-12 02:58

- Sin hallazgos.

## ad13553d test(vita): verifica avisos con datos del plan y apertura sin enviar — revisado 2026-12-12 02:58

- Sin hallazgos.

## 025b0e44 Merge branch 'agent/ios-ui' into agent/ios-vita — revisado 2026-12-12 02:58

- Sin hallazgos.

## 9bd14b33 docs(exercise): cerrar hallazgos de aislamiento, tiempo activo y contraste — revisado 2026-12-12 02:58

- Sin hallazgos.

## 8f41e2f2 test(vita): comprueba la pausa y documenta la medición pendiente en el mini — revisado 2026-12-12 02:58

- Sin hallazgos.

## d1a2c81d Merge branch 'agent/ios-ui' into agent/ios-exercise — revisado 2026-12-12 02:58

- Sin hallazgos.

## 5af74972 fix(exercise): evitar que Vita celebre una rutina omitida — revisado 2026-12-12 02:58

- Sin hallazgos.

## 1a1794bf docs(exercise): cerrar la verificación de interacciones y registrar evidencias — revisado 2026-12-12 02:58

- Sin hallazgos.

## 2ab0fbd3 docs(shell): registrar verificación en ambos simuladores y límites de QA — revisado 2026-12-12 02:58

- Sin hallazgos.

## d64285b3 feat(nutrition): N10 íconos 3D de macros en el héroe — revisado 2026-12-12 02:58

- [ALTA] src/theme/variables.css:379 — La barra de grasas usa #9d8ff0 sobre la pista #e6e4f1. El contraste calculado es 2,20:1, por debajo del mínimo de 3:1 para distinguir el progreso → oscurecer el token --ui-macro-fat y documentar el contraste contra --nd-track.

## e0821dc4 feat(nutrition): N11 comidas desplegables y «Cambiar plato» con tarjetas ricas — revisado 2026-12-12 02:58

- [ALTA] src/features/wellness/nutrition/wellness-diet.css:941 — Las etiquetas «más proteína» y «menos proteína» usan #2e7d6b sobre #e6f4ef. El contraste de 4,35:1 queda por debajo de 4,5:1 para texto de 0,8125 rem → usar un token de texto más oscuro sobre ese fondo y comprobar ambas variantes.
- [ALTA] src/features/wellness/nutrition/wellness-diet.css:1826 — La fila mantiene ilustración, estado sin salto y chevron en una sola línea. En una reproducción aislada del CSS en Chromium al 200 % con «Pendiente», el texto recibió solo 46 px a 375 px y 0 px a 320 px → pasar el estado a otra fila y permitir que título, hora y energía usen el ancho libre con texto grande.
- [MEDIA] src/features/wellness/nutrition/components/SwapSheet.tsx:123 — El radiogroup carece de nombre accesible y cada radio es un botón independiente sin navegación con flechas. Con teclado externo se recorren todas las opciones con Tab → usar IonRadioGroup con nombre y radios o implementar foco único y navegación con flechas, y probar con teclado y VoiceOver.
- [MEDIA] src/features/wellness/nutrition/food-portion.ts:33 — El peso se redondea a múltiplos de 5 g y las kcal usan los gramos originales. Por ejemplo, 3 g de aceite se muestran como 5 g junto a las 27 kcal de 3 g → conservar los gramos reales para cantidades pequeñas y mostrar el peso exacto si la equivalencia por unidades es aproximada.
- [BAJA] src/features/wellness/nutrition/wellness-diet.css:877 — Las nuevas tarjetas de alternativas repiten espaciados en px, colores --aw-* y tiempos literales de 80 y 150 ms → reutilizar los tokens --ui-space-*, --ui-* y --motion-* de la pantalla.

## e6ecc08d docs(tasks): N10 y N11 hechas — revisado 2026-12-12 02:58

- Sin hallazgos.

## e9108a11 feat(nutrition): N12 agua premium y fichas rápidas sin primario — revisado 2026-12-12 02:58

- [MEDIA] src/features/wellness/nutrition/components/WaterCard.tsx:75 — La vibración de meta cumplida se dispara antes de que onAdd confirme el guardado. Un fallo de almacenamiento produce primero éxito y luego el error de update → propagar el resultado de addWater y activar la vibración y el efecto del vaso únicamente tras guardar.

## 18a79477 docs(tasks): N12 hecha — revisado 2026-12-12 02:58

- Sin hallazgos.

## a75a9b0c Merge branch 'agent/ios-exercise' into agent/ios-ui — revisado 2026-12-12 02:58

- Sin hallazgos.

## 09b81ea9 Merge branch 'agent/ios-protocol' into agent/ios-ui — revisado 2026-12-12 02:58

- Sin hallazgos.

## 6934bbf3 Merge branch 'agent/ios-vita' into agent/ios-ui — revisado 2026-12-12 02:58

- Sin hallazgos.

## cda5f4ec Merge branch 'agent/ios-shell' into agent/ios-ui — revisado 2026-12-12 02:58

- [BAJA] BLOCKERS.md:79 — La fusión vuelve a dejar pendiente el caso del saludo genérico que ad13553d ya sustituyó por el aviso contextual. La suite vita-entry.test.tsx pasa en la rama integrada → marcar ese caso como resuelto y conservar por separado las verificaciones nativas pendientes.

## 179b05c1 fix(nutrition): N13 aviso de revisión dentro de Vita y aviso legal en una línea — revisado 2026-12-12 02:58

- [MEDIA] e2e/nutrition-states.spec.mjs:100 — La prueba solo comprueba que el pie del estado parcial no diga «pendiente de revisión». Pasaría aunque desapareciera por completo la nota de catálogo en revisión → añadir escenarios con food-catalog en unavailableContent con menú y sin menú y exigir exactamente una nota visible en VitaWhy.

## 47ff860f docs(tasks): N13 hecha — revisado 2026-12-12 02:58

- Sin hallazgos.

## 733b0bcf style(nutrition): N14 pestañas sin separador y «Historial» entero con texto grande — revisado 2026-12-12 02:58

- [MEDIA] src/features/wellness/nutrition/wellness-diet.css:274 — El límite de 20 px deja las etiquetas de 14 px en el 143 % cuando el usuario pide el 200 %. La prueba de que cabe Historial no cubre el tamaño solicitado → mantener 0,875 rem sin el tope para llegar a 28 px al 200 % y adaptar el alto o la disposición de las pestañas para conservar las etiquetas completas.

## 045eb28c docs(tasks): N14 hecha — revisado 2026-12-12 02:58

- Sin hallazgos.

## 7681311e fix(nutrition): N15 «tocar todo» en Nutrición — revisado 2026-12-12 03:27

- [MEDIA] src/components/nutrition/NutritionPlanTab.tsx:320 — La tira ya omite HOY en planes terminados, pero al elegir otra fecha aparece «Volver al menú de hoy» para regresar al último menú histórico → usar «Volver al último menú» con traducción cuando ended sea verdadero y probar la selección y el retorno.
- [BAJA] UX_MAP.md:360 — El inventario marca «Lo comí» y los vasos como probados con AXe, aunque el informe del commit excluye esas escrituras en la cuenta real → distinguir la inspección visual de la activación comprobada con datos de prueba.

## d404d5d7 docs(tasks): N15 hecha, N16 abierta — revisado 2026-12-12 03:27

- Sin hallazgos.

## af3cef8c docs(blockers): iPhone físico bloqueado para instalar la rama integrada — revisado 2026-12-12 03:27

- Sin hallazgos.

## 658adf5d feat(nutrition): N16 plan asignado con íconos de alimentos y la barra de interacción — revisado 2026-12-12 03:27

- [MEDIA] src/features/wellness/nutrition/wellness-diet.css:2349 — Cada acordeón de comida combina borde, sombra y radio fijo de 22 px, combinación prohibida por DESIGN.md → conservar la superficie con un radio del sistema, retirar la sombra y reservar el borde para el estado expandido.
- [MEDIA] src/features/wellness/nutrition/food-match.ts:24 — La regla de res asigna el ícono de carne bovina a «Lomo de cerdo» y «Carne de cerdo» → comprobar la especie antes de los términos genéricos y usar el ícono neutro para cortes ambiguos o sin recurso propio. Añadir ambos casos a las pruebas.
- [BAJA] e2e/nutrition-states.spec.mjs:146 — El selector también coincide con el span genérico, por lo que la prueba pasa aunque fallen todas las imágenes → exigir una imagen cargada con naturalWidth positivo para huevo y comprobar el respaldo genérico para gelatina.

## 9bd627c5 docs(tasks): N16 hecha — revisado 2026-12-12 03:27

- Sin hallazgos.

## df73b50e fix(nutrition): contraste de grasas y de «más/menos proteína» (P0 REVIEW d64285b3, e0821dc4) — revisado 2026-12-12 03:27

- Sin hallazgos.

## b5ecc3f6 fix(nutrition): la fila de comida conserva el nombre al 200 % en 320–375 pt (P0 REVIEW e0821dc4) — revisado 2026-12-12 03:27

- [MEDIA] e2e/nutrition-states.spec.mjs:72 — El umbral de 90 px solo comprueba el título. Las capturas de parcial al 200 % en 320 y 375 px muestran nombre y hora, pero el límite de dos líneas aún oculta las kcal del desayuno → limitar solo el plato, dejar la energía en una línea independiente y comprobar que su rectángulo queda dentro del área visible.

## a97bb8c4 docs(tasks): P0 de Nutrición resueltos (contraste y fila al 200 %) — revisado 2026-12-12 03:27

- [BAJA] TASKS.md:20 — Se cierra el P0 con las kcal como criterio de lectura pese al recorte visible en p0/nutrition-parcial-dia-texto200-small-light-text200.png → mantener pendiente ese criterio hasta verificar la cifra en ambas anchuras.

## d57df86d chore(nutrition): retirar NutritionPage sin uso (P4) — revisado 2026-12-12 03:27

- Sin hallazgos.

## b804292c docs(tasks): P4 NutritionPage retirada — revisado 2026-12-12 03:27

- Sin hallazgos.

## 6be28dba docs(blockers): reintento de instalación en el iPhone (timeout) — revisado 2026-12-12 03:27

- Sin hallazgos.

## f73f5c11 test(integration): el mock de framer-motion de SOS exporta useSpring (P0 REVIEW 839a5d0d) — revisado 2026-12-12 03:56

- Sin hallazgos.

## ab8d6b6a docs(tasks): P0 de SOS en la rama integrada resuelto — revisado 2026-12-12 03:56

- Sin hallazgos.

## c4cf9888 docs(blockers): estado de la suite integrada y prueba de identidad de Vita — revisado 2026-12-12 03:56

- Sin hallazgos.

## ab94bd46 docs(blockers): ítems abiertos fuera del área de Nutrición e integración — revisado 2026-12-12 03:56

- Sin hallazgos.

## Revisión cruzada del 12/12/2026

Corte de la app desde ab94bd46. Integración y Asistente en 4c98c53a, Ejercicio en 3204e4ee, Protocolo en 1f5757f8 y Shell en 35b84bd4. Se cuentan una vez los ancestros compartidos, incluido el traspaso del orbe a Shell. En cada servicio se comparó agent/vita-tools con origin/dev. Revisión estática de cambios y 184 PNG posteriores al informe anterior, incluidas siete capturas de tap/. Sin ejecutar la app ni las suites.

### 8721528a docs(blockers): iPhone instalado y asignaciones del orquestador

Sin hallazgos nuevos.

### 53890dcd test(shell): verificar la nube, el dock y SOS al desplazar Perfil

La prueba cubre el desplazamiento de Perfil. En shell-perfil-200-despues-small-light.png el dock y SOS permanecen visibles.

### f04f853e fix(protocol): respetar la clave española en la etiqueta de nivel

Sin hallazgos nuevos.

### 8fb4ec39 test(protocol): distinguir la acción actual de los paneles inertes

Sin hallazgos nuevos.

### 973dfa18 test(vita): distingue la presentación del siguiente paso en Inicio

Sin hallazgos nuevos.

### af192528 fix(exercise): reconocer la rutina local completada al volver el mismo día

La rama local vuelve a consultar doneDates por fecha. El test desmonta, vuelve a abrir y cambia de día. Resuelve 9c0e5b88 en Ejercicio. La integración aún debe incorporar este commit.

### 88a18c0b fix(shell): mantener el acceso SOS bajo las alertas y hojas de Ionic

- [MEDIA] agent/ios-shell · SosQuickAccess.tsx — Con teclado y una hoja Ionic, el respaldo se oculta incluso si la hoja carece de acceso propio. La prueba solo recupera el botón al cerrar. Esto deja sin cubrir el requisito de SOS visible en hojas completas → incorporar el acceso dentro de las hojas completas que lo necesiten y probar con teclado y foco atrapado, conservando las alertas por encima del pie.

### 0dd71692 style(shell): usar el primario sólido en el CTA compartido y el plan de Inicio

Sin hallazgos nuevos.

### 8f344033 docs(shell): planificar la migración de apariencia y tipografía

Sin hallazgos nuevos.

### b06dd309 Merge branch 'agent/ios-vita' into agent/ios-shell

Sin hallazgos nuevos.

### 8860b2e7 fix(shell): adaptar Inicio al tamaño de texto que iOS aplica a Ionic

En tap/shell-ios-texto200-dark-despues-small.png los cuatro accesos aparecen en una columna y se leen completos.

### acb9bbe5 feat(shell): aplicar tokens oscuros a Inicio, Protocolo, Nutrición y Ejercicio

- [ALTA] agent/ios-shell · src/theme/variables.css, Perfil — La barra recibe los tokens oscuros en todas las rutas, aunque Perfil conserva el lienzo claro. En vita-unified-profile-despues-small-dark.png, «Inicio» usa #b9b6ff sobre #f5f4fa (1,71:1) → aplicar el tema a la barra junto con el fondo que la sostiene o darle una superficie opaca propia. Verificar texto ≥ 4,5:1 y flecha ≥ 3:1.
- [MEDIA] agent/ios-shell · Protocolo en pantalla pequeña — En shell-sistema-protocolo-despues-small-dark.png el desvanecido sobre la nube de Vita corta el borde inferior de «Empezar sesión». La nube repite el paso ya destacado → omitir esa sugerencia redundante o compactarla y comprobar que el botón completo se ve y se pulsa sin desplazar.

### f5e23296 docs(shell): cerrar la verificación de VitaEntry y conservar el bloqueo de V7

Sin hallazgos nuevos.

### c97a45d3 feat(vita): comparte la perla viva de Inicio con Perfil y el orbe táctil del dock

- [MEDIA] agent/ios-shell · DockVitaOrb y Perfil — Las imágenes vita-unified muestran el orbe en reposo. El test inyecta onLongPress, pero falta evidencia en simulador de toque, pulsación larga, arrastre cancelado y restauración de llamada → grabar estos gestos con el consumidor real, incluida la denegación del micrófono, y comprobar que cada gesto dispara una sola acción.

### 66d72fcd Merge branch 'agent/ios-shell' into agent/ios-vita

Sin hallazgos nuevos.

### 99711c9c perf(vita): reutiliza cálculos del contorno y acota el dibujo de los reflejos

El render reutiliza los ángulos y acota los reflejos. Las capturas estáticas no permiten certificar 60 fps. V7 ya figura en BLOCKERS.

### cf4b31fb docs(vita): traspaso a ios-shell

Sin hallazgos nuevos.

### 4c98c53a docs(agents): team split by file ownership and shared review rules

Sin hallazgos nuevos.

### 3204e4ee Merge branch 'agent/ios-ui' into agent/ios-exercise

Sin hallazgos nuevos.

### 1f5757f8 Merge branch 'agent/ios-ui' into agent/ios-protocol

Sin hallazgos nuevos.

### 164b7d3c Merge branch 'agent/ios-ui' into agent/ios-shell

Sin hallazgos nuevos.

### 35b84bd4 Merge branch 'agent/ios-vita' into agent/ios-shell

Sin hallazgos nuevos.

### 2a73319 ai-service · Contrato de menú de Motor 365

- [BAJA] agent/vita-tools (ai-service) · tests/test_vita_contract.py — El caso de progreso coloca rewards en la raíz de data, mientras GetVitaContextQuery lo devuelve en data.motor365.rewards. El doble tampoco reproduce la sesión como objeto → usar ejemplos serializados por el backend y comprobar las rutas anidadas en la salida de la herramienta.

### a523afba backend · Jornada autorizada y recompensas

- [ALTA] agent/vita-tools (backend) · GetPatientAiContextQuery.cs:46–49 — Con VitaMotorReader registrado, plan siempre queda nulo. Si VitaDayAsync devuelve null porque falta Person, el resumen pierde la prescripción vigente que VitaExtendedRead sí recupera. Esto contradice docs/vita-motor365.md → distinguir la ausencia confirmada de persona del fallo o denegación que ReadAsync convierte en null. Consultar la prescripción solo ante ausencia confirmada y probar los cuatro casos sin relajar autorización.

### Flujos de integración en screenshots/2026-12-12/qa

- [MEDIA] agent/ios-ui · Nutrición, Plan e Historial — 07-plan y 08-historial a 320 y 390 muestran pestañas y fondo vacío. 06-foto-revision sí permite distinguir confianza, cantidades y confirmación → esperar contenido visible o un estado vacío con acción antes de capturar cada pestaña y comprobar el registro al reabrir.
- [MEDIA] agent/ios-ui · Recorrido de alta y cierre — Desde 17-vitales hasta 26-nav-inicio se ven barras y avisos sin el contenido central en ambas anchuras. No se puede verificar la apertura del cofre ni la persistencia tras recuperar la conexión → sincronizar las capturas con el encabezado y los datos de destino, fallar la prueba si faltan y comparar puntos y pasos antes y después de reentrar.

Las imágenes vacías indican un problema de evidencia. No permiten concluir que la vista permanezca vacía en el dispositivo.

## Alcance de la pasada hasta b7ac2a3a

Revisión de diffs, capturas y resultados del builder. Los cinco archivos JavaScript modificados pasan node --check. No se ejecutaron Playwright, el build ni el simulador en esta pasada.

## a55f1e71 fix(nutrition): el pie de «Revisar registro» no deja ver los campos a 320 pt — revisado 2026-12-12 12:30

- [BAJA] src/features/wellness/nutrition/wellness-diet.css:1366 — El corte del degradado duplica los 12 px del relleno y sigue usando el alias legado. Si cambia solo el relleno, puede volver a verse el formulario bajo «Repetir foto» → compartir var(--ui-space-3) entre ambos y usar var(--ui-surface).

## 8039080c test(e2e): los scripts de QA manual recorren la app actual — revisado 2026-12-12 12:30

- [MEDIA] e2e/wellness-diet.mjs:45 — «Cambiar plato» se omite en ambos anchos. La avena del fixture cambia los carbohidratos de 52 a 70 g, por encima de los 13 g permitidos por swapAlternatives. Además, el selector de la línea 47 excluye la opción al marcarla, así que nunca podrá verificar aria-checked=true en ella → preparar una alternativa válida, localizarla por nombre estable, exigir el botón, aplicar el cambio y comprobar el plato al regresar.
- [MEDIA] e2e/wellness-onboarding.mjs:228 — El destino de Ejercicio acepta cualquier primer h1, incluido el de Nutrición si el toque no navega → exigir la pantalla de Ejercicio activa y la sesión hecha antes de guardar 24-nav-ejercicio.
- [MEDIA] e2e/wellness-onboarding.mjs:123 — La respuesta inmediata y homeMs dejan sin comprobar el estado de preparación y la llegada de mensajes con fecha que cubría la versión anterior → añadir un caso de generación pendiente con respuesta controlada, esperar su resolución y abrir la bandeja desde Inicio para verificar los mensajes.
- [MEDIA] e2e/wellness-sos.mjs:76 — El recorrido comprueba los resultados de auditoría y el número de avisos, pero dejó de exigir la pantalla de cancelación y la cantidad de contactos. Una llamada atribuida a otra pantalla también pasa → comparar los pares resultado/pantalla para Ejercicio y Nutrición y verificar los contactos del aviso con un perfil sintético completo.

## 2ada8227 docs(qa): handoffs con el recorrido y los pasos de QA actuales — revisado 2026-12-12 12:30

- [BAJA] docs/kan/HANDOFF-PRODUCCION-DIOMEDES.md:154 — El recorrido dirige a la cabecera para encontrar SOS en Inicio. En 14-inicio-320.png y 14-inicio-390.png aparece junto al dock → corregir también la línea 8 y distinguir Inicio de la sesión guiada.

## 7003bba8 docs(tasks): P4 scripts de QA hecha; hallazgos para exercise y shell — revisado 2026-12-12 12:30

- Sin hallazgos.

## 3f975b30 docs(tasks): Nutrición pasada 3 (N17–N20) según team.md — revisado 2026-12-12 12:30

- Sin hallazgos.

## 3cc046c1 Merge branch 'agent/ios-exercise' into agent/ios-ui — revisado 2026-12-12 12:30

- Sin hallazgos.

## fa1a12d9 Merge branch 'agent/ios-protocol' into agent/ios-ui — revisado 2026-12-12 12:30

- Sin hallazgos.

## 26896a98 Merge branch 'agent/ios-shell' into agent/ios-ui — revisado 2026-12-12 12:30

- [MEDIA] e2e/wellness-sos.mjs:92 — La resolución del conflicto cierra la hoja con el método interno dismiss(). Si la X queda tapada, el script aún puede pasar aunque el usuario no consiga volver al SOS de cabecera. Las capturas disponibles en qa/sos/03-modal de 320 y 390 muestran el acceso flotante anterior → pulsar el botón de cierre visible, verificar que la cabecera recibe el toque y regenerar ambas evidencias con la rama integrada.

## 48919b1a docs(agents): machine hygiene rule with cleanup script — revisado 2026-12-12 12:30

- Sin hallazgos.

## 454f8c6a docs(qa): el SOS queda bajo las hojas de Ionic (regla de ios-shell) — revisado 2026-12-12 12:30

- Sin hallazgos.

## b7ac2a3a docs(agents): cleanup only at the end of each task, own processes only — revisado 2026-12-12 12:30

- Sin hallazgos.

## Alcance de la pasada hasta 27831238

Se revisaron los cambios de cada commit y las resoluciones de integración. Se comprobaron la sintaxis de los 28 archivos TypeScript modificados y de la matriz de Playwright, la lectura de ambos JSON y el registro de voz en aislamiento. Se inspeccionaron capturas del equipo. En shell-contraste0-despues-{small,large}-dark.png, Inicio en Perfil alcanza 5,49:1 (#5052d4 sobre #f5f4fa), lo que resuelve el contraste señalado en acb9bbe5. No se ejecutaron el build, las suites completas ni el dictado en dispositivo.

## 379af0b5 fix(protocol): acreditar Vitales al guardar y reintentar sin duplicar mediciones — revisado 2026-12-12 13:03

- [MEDIA] e2e/wellness-onboarding.mjs:180 — Tras guardar el peso, creditVitals acredita el tercer paso y «Ahora» pasa a Emocional. El recorrido manual todavía espera «Ya lo hice», por lo que se detiene antes del cofre en la ruta de éxito → esperar la acreditación como en kan173-matrix.spec.mjs:550–557 y comprobar 3/5 al regresar. Actualizar también el paso 7 del handoff.
- [MEDIA] src/features/wellness/vitals/WellnessVitals.tsx:176 — Si falla solo la acreditación, el primer cambio de campo o de métrica borra el reintento mediante editCapture y clearFeedback. La medición ya quedó registrada → separar el paso pendiente del estado del formulario, conservarlo por cuenta y día y probar que se puede reintentar tras cambiar de métrica sin reenviar la medición.

## 47cef80e fix(protocol): conservar los puntos del cofre y mostrar la misma racha que Inicio — revisado 2026-12-12 13:03

- [MEDIA] src/features/wellness/protocol/WellnessProtocol.tsx:491 — Con cuenta, el cofre ya recupera sus puntos. En modo local, chestXp vuelve a cero al remontar aunque el historial conserve el cofre abierto. La condición de la línea 939 oculta el importe → reconstruir el crédito local de la fecha a partir del historial y la regla de puntos local. Probar cierre y reapertura sin sumar dos veces.

## 9e974ee9 style(exercise): separar el estado semanal del foco de cada sesión — revisado 2026-12-12 13:03

- Sin hallazgos.

## d982c785 style(exercise): distinguir el descanso de los ajustes del chequeo — revisado 2026-12-12 13:03

- Sin hallazgos.

## e2d945d6 fix(exercise): distinguir el guardado local del envío al Motor — revisado 2026-12-12 13:03

- [BAJA] src/features/wellness/exercise/GuidedSession.tsx:172 — «Guardado» deja al icono del teléfono, oculto para VoiceOver, como única indicación del destino local → usar «Guardado en este dispositivo» en ambos idiomas sin prometer sincronización.

## ed767ee0 feat(vita): dictar y escuchar sobre la pantalla actual y recuperar la escucha local — revisado 2026-12-12 13:03

- [MEDIA] src/features/wellness/vita/quick-store.ts:17 — El último panel registrado sustituye al anterior. Si se monta un segundo panel para la vista previa de volver y se cancela el gesto, su limpieza borra el receptor. En la prueba aislada, registrar A, registrar B, desmontar B y llamar a requestQuickVoice devolvió false sin invocar A → excluir los paneles bajo ScreenPeekContext del registro y probar la cancelación con el panel original aún montado.
- [MEDIA] src/features/wellness/vita/QuickVoice.tsx:89 — «Enviar» queda disponible durante la escucha y el texto reconocido se pinta en un párrafo sin edición. Si el dictado cambia una cifra, la única corrección es cerrar y empezar de nuevo → ofrecer un campo editable al detener la escucha y enviar únicamente el texto revisado. Cubrir el cambio de una cifra antes del envío.
- [BAJA] src/features/wellness/vita/vita.css:1194 — El diálogo y el indicador de escucha introducen --wh, --tx y --pur en estilos nuevos. Estos alias no siguen necesariamente el tema del módulo al montar el modal fuera de la página → usar los tokens de superficie, texto y acción --ui-* y comprobar el contraste en el portal de Ionic.

## 05889056 Merge branch 'agent/ios-ui' into agent/ios-exercise — revisado 2026-12-12 13:03

- Sin hallazgos.

## 690ac3b3 feat(vita): ilustrar las listas del catálogo y conservar la posición de lectura — revisado 2026-12-12 13:03

- [MEDIA] src/utils/vitaActions.ts:28 — La acción «Progreso» abre wellness-vitals, dedicada a mediciones. Cuando la respuesta trata de racha, puntos o cofre, la pantalla de destino carece de esos datos → dirigir el progreso del programa a Protocolo y reservar «Signos vitales» para mediciones. Añadir una prueba de navegación desde una respuesta sobre recompensas.

## a72883f4 fix(vita): indicar análisis y permitir volver a adjuntar tras un error — revisado 2026-12-12 13:03

- [BAJA] src/features/wellness/vita/VitaEntry.tsx:501 — Cada actualización de texto o token crea e invierte una copia de todo el historial visible para buscar el último mensaje del usuario → usar findLast o recorrer desde el final sin copiar el arreglo.

## 072c8a74 feat(shell): exponer los estados y gestos del orbe de Vita desde PatientLayout — revisado 2026-12-12 13:03

- Sin hallazgos.

## e7481c4d fix(vita): distinguir enlaces del Motor de tareas de ejercicio anteriores — revisado 2026-12-12 13:03

- Sin hallazgos.

## 2a4bac81 Merge branch 'agent/ios-shell' into agent/ios-assistant — revisado 2026-12-12 13:03

- Sin hallazgos.

## 2962b8ed docs(vita): registrar evidencias y pruebas pendientes en dispositivo — revisado 2026-12-12 13:03

- Sin hallazgos.

## 1f486571 docs(shell): registrar el recorrido de Vita, Inicio y Perfil y las pruebas pendientes — revisado 2026-12-12 13:03

- Sin hallazgos.

## 7b94772b fix(exercise): respetar el descanso en la semana y el mensaje de Vita — revisado 2026-12-12 13:03

- Sin hallazgos.

## eee236c7 fix(shell): mantener legible el enlace Inicio en la cabecera de Perfil — revisado 2026-12-12 13:03

- Sin hallazgos.

## df28eebd docs(blockers): ciclo de integración con exercise, protocol, shell y vita — revisado 2026-12-12 13:03

- Sin hallazgos.

## 5304f584 docs(blockers): iPhone sin instalar en este ciclo (4016) — revisado 2026-12-12 13:03

- Sin hallazgos.

## 0513a807 Merge branch 'agent/ios-exercise' into agent/ios-ui — revisado 2026-12-12 13:03

- Sin hallazgos.

## b6c632c7 Merge branch 'agent/ios-protocol' into agent/ios-ui — revisado 2026-12-12 13:03

- Sin hallazgos.

## f00e3b83 Merge branch 'agent/ios-shell' into agent/ios-ui — revisado 2026-12-12 13:03

- Sin hallazgos.

## 27831238 Merge branch 'agent/ios-assistant' into agent/ios-ui — revisado 2026-12-12 13:03

- Sin hallazgos.

## Revisión de las cuatro ramas después de 27831238

Ejercicio llegó a 4a6bbc94 y Asistente a 89496a26, incluido el informe de integración b2e3f6fc. Protocolo (47cef80e) y Shell (eee236c7) ya estaban cubiertos. Pasaron 56 pruebas de VoiceOverlay y AppDock en una copia temporal de 89496a26. Se revisaron 19 capturas nuevas de Vita. La secuencia vita-voz-chat confirma el teclado desde Inicio. El caso sin panel se comprobó en aislamiento, sin ejecutar el simulador ni el build completo.

## 4a6bbc94 docs(exercise): registrar segunda pasada de interacción y persistencia en iOS — revisado 2026-12-12 13:32

- Sin hallazgos.

## b2e3f6fc docs(blockers): ciclo de integración con assistant; suite completa en verde — revisado 2026-12-12 13:32

- Sin hallazgos.

## d5355df5 fix(vita): abrir el chat al elegir texto si falla la llamada — revisado 2026-12-12 13:32

- [MEDIA] agent/ios-assistant · src/components/VoiceOverlay.tsx:857 — «Usar chat de texto» cierra la llamada e ignora el false de requestVitaPanel(). En Peso e IMC, el orbe abre voz precisamente porque HomeActionPage no monta VitaEntry (App.tsx:226). Al ejecutar switchToChat sin receptor solo se llamó a closeVoice. Con el receptor que instala la prueba sí se abrió el chat → si falta receptor, abrir un panel de texto disponible y transferir el foco al compositor. Probar ambos estados de disponibilidad de voz desde Peso e IMC y conservar el caso de Inicio. P1 en TASKS.md de Vita.

## ccb6b610 style(vita): usar el tamaño de icono del sistema en los controles del chat — revisado 2026-12-12 13:32

- Sin hallazgos.

## 89496a26 docs(vita): registrar pruebas de servicios y recorridos en el simulador grande — revisado 2026-12-12 13:32

- Sin hallazgos.

## Alcance de la pasada hasta 51e2cad9

Cinco de los nueve commits ya estaban revisados en origen. Pasaron las 17 pruebas de CameraCapture y nutrition-experience en una copia temporal de la integración y la verificación de sintaxis de los dos archivos E2E. Se inspeccionaron diez capturas N17 y N18 del builder. No se ejecutaron el build completo, Playwright ni el simulador.

## b9ef40ec feat(nutrition): N17 foto de comida con íconos por alimento y galería clara — revisado 2026-12-12 13:43

- [ALTA] src/features/wellness/nutrition/wellness-diet.css:1500 — En n17/08-elegida.png, «Volver a tomar foto» alcanza 1,08:1 (#fff sobre #f4f6f9) y «Revisa tu foto» 1,28:1 (#142855 sobre #120f33). BLOCKERS ya advierte del tema del portal, pero CaptureFlow.tsx:209 activa is-dark por fase incluso en tema claro. El botón hereda un fondo claro y la regla local le asigna texto blanco → definir pares de texto y fondo para la vista previa y sus acciones, con contraste mínimo 4,5:1 en ambos temas.
- [MEDIA] e2e/nutrition-states.spec.mjs:182 — Los tres escenarios de cancelación parten de un desayuno registrado. La prueba también acepta cero comidas, de modo que perder el desayuno pasaría inadvertido → comprobar que se mantienen el desayuno y el contador 1 de 4 después de cancelar.

## 1ab05177 feat(nutrition): N18 registro manual de la comida de «Ahora» con íconos — revisado 2026-12-12 13:43

- [MEDIA] src/features/wellness/nutrition/WellnessDiet.tsx:572 — Al completar las cuatro comidas, quickMeal queda indefinida. «Manual» sigue habilitado y emite háptica sin abrir nada (QuickActions.tsx:73–79) → deshabilitarlo cuando no quede comida pendiente y ofrecer Historial para corregir. Mantenerlo disponible sin red si quedan comidas.
- [MEDIA] e2e/nutrition-states.spec.mjs:249 — La prueba manual valida el contador aunque el resumen muestre un plato distinto. En n18/nutrition-manual-alimento-large-light.png se añade solo arroz cocido y en nutrition-manual-hoy-large-light.png aparece «Pechuga de pollo, Arroz · 130 kcal». TodayMealCard.tsx:76 obtiene el nombre del plan → verificar la fila tras guardar y reabrir. Mostrar solo datos confirmados y omitir los ingredientes propuestos si el registro no conserva nombres.
- [BAJA] src/features/wellness/nutrition/wellness-diet.css:1614 — El nuevo bloque repite el selector anterior y añade 10 px y --aw-iris-soft para el icono genérico → consolidar las reglas y usar los tokens de espaciado y superficie --ui-* también en el icono de captura.

## 60779c8c Merge branch 'agent/ios-exercise' into agent/ios-ui — revisado 2026-12-12 13:43

- Sin hallazgos.

## 51e2cad9 Merge branch 'agent/ios-assistant' into agent/ios-ui — revisado 2026-12-12 13:43

- Sin hallazgos.

## Alcance de la pasada hasta 772ee516

Revisión de 20 commits pendientes, incluidas las resoluciones de las integraciones. Pasaron 98 pruebas de Vitest en VoiceOverlay, vita-panel-pearl, wellness-home y nutrition-experience. Hubo conexiones rechazadas a localhost:3000 durante la ejecución. Sin build nativo ni ejecución de Playwright o simulador en esta pasada.

Seguimiento del P0 b9ef40ec, ya abierto en TASKS.md del builder. En 1ce98893 las reglas para el título y la acción de repetir foto quedan dentro de prefers-color-scheme: dark (wellness-diet.css, línea 2496). La captura también usa .is-dark con el sistema en claro. Queda pendiente verificar el contraste en claro antes de cerrar la tarea original.

## 07a97d15 docs(qa): registra la primera revisión de los tres módulos — revisado 2026-12-12 14:05

- Sin hallazgos.

## 05f6024d docs(qa): contrasta la cámara de Nutrición y la sesión en simulador grande — revisado 2026-12-12 14:05

- Sin hallazgos.

## d0914615 docs(qa): actualiza Nutrición y Ejercicio tras N8, E8 y la vista previa de N9 — revisado 2026-12-12 14:05

- Sin hallazgos.

## dabe8f11 fix(vita): abrir un chat temporal cuando la llamada no tiene panel local — revisado 2026-12-12 14:05

- [MEDIA] src/features/wellness/vita/VitaEntry.tsx:218 — Al pasar de voz a texto desde Peso e IMC o Síntomas, el panel temporal usa «home». Carga el historial de Inicio, envía ese contexto y permite borrar esa conversación desde otra pantalla (useVitaConversation.ts, líneas 106, 182 y 254) → pasar el módulo de origen o aislar la sesión temporal cuando no haya módulo. Probar con historial previo en Inicio y comprobar que sigue intacto al borrar el chat temporal.

## f25711a6 docs(dark): registrar alcance de la auditoría de apariencia — revisado 2026-12-12 14:05

- Sin hallazgos.

## 600e8314 Merge branch 'agent/ios-ui' into agent/ios-protocol — revisado 2026-12-12 14:05

- Sin hallazgos.

## 49ef3b65 docs(dark): priorizar defectos por ruta y registrar las capturas iniciales — revisado 2026-12-12 14:05

- Sin hallazgos.

## c9556ed3 fix(vita): seguir la respuesta al redimensionar el chat y respetar la lectura — revisado 2026-12-12 14:05

- [BAJA] src/features/wellness/vita/VitaEntry.tsx:417 — El efecto depende de lastText y desconecta y vuelve a crear el ResizeObserver en cada cambio de longitud durante la respuesta. Además programa otro desplazamiento por frame → mantener el observador mientras el panel esté abierto, actualizar el elemento observado cuando cambie el último mensaje y agrupar los desplazamientos en un solo frame.

## 825b1915 fix(dark): adaptar Vitales, su historial y selectores a la apariencia de iOS — revisado 2026-12-12 14:05

- Sin hallazgos.

## 4ec8cc52 fix(shell): mostrar un único reintento al fallar el plan en Inicio — revisado 2026-12-12 14:05

- Sin hallazgos.

## 5d514dae fix(dark): mantener la paleta al cerrar el día y registrar peso y cintura — revisado 2026-12-12 14:05

- Sin hallazgos.

## 0351de7d test(vita): documentar el recorrido autenticado del orbe en cinco módulos — revisado 2026-12-12 14:05

- Sin hallazgos.

## 1ce98893 fix(dark): dar contraste al menú, registro y revisión de fotos de Nutrición — revisado 2026-12-12 14:05

- Sin hallazgos.

## 08c6dc76 fix(dark): unificar los estados de suplementos y su formulario — revisado 2026-12-12 14:05

- Sin hallazgos.

## 7f87feb9 feat(nutrition): N19 deshacer el agua y prueba de agua y suplementos — revisado 2026-12-12 14:05

- [MEDIA] e2e/nutrition-states.spec.mjs:290 — La prueba fuerza el clic en «Deshacer» y, si falla, invoca click() directamente en el primer botón del shadow root. Puede pasar aunque otra capa impida tocar la acción → localizar el botón por nombre accesible y hacer un toque normal sin fallback. Comprobar que vuelve a cero en ambos tamaños.

## b4fc172d Merge branch 'agent/ios-protocol' into agent/ios-ui — revisado 2026-12-12 14:05

- Sin hallazgos.

## 55767dfb Merge branch 'agent/ios-shell' into agent/ios-ui — revisado 2026-12-12 14:05

- Sin hallazgos.

## 16f9a076 Merge branch 'agent/ios-assistant' into agent/ios-ui — revisado 2026-12-12 14:05

- Sin hallazgos.

## 6897f1ff Merge branch 'agent/ios-qa' into agent/ios-ui — revisado 2026-12-12 14:05

- Sin hallazgos.

## 772ee516 Merge branch 'agent/ios-review' into agent/ios-ui — revisado 2026-12-12 14:05

- Sin hallazgos.

## Alcance de la pasada hasta 25d317ea

Revisión de ocho commits, incluidas dos integraciones. Contraste calculado sobre los colores declarados, sin simulador ni build nativo. Vitest sobre 25d317ea en copia aislada. En la primera ejecución pasaron 19 de 22 pruebas y fallaron tres de Nutrición con el límite predeterminado de 5 s. Al repetir useMotionPrefs y nutrition-experience con 30 s por prueba pasaron las 22.

## 33ef0f7a fix(dark): adapta la sesión y la hoja de molestias de ejercicio al sistema — revisado 2026-12-12 14:17

- Sin hallazgos.

## 706db8ba fix(dark): aplica la paleta de Vita al chat, adjuntos y llamada — revisado 2026-12-12 14:17

- Sin hallazgos.

## 7bea0d3d fix(dark): comparte la paleta del sistema con las rutas secundarias y sus modales — revisado 2026-12-12 14:17

- [MEDIA] src/theme/variables.css:495 — En modo oscuro la nueva paleta alcanza el acceso. Durante el envío, «Ingresando…» conserva el blanco de global.css:34613 sobre el fondo de global.css:36251, ahora #b9b6ff (1,88:1). Activación también fija blanco en global.css:36478 → usar var(--ui-on-primary) en el texto de espera y la flecha de ambos formularios. Verificar con respuesta demorada y contraste de texto ≥ 4,5:1 en ambas apariencias.

## eb36547c fix(community): sigue la apariencia del sistema durante la sesión — revisado 2026-12-12 14:17

- Sin hallazgos.

## 7be5a0c8 fix(dark): recupera el contraste del plan y su progreso — revisado 2026-12-12 14:17

- Sin hallazgos.

## 108fced8 fix(nutrition): contraste de la vista previa de la foto y acciones sin comida pendiente — revisado 2026-12-12 14:17

- Sin hallazgos.

## bdd2da3f Merge branch 'agent/ios-protocol' into agent/ios-ui — revisado 2026-12-12 14:17

- Sin hallazgos.

## 25d317ea Merge branch 'agent/ios-review' into agent/ios-ui — revisado 2026-12-12 14:17

- Sin hallazgos.

## Alcance de la pasada hasta 491eba1e

Revisión de 13 commits frente a DESIGN.md y las referencias del iPhone del 12/12. Comparé capturas existentes del simulador grande en ambas apariencias para chat, contacto, medicación, peso, calendario y síntomas. En 46d48f85 el historial oscuro de Vita pasa de blanco sobre lavanda a #17162e sobre #b9b6ff, con contraste superior a 9:1. El claro conserva el texto blanco sobre azul. Las capturas 09 y 10 también muestran problemas de voz que este cambio de color no aborda. Sin regresiones nuevas de U1–U13 identificadas. No ejecuté build ni pruebas interactivas en esta ronda.

## a75e4400 fix(dark): unifica el fondo y el estado vacío de Peso e IMC — revisado 2026-12-12 14:38

- Sin hallazgos.

## 88bc834a fix(dark): da contraste al formulario de contacto de emergencia — revisado 2026-12-12 14:38

- Sin hallazgos.

## 81ce6335 fix(dark): mejora el aviso y el contador de síntomas — revisado 2026-12-12 14:38

- Sin hallazgos.

## 039bac00 fix(dark): adapta los pasos del cuestionario de objetivos — revisado 2026-12-12 14:38

- Sin hallazgos.

## cf26fe5e fix(dark): adapta el registro y los reportes de medicación — revisado 2026-12-12 14:38

- Sin hallazgos.

## df8e408b fix(dark): ajusta acceso, casillas y navegación de evaluaciones — revisado 2026-12-12 14:38

- [MEDIA] src/theme/wellness-modules.css:346 — Corrección parcial del hallazgo de 7bea0d3d. El botón recibe --color, pero al enviar el formulario global.css:34613 fija blanco en ::part(native) y global.css:36251 cambia el fondo a lavanda. «Ingresando…» sigue en 1,88:1 → aplicar color: var(--ui-on-primary) directamente a la parte nativa durante el envío y comprobar el estado ocupado con una respuesta demorada.

## 9348f542 fix(dark): mejora los indicadores del año, avisos y cambio de objetivo — revisado 2026-12-12 14:38

- Sin hallazgos.

## afe21204 Merge branch 'agent/ios-ui' into agent/ios-protocol — revisado 2026-12-12 14:38

- Sin hallazgos.

## 77da01aa fix(dark): distingue los días disponibles en el calendario de comidas — revisado 2026-12-12 14:38

- Sin hallazgos.

## ce193978 docs(agents): Vita Fase 1 — vita-agent al servidor, ios-exercise toma Vita en la app — revisado 2026-12-12 14:38

- Sin hallazgos.

## 46d48f85 fix(dark): asegura contraste en el historial de mensajes de Vita — revisado 2026-12-12 14:38

- Sin hallazgos.

## 57acb972 docs(blockers): ciclo de integración para TestFlight en verde — revisado 2026-12-12 14:38

- Sin hallazgos.

## 491eba1e Merge branch 'agent/ios-protocol' into agent/ios-ui — revisado 2026-12-12 14:38

- Sin hallazgos.

## Revisión cruzada desde 491eba1e · U1–U3, U6–U11 y F1-A1 a F1-A3

Cortes por rama en b06f1145 (shell), d5818c25 (protocol) y c2ca6c45 (exercise). Contrasté los cambios con DESIGN.md, las capturas 01–10 del iPhone y las evidencias disponibles de los tres worktrees. La revisión de U10 es preliminar y no recibe marca de commit. ALTA corresponde a P0 y MEDIA a P1.

En 23454ad8 pasaron 35 pruebas de Vitest en cinco suites de Vita. Con entradas sintéticas adicionales reproduje el saludo en inglés que desplaza al español y la aceptación de una propuesta de agua sin cantidad. No ejecuté el build integrado, llamadas, escrituras reales ni un recorrido propio en dispositivo. Los bloqueos de F1-A2 y A3 ya descritos en BLOCKERS.md de exercise quedan asignados a sus responsables.

## 7c38da4b feat(shell): centrar el único SOS y separar el orbe arrastrable de Vita — revisado 2026-12-12 15:22

- [ALTA] src/App.tsx:229 — U1 · Mantener pulsado el orbe en Peso e IMC o Síntomas no abre el chat. Esas páginas no montan VitaEntry y se descarta el false de requestVitaPanel. → Abrir un solo chat de texto con foco y contexto correcto también sin panel local. Probar pulsación larga y Mayús+Enter en ambas rutas y comprobar que el toque corto sigue abriendo voz.
- [ALTA] src/features/wellness/explore/ExploreSheet.tsx:258 — U10 · La versión local de Explorar mueve a la cabecera el SOS que U1 elimina. Las capturas u10-final muestran botón y mosaico SOS. U1 también elimina onPanic del llamador. → Integrar la barra de cierre sin recuperar xp-sos ni onPanic. Verificar tipos, ausencia de duplicados y acceso al único SOS desde la navegación al cerrar Explorar, con búsqueda activa y en ambos temas.

## 9817a762 fix(shell): respetar la superficie de la cabecera y el final del contenido — revisado 2026-12-12 15:22

- Sin hallazgos.

## b06f1145 style(home): separar accesos y plan con jerarquía común en ambos temas — revisado 2026-12-12 15:22

- [MEDIA] src/features/wellness/home/home-v2.css:1281 — U3 · La regla de dos columnas de Para ahora no tiene un ancestro con container-type en Inicio. Siguen cuatro columnas y el texto secundario mide 11 px a escala normal. → Definir un contenedor de ancho en Inicio o usar una media query aplicable. Comprobar dos columnas bajo 23 rem, metadatos de al menos 12 px y etiquetas completas al 200 % en ambos temas.

## baa586e7 fix(dark): adapta Suplementos sin rutina y su estado de carga — revisado 2026-12-12 15:22

- Sin hallazgos.

## c0226b6a fix(dark): conserva el contraste mientras se abre la galería — revisado 2026-12-12 15:22

- Sin hallazgos.

## d541734d docs(dark): registra evidencias y cobertura nativa pendiente de consentimiento — revisado 2026-12-12 15:22

- Sin hallazgos.

## fd1f31e7 Merge branch 'agent/ios-ui' into agent/ios-protocol — revisado 2026-12-12 15:22

- Sin hallazgos.

## f4c37513 fix(notifications): ordena avisos por vigencia y cubre la pantalla de origen — revisado 2026-12-12 15:22

- [MEDIA] src/components/notifications/NotificationsModal.tsx:128 — U6 · Si Notificaciones queda abierta al cambiar de día, los avisos de ayer siguen en Requieren tu acción. El cálculo de hoy se memoriza solo por lista y apertura. → Reagrupar al pasar la medianoche local y al volver del segundo plano. Probar 23:59 a 00:01 sin modificar la lista ni reabrir la hoja.

## 57c4c93e fix(inbox): muestra el progreso real y retira el aviso de demostración — revisado 2026-12-12 15:22

- Sin hallazgos.

## a31f15a0 fix(sos): adapta la cuenta atrás al sistema y muestra contacto y ubicación — revisado 2026-12-12 15:22

- Sin hallazgos.

## d5818c25 fix(plan): muestra la perla y el estado de cada etapa con accesos completos — revisado 2026-12-12 15:22

- Sin hallazgos.

## 6a40b9ee feat(vita): confirmar propuestas de captura en chat y llamada — revisado 2026-12-12 15:22

- [MEDIA] src/services/chat/vita-capture.ts:46 — F1-A1 · Una propuesta record_water con resumen «Agua» y solo observedAt pasa parseCapture y habilita Confirmar sin mostrar la cantidad. → Validar los datos esenciales de cada operación antes de confirmar. En chat y voz, sin amountMl solo se puede corregir o cancelar y no se envía la confirmación. Probar también una cantidad válida.

## d20f94f6 fix(vita): limpiar saludos de voz y mostrar completo el aviso del chat — revisado 2026-12-12 15:22

- [ALTA] src/utils/voiceTranscript.ts:44 — U11 · Con la app en español, si el SDK saluda primero en inglés se conserva ese saludo y se oculta el español. La llamada en VoiceOverlay.tsx:695 también prioriza el primer saludo. → Preferir el idioma activo en llamada e historial. Probar ambos órdenes en español e inglés, con una pregunta entre saludos, y conservar cada turno útil sin fragmentos ni duplicados.

## 197fb9d3 feat(vita): abrir destinos y solicitar revisión de SOS sin temporizador — revisado 2026-12-12 15:22

- [ALTA] src/components/chat/useVitaSos.ts:13 — F1-A2 · Las peticiones SOS por voz y chat emiten vita:sos-review sin receptor en el shell. Solo aparece el aviso de usar el botón manual. → Atender el evento en el shell, abrir la revisión por encima de Vita y esperar confirmación explícita. Con dobles, comprobar que tras 10 s no hay llamada ni envío, Cancelar vuelve al origen y el SOS manual mantiene su cuenta atrás.
- [MEDIA] src/components/chat/VitaActions.tsx:33 — F1-A2 · Ver sesión guiada descarta guided_workout.ref y solo navega a la portada de Ejercicio. → Resolver la referencia de la sesión solicitada desde chat y voz. Probar dos referencias distintas y una no disponible, con recuperación explícita y sin abrir otra rutina.

## 9b0df61c Merge branch 'agent/ios-ui' into agent/ios-exercise — revisado 2026-12-12 15:22

- Sin hallazgos.

## 23454ad8 feat(vita): refrescar datos por cuenta tras recibir el comprobante — revisado 2026-12-12 15:22

- [MEDIA] src/services/chat/vita-refresh.ts:34 — F1-A3 · Nutrición no escucha vita:intake-refresh. El agua o comida confirmada por Vita puede aparecer en Inicio y faltar en Hoy e Historial. → Leer el registro confirmado de la cuenta y fecha al recibir el evento y al entrar, sin sumar la propuesta. Probar comprobante repetido, cambio de cuenta y conservación de borradores.

## c2ca6c45 docs(vita): registrar pruebas locales y bloqueos de verificación en desarrollo — revisado 2026-12-12 15:22

- Sin hallazgos.

## Alcance de la pasada hasta 3faeed00

Seis commits pendientes. Revisé las integraciones y contrasté U4 con la captura 01 del iPhone y las capturas de ios-shell en ambos temas. El avatar ya queda anclado y se ve el final de la lista. En este corte Explorar no incluye xp-sos. Siguen pendientes la pulsación larga sin panel local, el receptor de vita:sos-review y el orden de los saludos de voz, ya asignados en la revisión anterior. Sin build ni ejecución propia en dispositivo.

## a2e3e11e fix(profile): anclar el avatar y dar contraste a la lista completa — revisado 2026-12-12 15:32

- [ALTA] src/theme/variables.css:496 — U4 incorpora Perfil al tema oscuro y cambia el fondo activo de «Vibración al tocar» sin adaptar el indicador blanco. En shell-ios-qa-u4b-dark-large.png se mide #fff sobre #b9b6ff (1,88:1), por debajo del mínimo de 3:1 para controles. En claro el fondo es #5052d4 → aplicar --handle-background-checked: var(--ui-on-primary) a .pf-reference .haptics-switch ion-toggle. Verificar ambos estados en iOS nativo y ambas apariencias.
- [MEDIA] src/theme/wellness-modules.css:83 — La tarjeta de identidad de Perfil conserva el degradado morado, borde, sombra y radio grande en ambos temas. También queda sparklesOutline en «Privacidad de IA» (ProfilePage.tsx:494). Son elementos previos visibles en U4 → usar una superficie sólida con una sola separación y un icono de privacidad. Verificar con nombre largo y texto al 200 %.

## a20537ba docs(tasks): F1-A3 asignada a Nutrición; P0 de la vista previa hecho — revisado 2026-12-12 15:32

- Sin hallazgos.

## 270cfa46 Merge branch 'agent/ios-shell' into agent/ios-ui — revisado 2026-12-12 15:32

- Sin hallazgos.

## 7a510114 Merge branch 'agent/ios-protocol' into agent/ios-ui — revisado 2026-12-12 15:32

- Sin hallazgos.

## ad3b3b54 Merge branch 'agent/ios-exercise' into agent/ios-ui — revisado 2026-12-12 15:32

- Sin hallazgos.

## 3faeed00 Merge branch 'agent/ios-review' into agent/ios-ui — revisado 2026-12-12 15:32

- Sin hallazgos.

## Alcance de la pasada hasta 4f72462e

Cinco commits pendientes. Contrasté las referencias 01, 07 y 08 del iPhone con las capturas de ios-shell de Accesos e Inicio en claro y oscuro y de Perfil en oscuro. El cierre queda junto al título de la hoja y «Hoy te queda» usa una ilustración. El candado corrige el icono de Privacidad de IA. La tarea a2e3e11e de contraste del interruptor sigue abierta. No ejecuté build ni pruebas interactivas en esta ronda.

## fd2dd8bb fix(home): separar el cierre de Accesos y unificar sus ilustraciones — revisado 2026-12-12 15:50

- Sin hallazgos.

## e6eb7ea7 fix(profile): identificar Privacidad de IA con un candado — revisado 2026-12-12 15:50

- Sin hallazgos.

## e1531c74 style(home): compactar el resumen del plan y acercar los pasos al título — revisado 2026-12-12 15:50

- [BAJA] src/features/wellness/home/home-plan-hero.css:121 — El nuevo diámetro de 72 px se repite en el anillo, el esqueleto (línea 289) y HomeTodayCard.tsx:191. Al cambiarlo por separado pueden desalinearse el gráfico y la reserva de espacio durante la carga → definir el diámetro una sola vez y compartirlo entre el gráfico, el estado sin datos y el esqueleto mediante una variable CSS.

## 870591cc docs(tasks): P0 de shell desde REVIEW a2e3e11e — revisado 2026-12-12 15:50

- Sin hallazgos.

## 4f72462e Merge branch 'agent/ios-shell' into agent/ios-ui — revisado 2026-12-12 15:50

- Sin hallazgos.

## Alcance de la pasada hasta 14751288

Cinco commits pendientes. Referencias del iPhone 06 y 09–10, DESIGN.md y capturas previas de Explorar y Vita. La integración 715bff69 conserva el cierre independiente, elimina el SOS de la hoja y mantiene el filtro del mosaico de SOS de Inicio. La captura previa u10-final no representa esa resolución. Comprobaciones directas con entradas sintéticas sobre voiceTranscript.ts y vita-capture.ts. El saludo localizado sustituye al extranjero en el caso simple y record_water bloquea la fecha sin cantidad y admite 250 ml. Sin build, suite completa ni captura propia del integrado.

## 9aee5918 fix(explore): unifica las novedades y separa los controles de la lista — revisado 2026-12-12 16:01

- Sin hallazgos.

## d18f0e7f fix(vita): priorizar el idioma activo en la llamada y su historial — revisado 2026-12-12 16:01

- [ALTA] src/utils/voiceTranscript.ts:51 — U11 pierde contenido del historial. En un hilo y sesión sin providerResponseId, «Hola, soy Vita.» seguido de «Hola, soy Vita. Empecemos por tu plan.» sustituye el saludo por el texto ampliado en la línea 66. Después de una pregunta, otro «Hola, soy Vita.» sobrescribe ese mismo índice. Reproduje que desaparece «Empecemos por tu plan.» → sustituir solo un saludo completo reconocido y conservar el turno útil cuando la posición ya contiene una respuesta. Cubrir ambos idiomas y respuestas sin identificador.
- [MEDIA] src/components/VoiceOverlay.tsx:699 — Aunque la llamada descarta un saludo repetido, ejecuta setActions con las acciones del eco. Si llega sin acciones tras una propuesta, borra los controles de confirmación mientras se mantiene el texto anterior → actualizar texto y acciones juntos solo al aceptar el turno. Probar una propuesta seguida de un saludo descartado y luego una respuesta nueva.

## 5e21de41 fix(vita): impedir confirmaciones sin datos esenciales en voz y chat — revisado 2026-12-12 16:01

- [MEDIA] src/services/chat/vita-capture.ts:57 — La validación de localDate acepta días inexistentes. Reproduje que hasCaptureDetails devuelve true para close_day tanto con 2026-02-29 como con 2026-02-31 porque Date.parse normaliza las fechas → validar los componentes del calendario y bloquear la confirmación de fechas imposibles en tarjeta y servicio. Cubrir también el 29 de febrero de un año bisiesto.

## 715bff69 Merge branch 'agent/ios-protocol' into agent/ios-ui — revisado 2026-12-12 16:01

- Sin hallazgos.

## 14751288 Merge branch 'agent/ios-exercise' into agent/ios-ui — revisado 2026-12-12 16:01

- Sin hallazgos.

## 2a9f346e Merge branch 'agent/ios-review' into agent/ios-ui — revisado 2026-12-12 16:11

- Sin hallazgos.

## 21769ed8 docs(agents): Perfil pasa a ios-protocol; hojas de Notificaciones, Bandeja y Correo a ios-shell — revisado 2026-12-12 16:11

- [MEDIA] docs/agents/team.md:12 — El traspaso de Perfil a ios-protocol y de Notificaciones a ios-shell deja dos tareas abiertas con el dueño anterior en TASKS.md del builder. El P0 del interruptor de Perfil (a2e3e11e, línea 17) sigue asignado a shell y el P1 del cambio de día en Notificaciones (f4c37513, línea 24) a protocol → reasignar las entradas existentes al responsable de cada vista y conservar sus referencias y criterios. Si la lógica de vigencia permanece en protocol, explicitar esa excepción.

## Alcance de la pasada hasta f3e61153

Veinte commits pendientes. Comparé el código con DESIGN.md, las referencias del iPhone y capturas existentes de Perfil, navegación, orbe y voz. Vitest en copia aislada de f3e61153 pasó 92 pruebas de seis suites con 30 s por prueba. Hubo ECONNREFUSED en localhost:3000 y ECONNRESET. Sin build nativo ni recorrido propio en dispositivo. Los casos de dos referencias y de saturación de los bordes se reprodujeron con datos sintéticos, sin escrituras reales.

Corrección de la revisión de b06f1145. El contenedor de Inicio sí existía en src/components/shell/app-dock.css:12. Retiro la afirmación de que faltaba container-type y la indicación de añadirlo. Sigue vigente la observación sobre el tamaño de 11 px de los metadatos.

## fd73f35e fix(vita): comprobar la referencia antes de abrir la sesión guiada — revisado 2026-12-12 16:36

- [MEDIA] src/services/chat/vita-workout.ts:30 — Se admite cualquier referencia presente en actions, pero se devuelve siempre el único ejercicio de data. Con dos referencias distintas en la misma respuesta simulada ambas devolvieron la misma rutina A. La prueba actual cambia la respuesta entre peticiones → resolver la receta asociada a la referencia o rechazar el contexto ambiguo antes de navegar. Probar dos referencias simultáneas en chat y voz.

## 769fe877 fix(vita): mantener el ancho del chat al enfocar en iOS — revisado 2026-12-12 16:36

- Sin hallazgos.

## 59785a44 Merge branch 'agent/ios-ui' into agent/ios-exercise — revisado 2026-12-12 16:36

- Sin hallazgos.

## ceff9afa fix(inbox): consulta las asignaciones iniciales de la cuenta activa — revisado 2026-12-12 16:36

- Sin hallazgos.

## dd4b1bb1 fix(plan): confirma la etapa de evaluación con el progreso de la cuenta — revisado 2026-12-12 16:36

- [MEDIA] src/features/wellness/home/WellnessPlan.tsx:55 — Al cargar o fallar la consulta de evaluaciones se sustituyen ambos recuentos por cero. WellnessPlanOverview.tsx:52 y 135 anuncia «Pendiente» incluso si la persona ya terminó. El error queda sin reintento → distinguir el progreso desconocido del pendiente, conservar el último dato válido de la cuenta y ofrecer reintento si falla la consulta.

## d042a226 fix(assessments): conserva el contraste de las evaluaciones completadas — revisado 2026-12-12 16:36

- Sin hallazgos.

## afeddb37 docs(ux): registra la verificación de vistas secundarias y la nueva ronda — revisado 2026-12-12 16:36

- Sin hallazgos.

## 23bc8b08 Merge branch 'agent/ios-ui' into agent/ios-protocol — revisado 2026-12-12 16:36

- Sin hallazgos.

## 83514fd0 docs(vita): registrar navegación real y dependencias de la sesión y SOS — revisado 2026-12-12 16:36

- Sin hallazgos.

## b76e804a docs(vita): dejar pendiente la verificación de F1-S3 con comprobante real — revisado 2026-12-12 16:36

- Sin hallazgos.

## a563b30b Merge branch 'agent/ios-ui' into agent/ios-exercise — revisado 2026-12-12 16:36

- Sin hallazgos.

## 31dd78af fix(shell): prolongar el contenido bajo las barras con el fondo de la ruta — revisado 2026-12-12 16:36

- [MEDIA] src/theme/patient-layout.css:54 — El margen negativo extiende los controles de la página bajo el pie. La máscara los vuelve transparentes, pero siguen recibiendo toques entre el orbe y el dock porque el pie deja pasar los eventos (línea 77). El CTA «Continuar mi plan» aparece parcialmente oculto en shell-ios-qa-r2-drag-large.png → excluir las zonas invisibles de los toques sin impedir el desplazamiento. Comprobar que pulsar la franja vacía no dispara el CTA y que se puede activar tras desplazarlo a la vista.

## 8cf20f34 fix(vita): rechazar días inexistentes antes de confirmar una captura — revisado 2026-12-12 16:36

- Sin hallazgos.

## c312643e feat(profile): presenta los ocho destinos del plan con ilustraciones 3D — revisado 2026-12-12 16:36

- Sin hallazgos.

## c498ff0a fix(vita): recordar el arrastre y dejar solo la perla sobre el contenido — revisado 2026-12-12 16:36

- [ALTA] src/components/brand/orb-position.ts:55 — U1/R2. Si ambos bordes están ocupados, todos los candidatos se descartan y best conserva bounds.top. El orbe vuelve a caer sobre un control. Reproduje una ventana de 375 px con 13 filas de 50 px cada 56 px desde y=40. La última ocupa y=712–762 y el orbe se sitúa en y=680–736. El texto también se admite con penalización en vez de excluirse → reservar una posición fuera del contenido interactivo si no hay hueco. Cubrir las dos columnas laterales ocupadas, desplazamiento, remontaje y texto al 200 %.

## 521f5b2d docs(tasks): P0 de exercise desde REVIEW d18f0e7f — revisado 2026-12-12 16:36

- Sin hallazgos.

## 88158000 Merge branch 'agent/ios-shell' into agent/ios-ui — revisado 2026-12-12 16:36

- Sin hallazgos.

## 61fa19e2 Merge branch 'agent/ios-protocol' into agent/ios-ui — revisado 2026-12-12 16:36

- Sin hallazgos.

## d5312dbb Merge branch 'agent/ios-exercise' into agent/ios-ui — revisado 2026-12-12 16:36

- Sin hallazgos.

## f3e61153 Merge branch 'agent/ios-review' into agent/ios-ui — revisado 2026-12-12 16:36

- Sin hallazgos.

## f7ba19ed style(home): distinguir las secciones con encabezados e iconos uniformes — revisado 2026-12-12 17:08

- Sin hallazgos.

## 3533b57d feat(profile): pliega los contactos de emergencia y abre el que requiere corrección — revisado 2026-12-12 17:08

- [MEDIA] agent/ios-protocol · src/components/EmergencyContactSection.tsx:80,172 — quitar el segundo contacto desmonta el botón que conserva el foco. Al abrir por validación solo se desplaza la vista → devolver el foco al control para añadir el contacto y enfocar el primer campo inválido al desplegarlo. Probar teclado y VoiceOver.

## 7077d313 fix(vita): mantener legible la llamada y conservar respuestas y acciones ante ecos — revisado 2026-12-12 17:08

- [MEDIA] agent/ios-exercise · src/utils/voiceTranscript.ts:40 — las siete esperas de vita-voz-historial-antes-large-dark.png todavía producen tres entradas. Entre «Estoy aquí cuando tengas una pregunta» y «Seguiré aquí esperando tu pregunta», la variante «Estoy aquí cuando necesites hablar conmigo» rompe la agrupación → incluir esa frase exacta en isWaitingPrompt y probar la secuencia conservando respuestas útiles y acciones.

## da7fc26d docs(profile): registra las pruebas del plan y los contactos — revisado 2026-12-12 17:08

- Sin hallazgos.

## 41f019e5 fix(profile): asegura contraste de campos, identidad y acciones deshabilitadas — revisado 2026-12-12 17:08

- Sin hallazgos.

## 1a6c3364 Merge branch 'agent/ios-ui' into agent/ios-protocol — revisado 2026-12-12 17:08

- Sin hallazgos.

## 12e6ab92 fix(vita): conservar el borde elegido junto a encabezados de Inicio en pantallas estrechas — revisado 2026-12-12 17:08

- [ALTA] agent/ios-shell · src/components/brand/orb-position.ts:99 y src/components/shell/app-dock.css:156 — con el orbe anclado a la izquierda junto al encabezado y «Ver todo», el ajuste lo reduce a 44 px y clip-path: circle(48%) recorta el botón. En la reproducción a 375 × 812, caja en (16, 320), elementFromPoint alcanza el botón en solo 42 de los 44 píxeles de la fila central → limitar el recorte al arte y comprobar el área táctil completa y el foco sin invadir el enlace vecino.

## 4cc3db34 Merge branch 'agent/ios-ui' into agent/ios-exercise — revisado 2026-12-12 17:08

- Sin hallazgos.

## 051836a9 docs(vita): registrar verificación de U11 y cobertura pendiente de F1-A4 — revisado 2026-12-12 17:08

- Sin hallazgos.

## 2b7af77a docs(tasks): P0 de shell desde REVIEW c498ff0a — revisado 2026-12-12 17:08

- Sin hallazgos.

## 1f2a25dd fix(vita): evitar gráficos de progreso al acomodar la perla — revisado 2026-12-12 17:08

- Sin hallazgos.

## 4feb6a5d Merge branch 'agent/ios-shell' into agent/ios-ui — revisado 2026-12-12 17:08

- Sin hallazgos.

## adc84e7c Merge branch 'agent/ios-protocol' into agent/ios-ui — revisado 2026-12-12 17:08

- Sin hallazgos.

## 92af1a4c Merge branch 'agent/ios-exercise' into agent/ios-ui — revisado 2026-12-12 17:08

- Sin hallazgos.

## 3e7dd731 Merge branch 'agent/ios-review' into agent/ios-ui — revisado 2026-12-12 17:08

- Sin hallazgos.

## 7b4a79b0 Merge branch 'agent/ios-shell' into agent/ios-ui — revisado 2026-12-12 17:08

- Sin hallazgos.

## 833982d4 docs(agents): Nutrición pasa a ios-protocol; ios-builder queda solo con integración — revisado 2026-12-12 17:08

- Sin hallazgos.

## e4ad93c1 docs(blockers): traspaso de Nutrición a ios-protocol con lo pendiente — revisado 2026-12-12 17:08

- Sin hallazgos.

Verificación de la ronda hasta e4ad93c1. Comparé las capturas de Inicio, Perfil y Vita con las referencias del usuario y DESIGN.md. Las pruebas puntuales de geometría y transcripción se ejecutaron de forma aislada. Vitest agotó los límites de 210 y 350 s. La auditoría de rendimiento y sus P0 se detallan en PERF-2026-12-12.md.

## 26f0475d build: elimina console.log/debug del bundle de producción — revisado 2026-12-12 17:52

- Sin hallazgos.

Verificación PERF de 7b4a79b0. En ios/App/App/public y en el App.app/public local para iPhone, cada uno con 19 JS e index-BA7n1IhL.js, las llamadas directas a console.log y console.debug pasaron de 9 a 0. El recuento es estático y no mide ejecuciones por arranque. dist estaba vacío durante la lectura.

## 6fc9d3a6 docs(agents): agente ios-profile con Perfil, Explorar, Notificaciones y Bandeja — revisado 2026-12-12 17:52

- Sin hallazgos.

## 325dbc4f docs(tasks): P0 de rendimiento del builder desde REVIEW 7b4a79b0 — revisado 2026-12-12 17:52

- Sin hallazgos.

## d2095ca5 Merge branch 'agent/ios-review' into agent/ios-ui — revisado 2026-12-12 17:52

- Sin hallazgos.

## c1786c9d feat(shell): unificar hojas de Accesos, Explorar, avisos y correo con cierre por gesto — revisado 2026-12-12 18:42

- Sin hallazgos.

## 2c6ad01d docs(vita): acreditar la regresión bilingüe de U11 — revisado 2026-12-12 18:42

- Sin hallazgos.

## 7a96e762 docs(profile): cierra R5 a R7 con las comprobaciones en ambos modos — revisado 2026-12-12 18:42

- Sin hallazgos.

## cb370331 docs(nutrition): registra el alcance y los límites del contrato de alimentos — revisado 2026-12-12 18:42

- Sin hallazgos.

## 053952f2 feat(shell): ampliar la perla de Vita y responder al primer contacto — revisado 2026-12-12 18:42

- Sin hallazgos.

## 63a398b2 Merge branch 'agent/ios-ui' into agent/ios-protocol — revisado 2026-12-12 18:42

- Sin hallazgos.

## c20535e7 docs(vita): acordar la burbuja contextual y la apertura de voz R12/U17 — revisado 2026-12-12 18:42

- Sin hallazgos.

## 7fd5018b perf(vita): componer la perla en capas sin repintar cada cuadro — revisado 2026-12-12 18:42

- Sin hallazgos.

## 14b71f4e fix(shell): mantener fijo el portal de Vita durante el desplazamiento — revisado 2026-12-12 18:42

- [ALTA] agent/ios-shell · src/components/brand/DockVitaOrb.tsx:57–73 — El orbe arrastrado conserva la posición al cambiar de pestaña aunque el nuevo contenido tenga un control bajo el botón. El efecto solo reposiciona al montar o redimensionar. En geometría simulada, el orbe queda en y=336–400 sobre un botón en y=339–399. Recalcular lo coloca en y=273–337. Es distinto de c498ff0a porque hay hueco libre. → Revalidar el ancla al entrar en otra vista y al resolver su carga, sin medir por cuadro. Probar ambos bordes, texto al 200 % y consentimiento en Ejercicio.

## fd5aabe7 feat(vita): solicitar voz contextual en el primer toque del orbe — revisado 2026-12-12 18:42

- [ALTA] agent/ios-shell · src/components/PatientLayout.tsx:141 y src/components/VoiceOverlay.tsx:442 — En Evaluaciones se emite screen=assessments. AppContext.tsx:1574 cambia flow a tests y conserva screen, cuyo tipo ni siquiera incluye assessments. El receptor rechaza el evento y openVoice() inicia una llamada genérica sin guardar el origen. → Enviar el screen real y source=assessments o acordar una validación específica del flujo guiado. Probar desde Inicio y Perfil con el receptor real y verificar una sesión con contexto de Evaluaciones.

## cbd6b2b3 perf(vita): limitar el historial y agrupar fragmentos sin bloquear el borrador — revisado 2026-12-12 18:42

- [MEDIA] agent/ios-exercise · src/features/wellness/vita/VitaEntry.tsx:317–335,604–611 — la ventana de 50 turnos limita el DOM. Al abrir, el efecto todavía recorre todas las páginas de voz de 100 en 100 y concatena el historial completo antes de hidratar. El coste crece con cada conversación → cargar la última página primero y pedir anteriores al retroceder, conservando el ancla, la separación por cuenta y la cancelación.

## fa8d38b6 perf(vita): aislar el reloj de voz y compartir las lecturas de audio — revisado 2026-12-12 18:42

- Sin hallazgos.

## 74f1bb85 fix(sos): abrir la revisión solicitada por Vita sin iniciar la cuenta atrás — revisado 2026-12-12 18:42

- [ALTA] agent/ios-shell · src/components/chat/VitaActions.tsx:37–41 — El commit de ios-shell modifica el componente de acciones de ios-exercise y su prueba junto con el receptor SOS. El nuevo orden conserva el chat, pero cruza la propiedad explícita de team.md. → Ratificar desde ios-exercise el contrato de open_sos con shell y cubrir chat y voz en la integración. Conservar el origen al cancelar, la confirmación explícita y el contador del botón manual.

## f8756f12 fix(vita): abrir un panel contextual en Peso e IMC y Síntomas — revisado 2026-12-12 18:42

- Sin hallazgos.

## ab51d5a0 docs(nutrition): registrar F1-A3 como resuelta por ios-protocol — revisado 2026-12-12 18:42

- Sin hallazgos.

## 00bc2935 style(home): dar contraste índigo al plan y al progreso solo en oscuro — revisado 2026-12-12 18:42

- Sin hallazgos.

## 2d7cbb1a fix(shell): contrastar el indicador de vibración con su carril — revisado 2026-12-12 18:42

- Sin hallazgos.

## 602f354c perf(vita): evitar 18 renderizados de cada perla al escribir nueve caracteres — revisado 2026-12-12 18:42

- Sin hallazgos.

## f7ea7364 fix(home): ajustar Para ahora al ancho útil y elevar los metadatos a 12 px — revisado 2026-12-12 18:42

- Sin hallazgos.

## ceafa8b2 feat(nutrition): conserva alimentos y porciones en el diario por cuenta — revisado 2026-12-12 18:42

- Sin hallazgos.

## 5a464a2d feat(vita): reunir las sugerencias contextuales junto al orbe — revisado 2026-12-12 18:42

- [ALTA] agent/ios-shell · src/features/wellness/vita/VitaBubbleHost.tsx:29–44 — El aviso visible sobrevive a la cancelación del módulo. Tras show(next) la cola se vacía y la limpieza solo borra propuestas pendientes. En comidas/historial-despues-large-{light,dark}.png el globo de agua de Hoy se superpone a los registros. También puede seguir ofreciendo una acción desactualizada. → Retirar el mensaje activo al cancelar su propuesta. Probar Hoy → Historial, cambio del agua y comienzo de sesión de Ejercicio sin cubrir acciones ni repetir avisos.

## 77e513f2 fix(nutrition): relee la ingesta confirmada al entrar y al recibir avisos de Vita — revisado 2026-12-12 18:42

- [ALTA] agent/ios-protocol · src/features/wellness/nutrition/diet-store.ts:353–364 — Un dato ausente se vuelve cero en los totales. Reproduje un desayuno confirmado con calories y proteinG nulos. syncConfirmedIntake marcó partial y missingEnergy pero pickSuggestion dio un déficit de 90 g sobre una meta de 90. WellnessDiet.tsx:293,379,913 e HistoryTab.tsx:99,267 usan esas cifras como completas. → Propagar disponibilidad por nutriente a Hoy, Historial y Vita. Con datos parciales omitir el déficit y la meta porcentual afectados, distinguir cero real y probar también un día mixto.

## 176fe954 refactor(nutrition): entrega la sugerencia de Hoy a la burbuja de Vita — revisado 2026-12-12 18:42

- Sin hallazgos.

## 545cc466 feat(nutrition): unifica la revisión de fotos y el registro manual por alimento — revisado 2026-12-12 18:42

- Sin hallazgos.

## a6c106ae feat(nutrition): agrupa el historial por día y permite editar cada alimento — revisado 2026-12-12 18:42

- Sin hallazgos.

## 0900c7ef docs(agents): conserva el reparto de ios-profile y la revisión de Nutrición — revisado 2026-12-12 18:42

- Sin hallazgos.

## d0d6fe6b Merge branch 'agent/ios-ui' into agent/ios-protocol — revisado 2026-12-12 18:42

- Sin hallazgos.

## 85049d49 fix(shell): recortar solo el arte y conservar el área táctil de Vita — revisado 2026-12-12 18:42

- Sin hallazgos.

## 881a385e docs(vita): medir el indicador a 32 ms y la entrega progresiva tras PERF — revisado 2026-12-12 18:42

- Sin hallazgos.

## 517de35c docs(vita): medir apertura, respuesta y cierre de voz tras PERF — revisado 2026-12-12 18:42

- Sin hallazgos.

## b3e20790 perf(home): aislar la cabecera de las actualizaciones del plan — revisado 2026-12-12 18:42

- Sin hallazgos.

## 43284500 feat(vita): abrir voz con contexto en un toque y enviar dictado al soltar — revisado 2026-12-12 18:42

- [ALTA] agent/ios-exercise · src/features/wellness/vita/useHoldDictation.ts:52–75 — A los 350 ms se anuncia escucha antes de resolver el permiso. Con requireLegalConsent pendiente, soltar aborta, suprime el clic y no informa del fallo. La prueba aislada dio cero inicios, envíos y avisos. → Diferenciar preparación de escucha efectiva y avisar al soltar antes de iniciar. Probar permiso lento, denegado, cancelación y dictado correcto sin duplicar ni enviar texto parcial por error.

## d21ebc76 refactor(exercise): trasladar el mensaje de la sesión a la burbuja de Vita — revisado 2026-12-12 18:42

- Sin hallazgos.

## f643edc8 Merge branch 'agent/ios-ui' into agent/ios-exercise — revisado 2026-12-12 18:42

- Sin hallazgos.

## eaf98e16 perf(profile): defer offscreen plan art and collapsed contact forms — revisado 2026-12-12 18:42

- Sin hallazgos.

## 5d759958 fix(explore): reserve SOS for the central navigation button — revisado 2026-12-12 18:42

- Sin hallazgos.

## 848b0911 fix(nutrition): permite elegir fotos mientras se abre la cámara y separa la confirmación del peso — revisado 2026-12-12 18:42

- Sin hallazgos.

## 82769a05 fix(notifications): regroup open reminders at local midnight and on resume — revisado 2026-12-12 18:42

- Sin hallazgos.

## 2fe86088 Merge branch 'agent/ios-ui' into agent/ios-profile — revisado 2026-12-12 18:42

- Sin hallazgos.

## 0b56ecc0 perf(build): diferir Nutrición, Ejercicio, Perfil y voz; no empaquetar material de trabajo — revisado 2026-12-12 18:42

- [ALTA] agent/ios-ui · src/App.tsx:454–463,553–556 — VoiceOverlay se monta cuando appReady es verdadero, incluso antes del callback de reposo. React.lazy pide el módulo al renderizarlo. Mientras Suspense muestra null falta el único receptor de vita:open y AppDock.tsx:50 cae en openVoice() sin contexto. → Montar el receptor ligero antes de habilitar el orbe y diferir la parte pesada. Retener el primer gesto y su contexto. Comprobar con import lento una única sesión y medir la solicitud real del SDK en arranque.

## 2ed1be8e Merge branch 'agent/ios-shell' into agent/ios-ui — revisado 2026-12-12 18:42

- Sin hallazgos.

## c426170b Merge branch 'agent/ios-protocol' into agent/ios-ui — revisado 2026-12-12 18:42

- Sin hallazgos.

## 9c1a25f4 Merge branch 'agent/ios-exercise' into agent/ios-ui — revisado 2026-12-12 18:42

- Sin hallazgos.

## e76654cd Merge branch 'agent/ios-ui' into agent/ios-exercise — revisado 2026-12-12 18:42

- Sin hallazgos.

## 31bf622f test(vita): distinguir el texto del globo del anuncio de VoiceOver — revisado 2026-12-12 18:42

- Sin hallazgos.

## 8d127713 Merge branch 'agent/ios-profile' into agent/ios-ui — revisado 2026-12-12 18:42

- Sin hallazgos.

## b766f6b5 Merge branch 'agent/ios-review' into agent/ios-ui — revisado 2026-12-12 18:42

- Sin hallazgos.

## 4dc647e2 test(nutrition): recorre la galería con una foto y verifica el alimento en Historial — revisado 2026-12-12 18:42

- Sin hallazgos.

## 9ce81d79 Merge branch 'agent/ios-exercise' into agent/ios-ui — revisado 2026-12-12 18:42

- Sin hallazgos.

## 65ed8357 Merge branch 'agent/ios-shell' into agent/ios-ui — revisado 2026-12-12 18:42

- Sin hallazgos.

## 20ad5a99 Merge branch 'agent/ios-ui' into agent/ios-protocol — revisado 2026-12-12 18:42

- Sin hallazgos.

## 930a1a31 docs(qa): record pending native verification for ios-profile — revisado 2026-12-12 18:42

- Sin hallazgos.

## 1e433cbe refactor(nutrition): usa el canal tipado de Vita integrado por el shell — revisado 2026-12-12 18:42

- Sin hallazgos.

## 91c60a63 perf(vita): aislar el borrador y evitar nueve renders del panel al escribir — revisado 2026-12-12 18:42

- Sin hallazgos.

## d602ce05 docs(nutrition): delimita los pendientes de Vita y la verificación de galería nativa — revisado 2026-12-12 18:42

- Sin hallazgos.

## 0f37c461 docs(vita): medir escritura sin cuadros por encima de 50 ms tras aislar el campo — revisado 2026-12-12 18:42

- Sin hallazgos.

## af09619e docs(vita): registrar controles disponibles en 126 ms en la llamada integrada — revisado 2026-12-12 18:42

- Sin hallazgos.

## b60824d9 fix(vita): retirar el origen de voz si se desmonta la llamada — revisado 2026-12-12 18:42

- Sin hallazgos.

## 5753c743 fix(exercise): conectar la propuesta de la sesión al contrato integrado de Vita — revisado 2026-12-12 18:42

- [ALTA] agent/ios-exercise · src/features/wellness/vita/vita-bubble.css:1–13 y src/components/shell/app-dock.css — En exercise-u16-integrado-large-{light,dark}.png, «¿Retomamos donde quedaste?» cubre la primera fila bajo «Tus 4 ejercicios». Ocurre con una propuesta vigente, incluso sin cambiar de pestaña. La burbuja absoluta no reserva su alto. → Reservar su altura efectiva o situarla fuera de las filas interactivas y comprobar ambos tamaños al 200 %. El arreglo corresponde al shell.

## 0e356764 test(nutrition): espera la resolución del análisis antes de revisar la estimación — revisado 2026-12-12 18:42

- Sin hallazgos.

### Evidencia de la ronda · 12 de diciembre

Revisión conjunta de 49 commits hasta 65ed8357 en integración y 11 adicionales de las ramas. Los ocho P0 figuran en el registro del integrador y en las colas de sus responsables. El de 74f1bb85 trata de la propiedad del código. La prueba del shell mantiene la confirmación explícita de SOS.

- Comparé las referencias del iPhone y DESIGN.md con las capturas claras y oscuras de Perfil, Explorar, Bandeja, Notificaciones, Inicio, Nutrición, Ejercicio y Vita. La referencia de plan y progreso se conserva en claro en docs/agents/vita-plan-ios.png. La hoja de cámara y los alimentos editables tienen recorrido web. Falta la confirmación nativa de galería y de las rutas de Perfil descrita en d602ce05 y 930a1a31.
- Pruebas aisladas con datos sintéticos sobre el código de 65ed8357 para ingesta parcial, geometría y permiso pendiente. En diez suites de Vitest pasaron 141 de 142 pruebas. La de Comunidad y Medicamentos en ProfilePage.test.tsx agotó 30 s y pasó al repetirla sola en 4,16 s. La ejecución conjunta registró errores de conexión a localhost:3000.
- Según docs/agents/vita-timeline.svg, el arrastre pasó de 29,2 a 58 fps y las transiciones de 21,5 a 27,4 fps. Estas últimas aún muestran 26 intervalos superiores a 50 ms. En Perfil, eaf98e16 registra 253 → 171 elementos y 8 → 4 imágenes iniciales en Safari. Las muestras de primera apertura varían con la carga de la máquina.
- Los informes de ios-exercise registran 9 → 0 renderizados del panel al escribir y un intervalo máximo de 154 → 46 ms. Persisten cinco intervalos por encima de 50 ms en envío y recepción, con máximo de 1143 ms. Desde Ejercicio la interfaz de voz apareció en 105 ms y el estado de habla en 1703 ms. Falta medir el primer audio físico. Los intervalos de cuadros no identifican por sí solos tareas largas.
- La copia local inspeccionada todavía apuntaba a index-BA7n1IhL.js, con 6 691 904 B iniciales y voice-CATIP_m2.js en el HTML. No la atribuí al build nuevo de 0b56ecc0. El hallazgo sobre el primer gesto procede del montaje y registro del receptor en código.

## 08cdef02 fix(i18n): quita 16 claves duplicadas que dejó la unión de ramas — revisado 2026-12-12 19:00

- Sin hallazgos.

## 220a8536 docs: PERF del builder con mediciones y ciclo de integración 08cdef02 — revisado 2026-12-12 19:00

- Sin hallazgos.

## ef32c2e7 Merge branch 'agent/ios-protocol' into agent/ios-ui — revisado 2026-12-12 19:00

- Sin hallazgos.

## 0af7e38f Merge branch 'agent/ios-exercise' into agent/ios-ui — revisado 2026-12-12 19:00

- Sin hallazgos.

## 49b6e4b5 Merge branch 'agent/ios-profile' into agent/ios-ui — revisado 2026-12-12 19:00

- Sin hallazgos.

## b82b7985 Merge branch 'agent/ios-review' into agent/ios-ui — revisado 2026-12-12 19:00

- Sin hallazgos.

## 95c43890 docs(blockers): ciclo b82b7985, iPhone bloqueado — revisado 2026-12-12 19:00

- Sin hallazgos.

### Verificación de la integración hasta 95c43890

- Comparé los catálogos antes de 08cdef02 y tras las fusiones. Cada idioma conserva las 6487 claves con sus valores efectivos. Se eliminaron 16 duplicados por idioma. `npm run i18n:check` terminó con cero faltantes.
- Los cuatro archivos de Nutrición y los seis de Vita modificados en src y e2e coinciden con los de las ramas entrantes ya revisadas. Se conservó la prueba que selecciona la propuesta por rol de botón. Perfil y revisión integraron solo documentos. Los ocho P0 anteriores siguen abiertos en TASKS.md del integrador.
- En dist, ios/App/App/public y el App.app/public local para iPhone medí 5 820 570 B de JS y CSS declarados en el HTML. Voz ya no figura en la precarga. No encontré llamadas directas a console.log o console.debug ni las carpetas de trabajo models/avatar/sources y qa. Esto no comprueba el momento de la importación dinámica ni la instalación física, bloqueada según el integrador por CoreDeviceError 4016.

## d00ea25b fix(vita): esperar al micrófono y evitar la llamada al soltar el dictado — revisado 2026-12-12 19:13

- Sin hallazgos.

## d7c4bd6c test(vita): verificar la revisión SOS desde chat y voz con el shell — revisado 2026-12-12 19:13

- Sin hallazgos.

## 45280e0e Merge branch 'agent/ios-ui' into agent/ios-exercise — revisado 2026-12-12 19:13

- Sin hallazgos.

## 528025d4 docs(shell): registrar los cuatro hallazgos nuevos de revisión — revisado 2026-12-12 19:13

- Sin hallazgos.

## a154c7c0 Merge branch 'agent/ios-ui' into agent/ios-shell — revisado 2026-12-12 19:13

- Sin hallazgos.

## 344d46eb docs(qa): record serial iOS verification timeout for profile — revisado 2026-12-12 19:13

- Sin hallazgos.

## 0b84d0a1 fix(shell): reservar la altura del globo de Vita sobre el dock — revisado 2026-12-12 19:13

- [MEDIA] agent/ios-shell · src/features/wellness/vita/vita-bubble.css:1–29 — el globo queda fijo en el pie cuando el usuario arrastra el orbe. En una prueba de geometría en Chromium a 375 × 812, con el CSS real y placeOrb sobre contenido despejado, ambos centros estaban en y=678. Al elegir altura 0,5 el orbe pasó a y=361 y el globo siguió en y=678 apuntando al vacío → mantenerlos juntos en una zona segura cuando haya propuesta y restaurar el ancla al cerrarla. Probar ambos bordes sin volver a cubrir las filas.
- [BAJA] agent/ios-shell · src/features/wellness/vita/vita-bubble.css:56 — el límite subió de dos a cuatro líneas. La captura de cc8a7a67 confirma tres al 200 % y conserva la frase completa. R10 y docs/vita-bubble.md:40 aún especifican dos → acortar la frase para el ancho útil y definir explícitamente cómo se adapta con texto ampliado, conservando el anuncio completo.

## 48a40e16 docs(vita): registrar el build nativo del dictado tras la integración — revisado 2026-12-12 19:13

- Sin hallazgos.

## 0d77fa64 fix(nutrition): distingue datos ausentes y ceros al calcular los totales diarios — revisado 2026-12-12 19:13

- Sin hallazgos.

## 9fa69a56 fix(shell): separar el origen de Evaluaciones de la pantalla activa — revisado 2026-12-12 19:13

- Sin hallazgos.

## 8324acad fix(vita): retirar también la propuesta visible al cancelarla — revisado 2026-12-12 19:13

- Sin hallazgos.

## f64d14e5 test(shell): aislar la burbuja de Ejercicio en la revisión SOS — revisado 2026-12-12 19:13

- Sin hallazgos.

## f967d84e fix(shell): reservar espacio al orbe cuando se ocupan ambos bordes — revisado 2026-12-12 19:13

- Sin hallazgos.

## c479ea8e fix(shell): revalidar el ancla de Vita al navegar y completar la carga — revisado 2026-12-12 19:13

- Sin hallazgos.

## 9c12add8 test(shell): proteger el contraste de Vibración al tocar en los dos temas — revisado 2026-12-12 19:13

- Sin hallazgos.

## 3a9f39b8 fix(shell): suavizar el límite del contenido sobre el pie de Vita — revisado 2026-12-12 19:13

- Sin hallazgos.

## 12393a39 test(shell): cubrir gestos de Vita en Peso e IMC y Síntomas — revisado 2026-12-12 19:13

- Sin hallazgos.

## 675bd12e docs(shell): cerrar el bloqueo de revisión SOS con el recorrido verificado — revisado 2026-12-12 19:13

- Sin hallazgos.

## 812d0a4f Merge branch 'agent/ios-shell' into agent/ios-ui — revisado 2026-12-12 19:13

- Sin hallazgos.

## 94e7ea5b docs(nutrition): registra la revisión y las pruebas en iOS — revisado 2026-12-12 19:13

- Sin hallazgos.

## 253e153b Merge branch 'agent/ios-exercise' into agent/ios-ui — revisado 2026-12-12 19:13

- Sin hallazgos.

## b34a12b1 Merge branch 'agent/ios-protocol' into agent/ios-ui — revisado 2026-12-12 19:13

- Sin hallazgos.

## 3e0173c3 Merge branch 'agent/ios-profile' into agent/ios-ui — revisado 2026-12-12 19:13

- Sin hallazgos.

## 7b84b447 Merge branch 'agent/ios-review' into agent/ios-ui — revisado 2026-12-12 19:13

- Sin hallazgos.

## cc8a7a67 fix(vita): evitar el corte de Retomamos con texto al 200 % — revisado 2026-12-12 19:13

- Sin hallazgos.

## e09bb36b fix(vita): no perder el primer toque del orbe mientras carga la capa de voz — revisado 2026-12-12 19:13

- [ALTA] agent/ios-ui · src/App.tsx:554–561 y src/components/VoiceOverlay.tsx:30 — VitaOpenGate retiene el primer gesto pero appReady monta VoiceOverlay de inmediato. Su import estático de ElevenLabs anticipa 614 842 B de JS. El cierre de PERF/R12 en 075e7c74 afirma que el SDK espera al reposo → mantener la puerta inicial y montar la capa pesada al primer gesto o en reposo. Probar el instante de solicitud real y una sola sesión con contexto.
- [MEDIA] agent/ios-ui · src/components/vita-open-gate.tsx:39–47 — si se toca desde Nutrición y se navega antes de terminar la carga, el receptor rechaza la pantalla anterior y la puerta abre una llamada genérica. Un segundo toque en el destino tampoco sustituye la primera petición pendiente. La prueba de rechazo fija esa apertura → invalidar solicitudes al cambiar de pantalla y conservar un nuevo toque válido. Probar navegación con carga lenta y ausencia de llamada tardía sin gesto vigente.

## 075e7c74 docs(tasks): PERF/R12 hecho — revisado 2026-12-12 19:13

- Sin hallazgos.

## fa3349aa perf(build): es.json de producción solo con las entradas que cambian el texto — revisado 2026-12-12 19:13

- Sin hallazgos.

## e23dddc3 docs(tasks): avance del arranque — revisado 2026-12-12 19:13

- Sin hallazgos.

## 2cb7f6d9 docs(blockers): propuesta a shell para partir global.css (PERF arranque) — revisado 2026-12-12 19:13

- Sin hallazgos.

## d6cb0539 Merge branch 'agent/ios-shell' into agent/ios-ui — revisado 2026-12-12 19:13

- Sin hallazgos.

### Comprobaciones de la ronda hasta d6cb0539

- En 075e7c74 pasaron las 72 pruebas seleccionadas de 10 suites en una copia aislada. Cubren dictado, puerta de voz, SOS, posición y navegación del orbe, cancelación del globo, contraste de vibración y datos parciales de Nutrición. La prueba del receptor usa un doble y no mide la descarga del SDK.
- En Chromium con el dist local, fixture kan173 en español, 375 × 812 y sin interacción, retuve los callbacks de requestIdleCallback hasta 1,25 s después de aparecer «Para ahora». Resource Timing registró VoiceOverlay-C1CRiead.js (30 550 B) a 708 ms y voice-CATIP_m2.js (584 292 B) a 709 ms. Tras liberar los callbacks, Nutrición, Ejercicio y Perfil comenzaron a 5085–5086 ms. Son tiempos de solicitud y tamaños decodificados de una ejecución web.
- Revisé capturas claras y oscuras de Ejercicio, SOS y la selección de fotos. En docs/agents/vita-u16-despues.png se leen la primera fila y la propuesta completa al 200 %. La verificación nativa del análisis de fotos sigue parcial según 94e7ea5b. No inicié simuladores.
- Comparé el resultado de la búsqueda de las 6491 claves españolas con el catálogo reducido de fa3349aa. Las 13 entradas conservadas y la devolución de la clave original reproducen todos los valores.

## e2f4449b fix(explore): prevent iOS search zoom from clipping the SOS dock — revisado 2026-12-12 19:21

- Sin hallazgos.

## 4bc8a246 docs(qa): close PERF, U10 and U6 after native iOS verification — revisado 2026-12-12 19:21

- Sin hallazgos.

## 43a5fff3 docs(blockers): suite verde en 7b84b447 y ciclo d6cb0539 — revisado 2026-12-12 19:21

- Sin hallazgos.

## 5938883b Merge branch 'agent/ios-review' into agent/ios-ui — revisado 2026-12-12 19:21

- Sin hallazgos.

## 8f7b2654 docs(tasks): P0 de PERF/R12 desde REVIEW e09bb36b — revisado 2026-12-12 19:21

- Sin hallazgos.

## 678f5d00 Merge branch 'agent/ios-profile' into agent/ios-ui — revisado 2026-12-12 19:21

- Sin hallazgos.

### Verificación hasta 678f5d00

- En una prueba aislada de la regla de Explorar en Chromium a 375 px, la fuente del buscador pasó de 15 px fijos a 16 px con tamaño raíz normal y 32 px al 200 %. El campo conservó sus 44 px de alto. En las capturas pf-cap-cierre de ios-profile, la barra queda completa tras cerrar la búsqueda en claro y oscuro, con un único SOS central.
- Revisé las capturas pf-cap de Perfil y del cambio de día. En ambos temas el aviso pasó de «Requieren tu acción» a «Esta semana» y conservó la marca de no leído. Las mediciones de montaje de Perfil provienen del simulador de ios-profile. No repetí la prueba nativa.
- 8f7b2654 conserva el P0 de carga anticipada de voz de e09bb36b. Esta ronda no modifica el arranque ni el globo de Vita.

## e0385ca5 perf(vita): no pedir el SDK de voz antes del gesto o del reposo — revisado 2026-12-12 19:31

- Sin hallazgos.

Seguimiento de e09bb36b. Confirmé el cierre del P0 en Chromium a 375 × 812 con el paquete de producción local y el fixture kan173. Al retener requestIdleCallback durante 3,1 s tras aparecer «Para ahora» hubo cero solicitudes de voz. Al liberar el reposo se cargaron VoiceOverlay y el SDK. En otro arranque, dos toques previos al reposo provocaron una sola descarga de cada módulo y una sola entrega pendiente con origen Inicio. La prueba se detuvo en el consentimiento, sin iniciar audio real.

El hallazgo medio de e09bb36b sigue vigente. Al demorar VoiceOverlay 800 ms, tocar el orbe una vez en Inicio y pasar a Perfil, el evento pendiente conservó home y el rechazo abrió voice-modal y ai-disclosure-modal sobre prof. No se cuenta de nuevo. Pasaron las 74 pruebas de vita-open-gate, VoiceOverlay y AppDock en una copia aislada de 1fcdbee6.

## fa593066 Merge branch 'agent/ios-review' into agent/ios-ui — revisado 2026-12-12 19:31

- Sin hallazgos.

## 68af322f docs(blockers): suites verdes en d6cb0539 y fa593066 — revisado 2026-12-12 19:31

- Sin hallazgos.

## 1fcdbee6 docs(tasks): PERF arranque cerrado con medición antes/después — revisado 2026-12-12 19:31

- Sin hallazgos.

## 13219087 Merge branch 'agent/ios-review' into agent/ios-ui — revisado 2026-12-12 20:02

- Sin hallazgos.

## 3c63900a fix(vita): descartar el toque del orbe si se cambia de pantalla mientras carga la voz — revisado 2026-12-12 20:02

- [MEDIA] agent/ios-ui · src/components/vita-open-gate.tsx:27,56–65 — el gesto de una visita anterior se reactiva al volver a Inicio. Con VoiceOverlay demorado 1400 ms, toqué el orbe en Inicio, pasé a Perfil y volví a Inicio sin otro toque. Se volvió a emitir vita:open y apareció el consentimiento de IA. stillHere compara solo la pantalla final con la inicial → invalidar pending en VitaOpenGate al salir de la vista, antes de que monte VitaOpenReady. Probar la ida y vuelta sin otro gesto y verificar que un toque nuevo en Perfil se entregue una sola vez con su contexto.

Seguimiento de e09bb36b en Chromium a 375 × 812, con el paquete local y datos simulados. Quedarse en Perfil ya descarta el gesto de Inicio. Si se toca el orbe en Perfil durante la carga, se pierde ese toque porque pending conserva la primera petición. No se cuenta de nuevo este segundo caso. La prueba se detuvo antes de dar consentimiento. Pasaron las 75 pruebas de vita-open-gate, VoiceOverlay y AppDock sobre d27c5e41.

## ddff8938 docs(blockers): ciclo 3c63900a en verde — revisado 2026-12-12 20:02

- Sin hallazgos.

## d27c5e41 docs(tasks): quita la copia vieja de F1-A3 que la unión devolvió al builder (protocol ya la cerró) — revisado 2026-12-12 20:02

- Sin hallazgos.

## 07ce5423 Merge branch 'agent/ios-review' into agent/ios-ui — revisado 2026-12-13 15:10

- Sin hallazgos.

La integración de la revisión anterior no incorpora cambios adicionales de resolución.

## e60fe914 fix(vita): el gesto guardado del orbe caduca al salir de la pantalla — revisado 2026-12-13 15:10

- Sin hallazgos.

Cerrado el hallazgo de 3c63900a. En Chromium a 375 × 812 con datos simulados y VoiceOverlay demorado 1400 ms, ni quedarse en Perfil ni volver a Inicio reactivó el gesto. Un toque nuevo en Perfil se entregó una vez con su contexto. El toque único en Inicio también abrió el aviso esperado. Se detuvo la prueba antes de aceptar. Pasaron las 76 pruebas de vita-open-gate, VoiceOverlay y AppDock sobre e8ab116b.

## e8ab116b docs(blockers): ciclo e60fe914 en verde — revisado 2026-12-13 15:10

- Sin hallazgos.

El builder documenta 3047/3047. La comprobación independiente de esta ronda cubrió las tres suites indicadas arriba.

## dbc3fd4f docs(vita): recover the server backlog and verify the v2 contract — revisado 2026-12-13 15:10

- Sin hallazgos.

agent/ios-assistant recupera la lista del servidor y documenta el cierre de F1-S0.

## 42c733f2 docs(vita): align the v2 meal confirmation fields across services — revisado 2026-12-13 15:10

- Sin hallazgos.

Backend y ai-service tienen idéntico docs/vita-actions-v2.md tras alinear record_meal.

## a41cac9 fix(vita): answer daily water goal queries from current Motor nutrition — revisado 2026-12-13 15:10

- Sin hallazgos.

La consulta de meta usa waterMl del turno y mantiene separadas las solicitudes de registro y consumo. Pasaron 17 pruebas con pytest en test_motor_provider.py -k water.

## 3efcabbe docs(shell): medir el arrastre y la primera navegación tras reiniciar — revisado 2026-12-13 15:10

- Sin hallazgos.

Seguimiento de PERF en agent/ios-shell. SVG válido. La traza de Safari sobre e8ab116b muestra 58,47 y 60 fps al arrastrar, sin eventos de más de 50 ms. La primera vuelta por las pestañas registra ocho, con un máximo de 354,52 ms, y la segunda ninguno. R9 sigue abierta con Shell. La traza no identifica un módulo culpable ni acredita la versión instalada en el iPhone.


## abb41326 · Revisión integral de iOS · 2026-12-13

**4 P0 y 15 P1.** Prioridad inmediata a la promesa de un aviso de emergencia que no se envía, los controles de SOS recortados, la duplicación de Vita y el registro manual de comida. Las tareas reflejan el estado de la versión revisada. Cada dueño mantiene el estado actual en su TASKS.md.

### Alcance y evidencia

Revisé la instantánea completa de agent/ios-ui en abb41326. Los cambios hasta b8c7d73b solo afectan TASKS.md y BLOCKERS.md. Contrasté DESIGN.md, modules-north-star.md y las 14 imágenes de las tres rondas de feedback del 12 de diciembre. U1–U13 orientan las prioridades de SOS, orbe, hojas, contraste, Perfil y captura de comida.

Usé el build web de producción en Safari de los simuladores iOS 27 con datos ficticios de kan173 y API local. Cada lámina contiene 16 capturas. Las letras s y l identifican mini y Max, l y d identifican claro y oscuro, 1 y 2 identifican texto normal y doble. Los controles de Safari reducen el alto disponible. El contenido normal medía 17 px en la raíz. La categoría accessibility-extra-large dio 40 px, así que ajusté la raíz a 34 px para medir exactamente el 200 %. Esto permite detectar tamaños fijos y desbordes. Hay que confirmar el alto útil en la app nativa.

| Simulador | Claro | Claro 200 % | Oscuro | Oscuro 200 % |
|---|---|---|---|---|
| iPhone 13 mini · 375 pt | [sl1](docs/agents/evidence/review-abb41326/sl1.jpg) | [sl2](docs/agents/evidence/review-abb41326/sl2.jpg) | [sd1](docs/agents/evidence/review-abb41326/sd1.jpg) | [sd2](docs/agents/evidence/review-abb41326/sd2.jpg) |
| iPhone 18 Pro Max · 440 pt | [ll1](docs/agents/evidence/review-abb41326/ll1.jpg) | [ll2](docs/agents/evidence/review-abb41326/ll2.jpg) | [ld1](docs/agents/evidence/review-abb41326/ld1.jpg) | [ld2](docs/agents/evidence/review-abb41326/ld2.jpg) |

### Comprobaciones por recorrido

| Módulo | Resultado y reproducción |
|---|---|
| Inicio y orbe | La barra centra SOS y las secciones tienen iconos. En ld2-home el texto reservado a VoiceOver se imprime junto a la burbuja. En arranque directo se repite en Perfil y Protocolo. Tras cargar Nutrición, el anuncio pasa a medir 1 × 1. Solo wellness-diet.css:62 define la clase global. protocol-screen.css:14 la limita a .pr-screen y el orbe vive fuera. |
| Hoy y Protocolo | Se cubrieron inicio, parcial, racha, pausa, bloqueo, error, sin conexión y cierre. El cofre acreditó 30 puntos al seleccionar el botón dentro de .pr-focus. El selector global encontró dos. |
| Nutrición | Registro manual con búsqueda, confirmación, vuelta al historial, persistencia de la prueba, galería simulada, análisis fallido, carga lenta, plan vencido, parcial y vacío. Sin conexión falló una espera de .wl-diet-header. Al repetir el recorrido aislado pasó. No atribuyo ese timeout a pérdida de datos. |
| Ejercicio | La prueba aislada completó cuatro movimientos con reloj simulado, pausa, continuación, 10 puntos y vuelta al protocolo. La captura sd1-session muestra la opción de retomar la sesión guardada. Con el caso pendiente, Vita dijo «¿Revisamos tu sesión de hoy?» aunque why incluía las 5,2 horas de sueño. |
| Vita | Probé panel, compositor, sugerencias y entrada de voz hasta el aviso de privacidad. En los pares ld1 y ld2 el contenido de chat y voz cambia muy poco al duplicar el texto. El aviso y el chat se revisaron sin enviar datos a proveedores. |
| Perfil y Explorar | Comparé tarjetas del plan, avatar, accesos y búsqueda con las referencias. En los dos temas, al simular QuotaExceededError al escribir, el botón Avisar siguió con aria-pressed=false. |
| Notificaciones y Bandeja | Con un logro ficticio y un 403 la hoja volvió al estado anterior sin explicar el fallo. El toque en Compartir logro cerró la hoja en Inicio. Se distingue el reintento de cuestionarios del error de mensajes, que carece de acción. |
| SOS | Revisé cuenta, contacto, cancelación y activación por separado en código. En Chromium a 375 pt y 200 % el botón de contacto se extiende de x=279 a x=481. En ambos simuladores también se recorta. No se activó ninguna alerta ni llamada real. |
| Medicación | Revisé registro, deshacer, actualización por conflicto y tratamiento de errores en MedicationsPage.tsx. La muestra contiene tres tomas. El problema visible está en las cinco pestañas. Como roster.tsv no asigna este módulo, remití la tarea al integrador. |

### Verificación transversal

- Vite compiló. Playwright en Chromium pequeño claro dio **34 de 40** en las suites originales de Nutrición, Protocolo y Ejercicio. Cuatro casos de Ejercicio aún buscan .ex-vita-text. En una copia temporal del recorrido pendiente observé el texto actual y verifiqué el resto de la sesión. Las otras dos incidencias fueron cofre y Nutrición sin conexión. Las repeticiones aisladas no cambian el resultado original.
- El escáner de i18n cubrió 2982 llamadas estáticas sin claves ausentes en inglés. En la muestra en inglés de Inicio, Dieta, Ejercicio, Perfil y Medicación no detecté etiquetas principales en español. En el indicador activo del dock medí 4,91 a 1 en claro y 6,03 a 1 en oscuro. Las zonas ampliadas por pseudoelementos de Avisar cuentan para el toque. El calendario sí pierde ancho efectivo.
- El CSS inicial compilado ocupa 1 188 303 B, 214 864 B con gzip. Los cuatro console.log de src/utils/pushNotifications.ts desaparecen en producción. En dos vueltas por cinco pantallas con Chromium por tema no observé tareas largas de más de 50 ms. No extrapolo ese resultado al iPhone ni atribuyo los tiempos de arranque del simulador al CSS. La carga de la Mac superó 900 durante las repeticiones.
- La revisión no acredita el binario de TestFlight, la cámara física, una conversación con micrófono, la recepción de avisos por terceros ni persistencia contra servicios reales. No hubo compilaciones nativas. Las láminas contienen únicamente datos simulados. Los controles se probaron con acciones de interfaz y accesos directos del arnés de pruebas. No certifican todas las combinaciones de gestos ni el contraste de cada estado.

### Tareas asignadas

#### P0 · ios-shell

- [ ] L · P0 · REV-abb41326-01 · SOS promete avisar a contactos al acabar la cuenta atrás, pero solo guarda un registro local (PanicOverlay.tsx:406–428, 850–854 y sos-store.ts:99). La activación real exige otra confirmación. Que la cuenta y el resultado indiquen exactamente qué se envió, sin prometer avisos sin acuse. Probar con 0 y 1 contacto, cancelación y fallo usando dobles, sin llamadas reales.
- [ ] L · P0 · REV-abb41326-02 · SOS al 200 % recorta «Llamar a mi contacto» y el estado de la cuenta (PanicOverlay.tsx:850–899, captura sl2-sos). Mantener visibles, legibles y alcanzables número, cuenta, ambas acciones y Cancelar en mini y Max, claro y oscuro, sin desplazamiento lateral durante los 5 s.
- [ ] V · P0 · REV-abb41326-03 · Vita muestra el anuncio de lector de pantalla junto al mensaje y lo parte letra a letra al abrir Perfil o Protocolo antes de Nutrición (VitaBubbleHost.tsx:64, capturas sl2-prof y sl2-protocol). La clase wl-sr-only depende del CSS diferido de Dieta. Garantizar una sola copia visual y un anuncio accesible desde arranque en frío, sin tapar acciones al 100 y 200 % en ambos temas.

#### P0 · ios-protocol

- [ ] P1b · P0 · REV-abb41326-06 · Registro manual pierde la franja en mini y corta «Tomar foto» y «Confirmar registro» en Max al 200 % (sl2-manual y ll2-manual, wellness-diet.css:1286,1331). Mostrar siempre la comida elegida y ambos textos completos. Comprobar con teclado, español e inglés y ambos temas, sin ocultar validación ni confirmación.

#### P1 · ios-shell

- [ ] L · P1 · REV-abb41326-14 · Inicio y dock mantienen etiquetas de 11–12 px al duplicar el texto. SOS sigue en 11 px y Racha/Puntos usan 11 px (home-v2.css:115,707, ld2-home). Respetar el mínimo de 12 y Dynamic Type sin abreviar ni superponer las cinco acciones, en ambos idiomas, tamaños y temas.
- [ ] L · P1 · REV-abb41326-18 · El CSS global de 946 303 B se importa desde main.tsx y la hoja inicial compilada pesa 1 188 303 B. Separar reglas de pantallas diferidas sin dejar utilidades compartidas en módulos opcionales. Acreditar bytes iniciales y tiempos antes/después con la misma carga, y probar entrada directa y regreso en ambos temas sin parpadeo ni cambios de cascada.

#### P1 · ios-protocol

- [ ] P1b · P1 · REV-abb41326-07 · Historial en mini ofrece celdas de 43 × 44 pt y los días de dos cifras necesitan 38 pt en una muestra de 34 al 200 % (wellness-diet.css:1036–1072). Asegurar 44 × 44 efectivos para cada fecha, días 10–31 legibles y filtro correcto sin invadir el día contiguo.
- [ ] P1b · P1 · REV-abb41326-08 · La edición de una comida de ayer cierra el diálogo como guardada pero uploadMeal descarta fechas distintas de hoy sin avisar (WellnessDiet.tsx:412–418,835–840 y HistoryTab.tsx:495). Indicar el alcance local antes de guardar si no puede sincronizarse y mostrar el estado tras reabrir. Probar ayer, hoy y fallo de red sin sobreescribir registros confirmados.
- [ ] P1b · P1 · REV-abb41326-09 · El caso cofre falla por dos botones llamados «Abrir cofre» (e2e/protocol-states.spec.mjs:138–142). Identificar el CTA de Ahora y probar también la entrada de Tu día en recorridos independientes. Verificar una única recompensa por día y el estado al volver.

#### P1 · ios-exercise

- [ ] P3b · P1 · REV-abb41326-04 · Ejercicio cambia la duración de movimientos cortos. Con kan173, el plan de 1 min inicia en 2 min (ll2-session). motor-exercise-plan.ts:11,26 permite descuentos negativos. Probar 1 min y una sesión menor de 15 min en modo suave. Ningún ajuste para reducir la duración debe aumentarla y el total debe coincidir con los relojes.
- [ ] P3b · P1 · REV-abb41326-05 · La sugerencia genérica «¿Revisamos tu sesión de hoy?» desplaza la razón del Motor (ExerciseHint.tsx:19–25, WellnessExercise.tsx:533–539 y VitaBubbleHost.tsx:32). Mostrar el motivo disponible sin duplicar avisos. Actualizar las pruebas de e2e/exercise-states.spec.mjs:92–96 que buscan .ex-vita-text y .ex-vita. Verificar pendiente con 5,2 h de sueño, fuerza, recuperación, descarga y fin de sesión sin omitir aserciones.
- [ ] P3b · P1 · REV-abb41326-15 · El chat y el permiso de voz apenas crecen al pasar de 17 a 34 px de raíz (ld1-chat frente a ld2-chat y ld1-voice frente a ld2-voice). vita.css:436,529,645 y ai-disclosure.css:77,122,143 fijan contenido en píxeles. Escalar mensajes, campo, finalidad y destinatarios de datos, con desplazamiento hasta ambas decisiones y cierre accesible al 200 %.
- [ ] P3b · P1 · REV-abb41326-19 · En sesión guiada al 200 % la ilustración desplaza fuera del primer vistazo parte del reloj y Pausar (ll2-session, ld2-session, GuidedSession.tsx:94–125). Mantener reloj completo, pausa y SOS simultáneamente visibles sin desplazar la pantalla. Comprobar también el reanudo y el cambio de ejercicio en ambas tallas.

#### P1 · ios-profile

- [ ] PF · P1 · REV-abb41326-10 · Notificaciones ofrece «Compartir logro» pero el toque solo marca leído y cierra la hoja (NotificationsModal.tsx:175–181,303 y notification-presentation.ts). Abrir la acción de compartir con confirmación del usuario o retirar la promesa. Verificar logro local y remoto con VoiceOver y cancelación sin envío.
- [ ] PF · P1 · REV-abb41326-11 · Marcar todas silencia el rechazo del servidor y el estado vacío carece de acción (NotificationsModal.tsx:185,247–251). Tras un 4xx conservar las no leídas y explicar cómo reintentar. Ofrecer Actualizar en vacío y verificar fallo parcial sin repetir las ya leídas.
- [ ] PF · P1 · REV-abb41326-12 · Bandeja queda sin salida en inboxStatus failed (WellnessHome.tsx:669–673). Dar reintento para los mensajes, distinto del de cuestionarios, con estado de carga y recuperación en la misma hoja. Comprobar fallo de una sección con la otra disponible.
- [ ] PF · P1 · REV-abb41326-13 · Explorar pierde «Avisar» si localStorage permite leer pero falla al escribir (explore-preferences.ts:28–39,54–61). read recupera la caché anterior aunque write actualizó memoria. Simular QuotaExceededError, mantener el cambio durante la sesión y avisar de que no persistió al reiniciar.
- [ ] PF · P1 · REV-abb41326-16 · En Perfil y Explorar los títulos de avatar y los accesos quedan diminutos frente a su descripción o buscador ampliados (ld2-prof y ld2-explore, global.css:27750 y explore.css:197–206). Nutrición se mantiene en 11 px en mini al 200 %. Respetar 12 px mínimos y escalar etiquetas y tarjetas sin perder acciones ni texto en ambos idiomas y temas.

#### P1 · ios-builder

- [ ] P1 · P1 · REV-abb41326-17 · Medicación divide «Mi lista», «Inventario», «Reportes» e «Historial» dentro de las palabras al 200 % (sl2-medications y ld2-medications, MedicationsPage.tsx:354 y global.css:33910). Adaptar las cinco pestañas para conservar palabras completas y selección reconocible con 44 pt de toque, en mini y Max, español e inglés.

## Commits revisados
<!-- lista de SHAs ya revisados, uno por línea: `abc1234 [reviewed]` -->
2fd11b29 [reviewed]
d08c3457 [reviewed]
f9cf1da8 [reviewed]
bb0c1483 [reviewed]
70761807 [reviewed]
8c52c7e5 [reviewed]
f9349beb [reviewed]
43cf49c4 [reviewed]
0ed94591 [reviewed]
83718121 [reviewed]
29f2244a [reviewed]
1faa0163 [reviewed]
991778dd [reviewed]
e87941c7 [reviewed]
9c8e7772 [reviewed]
af1ee565 [reviewed]
8c0dd4af [reviewed]
1220a4f6 [reviewed]
d2b9ce78 [reviewed]
7b3ca0be [reviewed]
458e945f [reviewed]
59e8a727 [reviewed]
6969bf29 [reviewed]
ca4c8cfb [reviewed]
ac9ae023 [reviewed]
b188e1f6 [reviewed]
2ae590f2 [reviewed]
f5a97932 [reviewed]
56465dfb [reviewed]
54b0d1f0 [reviewed]
323d6a5b [reviewed]
2fea5da9 [reviewed]
1c5070f9 [reviewed]
ca7cd7e7 [reviewed]
9104c85d [reviewed]
09a925c2 [reviewed]
89477d8e [reviewed]
7dd6996b [reviewed]
4bcb4f19 [reviewed]
fed94012 [reviewed]
58df9d15 [reviewed]
b0a1c5d5 [reviewed]
88349d0e [reviewed]
860e8e17 [reviewed]
ad665efd [reviewed]
c8b63928 [reviewed]
2f66012c [reviewed]
4ed5a53b [reviewed]
08ca636f [reviewed]
35d4ee14 [reviewed]
2139a284 [reviewed]
d6839322 [reviewed]
7390806b [reviewed]
3274de34 [reviewed]
a4fbc7a2 [reviewed]
e8074b21 [reviewed]
1b8b9232 [reviewed]
664beeab [reviewed]
1b0a123e [reviewed]
51233f9f [reviewed]
cfa50507 [reviewed]
7ae153e9 [reviewed]
a9b279e0 [reviewed]
f235350b [reviewed]
9ef71bc6 [reviewed]
ed884710 [reviewed]
822ac4bd [reviewed]
cbfb317e [reviewed]
e5c9e7a3 [reviewed]
836df749 [reviewed]
005849a1 [reviewed]
727524f9 [reviewed]
f7fa62bc [reviewed]
5c72a38c [reviewed]
f01038a4 [reviewed]
80ddaab5 [reviewed]
5b25d30f [reviewed]
17808e49 [reviewed]
73001652 [reviewed]
546506b8 [reviewed]
f588e77e [reviewed]
db60e0d2 [reviewed]
87666afb [reviewed]
c16e4e0f [reviewed]
8d5fd9fd [reviewed]
9536da48 [reviewed]
6e3c9c98 [reviewed]
bef54aae [reviewed]
95c0de22 [reviewed]
4dd2632d [reviewed]
9603d916 [reviewed]
6acd4304 [reviewed]
d562db3b [reviewed]
81ec8b3e [reviewed]
6eb1b6ef [reviewed]
11d67062 [reviewed]
048c7473 [reviewed]
3d0f7571 [reviewed]
aadb3efc [reviewed]
26fc546d [reviewed]
83249330 [reviewed]
bd83765b [reviewed]
748843fd [reviewed]
3add12ee [reviewed]
5de94d27 [reviewed]
be157ceb [reviewed]
1715add8 [reviewed]
bbf8ac2c [reviewed]
d97b98a7 [reviewed]
dda66960 [reviewed]
be07dbad [reviewed]
9e4704f9 [reviewed]
933d8d4d [reviewed]
5165a0d2 [reviewed]
7d8ddf83 [reviewed]
08b9ea51 [reviewed]
edc49f8d [reviewed]
772a94d0 [reviewed]
100d1639 [reviewed]
da83b81d [reviewed]
7800d894 [reviewed]
63cb8018 [reviewed]
bc593a6f [reviewed]
9b058c77 [reviewed]
226ca981 [reviewed]
56ad8db6 [reviewed]
a36e842d [reviewed]
8bd8d512 [reviewed]
4c904bba [reviewed]
e37e2417 [reviewed]
87743770 [reviewed]
bdfb71e0 [reviewed]
8aa3fc50 [reviewed]
227e5454 [reviewed]
4a71df43 [reviewed]
5f270897 [reviewed]
c0669cbd [reviewed]
83571be1 [reviewed]
0c937e5c [reviewed]
a3148715 [reviewed]
efc1987d [reviewed]
73a117a2 [reviewed]
1fb0d4db [reviewed]
aec5457d [reviewed]
54adefb6 [reviewed]
7d5c943a [reviewed]
3a836e88 [reviewed]
3769a717 [reviewed]
473a8a9b [reviewed]
9067eff2 [reviewed]
dfd90179 [reviewed]
9c0e5b88 [reviewed]
3cbc9cd9 [reviewed]
053186a8 [reviewed]
4666900e [reviewed]
676c6af2 [reviewed]
07419dde [reviewed]
ccacc314 [reviewed]
be3b6e48 [reviewed]
aa3a4e99 [reviewed]
2a18b71a [reviewed]
1c494cb1 [reviewed]
97fa923c [reviewed]
9f49468c [reviewed]
887292ed [reviewed]
839a5d0d [reviewed]
4808fa9d [reviewed]
cc33e300 [reviewed]
5d01ac77 [reviewed]
ad13553d [reviewed]
025b0e44 [reviewed]
9bd14b33 [reviewed]
8f41e2f2 [reviewed]
d1a2c81d [reviewed]
5af74972 [reviewed]
1a1794bf [reviewed]
2ab0fbd3 [reviewed]
d64285b3 [reviewed]
e0821dc4 [reviewed]
e6ecc08d [reviewed]
e9108a11 [reviewed]
18a79477 [reviewed]
a75a9b0c [reviewed]
09b81ea9 [reviewed]
6934bbf3 [reviewed]
cda5f4ec [reviewed]
179b05c1 [reviewed]
47ff860f [reviewed]
733b0bcf [reviewed]
045eb28c [reviewed]
7681311e [reviewed]
d404d5d7 [reviewed]
af3cef8c [reviewed]
658adf5d [reviewed]
9bd627c5 [reviewed]
df73b50e [reviewed]
b5ecc3f6 [reviewed]
a97bb8c4 [reviewed]
d57df86d [reviewed]
b804292c [reviewed]
6be28dba [reviewed]
f73f5c11 [reviewed]
ab8d6b6a [reviewed]
c4cf9888 [reviewed]
ab94bd46 [reviewed]

8721528a [reviewed]
53890dcd [reviewed]
f04f853e [reviewed]
8fb4ec39 [reviewed]
973dfa18 [reviewed]
af192528 [reviewed]
88a18c0b [reviewed]
0dd71692 [reviewed]
8f344033 [reviewed]
b06dd309 [reviewed]
8860b2e7 [reviewed]
acb9bbe5 [reviewed]
f5e23296 [reviewed]
c97a45d3 [reviewed]
66d72fcd [reviewed]
99711c9c [reviewed]
cf4b31fb [reviewed]
4c98c53a [reviewed]
3204e4ee [reviewed]
1f5757f8 [reviewed]
164b7d3c [reviewed]
35b84bd4 [reviewed]
2a73319 [reviewed]
a523afba [reviewed]

a55f1e71 [reviewed]
8039080c [reviewed]
2ada8227 [reviewed]
7003bba8 [reviewed]
3f975b30 [reviewed]
3cc046c1 [reviewed]
fa1a12d9 [reviewed]
26896a98 [reviewed]
48919b1a [reviewed]
454f8c6a [reviewed]
b7ac2a3a [reviewed]

379af0b5 [reviewed]
47cef80e [reviewed]
9e974ee9 [reviewed]
d982c785 [reviewed]
e2d945d6 [reviewed]
ed767ee0 [reviewed]
05889056 [reviewed]
690ac3b3 [reviewed]
a72883f4 [reviewed]
072c8a74 [reviewed]
e7481c4d [reviewed]
2a4bac81 [reviewed]
2962b8ed [reviewed]
1f486571 [reviewed]
7b94772b [reviewed]
eee236c7 [reviewed]
df28eebd [reviewed]
5304f584 [reviewed]
0513a807 [reviewed]
b6c632c7 [reviewed]
f00e3b83 [reviewed]
27831238 [reviewed]

4a6bbc94 [reviewed]
b2e3f6fc [reviewed]
d5355df5 [reviewed]
ccb6b610 [reviewed]
89496a26 [reviewed]

b9ef40ec [reviewed]
1ab05177 [reviewed]
60779c8c [reviewed]
51e2cad9 [reviewed]
07a97d15 [reviewed]
05f6024d [reviewed]
d0914615 [reviewed]
dabe8f11 [reviewed]
f25711a6 [reviewed]
600e8314 [reviewed]
49ef3b65 [reviewed]
c9556ed3 [reviewed]
825b1915 [reviewed]
4ec8cc52 [reviewed]
5d514dae [reviewed]
0351de7d [reviewed]
1ce98893 [reviewed]
08c6dc76 [reviewed]
7f87feb9 [reviewed]
b4fc172d [reviewed]
55767dfb [reviewed]
16f9a076 [reviewed]
6897f1ff [reviewed]
772ee516 [reviewed]
33ef0f7a [reviewed]
706db8ba [reviewed]
7bea0d3d [reviewed]
eb36547c [reviewed]
7be5a0c8 [reviewed]
108fced8 [reviewed]
bdd2da3f [reviewed]
25d317ea [reviewed]
a75e4400 [reviewed]
88bc834a [reviewed]
81ce6335 [reviewed]
039bac00 [reviewed]
cf26fe5e [reviewed]
df8e408b [reviewed]
9348f542 [reviewed]
afe21204 [reviewed]
77da01aa [reviewed]
ce193978 [reviewed]
46d48f85 [reviewed]
57acb972 [reviewed]
491eba1e [reviewed]
7c38da4b [reviewed]
9817a762 [reviewed]
b06f1145 [reviewed]
baa586e7 [reviewed]
c0226b6a [reviewed]
d541734d [reviewed]
fd1f31e7 [reviewed]
f4c37513 [reviewed]
57c4c93e [reviewed]
a31f15a0 [reviewed]
d5818c25 [reviewed]
6a40b9ee [reviewed]
d20f94f6 [reviewed]
197fb9d3 [reviewed]
9b0df61c [reviewed]
23454ad8 [reviewed]
c2ca6c45 [reviewed]
a2e3e11e [reviewed]
a20537ba [reviewed]
270cfa46 [reviewed]
7a510114 [reviewed]
ad3b3b54 [reviewed]
3faeed00 [reviewed]
fd2dd8bb [reviewed]
e6eb7ea7 [reviewed]
e1531c74 [reviewed]
870591cc [reviewed]
4f72462e [reviewed]
9aee5918 [reviewed]
d18f0e7f [reviewed]
5e21de41 [reviewed]
715bff69 [reviewed]
14751288 [reviewed]
2a9f346e [reviewed]
21769ed8 [reviewed]
fd73f35e [reviewed]
769fe877 [reviewed]
59785a44 [reviewed]
ceff9afa [reviewed]
dd4b1bb1 [reviewed]
d042a226 [reviewed]
afeddb37 [reviewed]
23bc8b08 [reviewed]
83514fd0 [reviewed]
b76e804a [reviewed]
a563b30b [reviewed]
31dd78af [reviewed]
8cf20f34 [reviewed]
c312643e [reviewed]
c498ff0a [reviewed]
521f5b2d [reviewed]
88158000 [reviewed]
61fa19e2 [reviewed]
d5312dbb [reviewed]
f3e61153 [reviewed]
f7ba19ed [reviewed]
3533b57d [reviewed]
7077d313 [reviewed]
da7fc26d [reviewed]
41f019e5 [reviewed]
1a6c3364 [reviewed]
12e6ab92 [reviewed]
4cc3db34 [reviewed]
051836a9 [reviewed]
2b7af77a [reviewed]
1f2a25dd [reviewed]
4feb6a5d [reviewed]
adc84e7c [reviewed]
92af1a4c [reviewed]
3e7dd731 [reviewed]
7b4a79b0 [reviewed]
833982d4 [reviewed]
e4ad93c1 [reviewed]
26f0475d [reviewed]
6fc9d3a6 [reviewed]
325dbc4f [reviewed]
d2095ca5 [reviewed]
c1786c9d [reviewed]
2c6ad01d [reviewed]
7a96e762 [reviewed]
cb370331 [reviewed]
053952f2 [reviewed]
63a398b2 [reviewed]
c20535e7 [reviewed]
7fd5018b [reviewed]
14b71f4e [reviewed]
fd5aabe7 [reviewed]
cbd6b2b3 [reviewed]
fa8d38b6 [reviewed]
74f1bb85 [reviewed]
f8756f12 [reviewed]
ab51d5a0 [reviewed]
00bc2935 [reviewed]
2d7cbb1a [reviewed]
602f354c [reviewed]
f7ea7364 [reviewed]
ceafa8b2 [reviewed]
5a464a2d [reviewed]
77e513f2 [reviewed]
176fe954 [reviewed]
545cc466 [reviewed]
a6c106ae [reviewed]
0900c7ef [reviewed]
d0d6fe6b [reviewed]
85049d49 [reviewed]
881a385e [reviewed]
517de35c [reviewed]
b3e20790 [reviewed]
43284500 [reviewed]
d21ebc76 [reviewed]
f643edc8 [reviewed]
eaf98e16 [reviewed]
5d759958 [reviewed]
848b0911 [reviewed]
82769a05 [reviewed]
2fe86088 [reviewed]
0b56ecc0 [reviewed]
2ed1be8e [reviewed]
c426170b [reviewed]
9c1a25f4 [reviewed]
e76654cd [reviewed]
31bf622f [reviewed]
8d127713 [reviewed]
b766f6b5 [reviewed]
4dc647e2 [reviewed]
9ce81d79 [reviewed]
65ed8357 [reviewed]
20ad5a99 [reviewed]
930a1a31 [reviewed]
1e433cbe [reviewed]
91c60a63 [reviewed]
d602ce05 [reviewed]
0f37c461 [reviewed]
af09619e [reviewed]
b60824d9 [reviewed]
5753c743 [reviewed]
0e356764 [reviewed]
08cdef02 [reviewed]
220a8536 [reviewed]
ef32c2e7 [reviewed]
0af7e38f [reviewed]
49b6e4b5 [reviewed]
b82b7985 [reviewed]
95c43890 [reviewed]
d00ea25b [reviewed]
d7c4bd6c [reviewed]
45280e0e [reviewed]
528025d4 [reviewed]
a154c7c0 [reviewed]
344d46eb [reviewed]
0b84d0a1 [reviewed]
48a40e16 [reviewed]
0d77fa64 [reviewed]
9fa69a56 [reviewed]
8324acad [reviewed]
f64d14e5 [reviewed]
f967d84e [reviewed]
c479ea8e [reviewed]
9c12add8 [reviewed]
3a9f39b8 [reviewed]
12393a39 [reviewed]
675bd12e [reviewed]
812d0a4f [reviewed]
94e7ea5b [reviewed]
253e153b [reviewed]
b34a12b1 [reviewed]
3e0173c3 [reviewed]
7b84b447 [reviewed]
cc8a7a67 [reviewed]
e09bb36b [reviewed]
075e7c74 [reviewed]
fa3349aa [reviewed]
e23dddc3 [reviewed]
2cb7f6d9 [reviewed]
d6cb0539 [reviewed]
e2f4449b [reviewed]
4bc8a246 [reviewed]
43a5fff3 [reviewed]
5938883b [reviewed]
8f7b2654 [reviewed]
678f5d00 [reviewed]
e0385ca5 [reviewed]
fa593066 [reviewed]
68af322f [reviewed]
1fcdbee6 [reviewed]
13219087 [reviewed]
3c63900a [reviewed]
ddff8938 [reviewed]
d27c5e41 [reviewed]
07ce5423 [reviewed]
e60fe914 [reviewed]
e8ab116b [reviewed]
dbc3fd4f [reviewed]
42c733f2 [reviewed]
a41cac9 [reviewed]
3efcabbe [reviewed]
