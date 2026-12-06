# Backlog de experiencia (auditoría 06-12-2026)

Evidencia: Playwright, Chromium móvil emulado con toques, 390×844 y 320×640,
API simulada (sesión de paciente sin plan vinculado). Capturas en el scratchpad
de la sesión (`ux-before/`, `ux-after/`, `ux-after-inv/`).

## Medidas

Build de producción (`vite build`), servido con `vite preview`, CPU 4× más lenta.
Corridas intercaladas base (`dev`, a37bf6f) / rama, 3 rondas, mediana de 3 cada una:

| Medida                                        | Base `dev`              | Rama                              |
| --------------------------------------------- | ----------------------- | --------------------------------- |
| JS total (raw / gzip)                         | 6 069 832 / 1 669 583 B | 6 072 584 / 1 670 747 B (+0,07 %) |
| Chunk de entrada `index-*.js` (gzip)          | 554 997 B               | 556 042 B                         |
| CSS total (raw)                               | 988 697 B               | 995 533 B                         |
| Inicio visible (proxy de primera interacción) | 1503 / 1511 / 1577 ms   | 1435 / 1457 / 1481 ms             |
| Toque en "Actividad" → muro pintado           | 277 / 282 / 287 ms      | 302 / 290 / 289 ms                |
| Long tasks durante la carga                   | 992 / 951 / 1033 ms     | 970 / 980 / 1016 ms               |

Sin regresión medible. El cuello de botella es el JS inicial: 1,3 MB gzip
transferidos antes de Inicio (`index` 555 KB, `ionic` 250 KB, `three` 248 KB,
`I18nContext` 231 KB, `voice` 152 KB).

## Pantallas sin salida e incoherencias de "volver" (antes de esta rebanada)

| Pantalla                      | Hallazgo                                                                                                      | Estado                                        |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Todas las no raíz             | Sin historial: "volver" iba a un destino fijo, no al origen                                                   | Resuelto (pila + volver común)                |
| Nutrición (desde menú)        | "Volver al protocolo" aunque se entró desde Inicio                                                            | Resuelto                                      |
| Seis textos distintos         | "Volver", "Volver a Inicio", "Volver al inicio", "Volver al perfil", "Volver al protocolo", "Volver a la app" | Unificado en barra común (salvo los de abajo) |
| Sin gesto ni atrás de Android | Un usuario de iPhone/Android no podía volver con el gesto habitual                                            | Resuelto (gesto de borde + `ionBackButton`)   |
| Perfil                        | Sin volver (solo menú)                                                                                        | Resuelto (chevron compacto)                   |
| Comunidad                     | "Volver a la app" flotante abajo a la izquierda, propio del módulo                                            | Pendiente (P1)                                |
| Muro de consentimiento        | "Volver" propio a Inicio                                                                                      | Se mantiene (es una decisión, no navegación)  |
| Cerrar el día / Ejercicio     | CTA "Volver al inicio / al protocolo" al terminar                                                             | Se mantienen (acción de cierre de flujo)      |

## Validación con datos reales (06-12-2026)

Cuenta real de QA contra el stack local (gateway 5080, base `coppaddresd_qa`,
snapshot de producción del día), 390×844 y 320×640, rama en `de971a6`.

| Pantalla | Contenido real | Volver |
| --- | --- | --- |
| Inicio | Semana 5 de 53, "Plan del Motor 365", 35 de 365 días (10 %) | — |
| Perfil | Nombre, iniciales y documento cargados (el vacío anterior era de la maqueta) | → Inicio |
| Nutrición | Día 35, 2.018 kcal (meta 2.060), macros y fibra | → Inicio |
| Ejercicio | "Cardio suave", semana 5, día 35 (tras el muro de datos sensibles) | → Inicio |
| Signos vitales | Registro manual (desde Protocolo) | → Protocolo de hoy |
| Año 365 | Adherencia media 85 %, racha más larga 1 día | → Inicio |
| Medicamentos | "no disponible": el servidor lo apaga (ver abajo) | → Inicio |

Gesto al 25/50/75 %: panel con barra en 98/195/293 px (390) y 80/160/240 px
(320), Inicio real pintado detrás, sin indicador, completa a Inicio.
Sin overflow en ninguna pantalla. Única respuesta de error: `POST
/api/auth/refresh` 401 antes del login (esperado, no hay sesión previa).

## Lo roto / dudoso encontrado

- **Medicamentos apagado por servidor**: `GET /api/v1/me/capabilities` →
  `{"policyVersion":"medications-v1:off","modules":{"medications":{"enabled":false,"canView":false,...}}}`.
  El front respeta la política; para validarlo hay que activarla en el backend.
- **Gateway degradado**: `/health` → `{"status":"Degraded","clusters":{"Community":"Unhealthy","Telemedicine":"Unhealthy"}}`.
  Comunidad no se pudo validar con datos reales.
