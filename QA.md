# Revisión de producto y UX · 12 de diciembre de 2026

Protocolo y Nutrición corresponden a `agent/ios-ui` en `005849a1`. Ejercicio corresponde a `agent/ios-exercise` en `11d67062`. Las rutas de capturas parten de `screenshots/` en el worktree de cada módulo. Los hallazgos de registro proceden de la lectura de código. Las capturas muestran los estados visibles de esos flujos.

## Protocolo

**Veredicto.** En el día parcial se entiende de inmediato qué falta para abrir el cofre y se puede registrar el ánimo en un toque. La tarjeta de progreso y la tarjeta de acción compiten por explicar el mismo paso.

- [MEDIA] Día parcial (`2026-12-12/vitals/protocol-parcial-despues-small-light.png`) — El resumen dice «Ahora: Emocional» y la tarjeta contigua repite «Ahora · Paso 4 de 5» y «Emocional». En `WellnessProtocol`, conservar «Te falta 1 paso para abrir tu cofre» junto al anillo y reservar el nombre y la pregunta para la tarjeta accionable. Al 200 %, comprobar que «¿Cómo te sientes hoy?» queda antes en el recorrido.
- [MEDIA] Plan bloqueado (`PlanNotice` en `WellnessProtocol.tsx`, estado bloqueado de la serie s7) — «Puedes seguir con los pasos de hoy» da a entender que todos siguen disponibles, aunque la confirmación manual de Dieta y Ejercicio depende del estado del Motor. Usar «Tu equipo está revisando el plan. Puedes registrar los pasos disponibles en Tu día» y verificar la frase con el fixture bloqueado.

## Nutrición

**Veredicto.** «Lo comí» vincula bien la comida siguiente con la acción. El desayuno pierde credibilidad cuando la ilustración contradice sus ingredientes, y el dato más útil para decidir cuánto queda exige hacer una resta.

- [MEDIA] Hoy, primera comida (`2026-12-12/n8/nutrition-vacio-despues-large-dark.png`) — El desayuno enumera arepa de maíz, huevo y aguacate junto a un bol de frutos rojos. `meal-art.ts` asigna una imagen fija a cada franja. Cuando haya ingredientes reconocidos, usar el asset del ingrediente principal. Para los demás platos, usar un icono de desayuno que no represente una receta concreta. Verificar dos desayunos distintos.
- [MEDIA] Hoy, resumen (`2026-12-11/n7/nutrition-parcial-despues-small-light.png`) — El anillo expresa consumo sobre meta y el pie vuelve a mostrar energía. Hacer que la frase principal diga «Te quedan {kcal} kcal», con la meta y la fibra como información secundaria. Para una meta alcanzada usar «Alcanzaste tu meta de hoy». Ya cubierto en parte por N9.

## Ejercicio

**Veredicto.** La demo, el reloj y «Pausar» hacen legible la sesión en curso. La pantalla de cierre necesita distinguir lo realizado de lo prescrito y atribuir cada registro a su cuenta.

- [ALTA] Sesión hecha y reintento (`2026-12-12/exercise/exercise-hecha-despues-small-light.png`) — En `WellnessExercise.tsx`, `PENDING_KEY` guarda fecha y hora sin cuenta. Tanto `doneToday` como el reintento aceptan la coincidencia de fecha y el envío usa la cuenta activa. Si persiste la marca de otra persona, la pantalla puede mostrar y enviar un paso ajeno. Guardar y leer por cuenta y fecha, ignorar marcas antiguas sin propietario y comprobar con dos cuentas de prueba en el mismo teléfono.
- [ALTA] Sesión guiada y celebración (`2026-12-12/exercise/exercise-celebracion-despues-small-light.png`) — «Saltar» y «Siguiente ejercicio» llaman al mismo manejador. Tras avanzar inmediatamente, el cierre muestra los minutos y el número de ejercicios del plan, y envía el paso como completado. Registrar ejercicios realizados y tiempo activo. Con todos omitidos, mostrar «Sesión finalizada sin ejercicios registrados» y dejar el paso pendiente. Verificar también pausa y reanudación.
- [MEDIA] Sesión en teléfono pequeño (`2026-12-12/exercise/exercise-sesion-despues-small-dark.png`) — El dock ocupa la franja donde empieza «Saltar». Para usarlo hay que desplazar la pantalla durante el ejercicio. Reservar la zona inferior de la sesión para «Pausar» y «Saltar», mantener SOS accesible y comprobar ambos controles completos a 375 pt con áreas táctiles de 44 pt.

### Alcance de la verificación

Se contrastaron los estados disponibles de progreso, cierre, bloqueo, carga, error, conexión, prescripción vencida y sesión guiada con el código de sus ramas. La serie s8 de Protocolo incluye texto al 200 %. En Nutrición, el fallo de cámara y el análisis quedan sin confirmación visual en esta pasada. Las capturas etiquetadas como oscuras de Nutrición y Ejercicio muestran superficies claras. El tema global figura en P4. Quedan sin validar en dispositivo VoiceOver, contraste AA medido, Reduce Motion, tamaños táctiles efectivos y texto al 200 % de Nutrición y Ejercicio.

El recorrido de commits de Ejercicio va desde el mapa y los fixtures de E0 hasta el merge de las nuevas demos. Los hallazgos de cierre afectan al paso compartido con Protocolo. Las demos y la explicación de Vita se pueden revisar visualmente en los estados de sesión y recuperación, pero las imágenes fijas no verifican el movimiento.
