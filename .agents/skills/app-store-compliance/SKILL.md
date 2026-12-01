---
name: app-store-compliance
description: Revisa la preparación de ANTARES Paciente para Apple App Store y Google Play. Úsala para preflight, preparación de envíos, rechazos o cambios en permisos, datos personales, SDK, IA, salud, eliminación de cuenta, pagos o fichas de tienda. No necesita una auditoría completa para cambios sin impacto en tiendas.
---

# Cumplimiento de tiendas — ANTARES Paciente

Usa el [mapa de verificación](references/store-review.md) para localizar evidencia en esta app Ionic/Capacitor y consultar las fuentes oficiales vigentes. El playbook de `mjmirza/app-store-compliance` ayuda a encontrar patrones de rechazo y comprobaciones manuales. Si difiere de una fuente oficial aplicable, usa la fuente oficial.

## Elegir el alcance

- **Cambio de funcionalidad.** Antes de implementar, identifica qué cambió en los datos, permisos, servicios o capacidades nativas. Revisa solo las reglas afectadas de cada plataforma y deja anotado qué declaraciones, fichas o pruebas de dispositivo necesitarían actualizarse. Si no hay impacto en tiendas, no amplíes la tarea.
- **Preflight de release.** Identifica producto, destino de tienda y artefacto por plataforma. Recorre el checklist del playbook y el mapa de ANTARES. Corre las comprobaciones locales aplicables y registra por separado lo confirmado en el binario, en el dispositivo y en la consola.
- **Rechazo.** Parte del texto exacto, plataforma, build y directriz citada. Reproduce el recorrido del revisor con datos sintéticos, verifica la regla vigente y documenta la corrección y cómo comprobarla antes de redactar la respuesta.

## Verificar lo que se entrega

1. Inspecciona el diff o el código de la versión candidata, plugins y SDK incluidos, configuración nativa y los flags del build. Para release, registra SHA, versión y número de build, bundle ID o applicationId, backend y registro de tienda. No deduzcas el destino iOS de `capacitor.config.ts` ni uses notas del producto legado para otro build.
2. Rastrea cada flujo afectado desde el permiso o consentimiento hasta su almacenamiento o destino real. Incluye SDK, proveedores de IA, backend y datos que permanecen en el equipo. Contrasta el flujo y los controles de borrado con la política pública, App Privacy, Data safety y las declaraciones de salud que correspondan. Un manifiesto, recibo de solicitud o alerta de consentimiento por sí solos no prueban el comportamiento.
3. En preflight, verifica la ruta de acceso del revisor, el backend del build y los pasos para probar funciones restringidas con una cuenta sintética. Comprueba también enlaces, ficha ES/EN, capturas y las declaraciones en cada consola. Usa `npm run release:check` como chequeo local de `Info.plist`, no como veredicto de tienda. Si hay un escáner disponible, trata sus hallazgos como indicios y confirma cada uno con evidencia.

## Qué entregar

Presenta los hallazgos por impacto, con plataforma, fuente oficial, evidencia y siguiente acción. Identifica si cada evidencia viene de código, del build/dispositivo o de la consola. Marca explícitamente lo pendiente o no aplicable y por qué. No declares listo un release con bloqueos o comprobaciones obligatorias pendientes. No incluyas credenciales, datos de pacientes ni trazas sensibles en la evidencia compartida. Instalar o invocar la skill no sube builds, edita fichas ni publica respuestas a tiendas.
