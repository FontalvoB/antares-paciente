# Norte de producto: Protocolo, Nutrición y Ejercicio

Este documento resume los documentos de producto de Vita by Antares (antes Agentic Wellness IA; especificación v5.1, guía del devkit v5.2 y resumen de mercadeo). El usuario los entregó el 2026-12-11; son confidenciales y no se copian al repo. Aquí está lo que define estas tres vistas. **Manda sobre los retoques**: si una tarea de TASKS.md contradice esto, gana este documento.

## Qué es el producto, en una línea
Es un acompañante diario con IA. La persona elige su objetivo (bajar de peso, subir masa o definir) y cada día cumple un **protocolo de 5 pasos**:
1. Ejercicio (4 ejercicios, 15–22 min).
2. Plan dietario.
3. Signos vitales.
4. Evaluación emocional.
5. Cofre del día.

Cumplirlos le da puntos, racha y nivel. **La IA (Vita) habla, escucha, explica y ayuda dentro de cada módulo**: no es una pantalla aparte. El jefe quiere que todo se sienta centrado en la IA.

## Por qué hoy no se entiende (lo dijo el usuario)
- Hay botones genéricos («Abrir módulo», «Marcar como hecho», «Registrar») que no dicen qué va a pasar.
- Marcar un paso «a mano» no tiene sentido: el paso se cumple **haciendo** la cosa.
- No hay imágenes por módulo ni por ejercicio o comida, los estados no se distinguen y hay demasiadas acciones compitiendo.

## Reglas de diseño para las tres vistas
1. **El verbo dice lo que pasa.** Ejemplos: «Empezar sesión · 16 min», «Lo comí», «Tomar foto del plato», «Medir ahora», «¿Cómo te sientes?», «Abrir cofre».
   - Prohibido: «Abrir módulo», «Marcar como hecho», «Ver más» sueltos.
2. **El paso se completa solo** cuando la acción termina: sesión guiada terminada, 4 comidas registradas (o la regla que ya use el backend), vitales del día con datos, ánimo elegido. Usa los endpoints y la lógica que ya existen (`program/tasks/complete`, `protocol-rewards` y `program/nutrition/log`); no inventes endpoints. Si hoy un paso solo se puede marcar a mano, deja una acción secundaria «Ya lo hice» con confirmación, nunca como CTA principal.
3. **Cada módulo tiene identidad visual**: un color de acento, una ilustración principal de la familia 3D pastel brillante que ya usa la app (`src/assets/explore`, `home-v2`) y un ícono (ionicons).
   - Las ilustraciones nuevas van en `src/assets/modules/`; el orquestador las está generando y las deja ahí.
   - Mientras no estén, usa las existentes.
4. **Una tarjeta «Ahora» por pantalla**: lo único que conviene hacer en este momento, grande, con imagen y su CTA. Todo lo demás queda debajo.
5. **Vita en contexto**:
   - Una línea de Vita por pantalla que **explica el porqué** usando lo que devuelve el motor (`plan.why[]`, fase, descarga, racha), con un botón «Pregúntale a Vita» que abre el compositor con el contexto del módulo ya puesto.
   - Vita explica; no decide calorías ni ejercicios.
6. **Lenguaje de bienestar**: persona, hábito, rutina, objetivo.
   - Nunca: paciente, tratamiento, diagnóstico, terapia, cura ni promesas de resultado.
   - Los avisos legales van en una línea con «Ver aviso».
   - El SOS siempre visible.
7. **Movimiento con oficio**: el anillo se llena al completar, check con háptica, el cofre se abre con su animación existente; todo ≤ 400 ms y respetando Reduce Motion.

## Protocolo (el centro de la app)
Datos: `GET /api/v1/people/me/plan` (`day`, `streak`, `adherence`, `exercise`, `nutrition` y `why`) y `GET /api/v1/people/me/protocol-rewards` (`today.steps`, `balance`, `level`, `levelName`, `nextLevelAt`, `streak`, `history`).

