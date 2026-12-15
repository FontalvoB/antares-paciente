# UX_MAP.md

## Agentic Wellness · Piloto de voz F1 (modo A, 14-12-2026)

El titular pide una operación durante la llamada. El contexto contiene la pantalla vigente. El plan vinculado a la sesión solo admite objetivos del catálogo. Navegar y preparar el borrador son pasos visibles. El formulario presenta datos protegidos de solo lectura y la tarjeta de decisión. Editar devuelve la palabra al titular para corregir la propuesta. Confirmar exige una decisión individual, dos si el valor es inusual. Sin recibo no avanza. Un toque fuera de la hoja, interrupción de voz, cambio de cuenta, permiso ausente o paso a segundo plano cancela la automatización. El permiso se gestiona manualmente.

Prueba con sesión sintética en e2e/vita-pilot.mjs. El piloto real se habilita por VITE_VITA_PILOT_ENABLED en clientes compatibles y depende de la habilitación de la API y del servicio de IA.

> Generado y mantenido con la skill `flow-to-ux`. El humano revisa este archivo (flujos y datos), no los píxeles.
> Última actualización: 2026-12-11 · Fuente: rama `agent/ios-ui` (después de 83718121)
> **Modo:** A (backend existe) para Protocolo. Etiquetas de origen: `[backend]` `[frontend]` `[inferido]` `[propuesto]`

Módulos mapeados: **Protocolo**, **Ejercicio** y **Nutrición** (Modo A).

---

## Protocolo diario

### 1. Dominio

#### Entidades

| Entidad | Campos visibles para el usuario | Campos técnicos (ocultos) | Origen |
|---|---|---|---|
| Día del plan (Motor 365) | número de día (1–365), semana, estado del plan | `todayLocalDate`, `timeZoneId`, `startDate`, `logStatus` | `[backend]` `GET /api/v1/people/me/plan` |
| Paso del protocolo | nombre (Ejercicio, Dieta, Vitales, Emocional, Cofre), hecho/no hecho, puntos ganados | `ProtocolStepId` | `[backend]` `protocol-rewards.today.steps` |
| Recompensas | puntos (balance), nivel y nombre de nivel, racha actual, racha más larga | `legacyBalance`, `receipt` | `[backend]` `GET /api/v1/people/me/protocol-rewards` |
| Historial de días | por día: pasos hechos, cerrado | `localDate` | `[backend]` `rewards.history[]` |
| Cierre del día | día cerrado sí/no, bonus | — | `[backend]` `POST …/protocol-rewards/close` o check-in del Motor |
| Estado de ánimo (paso Emocional) | Bien / Normal / Bajo | — | `[frontend]` solo marca el paso; no se guarda el valor |

Pasos y orden del plan `[frontend]` `PROTOCOL_STEPS`: Ejercicio → Dieta → Vitales → Emocional → Cofre.
10 puntos por paso, 30 el cofre, 20 de bonus al cerrar el día `[backend]` (montos los decide el servidor en `receipt.amount`).

#### Máquina de estados del día

```mermaid
stateDiagram-v2
    [*] --> SinEmpezar
    SinEmpezar --> EnCurso: marca un paso (POST …/steps)
    EnCurso --> EnCurso: marca otro paso
    EnCurso --> CofreListo: 4 pasos hechos
    CofreListo --> DiaCompleto: abre el cofre (POST …/steps step=chest)
    DiaCompleto --> Cerrado: cierra el día (POST …/close o check-in)
    Cerrado --> [*]
```

Estados de carga que se superponen `[frontend]`: `cargando` (sin snapshot), `error` (`rewards.unavailable`), `cuenta local` (sin sesión de servidor: legado, localStorage).
Estados del Motor `[frontend]` `useMotorDay`: `ready` (día N), `loading`, `error`, `locked`, `unlinked`, `legacy`.

#### Roles y permisos
Un solo rol (persona del programa). Reglas `[backend]`: un paso no se puede marcar dos veces; con el día cerrado no se marcan pasos; el cofre exige los 4 pasos.

#### Errores de negocio
| Situación | Copy: qué pasó | Copy: qué hacer |
|---|---|---|
| No carga el protocolo | «No pudimos cargar tu protocolo» | «Revisa tu conexión y vuelve a intentarlo» + Reintentar |
| Falla al guardar un paso | «No pudimos guardar el paso» | «Inténtalo de nuevo» (toast) |
| Falla al cerrar el día | «No se pudo guardar el cierre» | «Inténtalo de nuevo» (toast) |
| Cofre antes de tiempo | «Tu cofre se abre con los 4 pasos» | Lista de pasos que faltan |

#### Glosario dominio → usuario
| Interno | Para el usuario |
|---|---|
| protocol step / chest | paso / cofre |
| Motor 365 day | «Día 40 de 365» |
| streak | racha (días seguidos con el día completo) |
| balance | puntos |
| close day / log | cerrar el día |

### 2. Actores y trabajos
| Trabajo | Frecuencia | Importancia |
|---|---|---|
| Saber qué me falta hoy y qué hago ahora | diaria, varias veces | alta |
| Marcar un paso como hecho | 4–5 veces al día | alta |
| Ir al módulo donde se hace el paso (Ejercicio, Nutrición, Vitales) | diaria | alta |
| Abrir el cofre y cerrar el día | 1 vez al día | media |
| Ver mi constancia (racha, semana, puntos) | diaria | media |
| Entender por qué importa cada paso | primeras semanas | media |

### 3. Flujo principal

```mermaid
flowchart TD
    A[Inicio o Explorar] --> B[Protocolo diario]
    B --> C[Ahora]
    B --> D[Tu día]
    D --> E[Resumen y Por qué]
    E --> F[Acción del paso]
    C --> F
    F --> G[Ejercicio, Nutrición o Signos vitales]
    F --> H[Elegir ánimo]
    G --> I[Progreso confirmado]
    H --> I
    I --> J{Cuatro pasos hechos}
    J -->|Sí| K[Abrir cofre y cerrar el día]
    J -->|No| C
```

### Tocables

- Ahora y Tu día comparten la acción del paso. Ejercicio abre la sesión, Dieta abre Nutrición y Medir ahora abre Signos vitales. Las filas hechas permiten consultar el módulo cuando existe.
- Una fila abierta a la vez. Por qué muestra el motivo y un consejo. El cofre bloqueado informa de los requisitos, el listo permite abrirlo y el abierto permite ir al cierre desde Ahora.
- Guardar una medición de hoy acredita Vitales una sola vez. Si falla la acreditación, se puede reintentar sin repetir la medición. Al volver, el cofre muestra los puntos confirmados para hoy y la racha usa la misma fuente que Inicio.
- Bien, Normal y Bajo registran el paso en un toque. Ya lo hice permite confirmar o cancelar en Vitales y en Ejercicio o Dieta sin plan vinculado.
- Pregúntale a Vita abre el diálogo. Ver aviso y Ocultar aviso controlan el texto legal. Reintentar vuelve a pedir las recompensas.
- El diario local aporta comidas y agua. La confirmación del paso y los puntos siguen dependiendo del estado del protocolo.

### 4. Diagnóstico de la pantalla actual (antes del rediseño)
- No responde en 3 segundos «qué hago ahora y por qué»: el resumen dice «Tu día de bienestar» y puntos, no qué falta ni qué sigue.
- Paso siguiente y lista compiten: la lista reordena (el siguiente sube arriba) y repite el paso hecho con dos checks.
- Emocional muestra a la vez los estados de ánimo y «Marcar como hecho»: dos acciones para lo mismo.
- Sin identidad visual por paso: todos los íconos iguales en teselas lavanda; nada ilustra el paso.
- Constancia invisible: la racha 0 se oculta y no hay semana; en día 40 no se ve el camino recorrido.
- Cierre del día y cofre: alerta genérica del sistema y la tarjeta «Día completo» queda bajo el pliegue.
- Error: texto plano con botón plano, sin explicación. Carga: sin skeleton (CTAs deshabilitados sin razón).
- CTA con degradado y píldora (PROHIBIDO en DESIGN.md) — ya corregido en f9cf1da8.

### 5. Propuestas y decisiones pendientes
- **No estructural (se implementa):** rediseño completo de la pantalla Protocolo con el contrato de §6. La navegación, los endpoints y las reglas no cambian.
- **Decisión pendiente del cliente:** el paso Emocional no guarda el estado de ánimo elegido (solo marca el paso). Se mantiene así; si se quiere guardar, hace falta un endpoint `[propuesto]` `POST /api/v1/people/me/mood {localDate, mood}`.
- **Observación de datos:** la cuenta de prueba está en día 40 con racha 0; la racha solo cuenta días completos y cerrados. El copy de racha 0 es compasivo («Hoy puede ser el primer día de tu racha»).

### 6. Contrato de pantalla

#### Pantalla: Protocolo diario — `screen = "protocol"`

| Campo | Contenido |
|---|---|
| **Trabajo que resuelve** | «Quiero saber qué me falta hoy, hacerlo y marcarlo en un toque». |
| **Llega desde** | Inicio (anillo de pasos, «Continuar mi plan»), Explorar, notificación de recordatorio del protocolo. |
| **Acción primaria** | En «Ahora», empezar sesión, registrar comida, medir, elegir ánimo o abrir el cofre. Con el cofre abierto se ofrece cerrar el día. |
| **Acciones secundarias** | Desplegar un paso, consultar el motivo, abrir un registro hecho, confirmar o cancelar «Ya lo hice» cuando corresponda, preguntar a Vita y consultar el aviso. |
| **Datos (por prioridad)** | 1. Siempre: anillo de 5 segmentos con «3 de 5», una frase de estado («Te falta 1 paso: Emocional»), tarjeta «Ahora» con ilustración del paso. · 2. Visible secundario: día del plan, racha, puntos, semana (7 días), lista «Tu día» en orden del plan. · 3. Bajo demanda: por qué importa + consejo, descripción de pasos no actuales. · Oculto: ids, fechas ISO, montos internos. |
| **Endpoints** | Lectura: `GET /api/v1/people/me/protocol-rewards`, `GET /api/v1/people/me/plan` `[backend]` · Escritura: `POST …/protocol-rewards/steps`, `POST …/protocol-rewards/close` `[backend]`. |
| **Capa de datos** | `useWellnessOverview` + `useProtocolRewards` + `useMotorDay` (reales). Escenarios Playwright en `e2e/fixtures/protocol-states.mjs`. |
| **Estados de datos** | Esqueleto durante la carga. Si no hay datos al fallar, aparece «Reintentar». Si hay una copia disponible, se conserva la lista y se desactivan las acciones que requieren confirmación. |
| **Estados de dominio** | SinEmpezar: «Empieza tu día con Ejercicio». · EnCurso: «Te faltan N pasos» + siguiente. · CofreListo: tarjeta del cofre con ilustración y «Abrir cofre». · DíaCompleto: tarjeta de cierre «Día completo» + «Cerrar el día». · Cerrado: «Día cerrado. Vuelve mañana» + «Ver cierre del día» (si aplica). |
| **Permisos** | El cofre bloqueado indica los pasos pendientes. Con el día cerrado se pueden consultar los resultados y acceder al cierre cuando está disponible. |
| **Errores de negocio** | ver §1. |
| **Sale hacia** | Módulo del paso; check-in del día; vuelve a Inicio con la barra común. |
| **Pasos desde el inicio** | Dos toques para entrar en el módulo del paso actual o elegir el ánimo. Completar la actividad depende del módulo. |

