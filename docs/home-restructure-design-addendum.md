# Reestructuración de Inicio: addendum de diseño (Para ahora ilustrado, "Hoy te queda" y anillo)

> **Qué sustituye.** Este addendum **reemplaza** dos apartados de `docs/home-restructure-design.md`: §2.2.1–§2.2.2 (JSX y CSS de "Para ahora": fila de iconos Ionicons) y §2.3.1 (icono `checkboxOutline` con badge para "Hoy te queda"). También **corrige** el anillo de §2.3.2. El resto de esa spec sigue vigente: las hojas de §2.2.3, el hint de §2.2.4, Agua/Kcal y Comunidad.
>
> Implementa: Codex Sol. Solo se tocan `HomeQuickActions.tsx`, `HomeRemaining.tsx` (trigger), `HomeTodayCard.tsx`, `WellnessHome.tsx`, `home-v2.css`, `home-plan-hero.css`, `es.json`/`en.json` y los tests listados. Tokens de `src/theme/variables.css`, estilo Perla Viva. Regla del usuario vigente: **ningún disco ni círculo de fondo detrás de un icono o un arte.**

---

## 0. Medidas de referencia (verificadas en el código)

| Dato | Valor | Fuente |
|---|---|---|
| Ancho máx. de Inicio | 600 px | `.hm2-inner { max-width: 600px }` |
| Gutter | `clamp(16px, 5cqw, 22px)`: 16 a 320, 19,5 a 390, 22 a ≥440 | `home-v2.css:3` (`cqw` sin contenedor = viewport) |
| Ancho útil 320 / 390 / 600+ | **288 / 351 / 556 px** | 320−32, 390−39, 600−44 |
| Padding de la tarjeta del plan | 16 px (12 px a ≤360) | `home-plan-hero.css` |
| Ancho útil dentro de la tarjeta | **264 px** a 320, **319 px** a 390 | 288−24, 351−32 |
| Chip "Día 8 de 365" / "Semana 2 de 53" | ≈112 px / ≈115 px | 12,5 px/600 + padding 10+10 + icono 16 |
| Tile antiguo | `--hm2-tile-height: clamp(146px, 46cqw, 177px)`, ancho `clamp(124px, 39cqw, 156px)` | `git show HEAD:…/home-v2.css:4,541` |

---

## 1. Pedido 1: "Para ahora" vuelve a las tarjetas ilustradas

> Revision: borderless single row of 4 illustrated shortcuts (user request, tiles/squares rejected).
> Esta revisión sustituye la propuesta de tarjetas descrita en esta sección y conserva el mapeo de ilustraciones.

### 1.1 Decisión de rejilla (con números)

- **4 en una fila a 320**: (288 − 3×8) / 4 = **66 px por tile**. Quedan 50 px de interior con 8 px de padding. "suplementos" y "emergencia" a 14 px miden ≈ 80 px, y el arte no pasaría de 40 px. Eso es la fila de iconos actual con fondo de color, no una tarjeta ilustrada. **Descartado.**
- **2×2 compacta en teléfono**: (288 − 10) / 2 = **139 px** a 320 y 170 px a 390. Es el rango de ancho del tile antiguo (124–156). **Elegida.**
- **4×1 desde 560 px de viewport**: con el ancho útil de 516–556 px salen **121–129 px por tile**. Cabe la misma tarjeta. Las 4 se ven siempre, sin scroll ni snap. El scroll horizontal del diseño anterior se elimina porque ocultaba la 3.ª y la 4.ª.

**Composición vertical, como la antigua.** Etiqueta y meta arriba, a todo el ancho. El arte va abajo en el extremo final (`end`). Se descarta poner el arte a la derecha de la etiqueta: con 139 px dejaría ≈ 55 px para el texto y "emergencia" no cabe.

Alto del tile (mínimo; crece con texto ampliado):
`12 (pad) + 34 (etiqueta, 2 × 14 px × 1,22) + 2 + 16 (meta 12 px × 1,3) + 4 + 56 (arte) + 6 (pad) = 130 px` → `min-height: 128px` con el arte sangrando 2 px hacia abajo. Sección 2×2 = 2 × 128 + 10 = **266 px** (antes, carrusel: 146–177 px, pero con solo 2,3 tarjetas visibles).

### 1.2 Wireframe

```
320–559 px (2×2)                                   ≥560 px (4×1)
Para ahora                         Ver todo        Para ahora                                          Ver todo
┌──────────────────┐ ┌──────────────────┐          ┌───────────┐ ┌───────────┐ ┌───────────┐ ┌───────────┐
│Registrar         │ │Registrar         │          │Registrar  │ │Registrar  │ │Contacto de│ │Registrar  │
│suplementos       │ │síntomas          │          │suplementos│ │síntomas   │ │emergencia │ │peso       │
│Sin tomas hoy     │ │                  │          │Sin tomas  │ │           │ │Sin        │ │IMC 24,1   │
│          ▟capsu▙ │ │          ▟ heart▙│          │      ▟art▙│ │      ▟art▙│ │      ▟art▙│ │      ▟art▙│
└──────────────────┘ └──────────────────┘          └───────────┘ └───────────┘ └───────────┘ └───────────┘
┌──────────────────┐ ┌──────────────────┐            (aqua)        (iris)        (melocotón)   (violeta)
│Contacto de       │ │Registrar peso    │
│emergencia        │ │IMC 24,1          │
│Sin registrar  ←● │ │                  │   ● = meta en tono "atención" (color, sin punto ni disco)
│          ▟people▙│ │          ▟ art ▙ │
└──────────────────┘ └──────────────────┘
 fondo: degradado 173° transparente 39 % → tinte, sin disco tras el arte
```

