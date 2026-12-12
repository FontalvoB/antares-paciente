# Perfil y contactos de emergencia

## Dominio y trabajo del paciente

[backend] La persona autenticada consulta y actualiza su perfil en `/api/v1/me/patient-profile`. Los dos contactos usan nombre, parentesco, teléfono y correo como cadenas. [frontend] El principal exige nombre y teléfono. El segundo admite todos los campos vacíos. Si se introduce algo exige los mismos datos. El correo debe ser válido si se incluye. El selector de país y la normalización del teléfono se conservan.

[frontend] Desde Perfil se puede consultar el plan y abrir una herramienta en un toque. El formulario anterior obligaba a recorrer campos completos para llegar a preferencias. Las tarjetas conservan los ocho destinos, incluidos Comunidad y Medicamentos. Los contactos se resumen por nombre y función. Un toque muestra los campos y otro guarda los cambios. Los borradores se conservan al plegar. Quitar el segundo se confirma al guardar.

```mermaid
flowchart TD
  P[Perfil] --> M[Mi plan]
  M --> T[Evaluaciones, nutrición, ejercicios u objetivo]
  M --> A[Año 365, vitales, comunidad o medicamentos]
  P --> E[Contacto de emergencia]
  E --> F[Abrir principal u opcional y editar]
  F --> G{Guardar ambos}
  G -->|Inválido| V[Abrir la sección con el error]
  V --> F
  G -->|Válido| U[PUT /api/v1/me/patient-profile]
  U -->|Error| F
  U -->|Éxito| R[Actualizar perfil y resumen]
```

## Contrato de pantalla

[frontend] Perfil agrupa plan, datos de contacto, contactos de emergencia y preferencias. Las imágenes son decorativas. El nombre accesible del botón identifica el destino aunque falte el recurso. Un contacto sin nombre conserva una indicación de su función. Guardar queda deshabilitado si nada cambió o hay una petición en curso. Un fallo conserva la edición y permite reintentar. [backend] El guardado conserva el resto de campos del contrato actual y refresca el perfil. [frontend] Se respetan los flujos de consentimiento y la confirmación de eliminación de cuenta. No se modifica el asistente, la cabecera ni la navegación compartida.

## Verificación del 12 de diciembre

- Las capturas locales de antes y después están en `screenshots/2026-12-12/perfil/`. En el simulador grande se abrió Perfil desde el dock, se alternó el modo con la app abierta, se abrió Evaluaciones desde la tarjeta y se regresó a Perfil. Se recorrieron las ocho tarjetas y se abrieron principal y opcional sin guardar datos reales. Se ocultó la identificación en la evidencia local.
- En navegador con datos de prueba se recorrieron el formulario, el error del contacto principal y el del segundo contacto incompleto. El acordeón inválido se abre al guardar. Plegar conserva el borrador y quitar vacía el segundo contacto. También se comprobó el ajuste de la cuadrícula al 200 %.
- En oscuro se midieron textos con colores sólidos en identidad, plan, cuenta, campos, error, privacidad y cierre. Los mínimos observados fueron 7,23 a 1 para el mensaje de error y 7,74 a 1 para el botón deshabilitado. La prueba no certifica todas las combinaciones posibles del sistema.
- Pasaron las 10 pruebas de Perfil, las 5 de validación y las 10 del acceso de emergencia de Inicio. La última suite se repitió por separado tras agotar el tiempo de inicio de Vitest. Se comprobaron los ocho destinos del plan en pruebas de componente. En la cuenta real no se enviaron formularios ni se ejecutaron acciones destructivas. La pantalla pequeña corresponde al integrador.
- En la aplicación web con datos simulados se repitió el aviso de React de una clave duplicada con sufijo `:profile` al entrar, también antes del rediseño. El origen sigue sin confirmar.
## PF · Entrada en Perfil · 12/12/2026
[frontend] Cada tarjeta de Mi plan tiene nombre y destino aunque su WebP no haya cargado. Se reservan 80 × 80 pt. Al desplazarse, las ilustraciones se solicitan al entrar en la zona visible sobre la barra inferior. El primer despliegue de cada contacto monta sus campos. Plegarlo conserva los campos, el prefijo de país y los cambios sin guardar.
### Verificación con datos sintéticos
- En Chromium a 430 × 932, el árbol de Perfil pasó de 253 a 171 elementos antes de editar. Cada acordeón añade tres entradas al abrirlo por primera vez. La secuencia principal, opcional, principal dejó 3, 6 y 6 entradas. El bloqueo de las imágenes conservó los 171 elementos.
- En la misma ventana se cargaron 6 de 8 ilustraciones al entrar y 8 de 8 al desplazarse, frente a las 8 iniciales. Se mantienen los ocho originales de 256 px, adecuados para los 240 px físicos a 3×.
- Safari en el iPhone 18 Pro Max simulado pasó de 8 a 4 ilustraciones iniciales y mostró las 8 al desplazarse. Desde el clic hasta observar la cuadrícula en el DOM se midieron 1165 y 37 ms antes, 106 y 22 ms después, para la primera entrada y la reapertura respectivamente. Son muestras individuales con carga de máquina variable.
- En Chromium, dos entradas en contextos nuevos tardaron 3647 y 88 ms, y con imágenes bloqueadas 46 ms. Las reaperturas tardaron 24, 23 y 25 ms. Una tarea de 3667 ms coincidió con la primera entrada. No se puede atribuir esa variación a la descarga de imágenes ni garantizar la eliminación de las tareas largas originales.
- Capturas locales en screenshots/2026-12-12 con prefijos pf-plan, pf-ios-plan y pf-ios-scroll, en claro y oscuro.