---

## Ejercicio

### Tocables

- [frontend] El cierre muestra el tiempo activo sin las pausas ni la espera tras el cero. La marca de reintento pertenece a la cuenta y la fecha del plan. Las marcas antiguas sin propietario se ignoran.
- [frontend] Hoy permite empezar o retomar en un toque. El chequeo abre dolor, poca energía, mareo y Listo. Cada día de la semana cambia el detalle. Vita abre la conversación. Los desbloqueos futuros son informativos.
- [frontend] Tocar la imagen, nombre o «Cómo se hace» abre un solo detalle en la lista. Muestra demo, carga, descanso, tres claves disponibles, respiración y variantes del catálogo. Otro toque lo cierra. En dos toques se inicia la sesión desde la tarjeta. Se recorren los ejercicios en orden circular para conservarlos todos. Si ya hay progreso se ofrece retomar en su posición. Una sesión hecha solo admite consulta. En descanso no se inicia.
- [frontend] En sesión se puede pausar, continuar, consultar la técnica, saltar, avanzar al llegar a cero, salir y retomar. SOS y el orbe pertenecen al shell. Al confirmar al menos un movimiento con el reloj en cero, terminar registra el paso [backend]. Si se omiten todos, la sesión queda pendiente y se ofrece volver a empezar. En el cierre se puede reintentar el guardado, volver al protocolo o ir al inicio.
- [frontend] Si falla la carga, reintentar. Sin plan, preguntar a Vita.


> Modo A (backend existe). Fuente: `GET /api/v1/people/me/plan` (`exercise`, `why[]`, `today`, `status`) y
> `GET /api/v1/people/me/protocol-rewards` (`today.steps.exercise`, `history`). Norte: `docs/agents/modules-north-star.md` §Ejercicio.

### 1. Dominio

#### Entidades

| Entidad | Campos visibles para el usuario | Campos técnicos (ocultos) | Origen |
|---|---|---|---|
| Sesión de hoy | tipo humano («Cardio suave»), minutos, nº de ejercicios, fase y semana («Adaptación · semana 6 de 52»), descarga | `type` (letra del patrón), `level`, `phase.level` | `[backend]` `plan.exercise` |
| Ejercicio del día | nombre, demo de 2 cuadros, tiempo o series × reps, descanso, técnica (pasos, respiración, errores, más fácil / más difícil) | `id` (código del catálogo: `mob`, `bike`…), `lowImpact`, `strength.repsInReserve` | `[backend]` `plan.exercise.items[]` + demos `[frontend]` `src/assets/exercises/<id>-a/-b.webp` |
| Semana del patrón | L–D: ícono + nombre corto del tipo de día, hoy, hecho | letra del patrón por día | `[inferido]` `PATTERN[objetivo][(día−1) % 7]` del catálogo local, validado contra `plan.exercise.type` de hoy; hechos de `rewards.history[].steps.exercise` `[backend]` |
| Fase | 4 fases con la actual: Adaptación 1–8, Construcción 9–20, Intensificación 21–36, Consolidación 37–52 | `phase.level` | `[backend]` nombre/nivel + rangos `[frontend]` `PHASES` |
| Próximo desbloqueo | nombre + «semana 7» con candado | `id` | `[backend]` `plan.exercise.nextUnlocks[]` |
| Porqué del día | 1 frase de Vita | — | `[backend]` `plan.why[]` (sueño, energía, dolor, racha) |
| Chequeo «¿Algo te molesta hoy?» | dolor 0–10, fatiga, mareo | fecha y día del plan | `[frontend]` guardado en el teléfono por cuenta y día; se envía con el cierre del día `PUT /api/v1/people/{personId}/logs/{day}` (`pain`, `sym[]`) `[backend]` |
| Sesión guiada | ejercicio N de 4, cronómetro, siguiente, en pausa | `endAt`, tiempo activo acumulado, movimientos completados, posición inicial, huella de la receta | `[frontend]` localStorage `wellness.exercise.session.v1.<cuenta>` |
| Paso Ejercicio del protocolo | hecho / pendiente | — | `[backend]` `POST /api/v1/people/me/protocol-rewards/steps` `{ step: "exercise" }` |

#### Máquina de estados de la sesión del día

```mermaid
stateDiagram-v2
    [*] --> Pendiente
    Pendiente --> Ajustada: chequeo con fatiga o dolor 4–6
    Ajustada --> EnCurso: Empezar sesión guiada
    Pendiente --> EnCurso: Empezar sesión guiada
    Pendiente --> PausaHoy: chequeo con dolor ≥ 7 o mareo
    EnCurso --> EnPausa: Pausar
    EnPausa --> EnCurso: Continuar
    EnCurso --> EnCurso: Siguiente / Saltar
    EnCurso --> Retomable: Salir (se guarda en el teléfono)
    Retomable --> EnCurso: Retomar sesión
    EnCurso --> Hecha: cierre con al menos un ejercicio completado → POST step=exercise
    EnCurso --> Pendiente: todos omitidos, sin registro
    PausaHoy --> [*]
    Hecha --> [*]
```

Estados del plan que se superponen `[frontend]` `useMotorDay`: `loading`, `error` (sin día guardado), `locked` (409, revisión),
`unlinked` (404, sin plan), `ready` + `stale` (sin conexión), `paused`. El tipo del día puede ser de recuperación o movilidad
(R/M): es una sesión suave, no un descanso.

#### Roles y permisos
Un solo rol (persona del programa). Reglas `[backend]`: el motor decide tipo, ejercicios, dosis y desbloqueos; la app no
desbloquea ni sustituye ejercicios. Reglas locales `[frontend]` `adaptationFor`: mareo o dolor ≥ 7 → sin ejercicio hoy;
dolor 4–6 con algún ejercicio de impacto → sin sesión (no se inicia un subconjunto); fatiga → hasta 3 min menos y una serie menos.

#### Errores de negocio
| Situación | Copy: qué pasó | Copy: qué hacer |
|---|---|---|
| No carga el plan | «No pudimos cargar tu sesión» | «Revisa tu conexión y vuelve a intentarlo» + Reintentar |
| Sin plan vinculado (404) | «Aún no tienes un plan de ejercicio» | «Tu equipo lo activa al empezar el programa» + Pregúntale a Vita |
| Plan en revisión (409) | «Tu plan está en revisión» | «Tu equipo lo está revisando. Puedes moverte suave a tu ritmo» + Pregúntale a Vita |
| Falla al guardar el paso | «No pudimos guardar el paso» | toast + reintento automático al volver a la pantalla |
| Mareo o dolor ≥ 7 | «Hoy descansas» + porqué sin lenguaje médico | «Cambiar respuesta» · Pregúntale a Vita |

#### Glosario dominio → usuario
| Interno | Para el usuario |
|---|---|
| `type` C/F/M/P/L/J/R/K/H | Cardio suave, Cuerpo completo, Movilidad, Empuje, Piernas, Tirón, Recuperación activa, Core + cardio, Intervalos + fuerza |
| deload | semana de descarga («entrenas más suave para asimilar») |
| level / phase | fase («Adaptación») y semana («semana 6 de 52») |
| RIR | «deja 2–3 repeticiones en reserva» (solo dentro de la técnica) |
| pain / sym | «¿Algo te molesta hoy?» (dolor, cansancio, mareo) |

### 2. Actores y trabajos
| Trabajo | Frecuencia | Importancia |
|---|---|---|
| Saber qué sesión toca hoy y empezarla | diaria | alta |
| Seguir la sesión sin pensar (qué hago ahora, cuánto falta, qué sigue) | diaria | alta |
| Que el paso Ejercicio quede hecho al terminar | diaria | alta |
| Avisar si algo molesta y que la sesión se ajuste | ocasional | alta |
| Ver la semana y qué toca otro día | semanal | media |
| Sentir progreso: fase, semana, próximos ejercicios | semanal | media |

### 3. Flujo principal

```mermaid
flowchart TD
    A[Protocolo / dock: Ejercicio] --> B[Hero: Cardio suave · 15 min · 4 ejercicios]
    B -->|opcional: ¿Algo te molesta hoy?| C{Respuesta}
    C -->|nada / fatiga / dolor leve| B
    C -->|dolor ≥ 7 o mareo| P[Hoy descansas + porqué]
    B -->|Empezar sesión guiada| S[Sesión: imagen, cronómetro, Siguiente: …]
    S -->|Pausar / Continuar / Saltar| S
    B -->|Tocar tarjeta| T[Detalle y técnica]
    T -->|Empezar o retomar| S
    S -->|Salir| R[Hero: Retomar sesión · ejercicio 2 de 4]
    R --> S
    S -->|cierre con ejercicios completados| D[Resumen y celebración → POST step=exercise]
    S -->|todos omitidos| O[Pendiente sin puntos] -->|Intentar de nuevo| B
    D --> E[Hero: Sesión hecha · 15 min · 4 ejercicios]
```
Pasos desde Ejercicio para empezar: **1** (Empezar sesión guiada). El chequeo no bloquea.

