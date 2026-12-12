# Apariencia del sistema · 12 de diciembre de 2026

El iPhone decide la apariencia. Conservar las superficies, acciones y textos del tema de Protocolo. El cambio debe mantener el paso, el foco, los valores y los modales abiertos. Revisar el contraste sobre el fondo real de cada control, incluidos los que Ionic dibuja fuera de la página.

## D1 · Auditoría inicial

Recorrido de las rutas de `screenContent` y los flujos de acceso en navegador táctil de 440 × 956 con datos sintéticos. Las capturas locales se guardan en `screenshots/2026-12-12/dark/`. Cada identificador de la tabla corresponde a un archivo `<id>-antes-large-dark.png` y su par `light`. Las capturas del simulador llevan el prefijo `sim-`. Se excluyen Inicio, Perfil, cabecera, dock, SOS y orbe. Las acciones de escritura o llamadas se prueban con simulaciones.

| Prioridad | Capturas | Problema observado |
| --- | --- | --- |
| Alta | vitals, checkin | Desde Protocolo se pasa a formularios completamente claros. El resumen, los campos, las escalas y el pie conservan fondos claros. |
| Alta | login, onboarding, tests | Pantallas claras completas, incluidos campos y avisos. |
| Alta | chat, voice | El chat, el compositor y la autorización previa a la llamada salen claros encima del contenido oscuro. |
| Alta | supplements, supplements-new, medications | Tarjetas, registro de dosis, selectores y carga en claro. |
| Alta | weight, symptoms, emergency | Vacío de Peso e IMC, formulario de síntomas y contacto de emergencia con lienzo claro. |
| Media | privacy, notifications, goal | Consentimientos, preferencias y opciones conservan las superficies claras. |
| Media | plan, year | Programa y Año 365 muestran tarjetas, gráficas y selector en claro. |
| Media | com | Esqueleto de carga claro. El entorno local no aporta una comunidad activa. |
| Revisión de estados internos | protocol, diet, exercise | Las vistas principales ya reciben la paleta oscura. Revisar paneles, pasos terminados y modales al salir de la vista inicial. |

La primera pasada de `voice` llega a la autorización de IA. No acredita una conversación. La primera captura de `privacy` muestra la página de datos antes de interactuar con el consentimiento. Los archivos son evidencia local y no se versionan.