### 1.3 Mapeo de arte por acción

Se han revisado todos los `.webp` (canal alfa medido). **Fotos con fondo opaco**, que dibujarían una caja detrás del arte y romperían la regla de no poner disco: `explore/supplements`, `explore/vitals`, `explore/sleep`, `explore/academy`, `explore/podcast*`, `home-v2/supplements`, `home-v2/podcast`. `home-v2/food.webp` tiene alfa, pero **lleva un disco verde pálido pintado** detrás del bol. Ninguno de esos se usa.

| Acción (`id`) | Arte | Tinte (`hm2-tile-*`) | Por qué | ¿Encargar? |
|---|---|---|---|---|
| `supplements` (Registrar suplementos) | `src/assets/explore/medications.webp` (cápsulas, recorte) | `aqua` | Es la única cápsula recortada. La foto de suplementos tiene fondo. | Opcional: "cápsulas de omega perla" recortadas, para no repetir el arte de Medicamentos en Explorar. |
| `supplements` con objetivo bajar de peso (Registrar producto) | mismo `medications.webp` | `aqua` | Mismo flujo y misma hoja. Solo cambia la etiqueta. | Sí, a medio plazo: "envase/sobre de producto perla", recortado. |
| `meal` (Registrar comida, cuando `supplements.status === "off"`) | `src/assets/explore/nutrition.webp` (bol, recorte) | `aqua` | `home-v2/food.webp` trae un disco pintado. `nutrition.webp` es el mismo bol, sin disco. | No. |
| `symptoms` | `src/assets/explore/heart.webp` (corazón perla) | `iris` | Señal de salud o de cómo te sientes. Ya se usa en "Hoy te queda" para el cierre del día. | Opcional: "termómetro perla". |
| `emergency` | **Provisional:** `src/assets/explore/community.webp` (personas, recorte) | `peach` | Tu persona de contacto. **No** se usa `siren.webp`: es el arte de SOS/pánico en Explorar y mezclaría dos flujos, además de poner una sirena roja fija en Inicio. | **Sí, obligatorio:** "tarjeta de contacto o teléfono perla con un pequeño corazón", recortada, sin disco, 288×288, misma luz que `heart.webp`. |
| `weight` | **Provisional:** `src/assets/explore/exercise.webp` (mancuerna perla) | `violet` | No existe báscula. La mancuerna es el recorte más cercano a "peso" y combina con la paleta perla. | **Sí, obligatorio:** "báscula de baño perla", recortada, sin disco, 288×288. |

**Restaurar desde git: nada.** `home-v2/exercise.webp` y `home-v2/sleep.webp` (borrados en el working tree) **no** se usan en este mapeo, así que siguen borrados. Si un revisor pidiera el arte antiguo de "Sesión de hoy", sería `git checkout HEAD -- src/assets/home-v2/exercise.webp`, pero no hace falta.

### 1.4 JSX: `src/features/wellness/home/HomeQuickActions.tsx` (reemplazo completo)

Se mantienen `.hm2-quick` en el `<ul>`, `data-quick` en cada botón y `data-quick-all` en "Ver todo". Los usan `wellness-home.test.tsx:457`, `home-quick-actions.test.tsx` y `e2e/kan173-matrix.spec.mjs:74`.

```tsx
import { IonButton, IonSkeletonText } from "@ionic/react";
import { motion, type MotionProps } from "framer-motion";
import { useI18n } from "../../../i18n/I18nContext";

export type QuickActionTint = "aqua" | "iris" | "peach" | "violet";

export type QuickAction = {
  id: "supplements" | "symptoms" | "emergency" | "weight" | "meal";
  /** Ilustración recortada (webp con alfa). Nunca va sobre un disco. */
  art: string;
  tint: QuickActionTint;
  label: string;
  ariaLabel?: string;
  meta?: string;
  tone?: "attention";
  sheet?: boolean;
  disabled?: boolean;
  /** Meta aún cargando: se pinta un esqueleto en su lugar. */
  loading?: boolean;
  onOpen: () => void;
};

export function HomeQuickActions({ actions, onSeeAll, motionProps }: {
  actions: readonly [QuickAction, QuickAction, QuickAction, QuickAction];
  onSeeAll: () => void;
  motionProps?: MotionProps;
}) {
  const { t } = useI18n();
  return (
    <motion.section className="hm2-section hm2-quick-section" aria-labelledby="hm2-quick-title" {...motionProps}>
      <div className="hm2-section-head">
        <h2 id="hm2-quick-title">{t("Para ahora")}</h2>
        <IonButton fill="clear" className="hm2-link-button" data-quick-all onClick={onSeeAll} aria-haspopup="dialog">
          {t("Ver todo")}
        </IonButton>
      </div>
      <ul className="hm2-quick">
        {actions.map((action) => {
          const label = t(action.label);
          const name = action.ariaLabel ? t(action.ariaLabel) : label;
          return (
            <li key={action.id}>
              <IonButton
                fill="clear"
                className={`hm2-quick-action hm2-tile hm2-tile-${action.tint}`}
                data-quick={action.id}
                disabled={action.disabled}
                aria-busy={action.loading || undefined}
                aria-haspopup={action.sheet ? "dialog" : undefined}
                aria-label={action.meta ? `${name}. ${action.meta}` : name}
                onClick={action.onOpen}
              >
                <span className="hm2-tile-inner">
                  <span className="hm2-tile-copy">
                    <span className="hm2-tile-label">{label}</span>
                    {action.loading
                      ? <IonSkeletonText animated className="hm2-tile-meta-skeleton" />
                      : <span className="hm2-tile-meta" data-tone={action.tone}>{action.meta ?? " "}</span>}
                  </span>
                  <span className="hm2-tile-art" aria-hidden="true">
                    <img src={action.art} alt="" width={64} height={64} decoding="async" draggable={false} />
                  </span>
                </span>
              </IonButton>
            </li>
          );
        })}
      </ul>
    </motion.section>
  );
}
```

