# Vistas secundarias · revisión del 12 de diciembre

Referencias 02 a 06 de la revisión en iPhone. El modo claro u oscuro y el tamaño de letra pertenecen al sistema. Abrir una vista conserva el contexto de la anterior y cerrarla devuelve el foco al punto de entrada.

| Vista | Qué necesita la persona | Estados y acciones |
| --- | --- | --- |
| Notificaciones | Distinguir lo que puede atender ahora de lo que ya pasó | Priorizar avisos de hoy sin leer y con acción. Conservar el historial por fecha, con el estado de lectura original. Leer uno, abrir destino, marcar todos, cerrar. Conservar la caché en un fallo y ofrecer reintento sin datos. |
| Bandeja | Ver mensajes del programa y retomar los cuestionarios | Título, mensajes reales con fecha y progreso calculado. Carga, error, vacío con salida y cuestionarios pendientes o completos. |
| SOS en marcha | Entender el tiempo restante y a quién se llamará | La cuenta y Cancelar tienen prioridad. Mostrar solo contactos configurados y el estado disponible de la ubicación. Preservar botones, tiempos, permisos y rutas de emergencia. Simular las llamadas y comprobar Cancelar sin enviar alertas reales. |
| Tu Plan de Bienestar | Identificar avance y siguiente paso | Usar los estados que entrega el plan. Mantener los accesos, la navegación y los casos sin datos. El contenido final debe poder desplazarse por encima de la barra. |
| Explorar | Abrir herramientas disponibles y pedir avisos de las futuras | Un solo lugar por novedad. Buscar, abrir destino, activar o desactivar aviso, cerrar o volver. La navegación común pertenece a ios-shell. |

## Comprobaciones del 12 de diciembre

- Las capturas locales de cada modo están en `screenshots/2026-12-12/dark/` para el simulador y `screenshots/2026-12-12/ux/` para los escenarios con datos simulados. No se versionan capturas de la cuenta.
- Notificaciones conserva los avisos anteriores sin alterar la lectura. Como el modelo no indica una caducidad, la prioridad se limita al día local del aviso. La cuenta mostraba seis sin leer, todos anteriores. No se marcó ninguno como leído.
- Bandeja en el simulador permitió abrir Evaluaciones. Ese recorrido reveló que el recuento local de siete no corresponde a la batería inicial de la cuenta. La consulta de asignaciones se limita a la cuenta activa y deja en caché solo los recuentos. El modo local mantiene su progreso propio.
- La prueba aislada de SOS usó el reloj detenido y el cierre de la cuenta regresiva. Las pruebas de componente simularon contactos, ubicación y llamadas. No se activó una alerta en una cuenta real.
- Desde Explorar se abrió Programa en el simulador. Con datos simulados se comprobaron el desplazamiento hasta Tu cuenta, las búsquedas con y sin resultado, una única aparición de Podcast y de Próximamente, la activación y desactivación de Avisar y el acceso a Nutrición.
- En dos aperturas de Nutrición desde Explorar con datos simulados, React avisó de una clave repetida con sufijo `:diet` durante la transición. El destino fue `wellness-diet`. El origen de la clave sigue sin confirmar.
- La comprobación en pantalla pequeña queda para el integrador. Se usó únicamente el iPhone grande de Protocolo.
- Tras la corrección, con la misma cuenta se verificaron «9 de 9 evaluaciones» en Bandeja, la insignia de Evaluación completada en Programa y las nueve filas hechas al abrir Evaluación. Comparar las capturas `sim-bandeja-cuenta-despues`, `sim-plan-cuenta-despues` y `sim-evaluaciones-despues` en ambos modos. El botón flotante SOS aún cubre parte de una fila de Evaluaciones al desplazarse. Este elemento común corresponde a ios-shell.
