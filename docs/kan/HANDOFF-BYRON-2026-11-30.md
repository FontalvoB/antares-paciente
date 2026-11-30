# Handoff — Inicio (Tu Plan de Bienestar) y armonización de módulos

**Para:** Byron Fontalvo (owner del repo `antares-paciente`)
**Fecha:** 2026-11-30
**Rama:** `feat/home-plan-as-home` → `dev`
**Decisión de producto:** el Inicio de la app pasa a ser la pantalla **"Tu Plan de Bienestar"**.

---

## 1. Resumen ejecutivo

La app tenía dos pantallas de inicio posibles:

- `WellnessHome` — portada actual (Vita + "Accesos rápidos" + Protocolo + Actividades + Año 365).
- `WellnessPlan` — "Tu Plan de Bienestar": Vita, tarjeta del plan con los 5 pasos, Tu Progreso,
  rejilla de módulos (Nutrición · Medicamentos · Comunidad · SOS) y compositor de Vita.

El owner aprobó **`WellnessPlan` como Inicio**. El cambio es mínimo y reversible:
`WellnessPlan` acepta `home` (oculta la flecha de volver, porque pasa a ser raíz) y `App.tsx`
la renderiza por defecto.

**Diff: 2 archivos, 3 líneas.** No se toca lógica, navegación ni endpoints.

---

## 2. Cambios en esta entrega

| Archivo                                       | Cambio                                                                                               |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `src/App.tsx`                                 | La pantalla por defecto (`default:`) renderiza `<WellnessPlan home />` en vez de `<WellnessHome />`. |
| `src/features/wellness/home/WellnessPlan.tsx` | Nueva prop `home?: boolean`; `WellnessFrame` recibe `back={!home}`.                                  |

`WellnessHome` **no se elimina**: sigue disponible para el flujo de generación pagada
(`paidJourney`), que lo invoca con `paidGeneration`.

### Por qué no se revirtió `4fbee41`

Se evaluó revertir el commit `4fbee41 feat(wellness): refresh home and add Vita composer (#69)`.
**No era el objetivo**: la pantalla aprobada no es la portada anterior, es `WellnessPlan`, que ya
existía y se abría desde "Ver todos". Revertir habría eliminado el compositor de Vita y los accesos
que el owner sí quiere conservar.

---

## 3. Estado de la armonización de módulos

Trabajo en curso (rama `feat/design-modulos`, **no incluida todavía en esta entrega**):

| Módulo       | Estado                         |
| ------------ | ------------------------------ |
| Medicamentos | **Migrado** (commit `08fbca4`) |
| Comunidad    | En curso                       |
| Nutrición    | Pendiente                      |
| Ejercicio    | Pendiente                      |
| Vitales      | Pendiente                      |
| Protocolo    | Pendiente                      |

Criterio aplicado en cada módulo: mismo lenguaje visual que el Inicio (tarjeta degradada, pill de
estado, anillos, rejilla, CTA pill), más intuitivo (título claro, acción principal visible,
estados vacío/carga/error legibles) y **sin cambios de lógica ni endpoints**.

Cada módulo se entrega con capturas **antes/después** y commit propio, para revisión incremental.

---

## 4. Auditoría y calidad

- **KAN-135** (Comunidad y Medicamentos en el mapa v5.1): revisión independiente **PASS**, 0
  bloqueantes. `lint` 0 · `i18n` 0 missing · `vitest` **2236/2236** · build OK.
  Verificado en producción en dispositivo Android real (login, Comunidad sin "Reto del día",
  Medicamentos, retorno al plan).
- **Este cambio (Inicio)**: build de producción instalado en emulador Android y validado
  visualmente contra `https://erp.agenticwellness.ai`. Diff de 3 líneas, sin lógica.

---

## 5. Cómo verificar

```bash
npm install                # el lockfile del repo está desincronizado: usar npm install, no npm ci
npm run build              # tsc -b && vite build (modo producción)
npx cap sync android
cd android && ./gradlew assembleDebug      # requiere JDK 17-22 (NO el JBR 25 de Android Studio)
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n com.coppadresd.app/.MainActivity
```

Cuenta de prueba en producción: `paciente.prueba@mediquer.com` / `Demo1234!`
(audiencia `app`). El ERP usa `admin@coppaddresd.com` (audiencia `erp`).

---

## 6. Limitaciones del entorno (verificadas, no supuestas)

