# aw-ux-base: base de experiencia, navegación con gesto y orbe 3D

## Aprobación

Mandato y aprobación explícita del dueño en conversación el 06-12-2026
(`.tmp/prompt-claude-ux.md` + `.tmp/prompt-claude-ux-go.md`): escribir el change y
ejecutar base + rebanada A + rebanada B en la misma corrida, sin push ni merge.

## Por qué

La app no tiene una experiencia consistente. La auditoría a 390 y 320 px
(`backlog.md`) muestra:

- Seis variantes de "volver" ("Volver", "Volver a Inicio", "Volver al inicio",
  "Volver al perfil", "Volver al protocolo", "Volver a la app"), cada una con su
  propio estilo y un destino fijo que no siempre es la pantalla de origen
  (Nutrición abierta desde el menú vuelve a Protocolo).
- La navegación es una máquina de estados sin historial: no existe "volver a
  donde estaba", ni gesto de borde (patrón iPhone), ni botón atrás de Android.
- No hay tokens de movimiento ni semánticos de color; cada módulo usa hex,
  duraciones y easings propios.
- El orbe de Vita es una imagen plana con iluminación uniforme: se lee como un
  disco, no como una esfera.

## Qué cambia

1. **Base de sistema** (`src/theme/variables.css`, `src/theme/ui-base.css`,
   `src/components/shell/`):
   - Tokens de movimiento `--motion-*` (120/150/180/220 ms, easings de entrada y
     salida) neutralizados con `prefers-reduced-motion`.
   - Tokens semánticos `--ui-*` sobre la paleta violeta clara vigente (`--wm-*`,
     `--aw-*`): superficie, superficie elevada, texto primario/secundario,
     primario, primario presionado, borde, foco, éxito/aviso/error. Sin colores
     nuevos.
   - Iconografía: ionicons, tamaños `--ui-icon-sm` (20) y `--ui-icon-md` (24),
     icon-button de 44 px con `aria-label` obligatorio por tipo.
   - Primitivos: `BackButton`, `AppHeader`, `ScreenState` (loading con skeleton,
     empty, error) y el hook `useEdgeSwipeBack`. Documentados en
     `src/components/shell/README.md`.
2. **Rebanada A, navegación**: pila de historial sobre la máquina de estados
   actual (`navigate` apila, `goBack` desapila, "home" es raíz), chevron de
   volver en la barra común de todas las pantallas no raíz, gesto de borde
   izquierdo para volver y botón atrás de Android.
3. **Rebanada B, orbe**: capas de volumen sobre la imagen actual (sombra de
   terminador, caída de borde, especular suave, luz de rebote y sombra de
   contacto más definida). Sin WebGL ni assets nuevos.

## Fuera de alcance (backlog)

Unificar las cabeceras propias de cada módulo con `AppHeader`, barra de tabs
del paciente, carga diferida de `three`/voz y el resto de hallazgos de
`backlog.md`.

## Riesgos

- Gesto de borde frente a carruseles horizontales: solo se activa en los
  primeros 20 px y con desplazamiento claramente horizontal.
- Android con navegación por gestos ya envía "atrás" desde el borde: se atiende
  vía `ionBackButton`, sin duplicar el gesto web en nativo Android.
- Validación nativa pendiente (sin credenciales y APK antiguo); ver `tasks.md`.
