# Firma de release de Android (Google Play)

El repo es público: **ninguna llave ni contraseña se versiona**. `android/app/build.gradle` firma el release solo si
encuentra las cuatro credenciales; si no, `bundleRelease` sale sin firmar (así compilan `validate.yml` y las pruebas locales).

| Dato | Variable de entorno (CI) | Clave en `key.properties` (local) |
| --- | --- | --- |
| Ruta del keystore | `ANDROID_KEYSTORE_FILE` | `storeFile` |
| Contraseña del keystore | `ANDROID_KEYSTORE_PASSWORD` | `storePassword` |
| Alias | `ANDROID_KEY_ALIAS` | `keyAlias` |
| Contraseña de la llave | `ANDROID_KEY_PASSWORD` | `keyPassword` |

Las variables ganan sobre el archivo. El archivo es `android/key.properties` (ignorado por git) o la ruta de
`ANDROID_KEY_PROPERTIES`. `ANDROID_VERSION_CODE` fija el `versionCode` (Play exige uno mayor en cada subida; por defecto 1).

## Llave de subida

- Es la **llave de subida**, no la de firma de la app: con Play App Signing activado, Google guarda la de firma y esta
  puede reponerse desde Play Console si se pierde. Aun así, guarda una copia fuera de la máquina (gestor de contraseñas).
- Generada el 2026-12-23, alias `vita-upload`, RSA 2048, PKCS12, 10 000 días. Vive fuera del repo en
  `%USERPROFILE%\.android-signing\vita\` (`vita-upload.jks` y `key.properties`).
- Para CI: guardar el `.jks` en base64 como secreto del repo, junto con las otras tres credenciales, y escribirlo a disco en el job.

## Compilar

```bash
# JDK 21 (Gradle 8.14 no soporta el JDK 25 de Android Studio)
cd android
ANDROID_KEY_PROPERTIES=/ruta/a/key.properties ANDROID_VERSION_CODE=7 ./gradlew bundleRelease
jarsigner -verify app/build/outputs/bundle/release/app-release.aab   # "jar verified."
```

## CI: `.github/workflows/android-play-bundle.yml`

Compila el AAB y lo deja como artefacto (7 días). **No sube a Play todavía.**

- Se ejecuta en push a `dev`, en pull requests que tocan Android y a mano (`workflow_dispatch`).
  En `main` (solo a mano) apunta a producción; en cualquier otra rama, a `erp-dev`.
- `versionCode` = número de ejecución del workflow (o el valor que se ponga a mano). Cuando exista la subida a Play
  hay que cambiarlo por «último versionCode de Play + 1».
- Verifica que el bundle web apunte al backend de la rama, que el AAB sea `ai.agenticwellness.app`, que el `versionCode`
  coincida y que la firma verifique. Los pull requests nunca reciben los secretos y producen un AAB **sin firmar**
  (artefacto `vita-android-aab-UNSIGNED`).
- Secretos del repo que debe crear el dueño (no se pueden crear desde el código):

```bash
base64 -w0 vita-upload.jks | gh secret set ANDROID_KEYSTORE_BASE64
gh secret set ANDROID_KEYSTORE_PASSWORD   # storePassword de key.properties
gh secret set ANDROID_KEY_ALIAS           # vita-upload
gh secret set ANDROID_KEY_PASSWORD        # keyPassword de key.properties
```

Sin ellos el workflow sigue en verde pero el artefacto sale sin firmar y con una advertencia.

## Pendiente

- Los enlaces de activación (`assetlinks.json`) deben usar la huella SHA-256 de la **firma de Play App Signing**,
  no la de esta llave de subida.
- Subida a Play desde CI (cuenta de Play Console y cuenta de servicio por confirmar).
