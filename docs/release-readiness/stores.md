# AWA-165 · Fichas y privacidad de tiendas

**Borrador.** Usar solo después de validar el build exacto de cada tienda y de recibir aprobación de los textos ES/EN. No se han enviado fichas o compilaciones para revisión pública desde este paquete. [AWA-165](https://fyatech.atlassian.net/browse/AWA-165) · [Matriz de claims AWA-168](marketing.md) · Bloqueadores técnicos de tienda en [AWA-189](https://fyatech.atlassian.net/browse/AWA-189).

Corte del 7-dic-2026 sobre `dev` (`d08cbf8`). Todo lo que sigue sale del código y de la configuración del build. Nada se ha comprobado todavía en un binario firmado, en un dispositivo ni en las consolas.

## Estado para cerrar el ticket

| Requisito | Estado | Siguiente acción |
| --- | --- | --- |
| Textos de ficha ES/EN | Borrador listo (abajo) | Aprobación de Legal con [AWA-161](https://fyatech.atlassian.net/browse/AWA-161) y [AWA-168](https://fyatech.atlassian.net/browse/AWA-168). |
| Política de privacidad pública | **Bloqueado.** [`legalLinks.ts`](../../src/utils/legalLinks.ts) abre `diomedescerda.github.io/coppadresd-privacy/`, cuyo título sigue siendo «Copp Adresd — Política de Privacidad». La web pública no tiene ruta de privacidad ni de términos. | Publicar la política y los términos de Agentic Wellness IA bajo `agenticwellness.ai` ([AWA-173](https://fyatech.atlassian.net/browse/AWA-173)), con versiones que coincidan con los recibos de [AWA-112](https://fyatech.atlassian.net/browse/AWA-112), y cambiar `PRIVACY_POLICY_URL`. |
| Borrado de cuenta | Perfil ya solicita el borrado dentro de la app (`requestAccountDeletion`), como exige Apple 5.1.1(v). Para Google Play existe la página web `https://www.agenticwellness.ai/eliminar-cuenta`. | Probar ambos trámites completos con una cuenta sintética y declarar la URL web en Data safety. |
| Build iOS firmado | Pipeline de TestFlight activo para `com.coppadresd.mobile` ([AWA-175](https://fyatech.atlassian.net/browse/AWA-175)). El 7-dic se firmó sin subida el build 374 desde esta rama (`1a17d76`), destino Agentic Wellness y analítica del piloto apagada. | Elegir el build candidato y registrar SHA, versión y número de build. |
| Build Android firmado | **Bloqueado.** `android/app/build.gradle` no tiene `signingConfig` de release, `versionCode` sigue en 1 y no hay workflow hacia Google Play. | Definir el keystore de subida, Play App Signing y un pipeline, en [AWA-189](https://fyatech.atlassian.net/browse/AWA-189). |
| Capturas ES/EN | Storyboard listo (comentario del 1-dic en AWA-165). | Capturar desde el build candidato con una cuenta sintética. |
| App Privacy y Data safety | Borrador de respuestas (abajo). | Confirmar en el build firmado y cargar en cada consola. |
| Clasificación por edad y categoría | Pendiente del cuestionario de cada consola. | Responder con el inventario de abajo. |
| Aceptación de Apple y Google | No enviado. | Registrar el ID de ficha, el build aceptado y cualquier rechazo. |

## Campos para revisión editorial

| Campo | Español | English |
| --- | --- | --- |
| Nombre | Agentic Wellness IA | Agentic Wellness IA |
| Subtítulo de App Store | Tu rutina de bienestar | Your daily wellness routine |
| Descripción breve de Google Play | Elige un objetivo y da seguimiento a tus hábitos de bienestar. | Choose a goal and keep track of your wellness habits. |
| Palabras clave de App Store | bienestar,hábitos,rutina,objetivo,ejercicio,alimentación | wellness,habits,routine,goal,movement,meals |
| Descripción | Elige un objetivo y sigue una rutina con sugerencias de ejercicio y alimentación. Registra tus actividades y consulta tu progreso día a día. Agentic Wellness IA ofrece orientación general de bienestar. Consulta a un profesional si tienes dudas sobre qué rutina es adecuada para ti. | Choose a goal and follow a routine with movement and meal suggestions. Log your activities and see your progress day by day. Agentic Wellness IA offers general wellness guidance. Consult a professional if you have questions about which routine is right for you. |

Categoría candidata para ambas tiendas: **Salud y forma física**. El rating lo determina el cuestionario de cada tienda para el build real. Mantener separada la elegibilidad del producto para personas adultas de la clasificación resultante. No introducir producto, precio, trial o renovación en la ficha: la membresía se compra en la web ([AWA-109](https://fyatech.atlassian.net/browse/AWA-109)) y el cobro real sigue abierto en [AWA-62](https://fyatech.atlassian.net/browse/AWA-62). [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) · [Google Play Content ratings](https://support.google.com/googleplay/android-developer/answer/9898843?hl=en)

**Capturas que se deben producir en ES y EN.** Usar una cuenta sintética y el mismo build que se envía. Preparar Inicio (progreso y rutina), Objetivo (elección de meta), Ejercicio (rutina orientativa) y Alimentación (sugerencias y registro). No publicar nombres, métricas, contactos, notificaciones ni imágenes reales. No utilizar capturas de menús deshabilitados, pantallas simuladas ni elementos de la app legada. Guardar por plataforma el identificador de build, idioma, dispositivo y captura aprobada.

## Qué incluye el build 1.0

Las declaraciones dependen de los flags con que se compila cada build, no solo del código. Fuentes: [`.env.production`](../../.env.production) y el paso «Build web de producción» de [`ios-testflight.yml`](../../.github/workflows/ios-testflight.yml).

| Función | En el build de tienda | Flag |
| --- | --- | --- |
| Apple Health / Health Connect (lectura) | Activa | `VITE_HEALTH_ENABLED=true` |
| Sensores BLE directos | Oculta. El plugin y los permisos de Bluetooth siguen en el binario. | `VITE_WEARABLE_ENABLED=false` |
| Chat de nutrición | Activa en iOS | `VITE_CHAT_NUTRITION_ENABLED=true` en el workflow |
| Citas y teleconsulta (Twilio) | Oculta | `VITE_APPOINTMENTS_ENABLED` sin definir |
| Equipo de profesionales | Oculta | `VITE_TEAM_PROFESSIONALS_ENABLED` sin definir |
| Analítica del piloto ([AWA-170](https://fyatech.atlassian.net/browse/AWA-170)) | Apagada. Solo un build manual de piloto muestra el opt-in con consentimiento v2.1. | `VITE_PILOT_ANALYTICS` |
| Recuperación por identificación | Apagada | `VITE_LEGACY_ID_RECOVERY` sin definir |
| Comunidad, Medicamentos, Vita (texto y voz), SOS, push, vinculación con WhatsApp | Sin flag en la app | — |

Antes de declarar, comprobar en el backend de producción qué módulos están habilitados por feature flag ([AWA-111](https://fyatech.atlassian.net/browse/AWA-111)). Una función sin flag en la app puede estar apagada en el servidor.

## Borrador de App Privacy y Data safety

Borrador para revisión. Ningún dato se vende ni se usa para publicidad o rastreo, y la app no incluye SDK de anuncios. Todos los datos viajan cifrados (HTTPS al gateway `erp.agenticwellness.ai`). Los datos de la tabla se asocian a la cuenta del usuario, salvo los que Firebase declara por su cuenta (última fila). [Apple App Privacy Details](https://developer.apple.com/app-store/app-privacy-details/) · [Google Play Data safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en)

| Dato (categoría de tienda) | Origen en el código | Destino | Propósito | ¿Opcional? |
| --- | --- | --- | --- | --- |
| Nombre, correo (información de contacto) | Alta y Perfil | Backend | Funcionalidad de la app, gestión de cuenta | Obligatorio |
| Teléfono y nombre de contactos de emergencia (información de contacto de terceros) | Onboarding y SOS | Backend | Funcionalidad (aviso SOS) | Confirmar si es obligatorio en el alta |
| Teléfono de WhatsApp | Vinculación por código ([AWA-110](https://fyatech.atlassian.net/browse/AWA-110)): la app abre `wa.me` y el bot del backend recibe el número | Backend y Meta (WhatsApp) | Funcionalidad (recordatorios y consulta) | Opcional |
| Salud: peso, mediciones, signos vitales, sueño, pasos, frecuencia cardiaca | Registro manual, Apple Health y Health Connect (`health.READ_*`) | Backend | Funcionalidad, personalización del plan | Opcional (permiso del sistema) |
| Forma física: ejercicio, actividad, calorías | Rutina y Health Connect | Backend | Funcionalidad, personalización | Opcional |
| Fotos de comidas | `@capacitor/camera` → `/api/v1/foodai/analyze` | Backend → servicio Food AI. Con el proveedor `llm`, la imagen va a Anthropic u OpenAI. | Funcionalidad (análisis de comidas) | Opcional |
| Foto de la etiqueta de un medicamento | `medication-label.ts`: un plugin nativo lee el texto en el dispositivo | No sale del dispositivo; solo se buscan en el catálogo los términos leídos | Funcionalidad | Opcional. Confirmar en el build que la imagen no se sube. |
| Audio (voz de Vita) | `@elevenlabs/react` con sesión firmada desde `/api/v1/chat/voice/session` | ElevenLabs directamente desde el dispositivo. La detección de «Hey Vita» exige reconocimiento en el dispositivo (`requiresOnDeviceRecognition`) y no envía audio. | Funcionalidad (asistente de voz) | Opcional (permiso de micrófono) |
| Texto de chat con Vita | Chat | Backend → proveedor de IA ([AWA-158](https://fyatech.atlassian.net/browse/AWA-158)) | Funcionalidad | Opcional |
| Ubicación precisa | `navigator.geolocation` solo al activar SOS (`/api/v1/sos/alerts`) | Backend → SMS a los contactos de emergencia (Twilio) | Funcionalidad (emergencia) | Opcional |
| Otro contenido del usuario: respuestas de baterías, check-in emocional, medicamentos | Formularios | Backend | Funcionalidad, personalización | Opcional |
| Identificador del dispositivo (token push) | Firebase Messaging en iOS (si el build incluye `GoogleService-Info.plist`), `/api/v1/notifications/devices` | Backend y Google (FCM) | Funcionalidad (notificaciones) | Opcional |
| Interacción con el producto (eventos `registro_*`, `paso_completado`…) | `pilot-analytics.ts` | Backend | Analítica | Solo en el build de piloto con opt-in. **No declarar en el build de tienda si sigue apagada.** |
| Compras | No se procesan en la app | — | — | No aplica mientras el pago siga siendo solo web |
| Diagnóstico y otros datos (declarados por Firebase) | Manifiestos de `FirebaseMessaging`, `FirebaseInstallations` y `GoogleDataTransport` en el build 374 | Google | `OtherDiagnosticData` (analítica y funcionalidad) y `OtherDataTypes` (analítica), **sin asociar a la identidad** y sin rastreo | Automático cuando el usuario acepta notificaciones |

**Terceros que se deben declarar como encargados del tratamiento:** Google (Firebase Cloud Messaging), ElevenLabs (voz), Twilio (SMS de SOS) y el proveedor de IA de Vita y Food AI (Anthropic u OpenAI, según la configuración de producción, que no consta en el repo de infraestructura). Meta recibe datos cuando el usuario vincula WhatsApp. Si el usuario reproduce un video de ejercicio, se cargan YouTube (`youtube-nocookie.com`) o Vimeo.

**Huecos que hay que cerrar antes de cargar las consolas:**

1. Confirmar el proveedor y la retención en producción de Food AI, Vita y ElevenLabs. Probar que negar el micrófono o la cámara no inicia ningún envío.
2. ~~Confirmar si el build de tienda incluye `GoogleService-Info.plist`.~~ Resuelto el 7-dic: el repositorio tiene el secreto `FIREBASE_IOS_CONFIG_B64` y el workflow lo copia al build, así que el build de iOS sí envía el token FCM.
3. `PrivacyInfo.xcprivacy` ya declara los 11 tipos de datos de esta tabla, sin rastreo (7-dic). Se verificó en el IPA firmado del build 374 ([ejecución 47917098531](https://github.com/FontalvoB/antares-paciente/actions/runs/47917098531), sin subida): el manifiesto de la app viaja en el bundle junto con `GoogleService-Info.plist` y los manifiestos de Firebase, GoogleUtilities, Capacitor y Cordova. App Privacy debe sumar lo que declara Firebase (última fila de la tabla). `@elevenlabs/react` corre en la WebView y no trae manifiesto nativo. Si un build de piloto con analítica se distribuye fuera de TestFlight, debe añadir `ProductInteraction`.
4. En Android: Health Connect exige declarar cada permiso `health.READ_*` en la consola, con una política de privacidad que los mencione. `ACCESS_FINE_LOCATION` y `RECORD_AUDIO` requieren el texto de uso en la ficha.
5. El permiso de Bluetooth se mantiene por decisión de AWA-189, aunque la conexión directa esté oculta en 1.0. Su texto de uso debe describir sensores compatibles sin prometer la función.

## Orden de entrega

1. Publicar la política y los términos de Agentic Wellness IA con URL propia y cambiar `PRIVACY_POLICY_URL`. Este paso bloquea ambas consolas.
2. Fijar el build candidato por plataforma: SHA, versión, número de build, flags, backend y firma. Para iOS sirve el pipeline actual. Android necesita primero firma y pipeline.
3. Cerrar los huecos de la sección anterior en ese build, en un dispositivo, con una cuenta sintética.
4. Completar App Privacy, Data safety, la declaración de Health Connect, el cuestionario de clasificación y las notas para el revisor, con acceso de prueba.
5. Subir las capturas y los textos aprobados. Enviar y registrar el ID de ficha, el build aceptado y cualquier rechazo. Si hay rechazo, documentar la corrección y la nueva decisión de la tienda antes de cerrar.
