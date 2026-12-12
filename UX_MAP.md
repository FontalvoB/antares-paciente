# UX_MAP.md

> Generado y mantenido con la skill `flow-to-ux`. El humano revisa este archivo (flujos y datos), no los píxeles.
> Última actualización: 2026-12-11 · Fuente: rama `agent/ios-ui` (después de 83718121)
> **Modo:** A (backend existe) para Protocolo. Etiquetas de origen: `[backend]` `[frontend]` `[inferido]` `[propuesto]`

Módulos mapeados: **Protocolo** y **Nutrición** (Modo A). Ejercicio lo mapea el builder `ios-exercise` en su rama.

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
    A[Inicio: anillo de 5 pasos] -->|toca un paso o 'Continuar mi plan'| B[Protocolo: ¿qué hago ahora?]
    B --> C{¿Qué estado?}
    C -->|En curso| D[Tarjeta 'Ahora': paso siguiente]
    D -->|Marcar como hecho| E[POST …/steps] --> F[Háptica + anillo avanza + siguiente paso]
    D -->|Ir al módulo| G[Ejercicio / Nutrición / Vitales] -->|volver| B
    C -->|Cofre listo| H[Tarjeta 'Tu cofre está listo'] -->|Abrir mi cofre| I[POST step=chest] --> J[Recompensa en la tarjeta]
    C -->|Día completo| K[Tarjeta de cierre] -->|Cerrar el día| L[POST …/close o check-in]
    C -->|Error| M[Aviso + Reintentar]
    E -.falla.-> N[Toast: no pudimos guardar] --> D
```
Pasos desde Inicio para marcar el paso siguiente: **2** (abrir protocolo → Marcar como hecho).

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
| **Acción primaria** | Una, según el estado: «Marcar como hecho» del paso de ahora · «Abrir mi cofre» · «Cerrar el día». |
| **Acciones secundarias** | Ir al módulo del paso (Ejercicio/Nutrición/Vitales) · «Hice la versión reducida» (solo Ejercicio) · elegir estado de ánimo (es la acción del paso Emocional) · ver por qué importa (bajo demanda) · desplegar otro paso de la lista. |
| **Datos (por prioridad)** | 1. Siempre: anillo de 5 segmentos con «3 de 5», una frase de estado («Te falta 1 paso: Emocional»), tarjeta «Ahora» con ilustración del paso. · 2. Visible secundario: día del plan, racha, puntos, semana (7 días), lista «Tu día» en orden del plan. · 3. Bajo demanda: por qué importa + consejo, descripción de pasos no actuales. · Oculto: ids, fechas ISO, montos internos. |
| **Endpoints** | Lectura: `GET /api/v1/people/me/protocol-rewards`, `GET /api/v1/people/me/plan` `[backend]` · Escritura: `POST …/protocol-rewards/steps`, `POST …/protocol-rewards/close` `[backend]`. |
| **Capa de datos** | `useWellnessOverview` + `useProtocolRewards` + `useMotorDay` (reales). Escenarios Playwright en `e2e/fixtures/protocol-states.mjs`. |
| **Estados de datos** | Cargando: skeleton del anillo y de la tarjeta «Ahora». · Error: aviso con ícono, qué pasó, qué hacer y «Reintentar»; la lista queda visible pero sin acciones. · Parcial: anillo parcial + paso de ahora. · Ideal/completo: ver estados de dominio. |
| **Estados de dominio** | SinEmpezar: «Empieza tu día con Ejercicio». · EnCurso: «Te faltan N pasos» + siguiente. · CofreListo: tarjeta del cofre con ilustración y «Abrir mi cofre». · DíaCompleto: tarjeta de cierre «Día completo» + «Cerrar el día». · Cerrado: «Día cerrado. Vuelve mañana» + «Ver cierre del día» (si aplica). |
| **Permisos** | Deshabilitar con razón: pasos con el día cerrado («El día ya está cerrado»); cofre bloqueado («Se abre con los 4 pasos» + lista de faltantes). |
| **Errores de negocio** | ver §1. |
| **Sale hacia** | Módulo del paso; check-in del día; vuelve a Inicio con la barra común. |
| **Pasos desde el inicio** | 2 para marcar el paso actual. |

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