### 4. Diagnóstico de la pantalla actual (antes del rediseño)
- El chequeo de dolor/fatiga/mareo va primero y con un slider de 0–10 sin valor anunciado: se lee como formulario clínico.
- Dos CTAs compiten («Empezar sesión» y «Con Vita») y el héroe usa una sola imagen genérica para todo tipo de sesión.
- Todos los ejercicios llevan la misma imagen; no hay demo del movimiento ni descanso visible.
- No hay semana ni progreso de fase; los desbloqueos son una lista plana sin sentido de logro.
- La sesión guiada no muestra la imagen del ejercicio, ni «Siguiente: …», ni el SOS; al salir no queda claro cómo retomar.
- Al terminar: pantalla de texto sin celebración; «hecha» no se ve al volver (el héroe sigue invitando a empezar).
- Sin estados de carga/error/sin plan propios (spinner y una frase).

### 5. Propuestas y decisiones pendientes
- **No estructural (se implementa):** rediseño de la pantalla con el contrato de §6. Endpoints, reglas del motor y navegación no cambian.
- **Inferido:** la semana L–D se calcula con el patrón del catálogo local (el plan solo trae el tipo de hoy). Si el patrón
  no coincide con el tipo de hoy, solo se muestra hoy. `[propuesto]` exponer `plan.exercise.week[]` en el backend.
- **Decisión pendiente:** el chequeo del día se guarda en el teléfono y se envía con el cierre del día; no existe un endpoint
  para registrar solo el dolor/mareo antes de la sesión. `[propuesto]` `PATCH /people/me/logs/{day}` parcial.

### 6. Contrato de pantalla

#### Pantalla: Ejercicio — `screen = "exercise"`

| Campo | Contenido |
|---|---|
| **Trabajo que resuelve** | «Quiero saber qué me toca hoy, hacerlo guiado y que cuente». |
| **Llega desde** | Protocolo (paso Ejercicio), dock, Inicio. |
| **Acción primaria** | Una según el estado: «Empezar sesión guiada» · «Retomar sesión» · (hecha) ninguna, solo resumen · (pausa) ninguna. |
| **Acciones secundarias** | «¿Algo te molesta hoy?» (chip) · tocar un día de la semana · desplegar técnica · «Pregúntale a Vita». |
| **Datos (por prioridad)** | 1. Siempre: tipo de sesión con imagen, «15 min · 4 ejercicios», fase y semana, CTA. · 2. Visible secundario: semana L–D, los 4 ejercicios con demo y dosis, línea de Vita. · 3. Bajo demanda: técnica, qué toca otro día, aviso legal. · Abajo: próximos desbloqueos y barra de fases. · Oculto: códigos, `level`, RIR como sigla. |
| **Endpoints** | Lectura: `GET /api/v1/people/me/plan`, `GET /api/v1/people/me/protocol-rewards` `[backend]` · Escritura: `POST …/protocol-rewards/steps` `[backend]`; el chequeo viaja con `PUT /people/{personId}/logs/{day}` del cierre. |
| **Capa de datos** | `useMotorDay` + `useProtocolRewards` + `motorExercisePlan`. Escenarios Playwright en `e2e/fixtures/exercise-states.mjs` (`e2e/exercise-states.spec.mjs`). |
| **Estados de datos** | Cargando: skeleton del héroe y de la lista. · Error: ícono, qué pasó, «Reintentar». · Sin plan / en revisión: explicación + Vita. · Sin conexión: aviso «Ves la última sesión guardada». |
| **Estados de dominio** | Pendiente · Ajustada (porqué del ajuste) · En curso / Retomable · Hecha («Sesión hecha · 15 min · 4 ejercicios») · Recuperación/Movilidad (mismo flujo, copy suave) · Descarga (insignia) · Pausa por dolor o mareo («Hoy descansas»). |
| **Permisos** | Sin sesión con mareo o dolor ≥ 7; el CTA desaparece y se explica. |
| **Sale hacia** | Sesión guiada (pantalla completa) → vuelve aquí; Protocolo; Vita (hoja). |
| **Pasos desde el inicio** | 1 para empezar la sesión. |

---

## Nutrición

> Modo A. Fuente: `WellnessDiet.tsx` y servicios en `agent/ios-ui` (2026-12-11), `docs/agents/modules-north-star.md` §Nutrición y §Datos verificados.

### 1. Dominio

| Entidad | Origen | Campos que ve la persona | Técnicos (ocultos) |
|---|---|---|---|
| Menú de hoy | `GET /api/v1/people/me/plan?includeMenu=true` → `mealPlan` `[backend]` | 4 franjas (desayuno, almuerzo, merienda, cena) con 1–n platos: nombre, ingredientes y gramos, kcal y macros | `food`, `option.id`, `targetKcal` |
| Metas del día | `plan.nutrition` `[backend]` | kcal, proteína, carbohidratos, grasa, fibra, agua (ml) | — |
| Por qué del día | `plan.why[]` `[backend]` | 1–3 frases («Hoy entrenas: más carbohidrato para rendir») | — |
| Plan de 30 días del equipo | `GET /api/v1/me/nutrition-plan` (+ `/status`) `[backend]` | nombre, día N de 30, fechas, metas, `mealTiming` («07:00, 12:00, 15:30, 19:00») | `id`, `revision` |
| Registro de comida | diario local `wellness.diet.v1:<cuenta>` + `program/nutrition/log` (des/alm/mer/cen) `[backend]`/`[frontend]` | qué comió, hora, kcal y macros | `option` |
| Agua | mismo diario + log «agua» `[frontend]`/`[backend]` | ml del día contra la meta | — |
| Foto con IA | `POST /api/v1/foodai/analyze` `[backend]` | borrador editable (alimentos, gramos, macros) que solo se registra al confirmar | `analysis.id` |

**Máquinas de estado**
- Comida: `pendiente → registrada` («Lo comí», foto confirmada o manual) · `registrada → editada/borrada` (Historial, con deshacer) · `pendiente → borrador de foto → registrada`.
- Plan de 30 días: `activo (hoy ≤ endDate) → terminado (hoy > endDate)`. El backend sigue diciendo `status: "Active"` con `currentDay` fijo en 30 tras `endDate`; `/status` devuelve `expired`. **La app decide por `endDate`** `[backend, verificado]`. La renovación es manual en el ERP: sin botón de renovar.
- Paso «Dieta» del protocolo: se completa al registrar una comida con el Motor vinculado (`submitProtocolStep`).

**Errores de negocio**: plan del Motor bloqueado (409, o revisión de contenido), sin plan (404), análisis de foto fallido, guardado fallido, sin conexión (la foto se deshabilita; el registro manual y «Lo comí» funcionan en local).

### 2. Actores y trabajos
Paciente: 1) «registrar lo que comí en un toque» (varias veces al día) · 2) «saber qué me toca comer ahora» · 3) «sumar agua» · 4) «entender por qué mi plan es así» · 5) «cambiar un plato que no me gusta» · 6) «corregir un registro».

### 3. Flujo principal
```mermaid
flowchart LR
  A[Inicio / dock Nutrición] --> B[Hoy: tarjeta Ahora con la comida que toca]
  B -->|Lo comí| C[Registrada · anillo y macros suben · paso Dieta hecho]
  B -->|Foto con IA| D[Cámara] --> E[Analizando] --> F[Borrador editable] -->|Confirmar| C
  E -->|falla| G[Aviso + registro manual]
  B -->|Cambiar plato| H[Opciones de la franja] --> B
  B --> I[Vasos de agua +250 ml]
```
Pasos: 2 toques para registrar la comida de ahora (abrir Nutrición → «Lo comí»).

### 4. Diagnóstico de la pantalla actual (capturas `screenshots/2026-12-11/n0/*-antes-*`)
- No hay tarjeta «Ahora»: la comida que toca está en la lista; arriba hay acciones genéricas (Foto, Manual, +250 ml) sin decir de qué comida.
- La sugerencia de Vita y «Lo comí»/«Registrar» usan CTA con degradado (PROHIBIDO en DESIGN).
- Todas las comidas usan la misma ilustración de ensalada; existen `meal-breakfast/lunch/snack/dinner.webp`.
- Plan vencido se ve como vigente («Día 30»), sin decir que terminó.
- Sin plan del Motor: anillo con «0» y «Día del plan no disponible», sin qué hacer; el agua queda sin meta ni vasos.
- El agua es un «+250 ml» suelto y una tarjeta al final, no vasos tocables.
- El porqué del plan (`why[]`) no aparece en Nutrición.

### 5. Propuestas y decisiones pendientes
- No estructurales (se implementan): tarjeta «Ahora», línea del día con imágenes por comida, vasos de agua, línea de Vita con `why[]`, estado «Plan de 30 días terminado», estados vacío/error con salida.
- Pendiente del backend: no hay endpoint para pedir renovación del plan de 30 días (se explica y se ofrece Vita).

### 6. Contrato de pantalla

#### Pantalla: Nutrición · Hoy — `screen = "wellness-diet"`, pestaña `hoy`

| Campo | Contenido |
|---|---|
| **Trabajo que resuelve** | «Registrar lo que como en un toque y saber qué me toca ahora». |
| **Llega desde** | Dock, Inicio («Para ahora» › Comida, paso Dieta del Protocolo), Explorar. |
| **Acción primaria** | «Lo comí» sobre la comida de ahora (por hora del día y lo ya registrado). |
| **Acciones secundarias** | «Foto con IA», «Cambiar plato», vasos de agua (+250 ml), registrar otra comida de la línea, «Pregúntale a Vita». |
| **Datos (por prioridad)** | 1. Anillo de kcal contra la meta y 3 macros. 2. Tarjeta «Ahora» (imagen, plato, kcal, proteína). 3. Línea del día (4 comidas con hora, estado y lo registrado). 4. Agua en vasos. 5. Vita: por qué este plan. Bajo demanda: ingredientes y gramos. |
| **Endpoints** | Lectura: `GET /people/me/plan?includeMenu=true`, `GET /me/nutrition-plan`. Escritura: `program/nutrition/log`, `POST …/protocol-rewards/steps`, `POST /foodai/analyze`. |
| **Capa de datos** | `useMotorDay({ includeMenu: true })`, `useMyNutritionPlan`, `diet-store`. Escenarios en `e2e/fixtures/nutrition-states.mjs`. |
| **Estados de datos** | Cargando: skeleton del resumen y de la tarjeta. · Error: qué pasó + «Reintentar»; el registro manual sigue disponible. · Vacío (sin plan): explica que el plan llega con el equipo y ofrece registrar manual y Vita. |
| **Estados de dominio** | Ninguna comida · a medias · todas registradas («Día de comidas completo») · agua completa · plan de 30 días terminado. |
| **Sale hacia** | Plan, Historial, Vita, Protocolo (vuelve con el paso hecho). |
| **Pasos desde el inicio** | 2. |

