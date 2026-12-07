# KAN-171 · Piloto cerrado de Agentic Wellness IA

**Protocolo de ejecución.** No hay resultados de piloto en este documento. Reclutar 30–50 personas para 2–4 semanas, con cobertura de iOS/Android y ES/EN. Antes de invitar, Product y QA acuerdan la distribución, el criterio de inclusión y la ventana de observación. Soporte necesita un responsable y un canal privado de feedback. [AWA-164](https://fyatech.atlassian.net/browse/AWA-164)

## Antes de la primera invitación

- Fijar ventana del piloto, builds por plataforma, entorno, versiones de documentos, zona horaria de referencia y responsables de go/no-go, soporte e incidentes. Validar que el build pueda distribuirse en un grupo cerrado en las dos plataformas.
- Con una cuenta sintética por combinación de plataforma e idioma, ensayar alta, objetivo/plan, protocolo/cofre, ayuda, desactivación de analítica y solicitud de privacidad. Si se prueba SOS, usar destinos de QA. No provocar llamadas de emergencia ni mensajes a contactos reales.
- Validar [AWA-170](https://fyatech.atlassian.net/browse/AWA-170) y los eventos de v5.1 §7.2. Reproducir envío normal, cola offline y reintento. Exigir una sola llegada por evento lógico y ninguna emisión después de rechazar o retirar la medición correspondiente. En reportes conservar solo identificador seudónimo del piloto, fecha/día del producto, plataforma, idioma, build y metadatos de evento permitidos. No recoger lecturas, contactos, ubicación, texto libre, audio, correo ni teléfono en analítica. Mantener invitaciones y feedback identificable separados de los eventos con acceso limitado.
- Product acuerda antes del día 0 los umbrales aún sin número en Jira (activación y NPS/CSAT), el canal de fallos y qué se considera incidente crítico. Si faltan estas decisiones, el consentimiento o la instrumentación, no hay base para interpretar el piloto como criterio de lanzamiento.

## Analítica móvil del piloto · AWA-170

- `VITE_PILOT_ANALYTICS=true` habilita el control solo en el build seleccionado para el piloto. El valor por defecto no recoge nada. La aceptación opcional v2.1 es independiente de los términos y de los permisos de salud, por cuenta y dispositivo. Una aceptación anterior (v1.0 solo `plan_generado`; v2.0 sin registro) ya no cuenta: hay que volver a aceptar. Está disponible en el cuestionario pagado y en **Privacidad y datos**. Retirarla o borrar los datos locales cancela el envío pendiente y descarta la cola; no borra lo ya recibido por el servidor.
- Cada evento lleva UUID aleatorio, nombre, timestamp UTC y, solo donde el contrato lo admite, una dimensión cerrada. El cliente reconstruye el DTO con la misma lista permitida del backend antes de guardarlo y antes de enviarlo. Una clave local por hecho lógico (ID del servidor, fecha local o ID determinista) evita contarlo dos veces por reintentos, repeticiones de pantalla o dos pestañas. Esas claves no salen del dispositivo.

| Evento | Productor | Una vez por |
| --- | --- | --- |
| `registro_iniciado` | La cuenta con sesión abre por primera vez el cuestionario pagado (sin generación previa) en ese dispositivo. Sin aceptación, solo la hora queda en el dispositivo y se envía con esa hora si la persona acepta en el mismo registro. Si envía el cuestionario sin aceptar, o pasan 30 días, se descarta sin enviarse. | cuenta y dispositivo |
| `registro_completado` | El servidor acepta el cuestionario pagado, con la medición aceptada. | cuenta y dispositivo |
| `objetivo_elegido` | El servidor acepta el envío del objetivo del recorrido pagado. | `submissionId` |
| `plan_generado` | Trabajo pagado listo y el Motor confirma un plan real y fresco de un envío iniciado con permiso. No cuentan demo, caché ni planes históricos. | `submissionId` |
| `paso_completado(paso)` | El servidor acredita un paso nuevo del protocolo (`receipt.created`). Dieta → `nutrition`, ejercicio → `exercise`, vitales → `vitals`, emocional → `mindfulness`. | paso y fecha local |
| `cofre_abierto` | El servidor acredita el cofre del día. | fecha local |
| `protocolo_completado` | Cierre del día: formulario de cierre guardado, cierre confirmado por recompensas o transición observada a día cerrado. | fecha local |
| `nivel_subido`, `racha_perdida` | Transición entre dos instantáneas de recompensas del servidor observadas con permiso. La primera instantánea solo fija la base. | nivel / fecha local |
| `bateria_pregunta_mostrada`, `bateria_completada` | Pregunta visible de una evaluación (no la intro ni la revisión) y envío aceptado por el servidor. | asignación y pregunta / asignación |
| `medicion_registrada(tipo, origen)` | Medición guardada desde Vitales (`manual`), sincronizada desde reloj BLE, Apple Health o Health Connect, o peso/cintura del cierre del día. No incluye valor, unidad, dispositivo ni nota. | ID de captura (manual) / métrica, canal y día local (dispositivo) |
| `sync_apple_ok`, `sync_apple_error` | Resultado de una sincronización de Apple Health que llega a leer o guardar. No cuentan la falta de disponibilidad o de permiso ni «sin datos» (en iOS no se distingue de un permiso de lectura denegado). No incluye el código de error. | resultado y día local |
| `ia_consulta(modulo)` | Respuesta de Vita o del chat. Dieta → `nutrition`, ejercicio → `exercise`, vitales → `vitals`, evaluaciones → `batteries`; el resto, `wellness`. Nunca el texto. | cada respuesta |
| `sos_activado` | El backend crea la alerta SOS. Reabrir una alerta ya activa no cuenta. | ID de alerta |

- Registro: la activación se mide como «activación de usuarios con sesión» (comentario en AWA-170). Siguiendo el contrato del backend, el inicio en espera se vincula a la primera sesión autenticada del mismo flujo y el que se abandona queda fuera de la medición. Se implementó la propuesta publicada en AWA-170 sin respuesta de Product todavía: Product y Legal/Privacidad deben confirmar el disparador y el aviso v2.1 antes del piloto.
- La cola persiste con la cuenta autenticada (máximo 100 eventos, lotes de 50), vuelve a intentar al reconectar o regresar a la app y respeta `Retry-After`. Solo HTTP 204 retira los eventos aceptados. Ante `400` o `413` el lote se divide hasta aislar el evento rechazado, que se descarta (p. ej. un reloj del dispositivo más de cinco minutos adelantado); el resto se sigue entregando. Otras respuestas inesperadas (`403`, `404`, `415`…) conservan la cola y se reintentan a los 30 minutos. Con la cola llena, los eventos de alto volumen (preguntas de batería, mediciones, consultas IA y sincronización) ceden su lugar a los que no se repiten, como SOS, plan o cofre.
- QA local con datos sintéticos y API simulada: `npm run test:e2e:journey -- --pilot-analytics` (Chromium; `--webkit` para WebKit; 320 y 390 px). Comprueba consentimiento, `objetivo_elegido`, plan canónico, respuesta perdida, desconexión, recarga y reenvío con la misma identidad. `npm exec -- vitest run src/features/wellness/analytics src/features/wellness/protocol` cubre catálogo, deduplicación, transiciones de recompensas, transporte, reintentos, sesión y revocación.
- Build firmado iOS del piloto: **Actions ▸ iOS · TestFlight ▸ Run workflow** con `pilot_analytics` activado (y `agentic_welcome` para la ficha de Agentic Wellness). Los push a `dev` y las ejecuciones sin esa opción compilan con la medición apagada. Primero conviene un dry run (`skip_upload`); subir a TestFlight distribuye el build a los testers. Android no tiene firma de release ni CI en este repositorio: el APK/AAB firmado del piloto requiere el keystore del equipo responsable.
- Falta validar en builds firmados (iOS/Android) y conciliar esta transferencia opcional y seudonimizada con la política, App Privacy y Data safety del build exacto, y validar retención y textos ES/EN con el equipo responsable. No se agregan SDK ni permisos nativos.

## Medición y criterios de salida

Usar cada evento lógico una vez, calcular días según la fecha local de la persona y excluir cohortes que aún no tuvieron tiempo de llegar al día que se mide. Informar recuentos y denominadores, no solo porcentajes. Incluir participantes con consentimiento en las métricas que lo requieran y reportar la cobertura por separado para no confundir ausencia de eventos con ausencia de uso.

| Medida | Cálculo o evidencia | Criterio |
| --- | --- | --- |
| Activación | Personas con `registro_completado` ÷ personas con `registro_iniciado`, en la ventana acordada. | ≥ umbral acordado antes del piloto. |
| Objetivo y plan | Entre altas completadas, personas con `objetivo_elegido` y personas con `plan_generado`, por separado. | Revisar caídas de conversión por build e idioma. |
| Adherencia y retorno D7/D14 | Días con `protocolo_completado` ÷ persona-días observables tras generar un plan. Para cada D7/D14, personas activas ese día ÷ cohortes elegibles (día de activación = D0). Acordar y documentar qué evento define actividad antes del piloto. | Reportar D7/D14 aunque el promedio acumulado sea bueno. |
| Cofre | Personas-día con `cofre_abierto` ÷ personas-día elegibles según pasos 1–4 de `paso_completado`. | Investigar más de un cofre por persona-día o divergencias entre los pasos y los registros. |
| SOS y Vita | `sos_activado` e `ia_consulta(modulo)` agregados. Incidentes de flujo se obtienen del canal de soporte, no de contenido personal en la analítica. | No inferir entrega de SOS ni seguridad de una respuesta a partir del recuento de uso. |
| Estabilidad e incidentes | Sesiones sin crash ÷ sesiones observadas en telemetría con cobertura documentada. Clasificar incidentes por gravedad, build, impacto y acción. | ≥99,5 % sin crash y 0 incidentes críticos. Denominador vacío = sin evidencia, no 100 %. |
| Satisfacción | CSAT o NPS según decisión previa. Registrar pregunta, escala, respuestas, tasa de respuesta y comentarios anonimizados. | ≥ objetivo acordado, o mitigación y reevaluación documentadas. |

## Soporte, rollback y decisión

1. Informar a participantes cómo enviar comentarios sin adjuntar datos sensibles y cómo retirarse. Revisar diariamente activación, errores, tickets y cobertura de datos; guardar recuentos, no copias del contenido del usuario.
2. Ante un incidente crítico, detener invitaciones, aislar el flujo o build por el mecanismo ensayado y notificar a los participantes por el canal acordado. Registrar impacto, hora, versión, mitigación, recuperación y responsable. QA debe repetir las comprobaciones afectadas antes de reanudar. Ensayar deshabilitar versiones/flags antes de empezar. No asumir que retirar un build desinstala una app ya distribuida.
3. Al cierre, guardar días y tamaño de la cohorte, builds, resultados por plataforma/idioma cuando el volumen lo permita, denominadores, desviaciones e incidentes. Hacer go solo con evidencia completa y criterios satisfechos, o una decisión explícita de Product sobre cualquier mitigación no crítica. Un incidente crítico o evidencia insuficiente es no-go hasta resolver y repetir los checks correspondientes. Registrar la decisión fechada, Product/QA, acciones y enlace al informe.
