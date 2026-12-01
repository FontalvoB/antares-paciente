# KAN-159 · QA de signos vitales

La app guarda las capturas de una cuenta conectada en la API. El modo demo
sigue siendo local. Una cuenta conectada recupera su historial, importa el
registro previo del dispositivo de forma idempotente y solo retira la copia
local después de confirmarla. La preferencia de unidad no escribe mediciones.
Publicar primero la migración y la API, luego la app. El build acepta
`VITE_WELLNESS_VITALS_API_ENABLED=false` si se necesita conservar el flujo
local mientras el servidor todavía no ofrece el contrato.

## Ejecutar

Con las dependencias de la app y los navegadores de Playwright instalados:

```sh
npx playwright test --config e2e/playwright.kan159.config.mjs --grep @regression
```

Para aceptación, levantar la API con PostgreSQL aislado. Aplicar primero
las migraciones del backend hasta `20261126140856_AddMotor365PauseDays`,
sembrar con `scripts/qa/kan-159/seed.sql` del backend y aplicar la migración
de KAN-159. Los fixtures fijos usan el 26–27/11/2026. Si esas fechas ya no
están en los últimos siete días del perfil de ensayo, mover juntas las
fechas del SQL y de Playwright, manteniendo los cortes del calendario.

```sh
# COP_KAN159_JWT debe coincidir con Jwt:Secret de la API desechable
# y Jwt:Issuer debe ser kan159-local.
COP_KAN159_API_URL=http://127.0.0.1:55362 \
  npx playwright test --config e2e/playwright.kan159.config.mjs --grep '@acceptance|@contract'
```

La configuración arranca Vite en 127.0.0.1:53159. Se puede usar una instancia
existente con `COP_KAN159_APP_URL` (solo loopback). Para el ensayo sin
simulación de sesión, iniciar también Auth y Gateway, sembrar un paciente
de desarrollo y dirigir Vite al Gateway. Utilizar el usuario de ensayo
`kan159@example.test` del seed y su contraseña de la configuración local:

```sh
# Exportar COP_KAN159_BROWSER_EMAIL y COP_KAN159_BROWSER_PASSWORD antes de ejecutar.
COP_KAN159_APP_URL=http://127.0.0.1:53160 \
  npx playwright test --config e2e/playwright.kan159.config.mjs --grep @browser --project chromium --headed
```

### Dispositivos simulados, sin iPhone ni reloj

```sh
npx playwright test --config e2e/playwright.kan159-devices.config.mjs --workers=2
```

La configuración monta las pantallas y proveedores reales de dispositivos
en una página exclusiva de QA. No reactiva las rutas retiradas del mapa de
producción. Simula las respuestas del puente Apple Health, el transporte
GATT de un R88 y la sesión/API en loopback. Los datos pasan por la lectura,
normalización, sincronización y vista de signos vitales reales de la app.
No requiere credenciales, servidor externo ni base de datos.

## Qué cubre cada ejecución

- **Regresión**. Ocho tipos, presión de dos valores, revisiones por día,
  corte de día en Bogotá, orden por instante de captura y unidades.
- **Aceptación real**. Persistencia en contexto limpio del titular,
  aislamiento de otra cuenta, lectura clínica histórica, migración local e
  idempotencia tras perder la respuesta de guardado. El día del historial
  corresponde al perfil (Bogotá) aunque el dispositivo siga en el día
  anterior (Honolulu). Inicio de sesión sintético con JWT válido para la
  API local en estas pruebas. La guarda de tendencia con lecturas de cuenta
  tiene su propio [ensayo KAN-161](KAN-161-VITALS-TRENDS.md).
- **Contrato real**. Ocho escrituras y lecturas de vuelta con valores
  canónicos, procedencia, hora, dispositivo y nota.
- **Navegador visible**. Gateway/Auth reales, historial migrado, validación
  de presión, guardado con nota y persistencia de valores al cambiar
  unidades y recargar.
- **Dispositivos simulados**. Apple Health no lee sin consentimiento de
  origen, incluso si se retira mientras responde el permiso nativo. Los
  envíos a vitales respetan la aceptación y el retiro de permisos. Los pasos
  y el sueño se guardan en sus unidades canónicas.
  Una respuesta perdida se reintenta con el mismo ID y fecha sin duplicar
  la captura. El controlador procesa una trama R88 y conserva frecuencia
  cardíaca, saturación, ambos valores de presión, origen, dispositivo y
  hora. Se verifica el aislamiento al cambiar de titular, incluso si el
  JWT se renueva mientras la vista conserva datos de la cuenta anterior.

Se guardan capturas y trazas de fallos en `test-results/kan159/`. La
suite de dispositivos escribe en `test-results/kan159-devices/`. Ambas
usan datos sintéticos.

## Verificación previa a la salida

El iPhone y el wearable físicos no bloquean la cobertura de KAN-159.
Cuando un build distribuible vuelva a exponer esas funciones, hacer un
smoke test físico para confirmar permisos nativos, conexión y captura real.
Verificar una lectura de Apple Health y otra por Bluetooth con su origen y
hora, y comprobar que retirar el permiso impide envíos nuevos. Playwright
con mocks no confirma HealthKit, entitlements, emparejamiento ni firmware.

La reconciliación del inventario histórico con datos representativos de un
entorno autorizado sigue siendo una comprobación independiente.