### 1.5 `WellnessHome.tsx`: cambios en `quickActions` (lógica y textos meta sin cambios)

```ts
import medicationsArt from "../../../assets/explore/medications.webp";
import nutritionArt from "../../../assets/explore/nutrition.webp";
import heartArt from "../../../assets/explore/heart.webp";
import contactArt from "../../../assets/explore/community.webp"; // provisional, ver §1.3
import weightArt from "../../../assets/explore/exercise.webp";   // provisional, ver §1.3
```

- Quitar la propiedad `icon` de las 5 variantes y añadir `art` y `tint`:
  - `meal`: `art: nutritionArt, tint: "aqua"`
  - `supplements`: `art: medicationsArt, tint: "aqua", loading: supplements.status === "loading"` (mantiene `disabled: supplements.status === "loading"`)
  - `symptoms`: `art: heartArt, tint: "iris"`
  - `emergency`: `art: contactArt, tint: "peach"` (mantiene `meta: contactName || t("Sin registrar")` y `tone: contactName ? undefined : "attention"`)
  - `weight`: `art: weightArt, tint: "violet"` (mantiene IMC / kg / "Sin registro")
- Quitar los imports que queden sin uso: `restaurantOutline`, `leafOutline`, `thermometerOutline`, `callOutline` y `scaleOutline`, si no se usan en otro sitio.
- Las `aria-label` siguen como hoy: `"{nombre}. {meta}"`. Ejemplos: "Contacto de emergencia. Sin registrar", "Registrar peso. IMC 24,1", y para el producto "Registrar tu producto de control de peso. Sin tomas hoy".

### 1.6 CSS: `home-v2.css`

**Borrar** el bloque actual `/* ---- Para ahora … */` desde `.hm2-quick {` hasta `.hm2-quick-meta[data-tone="attention"]` incluido, el `@media (max-width: 340px)` que toca `.hm2-quick-action` y la línea `.hm2-quick-action::part(native):focus-visible`. **Pegar** en su lugar el bloque siguiente. Adapta `.hm2-tile*` de `HEAD` (outline 1 px, radio 20, degradado 173° con 39 % transparente, `--background-activated` iris 0.06 y tipografía de la etiqueta).

