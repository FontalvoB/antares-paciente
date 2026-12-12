# Registro de comidas · 12 de diciembre

Modo C. [frontend] El diario local separa por cuenta, fecha y comida. Cada día admite desayuno, almuerzo, merienda y cena. [backend] Food AI analiza la foto y devuelve alimentos, confianza y, cuando están disponibles, cantidades y nutrientes. El Motor aporta el plan y el objetivo de energía. El endpoint de ingesta remoto no devuelve la composición de la comida. Véase BLOCKERS.md.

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

[propuesto] Para sincronización se necesita una lista de alimentos por registro en las operaciones de ingesta, lectura y Vita. Campos por elemento en BLOCKERS.md. El cliente no envía campos desconocidos.