### 7. Tocables (N15 · «tocar todo», `docs/agents/interaction-bar.md`)

Cada elemento que responde al dedo, con su respuesta esperada. «AXe» = tocado en agent-large y agent-small
(`screenshots/2026-12-12/tap/`); «e2e» = cubierto en `e2e/nutrition-states.spec.mjs`.

| # | Tocable | Dónde | Respuesta | Presionado / movimiento | Verificado |
|---|---|---|---|---|---|
| 1 | Pestañas Hoy · Plan · Historial | cabecera | cambia de panel (fade + 8 px) | IonSegment (indicador iOS) | AXe · e2e |
| 2 | «Lo comí» (tarjeta Ahora) | Hoy | registra la comida, háptico de éxito, la tarjeta pasa a la siguiente | IonButton sólido | AXe · e2e |
| 3 | «Foto con IA» (tarjeta Ahora) | Hoy | abre la captura (cámara / galería) | IonButton clear | AXe |
| 4 | «Cambiar plato» (tarjeta Ahora) | Hoy | abre la hoja «Cambiar …» a 75 % | IonButton clear | AXe · e2e |
| 5 | Tarjeta de alternativa | hoja Cambiar | selección (radio) con borde y check; habilita el CTA | escala 0.97 | AXe · e2e |
| 6 | «Cambiar a este plato» / «Mantener el actual» | pie fijo de la hoja | aplica y cierra / cierra sin cambios | IonButton | AXe · e2e |
| 7 | Vaso de agua vacío | Agua de hoy | +250 ml, el vaso se llena (240 ms) y hace «pop»; háptico ligero (éxito al cumplir la meta) | escala 0.97 | AXe · e2e |
| 8 | «Otra cantidad» | Agua de hoy | action sheet con 150/250/350/500 ml | IonButton clear | AXe |
| 9 | Fichas Foto · Manual · +250 ml · Suplemento | bajo el agua | foto / registro manual / +250 ml (mantener: cantidades) / hoja de suplemento | escala 0.97, todas secundarias | AXe · e2e |
| 10 | «Ver …» / «Ahora no» | Sugerencia de Vita | lleva a la comida y la abre / descarta | IonButton | AXe |
| 11 | Fila de comida (toda la fila) | Comidas de hoy | despliega alimentos con ícono, porción y chips (240 ms); una abierta a la vez | escala 0.97, chevron 180° | AXe · e2e |
| 12 | «Lo comí» / «Foto de comida» / «Revisar registro» | fila desplegada | registra / captura / abre el registro | IonButton sólido + clear | AXe |
| 13 | «Pregúntale a Vita» | Por qué este plan | abre el panel de Vita con contexto de Nutrición | IonButton clear | AXe · e2e |
| 14 | Día de la semana | Plan | muestra el menú de ese día | `aria-pressed`, selección sólida | AXe |
| 15 | «Cambiar» por comida | Plan | misma hoja que #4 | IonButton outline | e2e (vitest) |
| 16 | Celda del calendario | Historial | filtra la lista a ese día; «Ver todo» lo quita | `aria-pressed` | AXe |
| 17 | Editar · Eliminar (con deshacer) · «Ver más» | Historial | edición en hoja / borra con toast de deshacer / pagina | IonButton | vitest |
| 18 | «Reintentar» · «Pregúntale a Vita» | estado de error / sin plan | recarga el día / abre Vita | IonButton | e2e |

## Vita acompaña

Modo A. [backend] El plan del día aporta jornada, racha, motivos localizados y sesión. Las recompensas indican pasos pendientes y cierre. [frontend] Nutrición resuelve la comida actual y el agua registrada. Solo el paciente de la cuenta activa puede consultar su día.

### Flujo y contrato

El paciente quiere entender su siguiente paso sin interrumpir lo que hace. [frontend] Antes, el dock mostraba una imagen fija y el aviso genérico se omitía en las pestañas. El nuevo aviso reserva espacio junto al orbe. Se muestra una vez por módulo y día local. Solo se guarda la fecha con la clave opaca de la cuenta. Sin cuenta, durante una llamada o una sesión guiada se conserva la entrada habitual. Con datos parciales se omiten las cifras desconocidas. Si falla la carga sigue disponible el chat con reintento.

```mermaid
flowchart LR
  A[Entrar al módulo] --> B{Datos disponibles}
  B -->|Sí| C[Aviso del día]
  B -->|No| D[Orbe o compositor]
  C -->|Cerrar| D
  C -->|Un toque| E[Chat con borrador editable]
  D -->|Un toque| E
  E -->|Enviar| F{Respuesta}
  F -->|Error| G[Reintentar]
  G --> F
  E -->|Cerrar| A
```

### Tocables

- Inicio, Nutrición, Ejercicio y Perfil comparten el orbe del dock. Abre el chat o restaura la llamada minimizada.
- Protocolo comparte el orbe del dock y conserva su acceso contextual «Pregúntale a Vita».
- En los cinco módulos, tocar el mensaje abre el chat del módulo sin enviar. La cruz lo descarta. El panel permite editar, enviar, detener, reintentar, adjuntar, hablar, consultar sugerencias, confirmar borrado o cerrar y volver.

En Inicio, la nube muestra primero la sugerencia del día. Si solo hay una invitación genérica a preguntar, Vita se presenta en la primera visita de la cuenta en esa pestaña. Tras descartar una sugerencia, la presentación no la reemplaza. El distintivo de IA y el nombre accesible siguen identificando a Vita.

### Presencia del orbe

[frontend] Inicio, el dock y el banner de Perfil comparten la cara y las expresiones de VitaPearl. El botón del dock ofrece `onPress`, `onLongPress` y `state` mediante `PatientLayout.vitaOrb` → `AppDock.vitaOrb` (tipo `DockVitaOrbProps`). Admite `idle`, `listening`, `thinking` y `speaking`. A los 500 ms se ejecuta `onLongPress` si se proporcionó y el puntero no se desplazó más de 10 px. La pulsación larga consume el toque. Al desplazar o cancelar se abandona el gesto. Sin manejadores externos el toque conserva el chat o recupera la llamada. El banner de Perfil sigue abriendo la personalización. Ninguna animación inicia una llamada ni pide permisos.

[frontend] En reposo, Vita respira con una deriva lateral suave. El área táctil queda fija. El foco, los toques y el desplazamiento orientan la mirada sin mover el botón. En Protocolo y Nutrición se reserva un espacio dentro de la tarjeta «Ahora». Ejercicio reutiliza la ilustración de la explicación de la sesión. Al desplazar, el orbe de la tarjeta se retrasa ligeramente y el del dock sigue la dirección del contenido. Solo el del dock celebra. Durante una llamada, la fase de voz tiene prioridad sobre el movimiento ambiental. En segundo plano, fuera del área visible o con Reducir movimiento, se interrumpe el ciclo. La imagen base sigue disponible si las capas de expresión fallan.

## L — Layout y shell

### 1–2. Dominio y trabajo (modo B)
[frontend] La persona con acceso al plan cambia de sección sin perder la posibilidad de volver. `PatientLayout` recibe la pantalla y el módulo guiado opcional. La pila determina el destino de volver. El gesto de borde muestra una copia inerte. La llamada puede estar minimizada.

### 3. Flujo y tocables

```mermaid
flowchart TD
  A[Inicio] -->|Continuar mi plan| B[Protocolo]
  B -->|Atrás o gesto| A
  B -->|Dock, un toque| C[Inicio, Nutrición, Ejercicio o Perfil]
  C -->|Orbe| D{Llamada minimizada}
  D -->|Sí| E[Restaurar voz]
  D -->|No| F[Panel contextual o voz si no hay panel]
  C -->|Campana| G[Notificaciones]
  C -->|Más| H[Menú de secciones]
  H -->|Protocolo de hoy| B
  C -->|SOS| I[Confirmación y cancelar]
```

[frontend] Tocables adicionales del marco. Inicio ofrece Accesos, Bandeja y campana. Más incluye los cuatro destinos, SOS, Plan, Protocolo, Cerrar el día, Comunidad, Medicamentos, Notificaciones, cuestionarios e idioma. Perfil permite abrir los ajustes. Las hojas se cierran para volver a la pantalla de origen.

### 4–7. Diagnóstico y contrato
[frontend] El compositor sustituía al dock en las pantallas hijas. El pie absoluto podía cubrir acciones y la cabecera cambiaba de fondo en el borde seguro.
[propuesto] Un único pie para las pantallas del paciente, sin marcar una pestaña ajena en detalles. Los módulos guiados mantienen su pie propio. Las hojas y el teclado tienen prioridad sobre la navegación. El contenido, incluso vacío, cargando, parcial o con error, conserva las salidas del marco. Las acciones de reintento pertenecen a cada módulo. SOS debe estar disponible sin solaparse con la página. Sin cambios de permisos, rutas ni API.

### QA del shell · 12/12/2026

[frontend] El dock mide 64 pt y ocupa su propio espacio debajo de la página. El área segura inferior se descuenta una vez en el marco. La cabecera mantiene SOS. Cuando ese acceso sale de la vista, el pie reserva una columna independiente. Si una hoja o el teclado cubre la navegación, se conserva el acceso de emergencia de la capa global.

Verificación web con Playwright y datos locales de `kan173`. Capturas locales en `screenshots/2026-12-12/shell-*.png` y `screenshots/2026-12-12/tap/shell-*.png`. La preferencia oscura comprueba la legibilidad con la apariencia del sistema. La aplicación conserva su tema claro.

