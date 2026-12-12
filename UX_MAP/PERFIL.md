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
