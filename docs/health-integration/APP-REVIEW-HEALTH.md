# App Review y privacidad — lectura de Apple Health / Health Connect (1.0)

> **Actualizado con AWA-153 fase 1 (17-12-2026, aprobada por Luis).** La app lee también presión
> arterial, oxígeno en sangre, peso, temperatura y glucosa, y lleva las 8 métricas de Vitales a
> `PUT /api/v1/me/vitals` con el origen «Apple Salud». **D3 queda revertida; D4 sigue vigente:** la
> lectura ocurre solo con la app en primer plano, sin `background-delivery` ni `UIBackgroundModes`.
> La entrada nueva es Perfil › Conexiones › «Apple Salud».

> **Corregido el 23-12-2026.** Este borrador decía que los datos de salud no se envían a proveedores
> de IA, y no es exacto. El aviso de IA de la app y la política publicada declaran que, si el usuario
> acepta la privacidad de IA, Vita puede usar pasos, distancia, energía activa y sueño (D10 lo
> permite si el aviso lo declara; ver el hallazgo H3 en [CODE-REVIEW.md](CODE-REVIEW.md)). En la app
> actual, lo único de Apple Health que puede llegar a la IA es el total de pasos del día, por la
> lectura de pantalla durante una llamada de voz: la pantalla que subía los totales diarios está
> retirada (§2). Las demás lecturas de Salud no llegan a la IA.

> Uso interno. No promete aprobación: describe estrategia, textos y riesgos. Los textos finales de
> App Store Connect viven en `../docs/app-review/2026-11-21/` (raíz del workspace); este documento
> **no los modifica**, indica qué habría que ajustar allí.

## 1. Mensaje central

- La versión 1.0 **no se conecta a ningún hardware**: no hay Bluetooth, no hay emparejamiento, no hay `UIBackgroundModes`. `[[CONFIRMAR: build final sin plugin BLE inicializado, sin NSBluetooth*UsageDescription y sin bluetooth-central]]`
- Si el usuario lo autoriza, la app **lee** de Apple Health (HealthKit) en iOS / Health Connect en Android los datos que su accesorio de bienestar ya guardó allí.
- **Solo lectura**; la app no escribe en HealthKit/Health Connect.
- Es opcional: el programa funciona completo con registro manual.

## 2. Qué datos lee y para qué

| Tipo                          | HealthKit (orientativo)  | Health Connect (orientativo) | Uso en la app                  |
| ----------------------------- | ------------------------ | ---------------------------- | ------------------------------ |
| Pasos                         | `stepCount`              | `Steps`                      | Meta diaria de actividad       |
| Distancia                     | `distanceWalkingRunning` | `Distance`                   | Resumen de actividad           |
| Energía activa                | `activeEnergyBurned`     | `ActiveCaloriesBurned`       | Resumen de actividad           |
| Frecuencia cardíaca           | `heartRate`              | `HeartRate`                  | Tendencia diaria (estimación)  |
| Frecuencia cardíaca en reposo | `restingHeartRate`       | `RestingHeartRate`           | Tendencia semanal (estimación) |
| Sueño                         | `sleepAnalysis`          | `SleepSession`               | Hábitos de descanso; Vitales (horas por noche) |
| Presión arterial (AWA-153)    | `bloodPressureSystolic`, `bloodPressureDiastolic` (correlación `bloodPressure`) | — | Vitales, cada lectura |
| Oxígeno en sangre (AWA-153)   | `oxygenSaturation`       | —                            | Vitales, cada lectura (%)      |
| Peso (AWA-153)                | `bodyMass`               | —                            | Vitales, cada lectura (kg)     |
| Temperatura (AWA-153)         | `bodyTemperature`        | —                            | Vitales, cada lectura (°C); la temperatura de muñeca no se pide |
| Glucosa (AWA-153)             | `bloodGlucose`           | —                            | Vitales, cada lectura (mg/dL)  |

En Vitales, la frecuencia cardíaca se resume a la lectura más reciente de cada hora y los pasos van
como total diario. Cada tipo que se pide se ve en una pestaña de Vitales (5.1.1, minimización).

