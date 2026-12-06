# Diseño: aw-ux-base

## Tokens

### Movimiento (`variables.css`)

| Token                    | Valor                            | Uso                                  |
| ------------------------ | -------------------------------- | ------------------------------------ |
| `--motion-micro`         | 120 ms                           | feedback al tocar (pressed)          |
| `--motion-fast`          | 150 ms                           | salidas, hover, foco                 |
| `--motion-base`          | 180 ms                           | cambios de estado, entrada de piezas |
| `--motion-enter`         | 220 ms                           | entrada de pantalla                  |
| `--motion-ease-out`      | `cubic-bezier(0.22, 1, 0.36, 1)` | entrar                               |
| `--motion-ease-in`       | `cubic-bezier(0.4, 0, 1, 1)`     | salir                                |
| `--motion-ease-standard` | `cubic-bezier(0.2, 0, 0, 1)`     | estados                              |

Con `prefers-reduced-motion: reduce` las duraciones pasan a `0ms`; el estado
final se conserva (no se apaga el cambio, solo la animación). Solo se animan
`transform`, `opacity`, `filter` y colores; nunca layout.

### Color semántico (`variables.css`)

Alias de la paleta violeta clara vigente; ningún hex nuevo:

| Token                           | Fuente                                                    | Contraste medido            |
| ------------------------------- | --------------------------------------------------------- | --------------------------- |
| `--ui-surface`                  | `--wm-canvas`                                             | —                           |
| `--ui-surface-raised`           | `--wm-surface-solid`                                      | —                           |
| `--ui-text` | `--wm-ink` (#152e57) | 13.46:1 sobre blanco |
| `--ui-text-secondary` | `--wm-muted` (#4f5f74) | 6.52:1 |
| `--ui-primary` | `--wm-violet` (#4b3a9e) | 8.76:1 (7.69:1 sobre canvas) |
| `--ui-primary-pressed` | `--aw-deep` | 15.99:1 |
| `--ui-primary-soft`             | `--wm-pill-bg`                                            | fondo de chips              |
| `--ui-border`                   | `--wm-line`                                               | decorativo                  |
| `--ui-focus`                    | `--wm-ink`                                                | anillo 2 px                 |
| `--ui-success` / `--ui-warning` / `--ui-danger` | `--wellness-success`, ámbar 70 % + `--aw-deep`, `--wellness-error` | 4.93:1 / 5.73:1 (ámbar puro 3.64:1) / 6.57:1 |

Estados `pressed/hover/focus/disabled` se definen una vez en `ui-base.css`
(clases `.ui-icon-button`, `.ui-back`) y se reutilizan.

## Primitivos (`src/components/shell/`)

- `BackButton`: chevron `chevronBack` 24 px + etiqueta de destino (patrón iOS),
  target ≥ 44 px, `aria-label` "Volver a {destino}".
- `AppHeader`: fila de cabecera con `BackButton` opcional, título `h1` y zona
  de acciones; respeta `safe-area` por el marco `app-safe-viewport`.
- `ScreenState`: `loading` (skeleton con `aria-busy`), `empty` (icono + texto +
  acción) y `error` (mensaje + reintentar, `role="alert"`).
- `useEdgeSwipeBack(ref, { enabled, onBack })`: Pointer Events, arranque en los
  primeros 20 px, umbral 35 % del ancho o velocidad > 0.5 px/ms, cancela si el
  gesto es vertical. Mientras arrastra traslada la página con `transform` y
  muestra un indicador; al soltar completa (180 ms, ease-in) o vuelve (150 ms).

## Navegación (rebanada A)

`src/navigation/back-stack.ts` (puro, con tests):

- `push(stack, from, to)`: si `to` es la raíz ("home") vacía la pila; si `to` es
  el elemento superior (un "Volver" explícito al origen) desapila; si no, apila
  `from`. Límite de 20 entradas.
- `pop(stack)`: devuelve destino y pila restante; vacía → "home".

`AppContext` expone `goBack`, `canGoBack` y `backTarget`. `navigate` conserva su
contrato (y `vitalsReturnTo`/`moduleReturnTo`). `PatientLayout` coloca el
`BackButton` en la barra común (`PatientMenu leading`) y monta el gesto de
borde sobre `.patient-page`. El botón atrás de Android se registra en
`ionBackButton` con prioridad 10 (por debajo de overlays y menú) y cede al
siguiente manejador cuando no hay historial.

## Orbe (rebanada B)

Nueva capa `.perla-volume` dentro de `.perla-frame` (acompaña flotación,
saltos y escala de voz), recortada al disco del asset (inset 4.6 %):

1. Terminador: gradiente radial desplazado abajo-derecha en `multiply`.
2. Caída de borde: sombra interior proporcional a `--perla-box`.
3. Luz de rebote inferior en `screen`.
4. Especular: elipse suave arriba-izquierda, fuera de la zona de los ojos.
5. Sombra de contacto más nítida (núcleo + penumbra). En `xs`/`sm` sigue oculta: a ese tamaño ensucia avatares y botones.

En `xs` solo terminador y especular (a 32 px el resto es ruido).
