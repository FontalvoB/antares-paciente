# KAN-173 · Matriz E2E de bienestar

La matriz web usa la app de esta rama en Vite, un viewport de 390 × 820 y datos sintéticos. Chromium y WebKit corren los mismos casos en ES (Bogotá) y EN (Madrid). Los flujos nativos usan las compilaciones y cuentas de QA de cada plataforma.

**Estados.** Automatizado significa que hay una prueba ejecutada y una aserción correspondiente. Manual significa que queda un procedimiento por ejecutar. Bloqueado identifica una dependencia del entorno o del producto. El resultado de la ejecución se registra por separado del estado.

## Web

Los identificadores de esta tabla están en [kan173-matrix.spec.mjs](../../e2e/kan173-matrix.spec.mjs). Los contratos simulados y los registros de escrituras están en [kan173.mjs](../../e2e/fixtures/kan173.mjs).

| Caso | Plataforma | Idioma | Estado | Evidencia y criterio |
| --- | --- | --- | --- | --- |
| Activación y registro | Chromium, WebKit | ES, EN | automatizado | KAN173-01. Verificación OTP interceptada, contacto, aceptación, contraseña y entrada al objetivo. La cuenta y el OTP son sintéticos. |
| Objetivo y plan | Chromium, WebKit | ES, EN | automatizado | KAN173-01. Objetivo ingresado por UI, generación local y entrada a Tu Plan con contador de 365. Motor simulado. |
| Ejercicio | Chromium, WebKit | ES, EN | automatizado | KAN173-01. Inicio, temporizador, cancelación de SOS durante la sesión y finalización. Aserción del paso enviado. |
| Dieta | Chromium, WebKit | ES, EN | automatizado | KAN173-01. Registro de desayuno del menú del Motor y aserción del paso enviado. |
| Vitales, kg/lb y °C/°F | Chromium, WebKit | ES, EN | automatizado | KAN173-01. Guarda 72 kg y 37 °C, verifica 158,73/158.73 lb y 98,6/98.6 °F, y vuelve al historial tras recargar. |
| Mediciones offline | Chromium, WebKit | ES, EN | automatizado | KAN173-01. Capturas y lectura sin conexión con el ledger local habilitado por la configuración compartida con KAN-161. |
| Sincronización automática de nuevas mediciones offline con API habilitada | Web | ES, EN | bloqueado | `WellnessVitals` intenta enviar la captura directamente y conserva el identificador de reintento en memoria. La importación al conectar cubre el ledger previo. Falta verificar un mecanismo de cola persistente para nuevas capturas en modo API. |
| Check-in offline y sincronización | Chromium, WebKit | ES, EN | automatizado | KAN173-01. Verifica pendiente antes de reconectar, confirmación después y un único PUT contra el Motor simulado con el cuerpo esperado. |
| Cofre | Chromium, WebKit | ES, EN | automatizado | KAN173-01. Bloqueado hasta cuatro pasos. Apertura, confirmación y bloqueo del cofre del día siguiente. El protocolo actual exige abrir el cofre para mostrar el CTA de cierre. |
| Medianoche del plan, contador 365 y racha | Chromium, WebKit | ES, EN | automatizado | KAN173-01. Fechas de cierre 29 → 30 de noviembre, contador 1 → 2, protocolo reiniciado y racha histórica de un día. El reloj del navegador cruza la medianoche de `America/Bogota` o `Europe/Madrid`. El día del Motor es una respuesta simulada y el frontend calcula la racha histórica a partir del cierre recibido. |
| Cambio de zona con datos reales, racha actual y límite día 365 | Web | ES, EN | manual | Con un plan de staging y corte conocido, revisar el día de cuenta desde otra zona, observar un cierre a ambos lados del corte y verificar racha vigente y transición 364 → 365. Pendiente. |
| Edad, IMC, PAR-Q, NQS y términos | Chromium, WebKit | ES, EN | automatizado | KAN173-02. Menor de edad, IMC bajo con meta de déficit, «Sí» sin confirmación profesional en cada cuestionario y términos sin aceptar. Verifica el bloqueo visible y la generación deshabilitada con IMC bajo. |
| SOS en pantallas del recorrido | Chromium, WebKit | ES, EN | automatizado | KAN173-01/03/04. Plan, protocolo, ejercicio antes y durante la sesión, dieta, vitales, cierre, Año 365, Perfil, Comunidad, Medicamentos, preferencias, privacidad y cambio de objetivo. Verifica apertura y cancelación. La disponibilidad en registro inicial depende del contacto de emergencia y queda como caso manual. |
| SOS en registro y evaluaciones, overlays del sistema y entrega real | Web | ES, EN | manual | Comprobar disponibilidad con contacto en registro y evaluaciones y foco con overlays. Entrega y llamada solo en entorno controlado. Pendiente. KAN173-01/02 comprueban la ausencia antes de autenticarse. |
| Accesibilidad web | Chromium, WebKit | ES, EN | automatizado | KAN173-01/02. Roles, nombres, foco de error y éxito, activación del radio por teclado y contraste ≥ 4,5:1 de la cabecera del check-in sobre su tarjeta. |
| Contraste y teclado exhaustivos | Web | ES, EN | manual | Inspeccionar CTA, chips, foco y estados de error y deshabilitado. Completar recorridos con Tab, Shift+Tab, Enter y Espacio. Pendiente. |
| Comunidad | Chromium, WebKit | ES, EN | automatizado | KAN173-03. Entrada desde Perfil, feed sin reto del día, control Publicar visible y regreso al origen. GraphQL simulado. |
| Medicamentos | Chromium, WebKit | ES, EN | automatizado | KAN173-03. Entrada desde Perfil, inventario e historial, y regreso al origen. Permisos y cuenta vacía simulados. |
| Reloj | Web | ES, EN | bloqueado | El shell de este checkout no monta `WearablePage` para el destino `bt`. El historial de vitales con fuente Reloj de KAN-161 constituye un caso distinto. |