```css
/* ---- Para ahora: 4 tarjetas ilustradas siempre visibles ----
   2×2 en teléfono (139 px a 320) y 4×1 desde 560 px. Arte recortado
   abajo al final, sin disco detrás. Adaptado de .hm2-tile (HEAD). */
.hm2-quick {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}
@media (min-width: 560px) {
  .hm2-quick { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
.hm2-quick > li { min-width: 0; display: flex; }

.hm2-screen ion-button.hm2-tile {
  flex: 1;
  width: 100%;
  height: auto;
  min-height: 128px;
  margin: 0;
  --padding-start: 0;
  --padding-end: 0;
  --padding-top: 0;
  --padding-bottom: 0;
  --border-radius: 20px;
  --background: var(--hm2-card-fill);
  --background-hover: var(--aw-iris-soft);
  --background-hover-opacity: 0.35;
  --background-activated: var(--aw-iris);
  --background-activated-opacity: 0.06;
  --background-focused: transparent;
  --box-shadow: var(--hm2-shadow);
  --color: var(--aw-ink);
  border-radius: 20px;
  outline: 1px solid var(--hm2-card-border);
  outline-offset: -1px;
  font: inherit;
  letter-spacing: 0;
  text-transform: none;
}
/* Ionic baja la opacidad al 50 % si está deshabilitado. Mientras carga, el
   tile sigue visible y solo la meta muestra el esqueleto. */
.hm2-screen ion-button.hm2-tile.button-disabled { opacity: 1; }
.hm2-screen ion-button.hm2-tile.button-disabled .hm2-tile-art img { opacity: 0.55; }

.hm2-tile-inner {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  width: 100%;
  min-height: 128px;
  gap: 4px;
  overflow: hidden;
  border-radius: 20px;
  padding: 12px 12px 0;
  box-sizing: border-box;
}
/* Tintes: degradado de HEAD (173°, transparente hasta el 39 %). */
.hm2-tile-aqua .hm2-tile-inner   { background: linear-gradient(173deg, transparent 39%, color-mix(in srgb, var(--aw-aqua) 18%, var(--aw-surface))); }
.hm2-tile-iris .hm2-tile-inner   { background: linear-gradient(173deg, transparent 39%, var(--aw-iris-soft)); }
.hm2-tile-peach .hm2-tile-inner  { background: linear-gradient(173deg, transparent 39%, var(--hm2-streak-fill)); }
.hm2-tile-violet .hm2-tile-inner { background: linear-gradient(173deg, transparent 39%, color-mix(in srgb, var(--aw-iris-glow) 20%, var(--aw-surface))); }

.hm2-tile-copy {
  display: flex;
  min-width: 0;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  text-align: start;
}
.hm2-tile-label {
  max-width: 100%;
  font-size: 14px;
  line-height: 1.22;
  letter-spacing: -0.01em;
  font-weight: 600;
  text-align: start;
  white-space: normal;
  overflow-wrap: break-word;
  hyphens: auto;
}
.hm2-tile-meta {
  max-width: 100%;
  font: 500 12px/1.3 var(--ion-font-family);
  color: var(--aw-muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* "Atención" (contacto sin registrar): solo color y peso, sin punto ni disco.
   #b4530f sobre blanco ≈ 4,9:1. La meta queda en la zona aún transparente del degradado. */
.hm2-tile-meta[data-tone="attention"] { color: var(--hm2-streak-ink); font-weight: 650; }
.hm2-tile-meta-skeleton { width: 64px; height: 12px; margin: 2px 0 0; border-radius: 6px; }

.hm2-tile-art {
  display: flex;
  justify-content: flex-end;
  align-items: flex-end;
  margin-top: auto;
  margin-inline-end: -2px;
  margin-bottom: -2px;
}
.hm2-tile-art img {
  display: block;
  width: 56px;
  height: 56px;
  object-fit: contain;
  filter: drop-shadow(0 4px 6px color-mix(in srgb, var(--aw-iris-ink) 12%, transparent));
}
@media (min-width: 400px) {
  .hm2-tile-art img { width: 64px; height: 64px; }
}

/* Foco de teclado: anillo hacia dentro (la rejilla no recorta, pero así no tapa al vecino). */
.hm2-screen ion-button.hm2-tile.ion-focused,
.hm2-screen ion-button.hm2-tile:focus-visible { outline: 2px solid var(--aw-iris); outline-offset: -2px; }
.hm2-tile::part(native):focus-visible { outline: none; }

@media (prefers-reduced-motion: no-preference) {
  .hm2-tile-art img { transition: transform 0.18s ease; }
  .hm2-screen ion-button.hm2-tile.ion-activated .hm2-tile-art img { transform: scale(0.94); }
}
@media (max-width: 340px) {
  .hm2-tile-inner { padding-inline: 10px; }
  .hm2-dock .hm2-dock-item-inner span { font-size: 11px; }   /* se conserva de la regla borrada */
}
```

### 1.7 Estados

| Estado | Visual | a11y |
|---|---|---|
| Normal | Tile con su tinte, arte de 56 px (64 px desde 400 px) y meta en gris | `aria-label="{nombre}. {meta}"`, `aria-haspopup="dialog"` si abre hoja |
| Cargando (suplementos) | Tile visible y deshabilitado. La meta pasa a un esqueleto de 64×12. El arte queda al 55 % | `disabled` (Ionic pone `aria-disabled`) y `aria-busy="true"` |
| Deshabilitado | Igual que cargando, sin esqueleto | `aria-disabled` |
| Atención (contacto sin registrar) | Meta "Sin registrar" en `--hm2-streak-ink`, 650. Tinte melocotón | Nombre: "Contacto de emergencia. Sin registrar" |
| Pulsado | Velo iris 6 %. El arte baja a 0,94 si hay movimiento | — |
| Foco teclado | Anillo interior de 2 px `--aw-iris` | — |
| Reduced motion | Sin escala del arte. La entrada de la sección (`card(1)`) ya respeta reduced motion en `home-motion.ts` | — |

Texto ampliado al 130 %: la etiqueta pasa a 18,2 px. "suplementos" ≈ 105 px, en 115 px de interior a 320, así que cabe. Si no cupiera, `hyphens: auto` la parte. El tile crece por `min-height` y no se recorta nada.

---

## 2. Pedido 2: disparador de "Hoy te queda" como píldora

### 2.1 Decisión

Una **píldora de 32 px de alto visible y 44 px de alto táctil**, con icono y texto corto, fija **arriba a la derecha de la fila de chips**. Los chips de Día y Semana se apilan a su izquierda cuando no caben. Así la acción tiene siempre la misma posición (cabecera de tarjeta: datos a la izquierda, acción a la derecha) y nunca queda sola y huérfana en una segunda línea.

Cuentas: a 320, Día (112) + Semana (115) + píldora (≈122) + 2 huecos (16) = 365 px, frente a 264 disponibles. A 390 son 365 frente a 319. **Envuelve en cualquier teléfono**, y por eso se fija la columna de la píldora: los chips usan los 264 − 122 − 8 = **134 px** restantes y se apilan (2 × 28 + 6 = 62 px de alto). Desde ≈ 400 px de ancho de tarjeta (tablet) los tres caben en una sola línea.

### 2.2 Wireframe

```
320 / 390                                       tablet
┌───────────────────────────────────────┐       ┌──────────────────────────────────────────────────────────┐
│ [⚑ Día 8 de 365]     ╭──────────────╮ │       │ [⚑ Día 8 de 365] [Semana 2 de 53]       ╭─────────────╮ │
│ [Semana 2 de 53]     │ ☰ Te quedan 4│ │       │                                         │☰ Te quedan 4│ │
│                      ╰──────────────╯ │       │                                         ╰─────────────╯ │
│ Objetivo                      ╭────╮  │       │ ...                                                     │
```

