# Bienvenida pospago en la app

El checkout de staging sigue siendo un pago simulado. Auth entrega a la
dirección de prueba habilitada un correo SMTP con **Abrir la app**. El enlace
HTTPS usa `/activar-membresia` o `/activate-membership` según el idioma. Un
Universal Link o App Link verificado entrega el enlace directamente a la app.
Si el sistema lo abre en la web, la página muestra o abre la tienda configurada
para ese dispositivo. Sin tienda, muestra que la app aún no está disponible.
La tienda no recibe el identificador ni el token de la invitación.

Después de instalar, el usuario debe volver al mismo correo y tocar **Abrir
la app**. El botón de la tienda no hace una entrega diferida de la invitación.
Si un navegador interno no abre la app, abrir el correo en el cliente de
correo del teléfono y volver a tocar el enlace. Desactivar la reescritura de
enlaces para este mensaje en el transporte SMTP.

La app maneja arranque en frío y enlaces recibidos mientras está abierta. El
token y el ticket de setup viven solo en memoria. El enlace no se consume al
abrirlo ni en la tienda. Para una cuenta nueva, la app recoge nombre, contacto
de emergencia, los dos documentos vigentes y contraseña. Para una cuenta
existente, vincula la compra a esa cuenta tras autenticarla. Si la cuenta en
uso no coincide, el usuario debe cerrar la sesión explícitamente. El flujo
continúa al cuestionario existente, que vuelve a verificar la membresía y
los consentimientos con el servidor.

## Vita by Antares iOS en la ficha existente

Vita by Antares (antes Agentic Wellness) reutiliza `XZSSM34MU6.com.coppadresd.mobile` para TestFlight y App Store.
En Apple Developer, habilita Associated Domains para ese App ID y actualiza
el perfil App Store de Match antes de firmar. Los pushes a `dev` publican
automáticamente: el workflow deduce el carril del manifiesto y firma con
`RELEASE_LANE=agentic` cuando el build apunta a `erp.agenticwellness.ai`. El
build de producción contiene `VITE_PAID_WELCOME_LINK_ORIGIN=https://agenticwellness.ai`.
Para un dry run manual, lanza el workflow con `skip_upload=true`. Fastlane
comprueba el destino web y que el IPA ya firmado contenga la identidad y
dominio correctos.

El sitio de producción publica AASA para ambas rutas de bienvenida. Antes de
probar desde Mail o Notas, comprueba que Apple ya recibe el JSON y actualiza
la instalación a la variante firmada. Esto prueba la apertura, no el alta.
El alta real todavía depende de los documentos aprobados y el cuestionario
de producción.

## Preparar una variante firmada de staging

1. Elegir un único host HTTPS de bienvenida en staging. Publicar en el mismo
   host la web de staging y los dos archivos de `.well-known` que genera su
   build. Deben dar 200 directamente, sin auth ni redirecciones, con tipo
   `application/json`. Configurar el mismo origen en
   `PaidActivationDemo__WebBaseUrl` de Auth. No usar una base de producción
   para el checkout simulado.
2. Compilar la app con `VITE_PAID_WELCOME_LINK_ORIGIN=https://<host>` y
   `VITE_GATEWAY_BASE_URL=https://<gateway-de-staging>`. El gateway de staging
   debe permitir los orígenes de la web y de los WebViews del build
   (`capacitor://localhost` para iOS y `http://localhost` para Android con
   la configuración actual). Ejecutar `npm run build` y `npx cap sync`.
   Si no se define el origen del enlace, el cliente no habilita el handoff.
3. En Android, pasar `PAID_WELCOME_LINK_HOST=<host>` al comando de Gradle.
   En la web, `PAID_WELCOME_ANDROID_SHA256` debe contener la huella del
   certificado con que se instala ese APK/AAB. Para Play, usar su clave de
   firma de la app, no la clave de subida. Paquete `com.coppadresd.app`.
4. En iOS, habilitar Associated Domains para `com.coppadresd.mobile` y
   actualizar el perfil de firma de la variante. Pasar estos build settings
   a Xcode o a `xcodebuild` como parte del archive de prueba:

   ```text
   PAID_WELCOME_LINK_HOST=<host>
   PUSH_CODE_SIGN_ENTITLEMENTS=App/PaidWelcome.entitlements
   ```

   Usar `App/PaidWelcomePush.entitlements` si el build también usa el perfil
   con push y el archivo Firebase configurado. Los perfiles por defecto no
   cambian. El AASA de la web usa el identificador actual
   `XZSSM34MU6.com.coppadresd.mobile`.

5. En la web, dejar `VITE_IOS_APP_STORE_URL` y `VITE_ANDROID_PLAY_STORE_URL`
   sin configurar hasta contar con las fichas válidas. Publicar el build con
   las URLs oficiales cuando estén disponibles.

## Verificación

- `node e2e/paid-welcome-app.mjs` simula solo la entrada de Capacitor y las
  respuestas HTTP. Verifica ambas rutas del puente, el alta y la vinculación,
  un enlace vencido, el reintento y el regreso con sesión. Añade `--build`
  para probar el bundle de staging sin depender del modo de desarrollo.
- `node e2e/paid-welcome-integration.mjs` usa checkout, Auth, Gateway,
  PostgreSQL, API y Mailpit locales. Requiere `COP_E2E_PAID_WEB_URL`,
  `COP_E2E_PAID_INBOX_URL`, `COP_E2E_PAID_GATEWAY_URL`,
  `COP_E2E_PAID_WELCOME_ORIGIN=https://paid-welcome.example.test` y
  `COP_E2E_PAID_BUYER` con un correo sintético ya habilitado en Auth.
  Usa un correo nuevo para el alta, o el del alta anterior con
  `COP_E2E_PAID_EXISTING=true` para la vinculación. Verifica el CTA del correo,
  setup, datos, cuestionario, Home y enlace usado. No publica la app ni envía
  correo fuera del buzón local.
- Antes de activar el piloto, instalar un build firmado en iPhone y Android
  con el host publicado. Abrir el enlace desde un correo, con la app cerrada
  y abierta. Repetir sin la app instalada y después de instalarla. Verificar
  las asociaciones y la apertura desde los clientes de correo que se usarán.
