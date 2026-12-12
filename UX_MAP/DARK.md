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

## Verificación del 12 de diciembre

La paleta sigue `prefers-color-scheme`. Comunidad escucha el mismo cambio con la vista abierta. Las hojas de Ionic reciben los tokens en el propio overlay porque pueden montarse fuera de la página. Vita conserva la lógica de conversación, permisos y adjuntos de su equipo.

### Evidencia local

En `screenshots/2026-12-12/dark/`, comparar `<vista>-antes-large-{dark,light}.png` con `<vista>-final-large-{dark,light}.png`. El sufijo `-texto200-final` corresponde a la fuente raíz al 200 % en navegador. Los estilos existentes en píxeles no escalan con esa prueba. Los archivos `sim-*` corresponden al iPhone simulado. Las imágenes se mantienen fuera de Git.

| Recorrido con datos locales | Capturas de referencia |
| --- | --- |
| Protocolo, cinco paneles, motivos, registro de mediciones y validación, emoción y cofre | `despues`, `d2`, `d2b` |
| Nutrición, formulario manual, agua, plan, historial y suplementos | `d3`, `sup`, `foto-final` |
| Selección, revisión y resultado con una foto de prueba | `foto-revisar-foto-final`, `resultado-foto-final` |
| Ejercicio, molestias, sesión, pausa, final de cuatro ejercicios | `ejercicio` |
| Chat, opciones de adjuntos, privacidad de IA y voz no disponible | `chat-vita3`, `adjuntos-vita3`, `voice-d5`, `llamada-vita` |
| Año, ajustes, alta, recuperación, contacto, síntomas, peso y cinco pestañas de medicación | `secundarias`, `formas`, `med-form-medicacion` |

Se alternaron oscuro, claro y oscuro sin recargar en 22 destinos de navegador, con una segunda pareja de capturas por destino al 200 %. El aviso de IA se verificó aparte porque puede aparecer después del estado de autorización de voz. La simulación de reconocimiento de comida y la finalización del ejercicio no escriben en la cuenta. El error de carga de evaluaciones permite revisar el reintento. No acredita los cuestionarios completos.

La compilación web, TypeScript, sincronización y build Debug de iOS pasaron. Pasaron 121 pruebas en once archivos (105 en el primer grupo, 11 de Suplementos y 5 de cámara y registro de comida), incluidos Protocolo, catálogo, cambios de apariencia, Vita, voz, vitales, ejercicio y nutrición. El análisis de traducciones indicó cero faltantes. Lint terminó con 41 advertencias, ninguna en los archivos modificados de TypeScript.

### Contraste y revisión de integración

En la paleta oscura el contraste mínimo calculado frente a lienzo, superficie, superficie elevada y hundida es 12,56:1 para texto principal y 7,74:1 para secundario. El primario sobre su fondo suave alcanza 6,03:1 y la etiqueta sobre el botón primario 9,41:1. Los cálculos comparan colores opacos. No certifican las composiciones sobre fotos, transparencias ni todos los estados internos de Ionic.

En `agent-pro-large` se comprobó el cambio de apariencia con la app abierta y la sesión de prueba. La entrada a Signos vitales mostró el consentimiento pendiente. El texto de ese aviso creció al cambiar de `large` a `accessibility-extra-large` sin aceptar el consentimiento. Se restauró `large`. No se equipara esa categoría a una escala exacta del 200 %. Protocolo abrió en el día 41 con el paso de ejercicio disponible. Nutrición mostró el aviso de fin del plan de 30 días.

Para el integrador quedan `agent-small` y el iPhone físico. Revisar la legibilidad al aumentar el texto, especialmente los nombres de las cinco pestañas de Medicación, el resumen del plan, las acciones al pie del registro y el teclado del chat. Alternar el sistema con una hoja abierta y confirmar que los campos conservan su valor, el foco y la posición de desplazamiento. En el dispositivo comprobar la cámara, el selector de fotos y la llamada con permisos de prueba. Evitar cambios en cuentas de pacientes.

En la sesión real también se alternó la apariencia en Tu plan, Preferencias de notificaciones, Medicación, Comunidad, Protocolo, las pestañas de Nutrición y la hoja de adjuntos. Ejercicio y Cerrar el día mostraron el consentimiento. Para revisar el calendario de varios días, comparar `sim-plan-comidas-despues-large-dark.png` (antes del ajuste específico) con `sim-plan-calendario-despues-large-dark.png`. Al cambiar de viernes a jueves cambió el desayuno. Al alternar la apariencia permaneció seleccionado el jueves. «Volver al menú de hoy» recuperó el viernes y su desayuno.

Las burbujas del historial real de Vita usan texto oscuro sobre el primario en modo oscuro. Comparar `sim-chat-historial-antes` y `sim-chat-historial-despues`. La prueba de foco no envió mensajes. La cuenta permitió comprobar Peso con registros, Síntomas con selección local, Contacto de emergencia y Suplementos sin rutina y con su formulario de alta. No se guardaron cambios.

La selección de una foto de prueba en la galería de iOS conservó el acceso limitado. Se revisó la imagen en ambos modos y se canceló sin enviarla. La transición antes de abrir el selector usa un elemento independiente de la cámara. Se verificaron por separado los colores del texto y el indicador de carga con la CSS compilada. La cuenta sin suplementos permitió comparar `sim-suplementos-despues` con `sim-suplementos-vacio-despues` tras corregir el fondo.