Variantes de la píldora:

```
con pendientes   ╭───────────────╮   fondo --aw-iris 12 % · texto/icono --aw-iris-ink
                 │ ☰  Te quedan 4│   icono list-outline 16 px
                 ╰───────────────╯
0 pendientes     ╭───────────────╮   fondo superficie 70 % (= chip Día) · texto --aw-deep
                 │ ✓✓ Todo listo │   icono checkmark-done-outline 16 px en --aw-iris-violet
                 ╰───────────────╯
sin dato (pasos  ╭───────────────╮   igual que 0 pendientes, icono list-outline
no disponibles)  │ ☰ Hoy te queda│
                 ╰───────────────╯
cargando         ░░░░░░░░░░░░░░░    IonSkeletonText 104×32, radio 999, no focusable
sin plan         (no se pinta)       la tarjeta de onboarding ya tiene su CTA. "Hoy te queda"
                                     sigue en Accesos (HomeShortcuts) con su estado "sin plan"
no disponible    (no se pinta)       la tarjeta muestra "Reintentar". Una lista vacía no aporta
```

### 2.3 Origen del conteo (bug que hay que corregir)

`WellnessHome.tsx:196` hace `remainingHomeActions(today)?.pending.length ?? 0`, así que "sin plan" o "sin datos" se convierte en **0** y mostraría "Todo listo" a quien no tiene plan. Cambiar a:

```ts
const pendingCount = remainingHomeActions(today)?.pending.length ?? null;   // null = no sabemos
```

y revisar los demás usos de `pendingCount` en el archivo: donde se espere `number`, usar `pendingCount ?? 0`.

### 2.4 JSX: `HomeRemaining.tsx` (reemplaza `HomeRemainingTrigger`)

```tsx
import { IonButton, IonIcon, IonSkeletonText } from "@ionic/react";
import { checkmarkDoneOutline, listOutline } from "ionicons/icons";
// (quitar IonBadge y checkboxOutline de los imports si dejan de usarse aquí;
//  checkboxOutline sigue en la cabecera de la hoja .hm2-remaining-icon)

export function HomeRemainingTrigger({ count, loading = false, expanded, onOpen }: {
  /** Pendientes de hoy; null = sin dato (pasos no disponibles). */
  count: number | null;
  loading?: boolean;
  expanded: boolean;
  onOpen: () => void;
}) {
  const { t, lang } = useI18n();
  const number = new Intl.NumberFormat(lang === "en" ? "en-US" : "es-CO");
  if (loading) return <IonSkeletonText animated className="hm2-remaining-skeleton" aria-hidden="true" />;

  const state = count === null ? "unknown" : count === 0 ? "done" : "pending";
  const visible = state === "unknown" ? t("Hoy te queda")
    : state === "done" ? t("Todo listo")
    : count === 1 ? t("Te queda 1") : t("Te quedan {count}", { count: number.format(count!) });
  // El nombre accesible EMPIEZA por el texto visible (WCAG 2.5.3) y añade el contexto.
  const name = state === "unknown" ? undefined : t("{status}: acciones de hoy", { status: visible });

  return (
    <IonButton fill="clear" className="hm2-remaining-trigger" data-remaining-trigger={state}
      onClick={onOpen} aria-label={name} aria-haspopup="dialog" aria-expanded={expanded}>
      <span className="hm2-remaining-pill">
        <IonIcon icon={state === "done" ? checkmarkDoneOutline : listOutline} aria-hidden="true" />
        <span>{visible}</span>
      </span>
    </IonButton>
  );
}
```

### 2.5 `HomeTodayCard.tsx` y `WellnessHome.tsx`

- `HomeTodayCard`, estado ready: envolver los dos `IonBadge` en `<div className="hm2-hero-chip-list">…</div>` y dejar `{trailing}` **fuera** de ese div, como segundo hijo de `.hm2-hero-chips`.
- `HomeTodayCard`, estado loading: dentro de `.hm2-hero-chips` poner `<div className="hm2-hero-chip-list"><IonSkeletonText … chip /></div>{trailing}`. Ahí `trailing` llega como esqueleto.
- `HomeTodayCard`, estado unavailable: **quitar** `{trailing}`.
- `WellnessHome`:
  ```tsx
  const remainingTrigger = (
    <HomeRemainingTrigger count={pendingCount} loading={today.status === "loading"}
      expanded={remainingOpen} onOpen={() => setRemainingOpen(true)} />
  );
  ```
  En el onboarding, quitar `{remainingTrigger}` del `<header className="hm2-onboarding-head">`. Puede quedar solo el `h2`; la regla `.hm2-onboarding-head` se mantiene, no estorba.

### 2.6 CSS

En `home-v2.css`, **borrar** `.hm2-screen ion-button.hm2-remaining-trigger { … }`, `.hm2-remaining-trigger ion-icon { … }` y `.hm2-remaining-trigger ion-badge { … }`. **Pegar:**