`[[CONFIRMAR: identificadores reales que solicita codex vía @capacitor/health-fitness v8; eliminar filas no solicitadas]]`.
D3 (no leer SpO2, presión, glucosa ni temperatura) quedó **revertida** por AWA-153. Siguen fuera ECG,
registros clínicos y temperatura de muñeca. Android (Health Connect) no cambia en esta fase.

Destino de los datos: **backend propio** (AWS), con HTTPS y ligados a la cuenta. Hay dos rutas, y hoy
los datos de Salud solo viajan por la primera:

1. **Vitales** (iOS, AWA-153): cada lectura va a `PUT /api/v1/me/vitals`, con el UUID de la muestra
   de Salud como ID (idempotente). Se descarga y se borra con las herramientas de Privacidad y con
   la eliminación de cuenta. El lector de Vita en el backend **no** usa este registro
   (`VitaClinicalReader` usa `clinical_measurements`). Aun así, una vez hecho el paso de signos
   vitales, su fila en el protocolo diario muestra el total de pasos del día, y Vita puede leerla en
   pantalla durante una llamada de voz.
2. **Totales diarios para Vita** (hoy no recibe datos de Salud):
   `POST /api/v1/program/me/device-metrics` guarda pasos, distancia, energía activa y sueño en
   `clinical_measurements` (origen `device`), y Vita lee lo que llegue ahí si el usuario acepta la
   privacidad de IA. La única pantalla que enviaba a esa ruta los datos de Apple Health o Health
   Connect (`health-accessory`) está retirada, así que hoy no se envía nada de esas dos fuentes, ni
   en iOS ni en Android.

Compromisos (deben ser verdad en código y política):

- No se usan para publicidad, marketing ni minería de datos basada en uso.
- No se venden ni se comparten con data brokers.
- No se guardan en iCloud.
- **IA** (Anthropic, OpenAI, ElevenLabs). Declarado: con la privacidad de IA aceptada, Vita puede
  usar pasos, distancia, energía activa y sueño. Hoy: solo puede llegar el total de pasos del día,
  por la lectura de pantalla en una llamada de voz (ruta 1). Las demás lecturas de Salud no se envían
  a proveedores de IA. El aviso de IA y la política deben declarar cada tipo que llegue a la IA (D10).
- El usuario puede revocar en Ajustes > Salud > Acceso a datos y dispositivos (iOS) o Health Connect > Permisos de apps (Android).

## 3. Borrador de nota para el revisor (EN, para el campo Notes)

Ajustar en `NOTAS-REVISION-ASC.md` cuando se apruebe. Límite total del campo: 4000 caracteres.

```
HEALTH DATA / NO CONNECTED HARDWARE
Version 1.0 does not connect to any hardware accessory. All Bluetooth functionality has been
removed from this build. Instead, with the user's explicit permission, the app READS (read-only,
no writes) a small set of wellness data that the user's own wearable app has already saved to
Apple Health: steps, distance, active energy, heart rate, resting heart rate, sleep, blood
pressure, blood oxygen, weight, body temperature and blood glucose. Each type is shown in its own
tab of the Vitals screen, labeled "Apple Health", next to manual entries. Readings happen only while
the app is open (no background delivery). The app shows no diagnosis and no alerts by value; Vitals
keeps the notice that readings are informational and do not replace a health professional.
This data is not used for advertising, marketing or data mining, and it is not sold or stored in
iCloud. Users can revoke access at any time in Settings > Health > Data Access & Devices.
The feature is optional; the program works fully with manual logging.

AI AND HEALTH DATA
If the user also accepts AI privacy, the in-app assistant (Vita) may use steps, distance, active
energy and sleep to personalize its answers, through third-party AI providers (Anthropic, OpenAI,
ElevenLabs). The other Health readings are not sent to AI providers. AI features are optional and
can be declined; the app works without them.

HOW TO TEST (no hardware needed)
1. Open the Health app > Browse, and add data for today with "Add Data": Heart Rate 72,
   Blood Pressure 120/80, Blood Oxygen 98 %, Steps 1000, Weight 70 kg, Body Temperature 36.6 °C,
   Blood Glucose 95 mg/dL, and a Sleep entry for last night.
2. Sign in to Copp Adresd with the demo account above.
3. Go to Profile > Connections > Apple Health and tap "Connect".
4. Enable the categories in the Health sheet and tap Allow.
5. Open Profile > Vital signs. Each reading appears once, labeled "Apple Health".
   Closing and reopening the app does not duplicate them.
If no data was added in step 1, Vitals stays empty and manual logging is available.
The same flow works on iPad (iPadOS 17+, Health app available).
```

