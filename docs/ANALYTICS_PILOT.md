# Analítica del piloto v5.1 — productores en la app (KAN-177)

Contrato del backend: `POST /api/v1/analytics/pilot/events/batch` (JWT `aud=app`), documentado en
`coppAddresdBack/docs/modules/pilot-analytics/README.md`. El servidor rechaza el lote **completo**
ante cualquier campo extra, por eso el cliente construye cada evento por lista permitida.

## Módulos

| Fichero                                       | Responsabilidad                                                                                                     |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `src/services/analytics/contract.ts`          | Vocabulario cerrado, validación y construcción del evento de cable (`eventId`, `name`, `occurredAt`, `properties`). |
| `src/services/analytics/analytics-service.ts` | `track()`, cola offline por cuenta en `localStorage`, lotes, reintentos, flag.                                      |
| `src/services/analytics/producers.ts`         | Mapeo dominio → contrato y `onceKey` de cada hecho de producto.                                                     |

## Reglas de la cola

- **Por cuenta**: cada evento se liga al usuario del JWT al capturarlo y solo se envía con esa sesión
  (`expectedUserId`). Nunca se transfieren eventos entre cuentas.
- **Antes de autenticarse** solo se admite `registro_iniciado` (cubo anónimo, TTL 24 h), ligado a un
  identificador aleatorio del intento de activación (`attemptId`, solo local). Cada búsqueda de documento
  abre un intento nuevo; tras el OTP, `claimAnonymousEvents(attemptId)` liga SOLO ese intento a la cuenta
  y descarta los demás (activaciones abandonadas, quizá de otra persona en el mismo dispositivo).
  Cualquier otro login también los descarta. Sin sesión (modo demo) los demás eventos no se capturan.
- **Dueño de operaciones asíncronas**: el punto de captura fija la cuenta con `analyticsOwner()` ANTES del
  `await` y la pasa como `owner`; si al terminar la sesión es de otra cuenta (o no había sesión), el
  evento se descarta en lugar de atribuirse a la nueva.
- **Lotes** de ≤50 eventos y ≤31 KiB (margen sobre los 32 KiB del servidor); un lote por ciclo con
  ≥6,5 s entre envíos (límite de 10 lotes/min). Agrupa ráfagas con 4 s de espera.
- **Dedupe**: el UUID v4 y el `occurredAt` se fijan al capturar y se conservan en cada reintento (el
  servidor deduplica); un UUID nunca se repite en la cola ni en un lote. `onceKey` evita capturar dos
  veces el mismo hecho (p. ej. `protocolo:<fecha>`), por cuenta, durante 35 días.
- **Reintentos**: red, timeout, 401, 408, 429 y 5xx conservan el lote con backoff exponencial
  (`min(2 s·2ⁿ, 5 min)` + jitter); 429 espera ≥60 s (`apiFetch` no expone `Retry-After`).
  400/413 parten el lote a la mitad conservando UUID y timestamp; un evento aislado que sigue
  fallando se descarta. 403/415 y otros 4xx descartan el lote.
- **Crecimiento acotado**: 500 eventos por cuenta y presupuesto global de 1500 eventos y 256 KiB entre
  todas las cuentas; siempre se desaloja lo más viejo (`queuedAt`). TTL de 7 días.
- **Persistencia**: la copia en memoria es la fuente efectiva (el disco se lee al arrancar). Si `setItem`
  falla, la cola sigue en memoria y se reintenta persistir en cada lectura hasta que el almacén acepte.