- **Claves duplicadas de React con datos reales** (no era solo la maqueta): la clave
  repetida es el id del usuario de `/api/auth/me` (`01a0cb1a-…`), al entrar en Inicio.
- **Muro "Datos sensibles"** en esta rama aún dice "Borrador para revisión legal" y
  guarda la aceptación en el dispositivo; el arreglo vive en `fix/AWA-191-consent-v1`.
- "Tu Plan de Bienestar" desde el menú abre una vista cuyo `h1` es el saludo de Inicio.
- Perfil a 320 px: la orbe de "Personaliza tu avatar" queda recortada por la tarjeta.

## Ronda 3 (06-12-2026)

Resuelto con la cuenta real (390/320): aviso de Vita fuera de Perfil, Privacidad
y Notificaciones; cabecera común con las mismas acciones (volver, SOS, avisos,
más) alineada al píxel en Inicio, Plan, Perfil y módulos (sin marca ni
hamburguesa en Perfil; el orbe vive en el contenido, no en la barra); claves
duplicadas (`VitaWakeHost` y `WellnessReminderHost`, hermanos con la key cruda
del usuario); pie fijo durante el gesto; orbe del avatar entera; Plan con
titular propio. Medicamentos carga datos reales (4 planes, 7 tomas del día).

Abierto:
- Medicamentos repite en su cabecera propia idioma y avisos (ES, campana,
  recargar) bajo la barra común: unificar (P1, S).
- El aviso de Vita sigue flotando sobre contenido en pantallas de tarea
  (en Medicamentos tapa "Plan asignado"); es efímero (8 s, se retira al
  desplazar), pero conviene anclarlo sin superposición (P2, S).
- "Tu Plan de Bienestar" repite el chip "Tu Plan de Bienestar" dentro de la
  tarjeta bajo el titular nuevo (P2, S).
- Backend: `GET /api/v1/me/medications/inventory` devuelve ítems con
  `"id":"00000000-0000-0000-0000-000000000000"`; si hay varios, colisionan como
  keys (P1, backend).

## Ronda 4 (06-12-2026)

Cerrado (cuenta real, 390/320): Medicamentos sin cabecera propia de acciones
(idioma y avisos en la barra común; "Recordatorios" y "Actualizar" como
acciones secundarias bajo las pestañas); aviso de Vita dentro del pie, encima
del compositor, sin superponerse a la página en ninguna pantalla de tarea;
tarjeta del Plan con "Día N de 365" en lugar de repetir el titular; Comunidad
sin el "Volver a la app" flotante (componente `ComSidebar` retirado). Año 365 y
Signos vitales ya usaban solo la barra común (Año 365 conserva "Ver calendario",
que es una acción de su contenido).

Abierto: Comunidad no se pudo ver con datos (el clúster Community del gateway
local responde 502 y la pantalla se queda en "Cargando comunidad"); el ítem de
inventario con id vacío sigue pendiente de backend.

## Priorizado

| Prioridad | Tarea                                                                                                            | Impacto                               | Esfuerzo |
| --------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------- | -------- |
| P0        | Validación nativa de rebanadas A/B (Android atrás + gesto iOS); web ya validada con datos reales                                   | Confirma lo entregado en dispositivo  | S        |
| P0        | Carga diferida de `three` (248 KB gz) y `voice` (152 KB gz) fuera del arranque                                   | −25 % JS inicial, Inicio antes        | M        |
| P1        | Comunidad: sustituir el "Volver a la app" flotante por el volver común; revisar su barra de tabs propia          | Consistencia, un solo patrón          | S        |
| P1        | "Tu Plan de Bienestar": título propio o fusionar con Inicio                                                      | Evita pantalla duplicada              | S        |
| P1        | Adoptar `ScreenState` en Comunidad, Medicamentos y Nutrición (vacío/error/carga)                                 | Estados que dicen qué hacer           | M        |
| P1        | Barra de tabs del paciente (Inicio, Nutrición, Ejercicio, Perfil) en lugar de solo menú "…"                      | Descubribilidad                       | M        |
| P1        | Migrar cabeceras de módulos (`wp-hero`, `wx-hero`, `wn-header`, `wy-header`, `medications-header`) a `AppHeader` | Mismas cabeceras, radios y tipografía | M        |
| P2        | Partir `I18nContext` (231 KB gz) por idioma                                                                      | −100 KB gz                            | M        |
| P2        | Sustituir hex sueltos de módulos por `--ui-*` (empezar por `wellness-home.css` y `global.css` de bienestar)      | Paleta única                          | L        |
| P2        | Transición de pantalla común con `--motion-enter` en `Screen` (hoy 200 ms propio)                                | Motion coherente                      | S        |
| P2        | Endurecer keys de listas de clínicas/personas                                                                    | Consola limpia                        | S        |
