# UX_MAP.md

> Generado y mantenido con la skill `flow-to-ux`. El humano revisa este archivo (flujos y datos), no los píxeles.
> Última actualización: 2026-12-11 · Fuente: rama `agent/ios-ui` (después de 83718121)
> **Modo:** A (backend existe) para Protocolo. Etiquetas de origen: `[backend]` `[frontend]` `[inferido]` `[propuesto]`

Módulos mapeados: **Protocolo** (este archivo, §1–§6). Nutrición y Ejercicio se añaden al empezar cada uno.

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