Estructura, de arriba abajo:
1. **Cabecera del día**:
   - «Día 40 de 365», anillo de 5 segmentos con el color de cada paso, racha, puntos y nivel, más una barra hacia el siguiente nivel (`nextLevelAt`).
   - La adherencia es el indicador central del producto: muéstrala.
2. **Tarjeta «Ahora»**: el siguiente paso, con su ilustración, por qué importa en una línea y la acción directa.
   - Para Emocional, las 3 caras tocables bastan: tocar una ya completa el paso, sin un segundo botón.
3. **El recorrido del día**:
   - Los 5 pasos como una línea de tiempo visual: imagen pequeña, nombre, estado y puntos.
   - Un paso hecho muestra su resultado real: «16 min · 4 ejercicios», «3 de 4 comidas», «7.420 pasos». No basta un «Hecho».
   - Un paso pendiente lleva su verbo, que navega directo a la acción dentro del módulo, no a la portada.
4. **Cofre**:
   - Bloqueado: dice qué falta («Te faltan Emocional y Vitales»).
   - Listo: brilla y ofrece «Abrir cofre».
   - Abierto: muestra los puntos y «Vuelve mañana».
5. **Semana**: 7 días con los cumplidos (`history`), con tono amable para los días sin completar.

Corrige ya el copy «Te falta 1 paso» con 3/5. Debe contar los pasos 1–4 que faltan y aparte el cofre, por ejemplo «Te falta 1 paso para abrir tu cofre».

Estados: sin empezar (día 1 y día N), a medias, cofre listo, día completo, día cerrado, racha 0, racha ≥ 7, sin conexión, error, carga, plan bloqueado (`status.state`), descarga.

## Ejercicio
Datos: `plan.exercise` (`type`, `name`, `week`, `level`, `minutes`, `deload`, `phase`, `items[]` y `nextUnlocks[]`).

Reglas del motor que la UI explica (§3.6 de la guía):
- 4 ejercicios al día, de 15 a 22 min.
- 52 semanas en 4 fases: Adaptación 1–8, Construcción 9–20, Intensificación 21–36 y Consolidación 37–52.
- Semana de descarga cada 4.ª semana.
- Patrón semanal por objetivo. Letras: C cardio suave, F cuerpo completo, M movilidad, P empuje, L piernas, J tirón, R recuperación, K core+cardio, H intervalos+fuerza.
- Los ejercicios se desbloquean por semana.

Estructura:
1. **Hero de la sesión de hoy**:
   - Imagen grande del tipo de sesión, nombre humano («Cardio suave»), «16 min · 4 ejercicios», fase y semana («Adaptación · semana 6 de 52»), y una insignia «Semana de descarga» si aplica.
   - CTA principal: **«Empezar sesión guiada»**.
2. **Tu semana**: L–D con ícono y nombre corto del patrón; hoy resaltado y los días hechos con check. Tocar un día muestra qué toca ese día.
3. **Los 4 ejercicios**:
   - Tarjetas con imagen o pictograma del movimiento, nombre, tiempo o series×reps y descanso.
   - La técnica en 2–3 líneas, desplegable.
4. **Sesión guiada (pantalla completa)**:
   - Imagen del ejercicio actual, cronómetro grande, «Siguiente: …», pausar, saltar, y el SOS visible siempre.
   - Al terminar: celebración breve y el paso Ejercicio se completa.
5. **«¿Algo te molesta hoy?»**: el formulario de dolor, fatiga y mareo NO va primero. Es un chip opcional antes de empezar o una pregunta al final.
   - Si reporta dolor o mareo, la sesión se ajusta y la UI dice por qué en lenguaje no médico.
   - Dolor ≥ 7 o mareo pausan la sesión y lo explican.
6. **Próximos desbloqueos**: candado + nombre + «semana 9», como algo que se gana.
7. **Progreso de fase**: barra de las 4 fases con la actual marcada.

