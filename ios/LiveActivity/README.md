# Actividad en vivo · simulador iOS 17 o posterior

El proyecto normal y su esquema de archivo permanecen intactos. Solo la copia generada dentro de `ios/DerivedData-agent/live-preview` incluye la extensión y el puente de Capacitor. El generador requiere la gema local `xcodeproj`, las dependencias instaladas y los recursos de Capacitor del workspace.

Desde la raíz, con el UDID del simulador grande asignado en `UDID`, ejecutar en orden y con un límite de tiempo.

```sh
npm run build
ruby scripts/ios-live-preview.rb
AGENT_NAME=ios-exercise /Users/fyatech/Documents/CoppAdresd/orchestration/xcode-slot.sh xcodebuild \
  -project ios/DerivedData-agent/live-preview/ios/App/App.xcodeproj \
  -scheme App -configuration Debug -destination "platform=iOS Simulator,id=$UDID" \
  -derivedDataPath ios/DerivedData-agent/live-build \
  -clonedSourcePackagesDirPath "$PWD/ios/DerivedData-agent/SourcePackages" -skipPackageUpdates -jobs 2 build
xcrun simctl install "$UDID" ios/DerivedData-agent/live-build/Build/Products/Debug-iphonesimulator/App.app
xcrun simctl launch "$UDID" ai.agenticwellness.app
```

- En Ejercicio, iniciar una sesión y volver a la pantalla de inicio del sistema. Expandir Dynamic Island o consultar la pantalla bloqueada. Comprobar el movimiento actual, el reloj y el siguiente movimiento. Pausar, continuar y volver a la app. Terminar la actividad guarda el progreso en pausa. Solo completar la sesión en la app concede puntos.
- En Medicación, elegir mostrar la hora de la siguiente toma pendiente de hoy. Pausar oculta la hora y continuar conserva el horario original. Terminar cierra el aviso. La toma se confirma únicamente en la app.
- Ambas actividades están vinculadas a la vista que las originó. Salir de ella cierra su actividad. El sistema puede suprimirlas si están desactivadas. No hay token de push ni envío de datos a un servidor desde el widget.

Antes de incorporar la extensión al producto, seguir los pasos de F2-A3 en BLOCKERS.md y retirar el comando de pruebas `previewControl`.

## Evidencia del 13 de diciembre de 2026

Prueba en agent-ex-large con datos sintéticos a través del puente de Capacitor. El aviso de la toma conservó las 6:32 p. m. tras pausar y reanudar. La sesión mostró «Movilidad articular», su reloj y «Siguiente · Bicicleta estática». El control de salida de Dynamic Island dejó la actividad inactiva según ActivityKit. La pausa y la reanudación se comprobaron también en la pantalla bloqueada. Las pruebas de React cubren por separado el enlace con la vista y el caso sin plugin.

Capturas locales en `screenshots/2026-12-13/` con prefijo `live-` y sufijo `-large-light.png`. Usar `axe screenshot` en la vista compacta o expandida porque `simctl io screenshot` puede omitir la capa de Dynamic Island.

- `exercise-compact-despues`, `exercise-island-despues`, `exercise-lock-despues`, `exercise-pause`, `exercise-resume`.
- `dose-lock-despues`, `axdose` (en pausa), `dose-island-despues` (reanudada).