```css
/* ---- "Hoy te queda": píldora de 32 px con zona táctil de 44 px ----
   El ion-button mide 44 y es transparente; la píldora visible es el span.
   Margen negativo vertical para que la fila de chips siga midiendo 32. */
.hm2-screen ion-button.hm2-remaining-trigger {
  flex: none;
  height: 44px;
  min-height: 44px;
  margin: -6px -4px -6px 0;
  --padding-start: 4px;
  --padding-end: 4px;
  --padding-top: 0;
  --padding-bottom: 0;
  --background: transparent;
  --background-hover: transparent;
  --background-activated: transparent;
  --background-focused: transparent;
  --color: var(--aw-iris-ink);
  font: inherit;
  letter-spacing: 0;
  text-transform: none;
}
.hm2-remaining-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px 0 10px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--aw-iris) 12%, var(--aw-surface));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--aw-iris) 18%, transparent);
  color: var(--aw-iris-ink);
  font: 650 13px/1 var(--ion-font-family);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  transition: background-color 0.15s ease;
}
.hm2-remaining-pill ion-icon { font-size: 16px; flex: none; }
.hm2-remaining-trigger:is([data-remaining-trigger="done"], [data-remaining-trigger="unknown"]) .hm2-remaining-pill {
  background: var(--hm2-hero-chip, color-mix(in srgb, var(--aw-surface) 70%, transparent));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--aw-line) 80%, transparent);
  color: var(--aw-deep);
}
.hm2-remaining-trigger[data-remaining-trigger="done"] .hm2-remaining-pill ion-icon { color: var(--aw-iris-violet); }
.hm2-screen ion-button.hm2-remaining-trigger.ion-activated .hm2-remaining-pill {
  background: color-mix(in srgb, var(--aw-iris) 20%, var(--aw-surface));
}
.hm2-screen ion-button.hm2-remaining-trigger.ion-focused .hm2-remaining-pill,
.hm2-screen ion-button.hm2-remaining-trigger:focus-visible .hm2-remaining-pill {
  outline: 2px solid var(--aw-iris);
  outline-offset: 2px;
}
.hm2-remaining-trigger::part(native):focus-visible { outline: none; }
.hm2-remaining-skeleton { width: 104px; height: 32px; margin: 0; border-radius: 999px; flex: none; }
@media (prefers-reduced-motion: reduce) {
  .hm2-remaining-pill { transition: none; }
}
```

En `home-plan-hero.css`, **sustituir** la regla `.hm2-hero-chips { … }` por:

```css
/* Chips a la izquierda (se apilan si no caben) y "Hoy te queda" fijo arriba a la derecha. */
.hm2-hero-chips {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
  column-gap: 8px;
  min-height: 32px;
}
.hm2-hero-chip-list {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  min-width: 0;
  padding-top: 2px;            /* centra chips de 28 px con la píldora de 32 */
}
/* Si la píldora no tiene hermano (p. ej. sin chip de semana), sigue a la derecha. */
.hm2-hero-chips > .hm2-remaining-trigger,
.hm2-hero-chips > .hm2-remaining-skeleton { grid-column: 2; justify-self: end; }
```

Texto ampliado al 130 %: la píldora pasa a ≈ 150 px. A 320 los chips se quedan con 106 px y el de Día (≈ 140 px escalado) baja con `white-space: nowrap` y se desborda. Para cubrirlo:

```css
@media (max-width: 360px) {
  .hm2-screen ion-badge.hm2-hero-chip { white-space: normal; text-align: start; }
}
```

### 2.7 Copy (`es.json` = identidad, `en.json` = traducción)

| Clave (ES) | EN |
|---|---|
| `"Te quedan {count}"` | `"{count} to go"` |
| `"Te queda 1"` | `"1 to go"` |
| `"Todo listo"` | `"All done"` |
| `"{status}: acciones de hoy"` | `"{status}: today's actions"` |
| `"Hoy te queda"` (ya existe) | `"What's left today"` (ya existe) |

Nombres accesibles resultantes: "Te quedan 4: acciones de hoy", "Todo listo: acciones de hoy", "Hoy te queda". En EN: "4 to go: today's actions". Todos llevan `aria-haspopup="dialog"` y `aria-expanded={remainingOpen}`.

---

## 3. Pedido 3: que el texto del anillo de progreso respire

### 3.1 Por qué se sale (números)

Anillo de 84 px con trazo de 6 → círculo interior de **72 px** (radio 36). Dentro se apilan el trofeo (18), "0/5" (22), dos líneas de caption a 9,5 px (23) y los huecos: unos 65 px de alto en 72. La 2.ª línea del caption queda a ≈ 22 px del centro, donde la cuerda mide 2·√(36² − 22²) ≈ **57 px**, menos que su `max-width: 64px`. Por eso "completadas" toca el trazo. Con texto al 130 % se sale del todo.

### 3.2 Decisión

**El caption sale del anillo y va debajo.** Dentro quedan solo el trofeo y el número. El anillo crece a **88 px** (trazo 6 → interior de 76 px, radio 38).

