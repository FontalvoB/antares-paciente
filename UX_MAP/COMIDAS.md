# Registro de comidas · 12 de diciembre

Modo C. [frontend] El diario local separa por cuenta, fecha y comida. Cada día admite desayuno, almuerzo, merienda y cena. [backend] Food AI analiza la foto y devuelve alimentos, confianza y, cuando están disponibles, cantidades y nutrientes. El Motor aporta el plan y el objetivo de energía. El registro de ingesta admite el desglose opcional de alimentos. Vita puede devolver porciones libres como «½ taza».

## Flujo del paciente

```mermaid
flowchart TD
 Hoy --> Foto
 Hoy --> Buscar
 Foto --> VistaPrevia --> Analizar
 Analizar -->|Estimación| Revisar
 Analizar -->|Error o confianza baja| Buscar
 Buscar --> Catálogo --> Revisar
 Buscar --> Libre --> Revisar
 Revisar -->|Faltan datos| Corregir --> Revisar
 Revisar -->|Confirmar| Diario --> Historial
 Historial --> Fecha --> Detalle
 Detalle --> Editar --> Diario
 Detalle --> Eliminar --> Confirmación --> Diario
```

## Contratos

[frontend] Se elige el alimento antes de revisar números. Buscar y seleccionar calcula nutrientes según la porción. El nombre libre no permite deducir macros desconocidos. Se conservan borradores por comida sin persistir imágenes. Cerrar o cancelar el análisis no confirma. Confirmar guarda y da respuesta háptica. El historial distingue los registros anteriores que solo tienen totales. Borrar requiere confirmar y permite deshacer. La meta se identifica como la del plan actual. La sugerencia se presenta en la burbuja común cuando existe el contrato.

[backend] Desde 5c9c9271 de backend-vita-tools, POST y PUT de ingesta admiten `intake.items`. Cada alimento tiene nombre, porción y nutrientes opcionales. El resumen del día entrega `nutritionIntakeLogs[].items`. Hoy e Historial conservan el orden y las cantidades sin convertir datos ausentes en ceros.

[frontend] Con cuenta y Motor disponible se envían las comidas del día después de guardarlas en el diario. La edición espera al alta y solo actualiza registros que el dispositivo pudo crear. Ante un fallo se avisa y se conserva la copia local. Los registros remotos son de consulta. El borrado afecta al diario del dispositivo y no elimina el registro del servidor.

## Alcance de una edición · 13 de diciembre

[frontend] En Historial se avisa antes de guardar cuando la fecha no coincide con la del Motor, no hay conexión o el registro carece de alimentos. La fila queda marcada «Solo en este dispositivo» hasta confirmar esa versión en el servidor. Tras un error se puede reintentar guardando la comida de hoy. Una respuesta anterior no borra el aviso de una edición más reciente. El diario impide editar ingestas confirmadas por Vita aun si el diálogo estaba abierto.