Pegar el bloque «AI AND HEALTH DATA» solo con una build cuyo texto de permiso de Salud ya esté
corregido (§7).

`[[CONFIRMAR: textos de botones finales en inglés coinciden con COPY-ES-EN.md; cuenta demo con idioma EN]]`

## 4. Cómo probar sin hardware

**iOS / iPadOS (17+)**

1. App Salud > Explorar > **Añadir datos** en cada tipo: frecuencia cardíaca, presión arterial, oxígeno en sangre, pasos, sueño, peso, temperatura y glucosa.
2. Abrir Copp Adresd > Perfil > Conexiones > **Apple Salud** > Conectar > Permitir.
3. Esperado: Perfil › Signos vitales muestra cada lectura una vez, con origen «Apple Salud». Al cerrar y abrir la app no se duplica. Para probar vacío: no añadir datos o desactivar el permiso en Ajustes > Salud.
4. Simulador: HealthKit funciona en el simulador de iOS; añadir datos en la app Salud del simulador.

**Android (13 / 14+)**

1. Android 13: instalar Health Connect desde Play Store. Android 14+: viene integrado.
2. Añadir datos: Health Connect no ofrece entrada manual en todas las versiones; usar una app que escriba (p. ej. Google Fit/Fitbit/Samsung Health) o la app de pruebas **Health Connect Toolbox** de Google. `[[CONFIRMAR: herramienta usada por QA]]`
3. Abrir Copp Adresd > Conectar > Autorizar lectura > Permitir.
4. Probar también: denegar dos veces, revocar desde Health Connect, desinstalar Health Connect (Android 13).

## 5. Relación con las guías de App Store

| Guía             | Qué exige                                                                                                                                                   | Cómo se cubre / qué falta                                                                                                                                                              |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1.4.1**        | Apps de salud que pueden dar datos inexactos; hardware conectado necesita documentación.                                                                    | Sin hardware conectado. Datos presentados como lecturas de terceros, sin rangos clínicos, diagnóstico ni alertas por valor; Vitales conserva el aviso «informativo, no reemplaza…». **AWA-153 suma presión, SpO2, glucosa y temperatura (D3 revertida): reabre la revisión 1.4.1**; dar un dato de prueba por tipo (§3).                             |
| **2.1**          | App completa y probable por el revisor.                                                                                                                     | Instrucciones de prueba sin hardware (§3/§4). Cuenta demo funcional. Estado vacío con salida manual.                                                                                   |
| **2.5.1**        | HealthKit solo para su propósito, y la integración debe identificarse claramente en la UI y en el texto de marketing.                                       | UI nombra "Apple Health". **Falta**: la descripción de App Store hoy habla de "accesorio por Bluetooth"; debe cambiar a "lee datos de Apple Health con tu permiso". Ver §7.            |
| **5.1.1 (i–ii)** | Política de privacidad accesible; consentimiento; minimización; datos solo para el propósito declarado.                                                     | Pre-permiso con lista exacta de datos y propósito; solo los tipos que se muestran. Política debe incluir la sección HealthKit (§6). Etiquetas de privacidad de App Store actualizadas. |
| **5.1.2 (i)**    | Divulgar y obtener permiso explícito antes de compartir datos personales con terceros, incluida IA de terceros.                                             | Con la privacidad de IA aceptada, Vita puede usar pasos, distancia, energía activa y sueño: el aviso de IA y la política lo declaran (D10). El envío al backend propio se declara en la política. Un tipo nuevo se declara antes de que llegue a la IA. |
| **5.1.2 (vi)**   | Datos de HealthKit no pueden usarse para marketing, publicidad ni minería de datos por uso, ni por terceros.                                                | Compromiso explícito en política, plist y UI (`hc.privacy.body`).                                                                                                                      |
| **5.1.3 (i)**    | Datos de salud no se usan ni divulgan a terceros para publicidad/marketing; solo para mejorar la gestión de la salud/bienestar o investigación con permiso. | Uso limitado a mostrar el progreso del programa y, con la privacidad de IA aceptada, a personalizar las respuestas de Vita.                                                            |
| **5.1.3 (ii)**   | No escribir datos falsos o inexactos en HealthKit; no guardar información personal de salud en iCloud.                                                      | Solo lectura (D1). `[[CONFIRMAR: ningún dato de salud en iCloud/CloudKit/backup en la nube de Apple]]`                                                                                 |

