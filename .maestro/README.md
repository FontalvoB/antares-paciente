# Flujos Maestro — Comunidad y Medicamentos (KAN-135)

Flujos E2E en español contra la app nativa (Capacitor) para comprobar que
Comunidad y Medicamentos funcionan en el mapa de navegación v5.1.

| Flujo | Qué verifica |
| --- | --- |
| `comunidad.yaml` | Entrada desde **Perfil › Mi plan**, feed sin "Reto del día", Descubrir/amigos, perfil de Comunidad con badge de puntos y "Volver a la app" de regreso a Perfil (origen). |
| `medicamentos.yaml` | Inicio sin acceso directo; entrada desde el menú **Más opciones**, **Tu Plan** y **Perfil › Mi plan**; "Volver" regresa al origen, pestañas Hoy / Inventario / Historial y formulario de alta con captura por foto (si el puente nativo `MedicationLabel` está disponible). |
| `subflows/login.yaml` | Inicia sesión solo si aparece la pantalla de acceso. |
| `subflows/abrir-perfil.yaml` | Abre Perfil con la barra inferior. |

## appId

- Android: `com.coppadresd.app` (`capacitor.config.ts`, `android/app/build.gradle`). Es el que usan los flujos.
- iOS: el bundle es `ai.agenticwellness.app` (`ios/App/App.xcodeproj`). Para ejecutarlos en un simulador iOS,
  copia los flujos cambiando `appId` o usa `launchApp: { appId: ai.agenticwellness.app }`.

## Requisitos

1. [Maestro CLI](https://docs.maestro.dev) instalado (`maestro --version`).
2. Emulador Android arrancado (`adb devices` lo lista) o un dispositivo físico.
3. Un backend al que la app pueda llegar, y una cuenta de prueba con Comunidad y
   el módulo de medicamentos habilitado (`/api/v1/me/capabilities`).
   - Build `development`: apunta a `.env.development` (gateway del Mac en la red local).
     Desde el emulador, `localhost` del host es `10.0.2.2`.
   - **No ejecutar contra producción con datos reales.**
4. La app instalada:

   ```bash
   npm run build:dev          # o npm run build para staging/producción
   npx cap sync android
   cd android && ./gradlew installDebug
   ```

## Ejecutar

Las credenciales van **solo** por variables de entorno; no se guardan en el repo.

```bash
# Todos los flujos (config.yaml incluye *.yaml de la raíz)
maestro test .maestro -e MAESTRO_EMAIL=<correo-demo> -e MAESTRO_PASSWORD=<clave-demo>

# Uno solo
maestro test .maestro/comunidad.yaml -e MAESTRO_EMAIL=... -e MAESTRO_PASSWORD=...
maestro test .maestro/medicamentos.yaml -e MAESTRO_EMAIL=... -e MAESTRO_PASSWORD=...

# Por etiqueta
maestro test .maestro --include-tags kan-135
```

Si la sesión ya está iniciada, el subflujo de login se salta. Para empezar desde cero,
añade `clearState: true` a `launchApp` o ejecuta `adb shell pm clear com.coppadresd.app`.

Las capturas (`takeScreenshot`) se guardan en `screenshots/`, relativo al directorio
desde el que se ejecuta `maestro`. No las commitees: la evidencia va en `.ai/operations/...`.

## Notas

- La app corre en una WebView: Maestro identifica los elementos por su texto visible
  y su `aria-label` (por ejemplo `Volver a la app`). Si cambias copys ES en `es.json`
  o en los componentes, actualiza los flujos.
- La idea es fijar el idioma en ES; si la app arranca en EN, cambia el idioma desde Perfil
  antes de ejecutar los flujos.
- Si el servidor no habilita Medicamentos para la cuenta, el flujo captura el estado
  "Control de medicamentos no disponible" y no falla en las pestañas.