- Dentro: trofeo de 16 px + 2 px de hueco + número a 22 px/1,1 (24) = **42 px** de pila. El número queda centrado en +9 px, con una cuerda de 2·√(38² − 9²) ≈ **74 px**. "10/10" a 22 px mide ≈ 56 px y "0/5" ≈ 36 px. Al 130 % (28,6 px), "10/10" ≈ 72 px, todavía dentro.
- Debajo: "Actividades completadas" a 11 px/1,25, 500, en `--hm2-hero-accent`, centrado y con `max-width: 96px`. Ocupa 2 líneas: "Actividades" ≈ 62 px y "completadas" ≈ 68 px. Al 130 % "completadas" ≈ 88 px y sigue cabiendo en 96. **El copy no cambia.**
- Columna del anillo: 96 px de ancho y 88 + 4 + 28 = **120 px** de alto. A 320 el objetivo conserva 264 − 96 − 12 = **156 px**, suficiente para "Bajar de peso" a 20 px en 1–2 líneas. A 390: 319 − 108 = 211 px.

```
antes (84)            después (88 + caption fuera)
  ╭──────╮              ╭───────╮
 ╱   🏆   ╲            ╱   🏆    ╲
│   0/5    │          │   0/5     │
│Actividade│ ← roza   │           │
 ╲completad╱           ╲         ╱
  ╰──────╯              ╰───────╯
                       Actividades
                       completadas
```

### 3.3 JSX: `HomeTodayCard.tsx`

```tsx
{steps ? (
  <div className="hm2-hero-ring-col">
    <ProgressRing className="hm2-hero-ring" value={ratio(steps)} size={88} stroke={6}
      label={t("Actividades completadas")} valueText={stepsText}>
      <IonIcon icon={trophyOutline} />
      <strong className="hm2-plan-step-count">{`${whole.format(steps.value)}/${whole.format(steps.goal)}`}</strong>
    </ProgressRing>
    <span className="hm2-hero-ring-caption" aria-hidden="true">{t("Actividades completadas")}</span>
  </div>
) : (
  // Pasos sin confirmar: anillo vacío con "—", nunca un 0/5 inventado.
  <div className="hm2-hero-ring-col" aria-hidden="true">
    <div className="hm2-hero-ring hm2-hero-ring-unknown">
      <IonIcon icon={trophyOutline} />
      <strong className="hm2-plan-step-count">—</strong>
    </div>
    <span className="hm2-hero-ring-caption">{t("Actividades completadas")}</span>
  </div>
)}
```

Skeleton (estado loading): sustituir `<IonSkeletonText animated className="hm2-hero-skeleton-ring" />` por

```tsx
<div className="hm2-hero-ring-col">
  <IonSkeletonText animated className="hm2-hero-skeleton-ring" />
  <IonSkeletonText animated className="hm2-hero-skeleton-caption" />
</div>
```

a11y: el `progressbar` conserva `aria-label="Actividades completadas"` y `aria-valuetext="0 de 5 pasos"`. El caption visible lleva `aria-hidden` para no leerse dos veces.

### 3.4 CSS: `home-plan-hero.css`

Sustituir `.hm2-screen .hm2-hero-ring { … }`, `.hm2-hero-ring ion-icon`, `.hm2-hero-ring .hm2-plan-step-count`, `.hm2-hero-ring-caption` y `.hm2-hero-skeleton .hm2-hero-skeleton-ring` por:

```css
.hm2-hero-ring-col {
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: 96px;
}
.hm2-screen .hm2-hero-ring {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 88px;
  height: 88px;
  padding: 0;
  border-radius: 50%;
  background: color-mix(in srgb, var(--aw-surface) 80%, transparent);
  box-shadow: none;
}
.hm2-hero-ring ion-icon { font-size: 16px; color: var(--hm2-hero-accent); }
.hm2-hero-ring .hm2-plan-step-count {
  font-size: 22px;
  line-height: 1.1;
  font-weight: 700;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  color: var(--hm2-hero-ink);
  white-space: nowrap;
}
.hm2-hero-ring-caption {
  max-width: 96px;
  font-size: 11px;
  line-height: 1.25;
  font-weight: 500;
  text-align: center;
  color: var(--hm2-hero-accent);
  overflow-wrap: break-word;
}
.hm2-hero-skeleton .hm2-hero-skeleton-ring { flex: none; width: 88px; height: 88px; margin: 0; border-radius: 50%; }
.hm2-hero-skeleton-caption { width: 72px; height: 10px; margin: 0; border-radius: 5px; }
```

En el `@media (max-width: 360px)` de ese archivo, **borrar** `.hm2-hero-ring .hm2-plan-step-count { font-size: 20px; }`. El número se queda en 22 a 320, como se ha medido arriba.

La regla `.hm2-hero-ring .ia-ring-center, .hm2-hero-ring-unknown { flex-direction: column; gap: 1px; … }` se mantiene, con `gap: 2px`.

### 3.5 Comprobaciones a hacer (Codex)

| Ancho / escala | Qué medir | Esperado |
|---|---|---|
| 320, 100 % | `getBoundingClientRect` de `.hm2-plan-step-count` frente al círculo interior | Margen de ≥ 8 px por lado |
| 390, 100 % | Caption en 2 líneas, sin recorte | 2 líneas de ≤ 96 px |
| 320, texto al 130 % (`html { font-size: 130% }` en el emulador o Dynamic Type XL en iOS) | Número dentro del anillo y caption sin desbordar la columna | Número ≤ 74 px, caption ≤ 96 px |

---

## 4. Tests y e2e afectados