| Recorrido | Resultado |
|---|---|
| Inicio → plan → Protocolo → orbe → cerrar → final de la lista | Los cinco pasos y «Continuar mi plan» quedan al alcance. El orbe abre el panel de Protocolo. El último aviso queda por encima del pie. |
| Más → Plan, Protocolo, Cerrar el día, Comunidad, Medicamentos y Notificaciones | Dock disponible en los destinos. El menú se cierra antes de navegar. |
| Nutrición → Ejercicio → consentimiento simulado → sesión del día → Perfil → Privacidad y datos | El acceso al dock no depende de la presencia del compositor. Al desplazar Perfil, el SOS aparece junto al dock. |
| Inicio → SOS y Privacidad → SOS | Prueba con solicitudes interceptadas. Sin llamadas reales a los contactos. |
| Nutrición con respuesta 503, texto al 200 % y orientación horizontal | El reintento queda en la región desplazable. El pie conserva su ancho y deja libre la región de lectura. |
| 375 × 812 y 440 × 956, insets inferiores de 34 pt | Sin aviso de Vita, el contenido termina en 682 y 826 pt. El orbe empieza en 684 y 828 pt. Con aviso, el contenido cede la altura real del mensaje. |
| Perfil a 320 y 1024 pt | La fila de navegación cabe junto a SOS a 320 pt. En tableta el dock se centra y el acceso de cabecera sigue visible. |

#### Comprobación nativa con AXe

En el iPhone 18 Pro Max y en un iPhone 13 mini dedicado se probó una copia temporal de la aplicación con datos locales de `kan173`. En Inicio, al desplazar la página, quedan visibles los cinco pasos y «Continuar mi plan». Desde Nutrición se abrió el menú y se entró en Protocolo diario. El dock permanece y el orbe abre Vita con el contexto de Protocolo. También se recorrieron Notificaciones, Perfil, preferencias y la rutina de Ejercicio tras el consentimiento simulado.

Capturas en `screenshots/2026-12-12/tap/shell-ios-*.png`. Se comprobaron ambas apariencias del sistema en los dos simuladores. La matriz completa por pantalla y apariencia se ejecutó en web. En el mini, al entrar en Protocolo con el aviso de Vita visible, hace falta desplazar la página para ver entero el primer botón. El aviso y el dock quedan fuera del área desplazable.

Pasaron 48 pruebas de navegación, shell, SOS y acompañamiento. La prueba de ubicación de SOS no llegó a iniciar su proceso en esa ejecución y pasó por separado. Los límites de la verificación con cuenta de prueba y el caso adicional de Vita figuran en `BLOCKERS.md`.

### L · Apariencia y tamaño de texto · 12/12/2026

[frontend] La apariencia sigue al sistema sin guardar otra preferencia. La primera fase cubre el marco, el menú, Inicio, Protocolo, Nutrición y Ejercicio. Los tokens de texto, acción, foco, superficies y estados cambian juntos. Las imágenes clínicas y los colores del orbe conservan su identidad. El SOS de página queda detrás de alertas y hojas. La emergencia ya iniciada mantiene la prioridad.

[frontend] Ionic aplica `-apple-system-body` a la raíz en WebKit. Con la letra ampliada, Inicio redistribuye los accesos, los datos del plan y sus pasos según el ancho en rem. La navegación conserva su fila y el aviso ocupa el ancho de ambas columnas.

[propuesto] Migrar después el contenido de Perfil, hojas de dominio, flujos de cuenta y pantallas secundarias por grupos. Antes de ampliar el alcance, revisar en cada grupo el contraste de texto y acciones, teclado, errores, contenido parcial y cambio de apariencia sin reiniciar. Las vistas pendientes conservan su paleta clara.

#### Evidencia de la primera fase

- En Playwright con datos locales se probó el cambio en caliente de la apariencia en 375 × 812 y 440 × 956. Las capturas están en `screenshots/2026-12-12/shell-sistema-*-despues-*.png`. Inicio, Protocolo, Nutrición y Ejercicio tienen superficies oscuras y acciones con primer plano propio. El menú y el pie siguen la preferencia del sistema.
- Con raíces de 16, 32 y 47 px se compararon los anchos de texto y contenedor de los accesos rápidos, día, semana, pasos del plan y pie. No se encontraron etiquetas recortadas en esos controles. En el mini dedicado se cambió el tamaño del sistema a `accessibility-large`. El antes y el después están en `screenshots/2026-12-12/tap/shell-ios-texto200-*.png`.
- Los cuatro proyectos de Playwright comprobaron las dos filas de Perfil al 100 % y 200 % y el bloqueo de los toques en SOS mientras se presenta una alerta. La prueba de alertas verifica de nuevo el destino del toque tras cerrar. Las pruebas de componente cubren también la hoja modal y el teclado.

### Inicio, Perfil y Vita · verificación del 12 de diciembre

- Con datos sintéticos en navegador se recorrieron los accesos de Inicio, bandeja y avisos, el plan, los cuatro atajos y las ocho opciones del menú de Perfil. Se abrieron preferencias, privacidad, autorizaciones y WhatsApp sin enviar mensajes. El idioma se mantuvo al navegar de Inicio a Perfil y se restauró el español.
- En Nutrición se editó el borrador de Vita. Cerrar y reabrir conservó el texto sin enviarlo. Descartar el aviso y recargar mantuvo el aviso oculto. También se probaron fallos 503 de plan, avisos y avatar.
- En agent-shell-large se abrió el avatar desde Perfil y el panel desde el dock. Fotos con acceso limitado permitió rechazar el consentimiento, volver a seleccionar la imagen de prueba, ver el error de carga simulado y, con respuesta satisfactoria simulada, quitar la imagen antes de enviar. Capturas locales en `screenshots/2026-12-12/tap/` con prefijo `shell-ios-` y nombres perla-inicio, perla-perfil, galeria-rechazo, galeria-intento, foto5 y foto6.
- Pasaron 308 pruebas en 30 archivos, incluidas las de recomendación bilingüe, recordatorios, reacciones, gestos y estados del orbe. La verificación de voz en vivo y del rendimiento nativo sigue abierta.
## VA — Vita de punta a punta
### Tocables
- Orbe del dock. Tocar abre el panel o restaura la llamada. Mantener pulsado permite dictar sobre la pantalla actual.
- Dictado. Permiso local → escucha con texto parcial → enviar o cancelar → espera → respuesta hablada y escrita → cerrar o continuar en el chat. Sin permiso se conserva el acceso escrito. Suspender durante SOS y llamadas.
- Chat. Sugerencias, historial, adjuntos, enviar, detener, reintentar, acciones, borrar con confirmación y cerrar.
- Voz. Abrir, silenciar, minimizar, restaurar y colgar. La detección opcional en primer plano se suspende durante dictado.
- El micrófono del chat abre el dictado al mantenerlo pulsado. La pulsación corta abre la llamada.
- La foto viaja por el canal de adjuntos. Si el turno falla se ofrece elegir de nuevo o describir el archivo. El borrador conserva el texto al volver a adjuntar.

### Inicio y Perfil · recorrido autenticado en agent-shell-large

- Con el día 41 del plan, Inicio abre Accesos, Bandeja, Notificaciones, Suplementos, Síntomas, Emergencia, Peso, los pendientes y Protocolo. Abrir Emergencia se limita a navegar. No se inicia una llamada.
- Perfil permite volver a Inicio, abrir el avatar, las ocho vistas de «Mi plan», las preferencias de avisos, WhatsApp, privacidad y autorizaciones. Cambiar a inglés conserva el idioma al volver a Inicio. Desactivar la vibración persiste al reiniciar la app. Se restauraron español y vibración.
- Si la lectura del día falla durante la sincronización, Inicio ofrece solo «Reintentar». La generación sigue pendiente hasta confirmar el plan. La app conserva sus reintentos automáticos. Los 503 se inyectan en una copia temporal del paquete del simulador solo para lecturas del plan y notificaciones. Las demás respuestas proceden del servicio de prueba.
- Evidencia local en `screenshots/2026-12-12/tap/shell-ios-qa-*`. Las capturas visits, quick y prefs contienen los destinos activados en el WebView. Las de off, off-reload y on comprueban la preferencia. En estas pruebas AXe opera el acceso y el WebView activa los controles por selector. Se ocultaron los campos de acceso y datos identificativos de la ficha.

### Vita · recorrido autenticado del orbe

En agent-shell-large, el orbe del dock abrió el panel correspondiente a Inicio, Protocolo, Nutrición, Ejercicio y Perfil. Para cada módulo se comprobó el identificador del panel, se desplegó y plegó la nota de información y se editó un borrador de prueba. Al cerrar y reabrir el panel se recuperó el mismo texto. Se retiró el borrador sin enviar nada y se comprobó el regreso al módulo. En Perfil se abrió Fotos y al cancelar se recuperó el chat sin adjuntos.

La captura local `screenshots/2026-12-12/tap/shell-ios-qa-vita-check-large.png` recoge las cinco comprobaciones por módulo. En esta versión el panel del chat y el selector de adjuntos de Ionic permanecen claros en modo oscuro. Corresponde a ios-protocol según el reparto actualizado. Ver las capturas locales vita-attach, vita-photos y vita-cancel. El integrador verifica voz real en el iPhone y el diseño en agent-small.

### Revisión del iPhone · U1 · SOS y Vita