1. **`npm ci` falla**: `package.json` y `package-lock.json` están desincronizados
   (faltan `@capacitor/health-fitness@1.0.3`, `@babel/core`, etc.). Usar `npm install`.
2. **Emulador Android**: solo tiene red si se arranca **en modo ventana**. Con `-no-window`
   arranca sin interfaz de red (`ip addr` solo muestra `lo`). Si el AVD está corrupto:
   `emulator -avd Pixel_9_API_35 -wipe-data`.
3. **Gradle + JDK**: el JBR de Android Studio (Java 25) rompe Gradle 8.14
   (`Unsupported class file major version 69`). Usar Adoptium **JDK 22** en `JAVA_HOME`.
   Si aparece `metadata.bin` inexistente, borrar `~/.gradle/caches/8.14.3`.
4. **Maestro MCP**: `inspect_screen` **falla** con el WebView de la app (jerarquía > 32 niveles).
   Usar capturas (`take_screenshot`) y flujos con coordenadas; para DOM, Playwright.

---

## 7. Pendientes y riesgos

| Tema                                       | Estado                                                                        |
| ------------------------------------------ | ----------------------------------------------------------------------------- |
| Armonización de los 5 módulos restantes    | En curso (rama `feat/design-modulos`)                                         |
| "Día del plan no disponible"               | Es **dato**, no diseño: la cuenta demo no tiene plan del Motor 365 asignado   |
| Productores de analítica (KAN-177)         | Backend desplegado y verificado; el cliente móvil aún no emite los 16 eventos |
| Flujos Maestro de Comunidad/Medicamentos   | Escritos en `.maestro/`; no ejecutados por la limitación del punto 6.4        |
| URLs de tiendas en el correo de bienvenida | Muestran "Próximamente" hasta tener las fichas oficiales                      |

---

## 8. Trazabilidad

- Jira: KAN-135 (Comunidad/Medicamentos), KAN-152 (auditoría de IA), KAN-177 (analítica),
  KAN-154 (catálogos), KAN-166 (baterías).
- Evidencia visual de esta entrega: `docs/qa/` y las capturas adjuntas en Jira.
- Bitácora de la operación multiagente: `.ai/operations/2026-11-30-jira-swarm/`
  (registro de tareas, agentes y evidencias).

---

## 9. Armonización de módulos — estado final

Los **6 módulos** ya siguen el lenguaje visual del Inicio:

| Módulo                   | Commit                                                    |
| ------------------------ | --------------------------------------------------------- |
| Medicamentos             | `08fbca4` (+ `bf48448` cabecera con blur al hacer scroll) |
| Comunidad                | `3459aa1` (+ `92d3eb5` limpieza sobre FAB/SOS)            |
| Nutrición (Dieta de hoy) | `9e4c62a`                                                 |
| Ejercicio                | `50f3c6b`                                                 |
| Signos vitales           | `1f7ddf6`                                                 |
| Protocolo diario         | `8dab390`                                                 |

### Patrón aplicado (reutilizable)

- **Superficie del plan**: tarjetas con degradado suave, radio grande y borde tenue
  (clase base `wh-plan-*` y el CSS compartido `wellness-plan-surface.css`).
- **Pills de estado** en cabeceras de módulo, con icono + etiqueta.
- **Anillos / barras** para progreso, con número grande y texto pequeño.
- **Rejilla de módulos** de 2 columnas con arte y copy corto.
- **CTA pill** para la acción principal, siempre visible.
- **Estados vacío / carga / error** legibles, con el mismo espaciado y tipografía.

### Reglas para seguir migrando

1. No cambiar lógica, navegación ni endpoints: **solo** estructura visual y CSS.
2. Reutilizar tokens y clases existentes antes de crear nuevas; nada de colores hardcodeados.
3. Ionic-first; foco visible, contraste AA, objetivos táctiles ≥ 44 px.
4. Comprobar en móvil estrecho (360 px) que nada se solapa con el FAB ni con SOS.
5. Un commit por módulo, con capturas antes/después.

### Verificación

- `vitest`: páginas + comunidad **191/191**; `i18n` sin claves faltantes; gate completo en verde.
- Revisión visual automática (`vision-reviewer`) sobre capturas: se corrigieron la textura de puntos
  en Comunidad, el último post bajo el FAB/SOS y la cabecera pegajosa de Medicamentos.