| Archivo | Cambio |
|---|---|
| `src/features/wellness/home/__tests__/home-quick-actions.test.tsx` | Los fixtures `QuickAction` pasan de `icon` a `art` + `tint`. Las aserciones de orden y número de `[data-quick]` y `aria-label` "{nombre}. {meta}" se mantienen. **Añadir:** cada botón contiene `.hm2-tile-art img[alt=""]`. `emergency` sin contacto tiene `.hm2-tile-meta[data-tone="attention"]`. `supplements` con `loading` renderiza `.hm2-tile-meta-skeleton` y está deshabilitado. **Ninguno** de los 4 tiles tiene un ancestro con clase `*-disc`/`*-circle` (regla de no usar disco). Si el mock de `IonButton` filtra props, añadir `className` y `aria-busy` al mock. |
| `src/features/wellness/__tests__/wellness-home.test.tsx` | L457: `.hm2-quick [data-quick]` = 4, sin cambio. L488: `screen.getByLabelText("Hoy te queda")` → `fireEvent.click(document.querySelector("[data-remaining-trigger]")!)`, o bien `screen.getByRole("button", { name: /^(Te quedan? \d+|Todo listo): acciones de hoy$/ })` según el fixture. L490 (heading "Hoy te queda" de la hoja) sin cambio. L497–501 (desde Accesos) sin cambio. **Añadir:** sin plan (onboarding), `[data-remaining-trigger]` no existe. Con 0 pendientes el estado es `done` y el texto "Todo listo". Con `today.status === "loading"` aparece `.hm2-remaining-skeleton` y no hay botón. |
| `src/features/wellness/home/__tests__/home-plan-hero.test.tsx` | L82/89: progressbar "Actividades completadas", sin cambio (se mantiene el `aria-label`). L123: el render (L42) ya usa el `HomeRemainingTrigger` real con `count={3}`, que sigue siendo válido con el tipo nuevo. La aserción pasa a `container.querySelector(".hm2-hero-chips > [data-remaining-trigger='pending']")` no nulo y `screen.getByRole("button", { name: "Te quedan 3: acciones de hoy" })` (antes, `getByLabelText("Hoy te queda")`). **Añadir:** `.hm2-hero-ring-caption` **no** está dentro de `[role=progressbar]` y tiene `aria-hidden`. Hay `.hm2-hero-chip-list` con los chips de Día y Semana. En el estado unavailable no se pinta `trailing`. |
| `e2e/awa-214-221-home-v3.mjs` | No tiene selectores de estas piezas. **Añadir** a 320 y 390: 4 `[data-quick]` visibles sin scroll horizontal (`scrollWidth === clientWidth` en `.hm2-quick`); 2 columnas por debajo de 560 y 4 a 768; píldora con `height ≥ 44` en el host; `.hm2-plan-step-count` contenido en `.hm2-hero-ring`. |
| `e2e/awa199-ios-polish.spec.mjs` | L92 `[data-quick-all]`, sin cambio. Si la auditoría de objetivos táctiles cuenta los `ion-button`, la píldora mide 44 de alto: pasa. |
| `e2e/kan173-matrix.spec.mjs` | L74 `[data-quick]` `.first()` sigue siendo suplementos/comida, sin cambio. Revisar las capturas de referencia si las compara (cambia el aspecto). |

---

## 5. Riesgos

1. **Altura de Inicio:** "Para ahora" pasa de ≈ 96 px a ≈ 266 px en teléfono y la tarjeta del plan baja unos 170 px. Es el precio de tener 4 tarjetas ilustradas siempre visibles. Si producto lo rechaza, la alternativa es 4×1 a partir de 390 con arte de 40 px, que se parece a la fila de iconos actual.
2. **Arte provisional:** la mancuerna para "peso" y las personas para "contacto" repiten el arte de Ejercicio y de Comunidad en Explorar. Hay que encargar la **báscula perla** y la **tarjeta de contacto o teléfono perla** (288×288, webp con alfa, sin disco). Al llegar, solo cambian 2 imports en `WellnessHome.tsx`.
3. **`pendingCount ?? null`:** cualquier otro consumidor que hoy reciba `number` (badges de Accesos, por ejemplo) debe usar `?? 0` de forma explícita. Si no, TS fallará, lo cual es bueno porque obliga a revisarlo.
4. **Quitar el trigger del onboarding y del estado no disponible** cambia lo que fijaba la spec previa. Si algún test (`home-v3-header.test.tsx`, `home-shortcuts-community.test.tsx`) buscaba el trigger en el onboarding, actualízalo a la nueva regla.
5. **`ion-focused` / `ion-activated`:** el estilo de foco y de pulsado de la píldora depende de las clases que Ionic pone en el host. En jsdom no existen, así que valida el foco solo en e2e.
6. **Texto al 130 % a 320:** el chip de Día puede partirse en 2 líneas (regla `white-space: normal` a ≤ 360). Es aceptable y preferible a un desbordamiento.
7. **`hyphens: auto`** depende del atributo `lang` del documento. Si `<html lang>` no sigue al idioma de la app, la partición puede no ocurrir y la palabra pasa entera a la línea siguiente gracias a `overflow-wrap: break-word`.

## 6. Brújula al desplazar Inicio

Brújula aparece fija a 6 px del borde superior de `IonContent` cuando el borde inferior de la tarjeta del plan queda por encima del área de scroll. Al volver a ver parte de la tarjeta, la barra se desvanece y sale de la navegación por teclado y del árbol de accesibilidad. Con movimiento reducido el cambio es inmediato. En onboarding, carga o error del plan, Brújula queda oculta y la cabecera ofrece «Accesos».