- En las pantallas del paciente la tercera acción de la barra es SOS. Abre la cuenta regresiva existente con Cancelar. El contenido de la página y las hojas dejan de ofrecer botones SOS adicionales. Los recorridos guiados conservan la salida propia y el acceso central solo cuando la cuenta lo permite.
- Vita flota junto al contenido. En Inicio, es el único orbe y lleva la identificación de IA. Junto al saludo, la onda muestra un dato por vez. Si hay varios, los puntos indican que se pueden recorrer con un toque. Se comparan dos períodos de siete días completos con registros, sin contar hoy ni el cofre. También se muestran cambios de peso desde el inicio del plan y de cumplimiento entre los últimos dos cierres disponibles. Si no hay cambios comparables, queda solo la onda [frontend]. La onda es decorativa y queda inmóvil al reducir movimiento, fuera de vista o con otra capa abierta. Un toque en el orbe abre la voz y mantener pulsado abre el chat del módulo. Con teclado, Mayús + Intro abre el chat. Si hay una llamada minimizada, se recupera. El micrófono junto al orbe indica la escucha de «Hey Vita».
- Al arrastrar se suprime el toque. Al soltar se guarda el borde y la altura. En las pantallas con barra, Vita y su mensaje flotan sobre el contenido y conservan esa posición al desplazar o cambiar de pantalla. El final de la página puede subir por encima del orbe. Reducir movimiento conserva el rostro sin respiración ni desplazamiento animado.
- En agent-shell-large con cuenta de prueba se comprobó el centro de la barra en claro y oscuro y el arrastre lento entre bordes. La pulsación larga se resuelve al soltar. AXe agotó el tiempo al repetir el gesto largo. Con Playwright y servicios simulados se comprobó arrastre, chat, cuenta regresiva y Cancelar sin efectuar llamadas. Vite compiló y el escáner de traducciones no encontró claves faltantes. El primer intento de TypeScript y los dos primeros de Vitest agotaron su tiempo en la Mac compartida.
### Vita · Confirmación de registros en chat y llamada
- La propuesta presenta el resumen y los datos recibidos. Leerla o abrir la conversación no registra nada.
- Confirmar solicita el registro una sola vez. Editar devuelve el control a la conversación para corregir los datos. Cancelar descarta la propuesta. La transcripción parcial nunca ejecuta una acción.
- Mientras se procesa una decisión, los controles quedan bloqueados. Ante un fallo recuperable se reintenta la misma decisión. Si vence, se pide una propuesta nueva.
- Solo un resultado confirmado muestra el registro como guardado. Deshacer se ofrece únicamente si el servidor lo admite.
### U11 · De llamada a chat
Al volver al chat, el aviso completo queda visible y la preferencia de escucha se desplaza con el historial. La conversación muestra una bienvenida por hilo, las preguntas y las respuestas sin duplicar fragmentos de apertura. El filtro solo afecta a la presentación.
### F1-A2 · Acciones sugeridas
Desde chat o voz, tocar una acción abre la pantalla autorizada y deja libre la vista. Ejercicio vuelve a consultar al Motor y conserva la decisión de empezar. SOS va primero y solicita la confirmación sin cuenta regresiva. Si el shell no la admite, se indica el acceso manual. Solo la decisión explícita de activar envía el aviso.

### Ronda 2 · Marco y hojas del paciente (modo A)
- [frontend] La ruta conserva el desplazamiento bajo las barras. Al final de la lista, la última acción se puede llevar por encima del Navbar. El teclado libera el espacio inferior.
- [frontend] El gesto de arrastre guarda el borde y la altura relativa de Vita en el dispositivo. Un toque abre voz y una pulsación larga abre chat.
- [frontend] Accesos, Explorar, Notificaciones y el sobre de Bandeja conservan la ruta de origen. Cerrar con X, fondo o deslizamiento devuelve el foco al origen. La selección de otro destino se ejecuta tras el cierre.
- [backend] Avisos y mensajes conservan sus estados de carga, vacío y error. Cerrar la hoja no marca avisos como leídos.
## Perfil · ronda 2 · 12 de diciembre de 2026

Modo A. Contrato y flujos en [Perfil y contactos de emergencia](UX_MAP/PERFIL.md). Se mantienen las rutas, los permisos y la API del perfil.
### F1-A2 · Ver sesión guiada desde Vita
La app revalida la referencia en el contexto de Ejercicio de la cuenta. Si no está publicada, se puede reintentar o pedir la sesión actual. Al entrar, Ejercicio comprueba fecha, día y receta del Motor antes de mostrar la guía en pausa. Una sesión terminada, una indicación de descanso o una receta distinta impiden el inicio automático.

- [Registro de comidas e historial](UX_MAP/COMIDAS.md) · diario local, foto y límites del contrato remoto.
### PF · Explorar y SOS · 12/12/2026

Modo A. [frontend] Ver todo abre Explorar. La X permanece accesible durante el desplazamiento y la búsqueda. El catálogo completo se filtra antes de ordenar y buscar. El único acceso SOS está entre las pestañas centrales al cerrar la hoja. Se verificaron en claro y oscuro la apertura, la búsqueda de SOS, el cierre y el recuento de un acceso en la barra. El simulador con datos sintéticos abrió el panel de emergencia. Capturas locales en screenshots/2026-12-12 con prefijos pf-explorar, pf-buscar, pf-cerrar y pf-ios-sos.

### PF · Notificaciones abiertas · 12/12/2026

Modo A. [backend] Cada aviso incluye el momento de envío y su estado de lectura. [frontend] Al llegar la medianoche local o recuperar la vista, el mismo aviso pendiente sale de «Requieren tu acción» y pasa a «Esta semana» o «Anteriores» según la fecha. La hoja permanece abierta y no se modifica la lectura. Los tests mantienen la misma lista de 23:59 a 00:01 y comprueban el temporizador, la visibilidad, el foco y el regreso a la página. Capturas locales en screenshots/2026-12-12 con prefijos pf-2359 y pf-0001.

### PF · Verificación en Capacitor · 12/12/2026

[frontend] Se usó AXe con toques físicos en el iPhone 18 Pro Max simulado, en claro y oscuro. Una copia temporal del ejecutable de Debug cargó el paquete web de producción con datos sintéticos. Las capturas locales están en `screenshots/2026-12-12/tap/` con prefijo `pf-cap-`.

| Perfil | Referencia 6fc9d3a6 | Con carga diferida |
|---|---:|---:|
| Primera entrada hasta observar la cuadrícula | 122 ms | 53 ms |
| Reapertura | 29 ms | 35 ms |
| Imágenes cargadas al entrar | 8 | 6 |
| Elementos bajo la raíz de Perfil | 263 | 181 |

Se midió desde el evento de clic hasta la aparición de la cuadrícula en el DOM. Son muestras individuales. No equivalen a una traza de tareas largas. En la captura de reapertura, cada grupo muestra los milisegundos hasta la cuadrícula, los milisegundos hasta el segundo cuadro, las imágenes cargadas y los elementos del DOM. Al desplazar la vista aparecieron las dos últimas imágenes y se pudieron abrir ambos contactos.

- **U10.** Al buscar «SOS» y cerrar con la X, iOS mantenía la ampliación del campo de 15 px y recortaba el pie. Con el mínimo de 16 px se conservó la escala en ambos temas. No hubo acceso duplicado en la hoja. Se abrió el panel desde el botón central y se canceló con el reloj de la cuenta regresiva detenido en la copia de prueba.
- **U6.** Con reloj local simulado de 23:59 a 00:01, la referencia mantenía el aviso en «Requieren tu acción». Con la corrección pasó a «Esta semana» sin reabrir la hoja y con dos lecturas antes y después. En otra ejecución, al volver del segundo plano en el mismo proceso, el aviso se reagrupó y siguió sin leer. Las lecturas pasaron de dos a cuatro en ese segundo recorrido.

### SOS · Marcador y alerta a contactos · 13 de diciembre

Modo A. [frontend] El SOS manual inicia cinco segundos para abrir el marcador con el número de emergencias disponible. Cancelar cierra sin llamar ni alertar. Llamar ahora omite la espera. Con un contacto se puede abrir su número, con varios se elige y sin teléfono la acción está deshabilitada. El registro local no acredita contacto ni entrega. Si el marcador falla, la app conserva el número visible y permite volver a intentarlo.

[backend] Desde el panel de ayuda, activar SOS y confirmar es un flujo separado. Un aviso se presenta como enviado solo cuando el servicio confirma el canal. Si falla, se ofrece reintentar. Desde Vita se entra en revisión sin iniciar la cuenta ni enviar una alerta.

La cuenta presenta primero el número y los segundos restantes. El pie deja a la vista las dos llamadas y Cancelar incluso al duplicar el texto. Los detalles de contacto y ubicación pueden desplazarse. El lector anuncia la cuenta una sola vez por segundo.

### Vita al entrar en un módulo · 13 de diciembre

Modo A. [frontend] Al entrar en Perfil o Protocolo desde Inicio, la primera sugerencia se ve una sola vez. El anuncio de estado queda disponible para el lector desde el arranque, incluso sin la hoja de Nutrición. Tocar el mensaje abre el contexto y cerrar devuelve el foco al orbe. Sin propuesta no se reserva una fila de mensaje.

### Inicio y navegación con letra ampliada · 13 de diciembre

Modo A. [frontend] Racha y Puntos conservan sus nombres y sus valores al ampliar la letra. Cuando la barra no admite cinco columnas, Inicio y Nutrición quedan a la izquierda, Ejercicio y Perfil a la derecha. El SOS permanece en el centro y el orbe conserva su espacio por encima.

[frontend] «Para ahora» conserva el orden de sus cuatro accesos. Con letra ampliada se redistribuyen en dos columnas. «Ver todo» queda visible en el encabezado.
## Medicación a demanda · MED-A1 · modo C

[frontend] En Mi medicación → Hoy, las pautas a demanda quedan fuera del anillo y de la agenda de tomas obligatorias. La tarjeta muestra la pauta, los límites prescritos y los registros del día. Solo quien puede gestionar la cuenta puede confirmar una toma ya realizada, con motivo opcional. Cancelar descarta el motivo. Cambiar de día o cuenta desmonta la confirmación.

[backend] MED-2 entrega pautas y las últimas 100 tomas. Se muestra la última y se filtra el día en la zona de cada pauta. El contrato excluye proponer otra hora. La app no deriva una dosis, un horario ni una recomendación. La confirmación es idempotente. Ante rechazo por intervalo o límite diario se indica consultar al médico. Un fallo de red conserva la solicitud para reintentar. Si faltan datos esenciales, se ofrece actualizar. Las rutas de paciente son GET me/medications/prn, GET me/medications/prn/intakes y POST me/medications/prn/{id}/intakes.

## Posponer un recordatorio · MED-A2

[frontend] En Hoy, una toma pendiente dentro de la ventana permitida ofrece 15 o 30 minutos si la cuenta tiene permiso. Posponer conserva la hora prescrita y las opciones para registrar la toma. El recordatorio pasa a «más tarde» y vuelve a pendientes al vencer o al regresar a la app. Un rechazo deja la toma pendiente y permite actualizar.

[backend] La app envía la hora original y los minutos al endpoint de posponer. Al actualizar la agenda prevalece snoozedUntil. La versión anterior sin ese dato conserva el vencimiento en memoria por cuenta y toma durante la sesión de la pantalla.
### PF · Logros en Notificaciones · REV-10 · 13/12/2026

