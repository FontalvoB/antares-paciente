# Shell común del paciente (aw-ux-base)

Base sobre la que se construye cada módulo: misma cabecera, mismo "volver",
mismos estados y los mismos tokens. Change: `openspec/changes/aw-ux-base/`.

## Tokens: el contrato es `--ui-*` + `--motion-*` (`src/theme/variables.css`)

Regla para todas las lanes: **CSS nuevo o tocado lee solo `--ui-*` y
`--motion-*`**. Ninguna lane redefine `--ui-*` en `:root`; las variantes
locales se hacen con propiedades de componente (`--card-bg: var(--ui-surface)`).
Si hace falta un token nuevo, se pide a la lane A (shell); no se crean por
pantalla. Las familias anteriores (`--aw-*`, `--wm-*`, `--wellness-*`,
`--wh-home-*`, `--ia-*`, `--brand-*`, `--home-*`, `--mod-*`) son legado: las de
mismo valor ya son alias del contrato, el resto se retira cuando su conteo de
usos llegue a 0. Los colores de dominio (`--macro-*` de nutrición, acentos de
comunidad) se quedan en su lane con ≥3:1 sobre `--ui-surface`.

| Grupo          | Tokens                                                                                                                                                                                                                                                                                                                                                                                              |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Color          | `canvas` (fondo de app), `surface` (tarjeta sólida; `surface-raised` es alias), `surface-sunken`, `text` (16.7:1), `text-secondary` (6.5:1), `border`, `border-strong` (3.9:1, bordes de control), `primary` (6:1), `primary-pressed`, `primary-soft`, `on-primary`, `accent-gradient` (solo CTA principal), `success(-soft)`, `warning(-soft)`, `danger(-soft)`, `sos` / `on-sos` (5.6:1), `focus` |
| Vidrio         | `glass-fill`, `glass-border`, `glass-blur`, `glass-opaque` (para `prefers-reduced-transparency`), `scrim`                                                                                                                                                                                                                                                                                           |
| Estados        | `pressed-overlay`, `hover-overlay`, `disabled-opacity`                                                                                                                                                                                                                                                                                                                                              |
| Radio          | `radius-sm` 14 · `radius-md` 18 · `radius-lg` 22 · `radius-xl` 26 · `radius-pill` 999 (`radius-control` = `sm`)                                                                                                                                                                                                                                                                                     |
| Espacio        | `space-1…6` = 4 · 8 · 12 · 16 · 20 (margen lateral) · 24 (entre secciones)                                                                                                                                                                                                                                                                                                                          |
| Tipografía     | `font-sans`, `font-numeric` (solo cifras), `text-display` 28 · `title-l` 22 · `title-m` 18 · `title-s` 15 · `body` 14 · `body-l` 16 (obligatorio en inputs) · `label` 12 · `caption` 11 (mínimo absoluto). Son `font` shorthand: `font: var(--ui-text-body)`. Tracking `-0.02em` solo en display/title-l                                                                                            |
| Sombra         | `shadow-card`, `shadow-raised`, `shadow-float` (dock, sheets, CTA flotante)                                                                                                                                                                                                                                                                                                                         |
| Layout y capas | `target` 44, `icon-sm` 20, `icon-md` 24, `header-h` 44, `dock-h` 64, `dock-space` 96 (reserva de scroll bajo el dock), `z-header` 10, `z-dock` 20, `z-banner` 60, `z-toast` 80, `z-sos` 90                                                                                                                                                                                                          |

- **Movimiento**: `--motion-micro` 120 ms (feedback al tocar), `--motion-fast`
  150 ms (salidas, hover, foco), `--motion-base` 180 ms (cambios de estado),
  `--motion-enter` 220 ms (entrada de pantalla). Easings `--motion-ease-out`
  (entrar), `--motion-ease-in` (salir), `--motion-ease-standard` (estados).
  Con `prefers-reduced-motion` las duraciones valen `0ms`: usa siempre los
  tokens y el respeto al usuario viene gratis. Anima solo `transform`,
  `opacity`, `filter` y color; nunca `width`, `height`, `top` o márgenes.
  Springs de gesto (framer-motion): `bounce: 0`, `duration` 0.3–0.4.
- **Puente Ionic**: `--ion-color-primary` es iris (`#5052d4`, ya no navy),
  `--ion-text-color` = `--ui-text`, `--ion-font-family` = `--ui-font-sans`.
  `--ion-background-color` sigue en blanco (`--ui-surface`) para no repintar
  los `IonModal`/sheets existentes; pasará a `--ui-canvas` cuando se rediseñen.

## Reglas de iconografía

- Un solo set: `ionicons/icons`, variantes `*Outline` (mismo trazo) salvo el
  chevron de volver (`chevronBack`). Nada de emojis como icono funcional.
- Clases `ui-icon-sm` / `ui-icon-md` para el tamaño.
- Todo botón solo-icono lleva `aria-label` y la clase `ui-icon-button`
  (44×44, estados pressed/hover/focus/disabled incluidos).
- Icono + texto cuando el significado no sea evidente.

## Primitivos (`src/components/shell/`)

| Pieza              | Uso                                                                                                                                                                              |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BackButton`       | Chevron + nombre del destino (`SCREEN_LABELS`). Lo pinta `PatientLayout` en la barra común de toda pantalla no raíz; no lo dupliques en la página.                               |
| `AppHeader`        | Cabecera de pantalla: `back`, `title` (h1) y `actions`. Para vistas nuevas fuera de `PatientLayout`.                                                                             |
| `ScreenState`      | `kind="loading"` (skeleton, `aria-busy`), `"empty"` (qué hacer + acción), `"error"` (mensaje + Reintentar, `role="alert"`).                                                      |
| `useEdgeSwipeBack` | Gesto de borde izquierdo para volver. Ya montado en `PatientLayout`: mueve el panel entero (barra incluida) y pinta detrás la pantalla de destino (`renderPeek`), sin indicador. |
| `useHardwareBack`  | Botón atrás de Android vía `ionBackButton` (prioridad 10). Ya montado en `PatientLayout`.                                                                                        |

## Navegación

`useApp()` expone `navigate`, `goBack`, `canGoBack` y `backTarget`. La pila
vive en `src/navigation/back-stack.ts`: `navigate` apila el origen, "home"
vacía el historial y navegar al origen inmediato desapila. Para un "Volver"
dentro de una página usa `goBack()`, no un destino fijo.

## Vista nueva en 4 pasos

1. Añade la pantalla a `Screen` y su etiqueta a `SCREEN_LABELS`.
2. Renderízala dentro de `PatientLayout` (recibe barra, volver, gesto y atrás).
3. Usa `ScreenState` para carga/vacío/error y tokens `--ui-*` / `--motion-*`.
4. Verifica a 390 y 320 px, foco visible y `prefers-reduced-motion`.

### Gesto de volver: pantalla de destino detrás

`PatientLayout` recibe `renderPeek(target)` desde `App` y solo mientras se
arrastra monta el destino en `.patient-peek` (inerte, `aria-hidden`), con
`ScreenPeekContext` para que su barra muestre su propio "volver" e
`InstantEnterContext` para que no anime su entrada. Al completar, la pantalla
real sustituye a la imagen sin animación (`onSwipeBack`). Si una vista nueva
anima su entrada, debe respetar `InstantEnterContext`.