- **Fechas**: solo se envía `occurredAt` en la forma canónica de `toISOString()`; una fecha imposible
  persistida (p. ej. 2026-02-30, que `Date.parse` normaliza y el parser C# rechaza) se purga.
- **Nunca lanza**: un fallo de la analítica no interrumpe ningún flujo del paciente.
- **Despacho**: al iniciar la app (`startAnalytics()` en `main.tsx`), tras capturar, al recuperar red,
  en `focus`, en `visibilitychange`, al iniciar o restaurar sesión (`notifyAnalyticsSession()`) y, si hay
  cola de alguna cuenta sin sesión todavía, cada 30 s.
- **Flag**: `VITE_ANALYTICS_ENABLED=false` apaga captura y envío. Por defecto activo en todos los modos.

## Puntos instrumentados

| Evento                               | Dónde                                                                     | Cuándo                                                                                                                                                                      |
| ------------------------------------ | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `registro_iniciado`                  | `LoginPage.confirmId`                                                     | Identificación encontrada en modo activación (`first`); un intento por búsqueda, solo se envía el que completa el OTP.                                                      |
| `registro_completado`                | `OnboardingPage`                                                          | Cuenta lista: contraseña creada o términos aceptados con cuenta existente; una vez por cuenta.                                                                              |
| `objetivo_elegido`                   | `ObjectiveWizard.goForward`                                               | Se confirma el paso "Tu objetivo" (onboarding, cambio de objetivo y recorrido de pago).                                                                                     |
| `plan_generado`                      | `OnboardingPage`, `WellnessGoalPage`, `WellnessJourneyPage`               | Plan guardado; en el recorrido de pago, cuando una generación vista en `pending`/`running` (registro persistente por cuenta, sobrevive al cierre de la app) pasa a `ready`. |
| `paso_completado`                    | `protocol-rewards-api`                                                    | Recibo nuevo del servidor (`receipt.created`) para `exercise`→`exercise`, `diet`→`nutrition`, `vitals`→`vitals`, `emotional`→`mindfulness`.                                 |
| `cofre_abierto`                      | `protocol-rewards-api`                                                    | Recibo nuevo del paso `chest`; una vez por día.                                                                                                                             |
| `protocolo_completado`               | `protocol-rewards-api` (`close`), `checkin-store`                         | Cierre del día aceptado por el servidor o por el motor; una vez por fecha.                                                                                                  |
| `nivel_subido`                       | `observeProtocolProgress`                                                 | El nivel del saldo de recompensas supera al último observado.                                                                                                               |
| `racha_perdida`                      | `observeProtocolProgress`                                                 | La racha pasa de >0 a 0 (el backend solo la reinicia si falta el cierre de ayer).                                                                                           |
| `bateria_pregunta_mostrada`          | `TestWizard` → `TestsPage`                                                | Primer paso de pregunta visible (la introducción no cuenta); una vez por evaluación y día.                                                                                  |
| `bateria_completada`                 | `TestsPage.confirmTests`                                                  | `submitMyTest` correcto; una vez por asignación.                                                                                                                            |
| `medicion_registrada`                | `WellnessVitals`, `WeightRecordModal`, `HealthContext`, `WearableContext` | Medición guardada. Salud y BLE: una por día y tipo (`steps`/`sleep`). Sin valores.                                                                                          |
| `sync_apple_ok` / `sync_apple_error` | `HealthContext.sync`                                                      | Fin de sincronización con Apple Health; como máximo uno por hora y resultado. No cuentan como error: sin Salud, sin datos o fallo al abrir ajustes.                         |
| `ia_consulta`                        | `chat-service.sendChatMessage`, `AppContext` (chat)                       | Respuesta de Vita recibida. Módulo: `diet`→`nutrition`, `exercise`→`exercise`, `vitals`→`vitals`, resto→`wellness`.                                                         |
| `sos_activado`                       | `PanicOverlay`                                                            | Fin de la cuenta atrás con llamada o activación confirmada en backend; uno por apertura.                                                                                    |

## Dimensiones sin productor hoy

- `paso`: `hydration`, `sleep`, `fasting`, `supplements` — el protocolo diario de la app solo tiene
  ejercicio, dieta, signos vitales, bienestar emocional y cofre.
- `tipo`: `waist`, `body_fat` — no hay registro de estas mediciones fuera del borrador del objetivo.
- `origen`: `vita` — Vita no registra mediciones.
- `modulo`: `sleep`, `batteries` — Vita no se abre desde esos módulos.
- Protocolo local (modo demo sin sesión): sin sesión no hay cuenta a la que atribuir el evento.
- Recorrido de pago: si la app se cierra entre el envío del cuestionario y la primera respuesta del
  servidor, la generación nunca se vio en `pending` y su `plan_generado` no se cuenta (preferible a
  contar como nuevo un plan antiguo que solo se ve ya listo).
- Los turnos del chat con adjuntos se cuentan en `chat-service`; `AppContext` solo cuenta los turnos
  sin adjuntos para no duplicar.

## Privacidad

El payload solo lleva el nombre del evento y, en tres eventos, dimensiones de vocabulario cerrado.
Nunca viajan nombre, correo, teléfono, documento, valores medidos ni texto del usuario. Los tests
validan cada lote contra un port independiente del parser del servidor.