Modo C. [frontend] Un logro local se identifica por su prefijo y ya trae el texto traducido. [backend] Un logro remoto usa el mismo diseño y confirma la lectura por identificador. Ambos muestran el título, el mensaje, la hora y la medalla. La hoja permite leer sin publicar. Cerrar sin seleccionar no cambia la lectura. El centro de logros conserva su flujo de compartir.

```mermaid
flowchart LR
  A[Logro sin leer] -->|Marcar como leída| B[Logro leído sin acción]
  A -->|Cerrar| C[Sin cambios]
  B -->|Cerrar| D[Volver al origen]
```

### PF · Lectura ampliada · REV-16

[frontend] Perfil → Personaliza tu avatar → editor. Explorar → buscar o recorrer los accesos → abrir el módulo. Con texto ampliado, el título y la descripción del avatar se ajustan al espacio y los accesos pasan a menos columnas. Se mantienen el orden de foco, la ilustración, el nombre completo y la superficie táctil.

### PF · Leer en grupo · REV-11

[frontend] Cargando → lista o vacío con Actualizar. Error sin datos → Reintentar. [backend] Marcar todas → confirmar las aceptadas y conservar pendientes solo las rechazadas. El aviso de error explica qué queda sin leer. Reintentar → enviar solo las pendientes. Sin red se conserva la cola de sincronización.

### PF · Recuperación de Bandeja · REV-12

[frontend] Bandeja mantiene mensajes y cuestionarios en secciones independientes. Preparando → mensajes o vacío con retorno a Inicio. Fallo de mensajes → Reintentar mensajes → progreso en la hoja → contenido o nuevo intento. [backend] Se usa el reintento de generación existente para los artefactos fallidos. Reintentar cuestionarios solo consulta las asignaciones. Una sección disponible sigue siendo operable durante la recuperación de la otra.

### PF · Preferencias de Explorar · REV-13

[frontend] Avisar ↔ cancelar. Al guardar, la selección queda vinculada a la cuenta. Si falla la escritura, se mantiene en memoria, se anuncia que se perderá al reiniciar y la siguiente escritura vuelve a intentar guardar el estado completo. La selección de otras cuentas permanece separada.
### F2-A1 · Conversación de voz

Un toque conserva la pantalla de origen y abre la llamada compacta. El permiso y la conexión preceden a la escucha. Al recibir la frase del usuario se muestra «Pensando…». La voz usa la salida de audio del SDK y la transcripción muestra los fragmentos de texto o, si llegan primero, los caracteres alineados al audio. Hablar encima retira los fragmentos interrumpidos. Solo las frases y correcciones del proveedor alimentan el historial. Colgar o cambiar de cuenta invalida la sesión y descarta la transcripción provisional.

### F2-A3 · Actividades en vivo en la copia de simulador

| Origen | Pantalla bloqueada y Dynamic Island | Al terminar |
| --- | --- | --- |
| Sesión guiada activa | Movimiento, tiempo y siguiente paso. Pausar o continuar sincroniza el reloj con la app. | Se conserva la sesión en pausa para retomarla. |
| Mostrar hora en la próxima toma pendiente de hoy | Hora y siguiente aviso, sin nombre ni dosis. Pausar oculta la hora. | El aviso desaparece y la toma sigue pendiente. |

Si iOS desactiva las actividades, los controles originales siguen disponibles en la app. La distribución sin extensión omite la opción de mostrar la hora.

## Inicio · cabecera y accesos · 14 de diciembre

Modo A para el plan, los puntos y Vita. La ubicación es una función del dispositivo.

- [backend] Los puntos muestran el saldo confirmado; el lector anuncia el valor completo.
- [frontend] Debajo del saludo, un botón abre Peso e IMC. Muestra el objetivo verificado cuando existe, el peso inicial y el actual. El plan vigente de la cuenta aporta el objetivo, el peso inicial y la meta si existe [backend]. Sin pesajes posteriores se identifica «Peso inicial». Un registro nuevo reemplaza el peso mostrado y mantiene el punto de partida para medir el avance. Si falta la meta se usa el rango clínico. En versiones sin objetivo remoto se admite el plan local solo si coincide el titular y el plan [frontend]. Durante la carga inicial aparece un esqueleto. Si faltan registros, «Registra tu peso» lleva a la pantalla de peso. Si falla la lectura inicial, la entrada «Peso e IMC» lleva al estado con reintento.
- [frontend] La ubicación encabeza Inicio. «Activar ubicación» solicita permiso. Con permiso, se consulta una posición y se guarda en memoria el nombre de la localidad durante la sesión. Un rechazo oculta el lugar. Una búsqueda fallida permite reintentar.
- [frontend] Inicio → Accesos → Cuestionarios de bienestar ejecuta `openTests` al cerrar la hoja (dos toques). El acceso también se conserva en el estado sin plan vinculado.
- [frontend] Inicio → orbe de Vita abre voz con un toque y chat con pulsación larga. En el chat, adjuntar ofrece cámara, fotos y archivos. El archivo elegido queda en el borrador; la persona puede retirarlo o enviarlo.
- [frontend] «Para ahora» muestra cuatro accesos: Suplementos o Comida, Síntomas, Acelerar y Peso. «Ver todo» abre Explorar. El contacto de emergencia se edita en Perfil y el SOS vive en el centro de la barra inferior.
- [frontend] «Tu plan de hoy» muestra el día y la semana, los módulos, el paso de ahora y la acción para continuar el protocolo. «Te quedan N» abre la lista de pendientes. Agua/Kcal y el resumen anual viven bajo esta tarjeta.

```mermaid
flowchart LR
  Inicio --> Accesos --> Cuestionarios
  Inicio --> Orbe --> Chat --> Adjuntar --> Borrador --> Enviar
  Inicio --> Permiso --> Localidad
  Inicio -->|Objetivo o Registra tu peso| Peso[Peso e IMC]
  Inicio --> Plan[Tu plan de hoy] --> Protocolo
```

## Peso e IMC · `screen = "wellness-weight"` (Inicio ▸ Objetivo o Para ahora ▸ Peso)

Modo C: el historial clínico viene del backend; el registro del paciente vive en el cierre del día.

### 1. Dominio
- **Punto de peso** `[backend+frontend]`: `{ date, kg, source: "clinical" | "close-day" }`. Une `GET /api/v1/me/metrics-history?codes=weight` (contrato FROZEN), los cierres locales y los `logs` del Motor. Si dos fuentes traen la misma fecha, gana el cierre. La tendencia muestra los últimos 8.
- **Rango objetivo** `[backend]`: `metrics[weight].target {lo, hi}`. Puede no venir. Si `lo > hi` o los valores no son positivos, se ignora. Nunca se inventa una meta.
- **Talla** `[backend]`: `heightCm` → IMC y categoría OMS.
- **Sin pesajes (solo peso inicial)** `[frontend]`: la tarjeta principal ya trae el camino de inicio a meta. Debajo, «Tu ruta, paso a paso» (los cuatro puntos con su peso en kg, calculados del inicio y la meta), «Lo que tu plan espera» (1, 3 y 6 meses según la curva del plan del endpoint; nunca más allá de la meta, y rotulado como referencia) y «Qué verás aquí» (qué desbloquea cada pesaje: cambio total, ritmo con una semana de datos, fecha estimada). Sin endpoint sigue la ruta y lo que se desbloquea. Al primer pesaje pasa a las secciones de progreso.
- **Talla** `[frontend]`: se pide solo en el cuestionario inicial (Estatura, obligatoria). Aquí no se escribe ni se edita: la vista muestra «Talla X m» con candado. El motor devuelve primero la talla del plan y, si no hay, la del último registro clínico. Sin talla del motor ni clínica se usa la del cuestionario guardada en el dispositivo; si no hay ninguna, la tarjeta de IMC no aparece y no se muestra ningún aviso ni formulario.
- **Permiso** `[backend]`: `useCanRecordWeight`. El administrador abre `WeightRecordModal` (`recordWeight`). El paciente va al cierre del día con el foco en el peso (`setCloseDayFocus("weight")`). El paciente puede registrar solo si el día está abierto y el plan no está en pausa.
- **Errores**: un 404 `NO_ACTIVE_ENROLLMENT` cuenta como vacío honesto. Cualquier otra falla de `metrics-history` se marca `loadFailed` y la vista ofrece reintentar. También puede faltar la conexión.

### 3. Flujo
```mermaid
flowchart LR
  A[Inicio · Para ahora · Peso] --> B{Carga}
  B -->|cargando| S[Esqueleto héroe + tendencia]
  B -->|falla sin datos| E[Error + Reintentar] -->|reintentar| B
  B -->|sin registros| V[Vacío: primer registro]
  B -->|datos| D[Cifra + cambio + rango objetivo + tendencia + IMC]
  D & V & E --> C{¿Puede registrar?}
  C -->|paciente, día abierto| K[Cierre del día · hoja de medidas] --> D
  C -->|admin| M[WeightRecordModal · recordWeight] -->|guardado| G[«Peso guardado.» + háptica de éxito] --> D
  C -->|día cerrado| N[Nota: ya quedó o próximo cierre]
```

### 6. Contrato de pantalla (14/12/2026)
- **Propósito**: ver dónde está tu peso hoy y registrar el de hoy. **CTA único** al pie: «Registrar peso de hoy» (paciente) o «Registrar peso» (admin).
- **Orden**: (1) cifra protagonista con entero grande y decimal menor, fecha y origen, cambio neutro contra el registro anterior; (2) rango objetivo, solo si existe: distancia al rango, barra de avance (solo si hubo avance real en la ventana) o «Estás dentro de tu rango objetivo»; (3) tendencia con la línea punteada del límite del rango; (4) IMC con escala y aviso.
- **Estados**: carga (esqueleto con la forma final), vacío (invita, CTA al pie), error sin datos (alerta + Reintentar, el CTA sigue activo), error con datos (aviso + Reintentar), sin conexión, día cerrado (nota), guardado (admin: estado «Peso guardado.»).
- **Movimiento**: entradas ≤ 220 ms, la línea se revela en 400 ms y la barra se llena en 400 ms. Con Reduce Motion solo hay fundidos de 160 ms. Hápticas: ligera al tocar Registrar o Reintentar, éxito al guardar.