Etiquetas de privacidad (App Privacy en ASC): declarar **Health & Fitness → Health / Fitness**, uso "App Functionality", vinculado a la identidad si va al backend, **no tracking**. `[[CONFIRMAR: según destino de §2]]`.
Google Play: formulario de declaración de permisos de Health Connect y Data safety. `[[CONFIRMAR: responsable y estado]]`.

## 6. Texto mínimo para la política de privacidad

Añadir a la política publicada (ES/EN). `[[CONFIRMAR: URL de la política y quién la publica]]`.

**ES**

> **Datos de Apple Health y Health Connect.** Si lo autorizas, Copp Adresd lee de Apple Health
> (iOS) o Health Connect (Android) los siguientes datos que tu accesorio de bienestar u otras apps
> guardaron allí: pasos, distancia, energía activa, frecuencia cardíaca, frecuencia cardíaca en
> reposo, sueño y, en iOS, presión arterial, oxígeno en sangre, peso, temperatura y glucosa. Solo
> los leemos mientras usas la app. Copp Adresd no escribe datos en Apple Health ni en Health Connect. Usamos estos
> datos para mostrarte tu progreso y acompañar tus hábitos dentro del programa
> [[CONFIRMAR: "y para que tu equipo de acompañamiento vea tu progreso"]]. Son estimaciones y no
> se usan para diagnosticar ni tratar. Si además aceptas la privacidad de IA, Vita puede usar pasos,
> distancia, energía activa y sueño para personalizar sus respuestas, a través de los proveedores de
> IA de la sección 4. No usamos estos datos para publicidad, marketing ni minería de datos, no los
> vendemos, no los compartimos con terceros con esos fines y no los almacenamos en iCloud.
> Puedes revocar el acceso
> en cualquier momento en Ajustes > Salud > Acceso a datos y dispositivos (iOS) o en Health
> Connect > Permisos de apps (Android). [[CONFIRMAR: plazo de conservación y borrado en backend]]

**EN**