## iOS y Android

Maestro no puede inspeccionar la jerarquía profunda del WebView de este entorno. Los YAML se revisaron estáticamente. Los selectores y resultados nativos quedan pendientes de comprobar en una compilación y dispositivo compatibles con la inspección.

| Caso | Plataforma | Idioma | Estado | Evidencia y procedimiento |
| --- | --- | --- | --- | --- |
| Activación, términos y llegada al objetivo | iOS, Android | ES, EN | bloqueado | [activacion.yaml](../../.maestro/kan173/activacion.yaml), cuenta nueva de QA y OTP vigente. |
| Objetivo y compuertas de edad, IMC y seguridad | iOS, Android | ES, EN | manual | Entrar al objetivo desde activación, repetir KAN173-02 y comprobar que el CTA final permanece deshabilitado. Pendiente. |
| Ejercicio y SOS en sesión | iOS, Android | ES, EN | bloqueado | [sesion-y-sos.yaml](../../.maestro/kan173/sesion-y-sos.yaml). Usar emulador o simulador de QA con un plan activo. |
| Dieta y Año 365 | iOS, Android | ES, EN | bloqueado | [dieta-y-calendario.yaml](../../.maestro/kan173/dieta-y-calendario.yaml). Registra una comida y abre el calendario. |
| Vitales, kg/lb y °C/°F | iOS, Android | ES, EN | bloqueado | [vitales.yaml](../../.maestro/kan173/vitales.yaml). Usar historial de QA y verificar el cambio de unidad. |
| Protocolo, cofre y cierre | iOS, Android | ES, EN | bloqueado | [protocolo-y-cierre.yaml](../../.maestro/kan173/protocolo-y-cierre.yaml). Requiere un día sin pasos registrados. |
| Check-in y mediciones offline, reconexión y persistencia | iOS, Android | ES, EN | manual | Con plan sincronizado, desactivar la conexión, cerrar el día y guardar una medición. Cerrar y reabrir la app, reconectar y comprobar la persistencia y unicidad en staging. Pendiente. |
| Zona horaria, racha y día siguiente | iOS, Android | ES, EN | manual | Repetir con plan de Bogotá y Madrid, hora del dispositivo controlada y corte de cuenta conocido. Comparar fecha, cofre, racha y contador tras reanudar. Pendiente. |
| SOS desde cada pantalla y superposición | iOS, Android | ES, EN | manual | Repetir apertura y cancelación en las pantallas recorridas por Playwright, con foco en sesión activa y overlays. Pendiente. |
| VoiceOver, TalkBack, contraste y teclado virtual | iOS, Android | ES, EN | manual | Activar el lector correspondiente. Revisar anuncios del SOS, etiquetas, orden de foco, contraste y acceso al CTA con teclado virtual abierto. Pendiente. |
| Comunidad y medicamentos | iOS, Android | ES, EN | bloqueado | [regresion.yaml](../../.maestro/kan173/regresion.yaml). Reutiliza acceso y Perfil de KAN-135. Cámara y envíos reales quedan pendientes de prueba manual. |
| Reloj y BLE | iOS, Android | ES, EN | bloqueado | Falta el destino activo en este shell y un wearable compatible para probar emparejamiento, medición y sincronización. |