### 7. Progreso del motor (15/12/2026) · Modo C
La vista suma, **debajo del héroe**, el progreso que calcula el backend. Sin él (404/409/403, error, cargando sin datos previos) sigue la vista básica de arriba.

- **Endpoint** `[backend]` `GET /api/v1/people/me/plan/weight` → `MotorWeightProgress` (`Motor365Weight.cs`). Solo lectura, sin tablas nuevas: une los cierres del Motor (`logs`) con las mediciones clínicas del equipo (`app.clinical_measurements`, serie `weight` en kg). Un pesaje por fecha; el cierre gana al dato clínico; nada anterior al inicio ni futuro.
- **Campos**: `startWeightKg`, `targetWeightKg`, `currentKg`, `changeKg/changePct`, `weeklyRateKg` (mínimos cuadrados de 4 semanas; pide ≥ 2 pesajes que abarquen 7 días), `goalProgressPct`, `remainingKg`, `weighInsLast30Days`, `weighInWeeksInARow`, `projectedGoalDay/Date` (misma proyección que Acelerar), `bmi/startBmi` (OMS), `milestones` (25/50/75/100 %), `weeks` (promedio por semana del plan), `entries` (nuevo → antiguo), `plan` (curva esperada, una muestra por semana).
- **Orden**: héroe · aviso si pasaron ≥ 7 días sin pesarse · Tu progreso (4 cifras con icono) · Tu camino (30 días / 90 días / Todo, contra la curva del plan) · Peso meta · Fecha estimada · Hitos · Promedio por semana · IMC (con el de inicio) · Historial (6 y «Ver todos los pesajes»).
- **Ilustración antes que texto**: se usa el mismo arte 3D que ya tiene la app (`WeightArt.tsx`: báscula de los atajos, cronómetro de Acelerar, diana y calendario de Perfil, cofres de constancia). Cambio → báscula · Por semana → cronómetro · Meta → diana · Constancia e hitos → cofre (abierto si se alcanzó, apagado si no) · Fecha y semanas → calendario · IMC → reloj con corazón · equipo de salud → portapapeles. El origen de un pesaje se dice con la ilustración y texto solo para lectores de pantalla. Las flechas de cambio siguen siendo glifos Ionicons pequeños, como en el héroe.
- **Honestidad**: la fecha es «una estimación»; sin datos suficientes la tarjeta dice qué falta, no inventa cifras. La meta solo entra en la escala del gráfico si está cerca de los datos.
- **Verificación**: `node e2e/weight-progress-review.mjs` (escenarios full, sparse, unavailable, error).

## Síntomas y Suplementos · historial y avance (15/12/2026) · Modo C

Mismo criterio que Peso e IMC: el servidor calcula, la app solo dibuja. Dos lecturas nuevas, solo de lectura y sin tablas nuevas, que se piden **al abrir la vista** (nunca antes) y se refrescan al guardar un reporte o una toma.

- **Síntomas** (`wellness-symptoms`): el formulario sigue siendo lo principal. Arriba, un resumen (reportes en 30 días, si van a más o a menos que las 2 semanas anteriores, último reporte, enviados / en seguimiento / resueltos). Debajo, el historial: Lo que más reportas (90 días) · Semana a semana (8 semanas, el color es la intensidad máxima) · Cerca de tus tratamientos · Tus últimos reportes con la nota del equipo. Sin reportes: invita a registrar el primero y no muestra el historial. Si la lectura falla, el resumen se oculta y el historial ofrece Reintentar; el formulario nunca se bloquea.
- **Suplementos** (`wellness-supplements`): bajo la rutina de hoy, Tu constancia (racha, tomas hechas, a tiempo) · Tu calendario (28 días, con glifo además del color) · Por suplemento (avance, última toma, existencias y vencimiento). Un día sin registro se dice «Sin dato» y **nunca cuenta como omitido**; el porcentaje es tomadas / (tomadas + omitidas). Sin suplementos activos no aparece.
- **Endpoints** `[backend]` `GET /api/v1/me/medications/effects/summary?timeZone=` y `GET /api/v1/me/medications/supplements/summary?timeZone=` (`MedicationInsights.cs`, `MedicationMonitoringController`). Solo del propio paciente.
- **Honestidad**: «Esto es lo que tú has registrado. No es un diagnóstico»; la relación con un tratamiento es solo la medicina que la persona eligió al reportar. Con 100 reportes el servidor avisa `truncated`.
- **Ilustración**: mismo arte 3D de la app (`InsightArt.tsx`), sin Ionicons decorativos.
- **Verificación**: `node e2e/symptoms-supplements-insights-review.mjs` (escenarios full, empty, error; `SIZE=375x667` para pantalla chica).

### 5. Propuesta pendiente (estructural)
- La captura del número (cifra grande con regla o ± y háptica de selección) vive hoy en la hoja de medidas del cierre del día (`WellnessCloseDay`) y en `WeightRecordModal`, fuera de esta vista. Para llevar ese momento a la hoja hay que tocar `checkin/` y `components/avatar/`, sin cambiar `saveCheckin` ni `recordWeight`. Queda pendiente de aprobación.

## Acelerar el plan (Inicio ▸ Para ahora y Perfil)

Modo C (mixto): el motor vive en el backend (`coppAddresdBack`, en `dev`); la misma **vista completa** (`wellness-pace`)
se abre desde Inicio ▸ Para ahora ▸ «Acelerar» y desde Perfil ▸ Mi plan ▸ «Acelerar mi plan»; atrás vuelve al
origen. El ritmo se lee solo al entrar.

### 1. Dominio

- **Ritmo** `[backend]`: `s` suave, `m` moderado, `max` intenso. Sube un nivel el déficit diario sobre el TDEE
  (bajar 10/15/20 %, definir 5/10/12 %). Piso calórico 1.200 kcal (mujer) / 1.500 kcal (hombre).
- **Cambio de ritmo** `[backend]` (`app.engine_pace_change`): rige desde **mañana** y nunca reescribe días
  anteriores. Guarda kcal y día de meta antes y después, versión del plan y actor. El programa sigue en 365 días; la
  meta llega antes.
- **Reglas para acelerar** `[backend]`: solo bajar o definir y con peso meta; un nivel por vez; desde el día 15;
  14 días entre aceleraciones; máximo 2 por plan. Bloquean: hambre o mareo en 14 días, sin peso en 7 días,
  PAR-Q/NQS con alguna respuesta "sí", pausa de seguridad, semana de descanso, fase Mantener, o un ritmo que
  tocaría el piso calórico. **Bajar de ritmo** siempre se permite si hay un nivel inferior.
- Cambiar el objetivo o el ritmo en el formulario recalcula el plan, pero no devuelve aceleraciones.

#### Errores de negocio

| Código | HTTP | Copy |
|---|---|---|
| `version_conflict` | 409 | "Tu plan cambió mientras lo revisabas. Revisa los datos de nuevo." |
| `pace_blocked` + `blockers[]` | 422 | "Tu plan ya no permite este cambio. Revisa el motivo abajo." + motivo traducido |
| `acknowledgement_required` | 400 | La app nunca lo envía sin la casilla marcada |

### 3. Flujo

```mermaid
flowchart TD
  A[Inicio o Perfil: «Acelerar»] -->|GET /people/me/plan/pace| B{¿Bloqueos?}
  B -- objetivo o peso meta --> O[Motivo + «Revisar mi objetivo»]
  B -- 404/409 sin plan --> P[«Ver mi plan»]
  B -- ninguno --> C[Vista: antes/después, camino a la meta, qué pasa después, condiciones]
  C --> D[Casilla «Entiendo…»]
  D --> E[Mantener presionado 1,6 s]
  E -->|POST /people/me/plan/pace {to, ver, acknowledged}| F{Respuesta}
  F -- 200 --> G[«Plan acelerado»: nuevo plan + «Ver mi plan de comidas»]
  F -- 409/422 --> C2[Recarga la revisión y explica]
  B -- espera: día 15, 14 días, descanso --> H[Motivo + fecha]
  B -- sin peso --> I[Motivo + «Registrar mi peso»]
  B -- síntomas, PAR-Q, pausa, piso --> J[Motivo humano]
  C & H & I & J --> K[«Volver a ritmo …» si hay nivel inferior → confirmación simple]
```

Pasos para acelerar: tocar la entrada → leer y marcar la casilla → mantener presionado (3, a propósito; no es un
trabajo frecuente y el usuario pidió que no se cambie con un toque).

### 6. Contrato de pantalla — vista «Ritmo de tu plan»

- Propósito: decidir con datos si subir la exigencia del plan desde mañana.
- Orden: motivo o resumen del cambio → niveles (Suave · Moderado · Intenso) → kcal y resultado estimado, hoy
  frente a mañana → camino al peso meta → qué pasa después → condiciones cumplidas y pendientes → bajar de ritmo
  → confirmación.
- El camino al peso meta usa el último pesaje y la meta **del motor** (no el peso clínico heredado). Se oculta si
  falta alguno o si la meta no está por debajo del peso actual.
- Acción primaria: «Mantén presionado para acelerar», al final de la vista y deshabilitada hasta marcar la casilla.
  Sin pie fijo en ese estado: en pantallas pequeñas el pie se comía media vista y el cambio debe leerse antes.
- Acción primaria en los demás estados (pie fijo): «Registrar mi peso», «Revisar mi objetivo», «Ver mi plan»,
  «Ver mi plan de comidas» o «Reintentar». En espera no hay acción: se dice cuántos días faltan y la fecha.
- Estados: cargando (skeleton), error de carga (Reintentar), sin plan (cómo funciona), listo, bloqueado,
  enviando (spinner), éxito, error al enviar (alerta en la vista).
- La entrada siempre está visible y nunca marca urgencia (sin punto ni estado).

### 7. Contrato de API

- `GET /api/v1/people/{me|id}/plan/pace` → `MotorPaceReview` (`src/features/wellness/home/motor-pace-api.ts`).
- `POST /api/v1/people/me/plan/pace` `{ to: "s"|"m"|"max", ver: number, acknowledged: true }` →
  `MotorPaceReview` ya actualizado. Rate limit por usuario; auditado como `person.pace.faster|slower`.