> **Apple Health and Health Connect data.** If you allow it, Copp Adresd reads from Apple Health
> (iOS) or Health Connect (Android) the following data that your wellness wearable or other apps
> saved there: steps, distance, active energy, heart rate, resting heart rate, sleep and, on iOS,
> blood pressure, blood oxygen, weight, temperature and glucose, only while you use the app. Copp
> Adresd does not write data to Apple Health or Health Connect. We use this data to show your
> progress and support your habits within the program [[CONFIRMAR: "and so your support team can
> see your progress"]]. It consists of estimates and is not used for diagnosis or treatment. If you
> also accept AI privacy, Vita may use steps, distance, active energy and sleep to personalize its
> answers, through the AI providers listed in section 4. We do not use this data for advertising,
> marketing or data mining, we do not sell it, we do not share it with third parties for those
> purposes and we do not store it in iCloud. You can revoke access at any time in Settings >
> Health > Data Access & Devices (iOS) or Health Connect > App permissions (Android).
> [[CONFIRMAR: retention period and deletion on the backend]]

Health Connect además exige que esta política sea accesible desde la pantalla de rationale (COPY §10).

## 7. Ajustes necesarios en otros documentos (no editados aquí)

- `DESCRIPCION-APP-STORE.md`: sustituir "Conectar, si quieres, un accesorio de bienestar compatible por Bluetooth…" por algo como "Leer, si lo autorizas, pasos, sueño y frecuencia cardíaca desde Apple Health (los datos que tu accesorio de bienestar ya guarda allí), como estimaciones." Mantener el bloque "no es un dispositivo médico".
- `NOTAS-REVISION-ASC.md`: añadir el bloque §3.
- `POLITICA-PRIVACIDAD-IA.md`: añadir §6 y declarar que, con la privacidad de IA aceptada, pasos, distancia, energía activa y sueño pueden formar parte del contexto enviado a la IA.
- `ios/App/App/Info.plist` (`NSHealthShareUsageDescription`): el texto del permiso no menciona distancia ni energía activa, que la app sí pide (hoy no las lee), y da a entender que Vita personaliza con todos los tipos que lista. En la próxima build, añadirlos (o dejar de pedirlos) y limitar la frase de IA a pasos, distancia, energía activa y sueño.
- Respuesta a App Review: explicar que 1.0 retira la conexión BLE (resuelve 1.4.1 y 2.1) y que la integración nueva es HealthKit de solo lectura.

## 8. Qué NO afirmar

- Que la app o el accesorio es un **dispositivo médico**, que **diagnostica, trata, cura o previene**, que da **mediciones clínicas** o que es "preciso/validado clínicamente".
- Que la app **no maneja ningún dato de salud**: sí lo hace, con permiso (HealthKit/Health Connect). Negarlo contradice las etiquetas de privacidad y el diálogo de permisos.
- Que la app **se conecta a** o **es compatible con** un anillo concreto (H59/R88 u otro) en 1.0.
- Que la app **sincroniza en segundo plano** o **monitorea continuamente**.
- Que Apple o Google **respaldan, certifican o aprueban** la app.
- Que los datos **no salen del teléfono**, si se envían al backend.
- Que los datos de salud **no llegan a la IA**: con la privacidad de IA aceptada, Vita puede usar pasos, distancia, energía activa y sueño.
- Que habrá aprobación garantizada; esta estrategia reduce el riesgo, no lo elimina.

## 9. Riesgos de revisión

| Riesgo                                                                                                                                      | Probabilidad         | Mitigación                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | ----------------------------------------------------------------------------------------------- |
| El revisor (a menudo en iPad) no tiene datos en Salud y ve la pantalla vacía → 2.1 "funcionalidad no encontrada".                           | Media                | Instrucciones de "Añadir datos" en Notes; estado vacío claro con salida manual; probar en iPad. |
| Descripción/metadatos siguen hablando de Bluetooth o del anillo → 2.3.1/2.5.1 o reabre 1.4.1.                                               | Alta si no se ajusta | §7 antes de enviar; buscar "Bluetooth", "H59", "R88", "medir" en metadatos y capturas.          |
| Restos de BLE en el binario (permisos `NSBluetooth*`, código que pide Bluetooth al arrancar) → pregunta del revisor o rechazo 2.1/5.1.1.    | Media                | Checklist de build (CHECKLIST §9).                                                              |
| Datos de salud llegan a IA de terceros sin divulgación → 5.1.2(i)/5.1.3.                                                                    | Media                | Que el aviso de IA, la política y las notas digan lo mismo (D10); ningún tipo nuevo llega a la IA sin declararlo antes. |
| AWA-153: presión, glucosa, SpO2 y temperatura se perciben como clínicas → 1.4.1.                                                               | Media                | Sin alertas ni diagnóstico; aviso de Vitales; dato de prueba por tipo en Notes (§3); política actualizada (§6). |
| Política sin sección HealthKit o etiquetas de privacidad sin Health & Fitness → 5.1.1.                                                      | Media                | §5 y §6.                                                                                        |
| La app del anillo del programa no escribe en Apple Health → usuarios reales sin datos (no es motivo de rechazo, sí de fracaso de producto). | Desconocida          | `[[CONFIRMAR]]` con el proveedor; guía honesta y registro manual.                               |
