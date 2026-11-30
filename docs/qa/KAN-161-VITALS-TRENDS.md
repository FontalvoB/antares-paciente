# KAN-161 · Tendencias de signos vitales

## Confirmación pendiente del profesional

La lista siguiente es una hoja de revisión, no un criterio clínico ni una
aprobación. Completar y firmar una regla por medición, o indicar explícitamente
que debe permanecer sin clasificación. Las ventanas de historial de 7, 30 y
90 días no son ventanas de cálculo. Los datos sintéticos de QA no definen
umbrales ni direcciones.

| Medición (unidad canónica) | Ventana y lecturas comparables | Cálculo y dirección deseable | Umbral mínimo en unidad canónica | Mínimo de registros (≥3) |
| --- | --- | --- | --- | --- |
| Frecuencia cardíaca (bpm) | — | — | — | — |
| Presión arterial (mmHg) | — | — | — | — |
| Saturación de oxígeno (%) | — | — | — | — |
| Pasos (conteo) | — | — | — | — |
| Sueño (h) | — | — | — | — |
| Peso (kg) | — | — | — | — |
| Temperatura (°C) | — | — | — | — |
| Glucosa (mg/dL) | — | — | — | — |

En presión arterial, especificar cómo se combinan sistólica y diastólica
si no se mueven en la misma dirección. Para cada regla habilitada, dejar un
ejemplo reproducible en el límite del umbral y otro con datos insuficientes,
junto con una explicación para el paciente en lenguaje no clínico.

- **Profesional y firma** `____________________`
- **Fecha y versión de las reglas** `____________________`

Adjuntar el documento firmado al [ticket KAN-161](https://diomedescerda.atlassian.net/browse/KAN-161).
La aprobación de producto de la mitigación no sustituye esa firma.

## Qué se comprueba antes de la firma

La vista conserva la gráfica, el historial y el origen de las lecturas.
Con cero días queda vacía. Con uno o dos muestra «No hay datos suficientes
para mostrar una tendencia», aunque ese día tenga varias lecturas. Con tres
o más muestra «Tendencia no disponible» y aclara que la gráfica no da un
diagnóstico ni una alerta médica. No aparece una categoría para ninguna
de las ocho mediciones. La app no calcula categorías.

El ensayo de cuenta escribe capturas sintéticas en la API y carga el
historial en un navegador nuevo, sin sembrar registros en almacenamiento
local. Las sesiones son sintéticas, pero las peticiones de signos vitales
llegan al backend y a PostgreSQL. Se comprueba en español e inglés, con
Chromium y WebKit. Esto no verifica un algoritmo clínico.

## Repetir el ensayo

1. Preparar una base PostgreSQL local y desechable llamada
   `copp_review_kan161`. Crear el rol local `app_user` sin inicio de sesión
   si no existe y aplicar las migraciones de Auth y del backend, incluida
   la del registro de vitales de KAN-159.
2. Cargar `e2e/fixtures/kan161-patients.sql` mediante `psql` en esa base.
   El fixture crea dos titulares sintéticos, uno reservado para lecturas y
   otro para el estado vacío. Usar una base nueva al repetir en otro día.
3. Levantar la API local con `Jwt:Issuer=kan159-local` y un secreto
   desechable. Exportar el mismo secreto como `COP_KAN159_JWT`. Desde el
   repositorio de la app, con las dependencias y los navegadores instalados:

   ```sh
   COP_KAN159_API_URL=http://127.0.0.1:55362 \
     npx playwright test --config e2e/playwright.kan159.config.mjs --grep @trend-guard
   ```

La prueba de datos locales, independiente del backend, sigue en
`npm run test:e2e:vitals`. Tras la firma quedarán por implementar la
evaluación server-side de la versión aprobada y sus pruebas app → API,
incluidos el umbral exacto y el mínimo de registros de cada regla.