Estados: sesión pendiente, en curso o retomada, hecha, día de recuperación o movilidad, descarga, pausa por dolor o mareo, sin plan o bloqueado, error, carga, pantalla chica y texto al 200 %.

## Nutrición
Datos:
- `plan.nutrition`: `kcal`, `proteinG`, `carbsG`, `fatG`, `fiberG` y `waterMl`.
- `GET /api/v1/me/nutrition-plan`: días, comidas, `mealTiming` («07:00, 12:00, 15:30, 19:00»), `endDate` y `status`.
- Logs: `program/nutrition/log`, con códigos des, alm, mer, cen y agua.

Reglas (§3.2 y §3.7 de la guía): 4 comidas que reparten las kcal 25/35/15/25 %; agua de 35 ml/kg; el plan cuenta con sustituciones (vegetariana, sin lácteos).

Estructura:
1. **Resumen del día**:
   - Anillo de kcal consumidas contra la meta y 3 barras de macros con su color.
   - Agua como vasos tocables (cada toque suma 250 ml, con un log «agua»).
2. **Tarjeta «Ahora»**: la comida que toca según la hora (`mealTiming`), con foto apetitosa, nombre del plato, kcal y proteína.
   - CTA principal **«Lo comí»**: registra esa comida con los macros del plan.
   - Acciones secundarias: «Foto con IA» (flujo foodai existente) y «Cambiar plato».
3. **Línea del día**: las 4 comidas con su hora, foto, estado y lo registrado. Los ingredientes se despliegan; no van abiertos por defecto.
4. **Vita: «Por qué este plan»**: 2–3 líneas desde `why` y la fase, por ejemplo «Día de entrenamiento: más carbohidrato para rendir». Botón «Pregúntale a Vita».
5. Las pestañas Plan e Historial se quedan, pero Hoy es la protagonista.

Estados:
- Ninguna comida, a medias, todas registradas, agua completa.
- **Plan vencido**: la cuenta de prueba tiene `endDate` 2026-12-04. Hace falta un estado claro que explique qué pasa y ofrezca el siguiente paso real disponible (si no existe un endpoint para renovar, explicar y ofrecer hablar con Vita).
- Sin plan, foto analizando, foto fallida, error, carga y sin conexión (cola offline existente).

## Cómo verificar
- Fixtures de Playwright para cada estado de arriba, en large, small, claro, oscuro y texto al 200 %.
- Simulador real con sesión iniciada (ver CLAUDE.md, AXe) para el estado real de hoy.
- Una pasada en el iPhone físico por módulo terminado.
- Captura antes y después en `screenshots/<fecha>/` y un commit por paso del rediseño.

## Vita viva: el orbe que acompaña (pedido del usuario, 2026-12-11)
Vita vive dentro de cada módulo; no es una pantalla aparte. El chat es una hoja que se abre desde el orbe, con el contexto del módulo. El usuario quiere que el orbe **parezca vivo, se mueva mucho y siga a la persona**. Se construye sobre lo que ya existe: `PerlaOrb` (ojos open/half/closed/gaze, parpadeo, flotación) en `src/components/brand/PerlaOrb.tsx`, `VitaOrb` y `VitaEntry` en `src/features/wellness/vita/`, `VoiceOrb` y `AppDock`.

Comportamientos (Framer Motion con springs y `transform`/`opacity`; nada que provoque layout):
1. **Respira**: escala 1→1.04 en un ciclo de unos 4 s, con un desplazamiento lento del brillo iridiscente (hue o gradiente rotando) y flotación con algo de deriva, no un rebote mecánico.
2. **Mira**:
   - Los ojos (`eyes-gaze` con desplazamiento x/y de la pupila) siguen el último toque de la persona y el elemento enfocado.
   - Cuando se hace scroll, mira hacia donde va el contenido.