## Ejecución

Windows, desde la raíz del repositorio. `npm run test:e2e:vitals` ejecuta KAN-161 y KAN-173 con la configuración existente que usa CI. `npm run test:e2e:vitals -- --grep KAN-173` filtra la matriz.

Para preparar Maestro, seleccionar primero ES o EN en la app de QA, usar una cuenta de prueba y ejecutar un YAML a la vez. Los app IDs son `com.coppadresd.mobile` en iOS y `com.coppadresd.app` en Android. Pasar `APP_ID`, `MAESTRO_EMAIL` y `MAESTRO_PASSWORD` mediante `-e`. Para activación se pasan además `QA_DOCUMENT`, `QA_MASKED_CONTACT`, `QA_OTP` y `QA_EMERGENCY_PHONE`. Usar simuladores aislados sin salida de llamadas para las pruebas de SOS.

```text
maestro test -e APP_ID=com.coppadresd.app .maestro/kan173/vitales.yaml
```

El parámetro de plataforma sigue la sintaxis de [Maestro para variantes de app ID](https://docs.maestro.dev/extra-materials/troubleshooting/faq).

## Informe de ejecución · 30 de noviembre de 2026

| Comprobación | Resultado |
| --- | --- |
| `npm run test:e2e:vitals -- --reporter=line --workers=4 --fully-parallel` | 24/24 aprobadas en la ejecución final, 16 de KAN-173 y 8 de KAN-161 |
| KAN173-01 · Recorrido, unidades, offline y cambio de día | 4 aprobadas en Chromium/WebKit × ES/EN |
| KAN173-02 · Compuertas del objetivo | 4 aprobadas en Chromium/WebKit × ES/EN |
| KAN173-03 · Comunidad, Medicamentos y regreso a Perfil | 4 aprobadas en Chromium/WebKit × ES/EN |
| KAN173-04 · SOS en preferencias, privacidad, Año 365 y cambio de objetivo | 4 aprobadas en Chromium/WebKit × ES/EN tras incluir el consentimiento de Año 365 |
| KAN-161 · Regresión de tendencias | 8 aprobadas en la misma configuración Playwright |
| `npm test` | 2.239 pruebas aprobadas en 272 archivos |
| `npm run lint`, `npm run build` y `npm run i18n:check` | Código de salida 0 |
| `npm run test:e2e:journey` | Falló la aserción separada de estatura en EN descrita abajo |
| Maestro | 11 YAML y referencias `runFlow` revisados con PyYAML. Ejecución en iOS y Android bloqueada por el WebView |

## Hallazgos

- El recorrido EN registró una clave faltante en runtime para el aviso de Apple Health en Privacidad y datos. El escáner estático de i18n reportó cero claves faltantes. [WellnessPrivacy.tsx](../../src/features/wellness/privacy/WellnessPrivacy.tsx)
- El botón del cofre usa «Seguir» en ES y se muestra como «Follow» en EN. [WellnessProtocol.tsx](../../src/features/wellness/protocol/WellnessProtocol.tsx)
- La prueba separada `test:e2e:journey` falló al cambiar a EN. Esperaba la descripción accesible métrica «1.65 m = 165 cm» y encontró el campo «Height (in)» con descripción vacía. El script, el manifiesto y `src/` coinciden con la base `2e1fc19`. [test-paid-journey-ui.mjs](../../scripts/test-paid-journey-ui.mjs#L127)
- El alta de vitales con API habilitada necesita una comprobación de persistencia offline antes de considerarla cubierta. El recorrido web usó el modo local. [WellnessVitals.tsx](../../src/features/wellness/vitals/WellnessVitals.tsx)
- Reloj requiere que el shell vuelva a exponer el destino `bt` para poder ejecutar su regresión. [App.tsx](../../src/App.tsx)
