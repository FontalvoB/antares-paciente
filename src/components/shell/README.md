# Shell común del paciente (aw-ux-base)

Base sobre la que se construye cada módulo: misma cabecera, mismo "volver",
mismos estados y los mismos tokens. Change: `openspec/changes/aw-ux-base/`.

## Tokens (`src/theme/variables.css`)

- **Movimiento**: `--motion-micro` 120 ms (feedback al tocar), `--motion-fast`
  150 ms (salidas, hover, foco), `--motion-base` 180 ms (cambios de estado),
  `--motion-enter` 220 ms (entrada de pantalla). Easings `--motion-ease-out`
  (entrar), `--motion-ease-in` (salir), `--motion-ease-standard` (estados).
  Con `prefers-reduced-motion` las duraciones valen `0ms`: usa siempre los
  tokens y el respeto al usuario viene gratis. Anima solo `transform`,
  `opacity`, `filter` y color; nunca `width`, `height`, `top` o márgenes.
- **Color** (`--ui-*`): `surface`, `surface-raised`, `surface-sunken`, `text`,
  `text-secondary`, `primary`, `primary-pressed`, `primary-soft`, `on-primary`,
  `border`, `border-strong`, `focus`, `success(-soft)`, `warning(-soft)`,
  `danger`. Son alias de la paleta violeta clara (`--wm-*`, `--aw-*`): ningún
  componente nuevo usa hex.
- **Iconos**: `--ui-icon-sm` 20 px, `--ui-icon-md` 24 px, `--ui-target` 44 px.

## Reglas de iconografía

- Un solo set: `ionicons/icons`, variantes `*Outline` (mismo trazo) salvo el
  chevron de volver (`chevronBack`). Nada de emojis como icono funcional.
- Clases `ui-icon-sm` / `ui-icon-md` para el tamaño.
- Todo botón solo-icono lleva `aria-label` y la clase `ui-icon-button`
  (44×44, estados pressed/hover/focus/disabled incluidos).
- Icono + texto cuando el significado no sea evidente.

## Primitivos (`src/components/shell/`)

| Pieza              | Uso                                                                                                                                                |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BackButton`       | Chevron + nombre del destino (`SCREEN_LABELS`). Lo pinta `PatientLayout` en la barra común de toda pantalla no raíz; no lo dupliques en la página. |
| `AppHeader`        | Cabecera de pantalla: `back`, `title` (h1) y `actions`. Para vistas nuevas fuera de `PatientLayout`.                                               |
| `ScreenState`      | `kind="loading"` (skeleton, `aria-busy`), `"empty"` (qué hacer + acción), `"error"` (mensaje + Reintentar, `role="alert"`).                        |
| `useEdgeSwipeBack` | Gesto de borde izquierdo para volver. Ya montado en `PatientLayout`: mueve el panel entero (barra incluida) y pinta detrás la pantalla de destino (`renderPeek`), sin indicador. |
| `useHardwareBack`  | Botón atrás de Android vía `ionBackButton` (prioridad 10). Ya montado en `PatientLayout`.                                                          |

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