3. **Sigue**:
   - Con un resorte que se queda un poco atrás, se acomoda cerca de la tarjeta «Ahora» de cada pantalla y en el dock entre módulos.
   - Al hacer scroll se queda un instante atrás y se reacomoda, como si nadara.
   - Nunca tapa el CTA, el SOS ni el texto.
4. **Reacciona**:
   - Tocarlo: se aplasta y rebota (squash and stretch).
   - Paso completado: salta, cierra los ojos de alegría y suelta algunas partículas del color del paso.
   - Cofre abierto: celebra.
   - Racha en riesgo por la noche: se acerca y dice una frase.
   - Inactividad: parpadea o mira a un lado.
5. **Estados de IA**:
   - Escuchando: se deforma con la amplitud del micrófono, sobre la base de `VoiceOrb`.
   - Pensando: brillo girando y ojos entrecerrados.
   - Hablando: pulso al ritmo del texto o la voz.
   - Error: se encoge un poco y ofrece reintentar.
6. **Habla en contexto**: burbujas cortas y oportunas (máximo una cada tanto por pantalla y descartables), con el porqué del plan (`why[]`) o el siguiente paso. Nunca un modal.
7. **Accesibilidad y rendimiento**:
   - Con Reduce Motion: solo crossfade de expresiones, sin seguir ni rebotar.
   - Pausa total en segundo plano o cuando el orbe no se ve.
   - 60 fps en iPhone 13 mini; mídelo con el Web Inspector o la consola.
   - Etiqueta accesible «Vita, tu acompañante. Toca para hablar».

Excepción a «animaciones > 400 ms» de DESIGN.md: el ciclo ambiental de Vita (respirar y flotar) es un loop decorativo, no una transición de UI. Sus transiciones de estado siguen ≤ 400 ms. Anota la excepción en DESIGN.md.

Orden: termina el módulo en curso y luego haz «Vita viva» como tarea transversal (un commit por comportamiento), antes de Nutrición.

## Datos verificados en el backend (origin/dev, 2026-12-11)
- **Menú de hoy**: sale de `GET /api/v1/people/me/plan?includeMenu=true` (`mealPlan`: 4 franjas con opciones, ingredientes y gramos). El motor 365 lo recalcula cada día con las metas actuales y nunca vence. Esta es la fuente de «Hoy» en Nutrición (`WellnessDiet.tsx` ya usa `useMotorDay({ includeMenu: true })`).
- **`/api/v1/me/nutrition-plan`** es la prescripción de 30 días del equipo. Después de `endDate` el backend la sigue sirviendo con `status: "Active"` y `currentDay` fijo en 30, mientras que `/api/v1/me/nutrition-plan/status` ya no la da por activa.
  - En la app: si hoy > `endDate`, mostrarla como «Plan de 30 días terminado · tu equipo prepara el siguiente», sin presentarla como vigente. El plan de hoy sigue funcionando con el motor.
  - La renovación es manual desde el ERP; la app no puede pedirla. No inventes un botón de renovar.
- **Cierre del día / check-in**: `PUT /api/v1/people/me/logs/{day}` con `{ adh, sleep, energy, pain, sym[], w?, waist?, ex }`. Es lo que activa las reglas del motor: sueño < 5.5 h o energía ≤ 2 → ejercicio más suave; dolor ≥ 4 → bajo impacto; dolor ≥ 7 → pausa de 2 días; mareo → sin ejercicio; adherencia < 0.6 dos días → menú simplificado; racha 7/14 → progresión.
  - Vita debe explicar estos cambios al día siguiente («Hoy tu sesión es más suave porque dormiste poco»), usando `why[]`.
- **Ejercicios**: el catálogo del motor tiene 26 códigos sin `mediaId`. Las demos de 2 cuadros llegan a `src/assets/exercises/<codigo>-a.webp` y `-b.webp`. Alterna a→b con crossfade de unos 0,8 s en bucle (con Reduce Motion: solo el cuadro a). Si falta el par, usa el fallback por categoría (`modules/exercise-cardio|strength|mobility`).
