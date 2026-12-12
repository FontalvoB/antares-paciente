# DESIGN.md — Agentic Wellness AI (app iOS)

Fuente de verdad visual para los agentes. Si algo de aquí choca con el código, gana este archivo
(y se anota la diferencia en TASKS.md como tarea).

## Producto

App móvil del programa de bienestar Agentic Wellness AI (antes Copp Adresd). La persona sigue un
plan de 365 días con un **protocolo** diario (pasos/hábitos), **nutrición** (plan, registro de comidas
con foto, historial), **ejercicio** (rutina del Motor 365 con dosis y chequeo previo), suplementos,
signos vitales (Apple Health), check-in emocional y Vita (asistente IA).

Prioridad de trabajo actual: **1) Protocolo** (hoy muy básico) → **2) Nutrición** → **3) Ejercicio** →
resto de módulos e inconsistencias globales.

## Sensación

Calmada, clínica sin ser fría, confiable. Una acción principal clara por pantalla. Progreso visible
(el día de hoy, lo que falta, lo logrado) sin gamificación ruidosa. Texto en español primero, tono
cercano, sin promesas de resultados ni lenguaje clínico (diagnóstico, tratamiento, dosis, cura).

## Apps de referencia

<!-- DEJAR VACÍO PARA EL DUEÑO DEL PRODUCTO -->

## Tokens

- **Contrato actual**: `src/theme/variables.css`, bloque `:root` desde la línea ~333 → `--ui-*`
  (canvas, surface, text, border, primary, success, warning, danger, sos, focus, glass, scrim) y
  `--motion-*` (final del archivo). **Todo CSS nuevo usa `--ui-*` y `--motion-*`.**
- Legado (no usar en CSS nuevo; migrar cuando se toque la pantalla): `--aw-*`, `--ia-*`, `--wellness-*`
  (mismo archivo, líneas 9–265).
- Estilos por módulo: `src/features/wellness/protocol/wellness-protocol.css`,
  `src/features/wellness/nutrition/wellness-diet.css`, `src/features/wellness/exercise/wellness-exercise.css`,
  base en `src/theme/ui-base.css`, `src/theme/global.css` (enorme: no añadir más ahí).
- Ionic: `setupIonicReact({ mode: 'ios' })`; variables `--ion-*` mapeadas a `--ui-*`.
- Cero hex sueltos en componentes. Un valor nuevo → token nuevo en `variables.css` con comentario de contraste.

## Tipografía y Dynamic Type

- Inter (texto/UI, `--ui-font-sans`) y Space Grotesk (solo números grandes/títulos display).
- Tamaños en `rem` para que el zoom de texto de iOS escale; probar con texto al 200 %
  (Ajustes → Accesibilidad → Pantalla y tamaño del texto) en `agent-small`.
- Mínimo 12 px para texto secundario, 16 px para cuerpo y campos (evita zoom de iOS al enfocar).
- Jerarquía: un `h1` por pantalla, `h2` por sección. Sin texto en mayúsculas sostenidas para párrafos.

## Movimiento y Reduce Motion

- Framer Motion para contenido; transiciones y springs en `src/design/motion.ts` (`reducedFadeTransition`
  como alternativa). CSS con `--motion-*` y bloque `@media (prefers-reduced-motion: reduce)`.
- Con Reduce Motion: solo fundidos ≤200 ms, sin desplazamientos, sin bucles, sin parallax.
- Haptics (`@capacitor/haptics`): ligero al completar un paso, éxito al cerrar el día. Nunca en scroll.

## Modo oscuro

Hoy **no existe** (AGENTS.md lo lista como migración futura). Las capturas en oscuro sirven para
detectar roturas (texto invisible, superficies Ionic que cambian solas). Implementarlo es un módulo
aparte, después de Protocolo/Nutrición/Ejercicio.

## PROHIBIDO

- Gradientes morado/azul (incluye `--aw-action-gradient` y `--ui-accent-gradient` en botones y
  tarjetas: usar `--ui-primary` sólido; el gradiente queda solo para la orbe de marca de Vita).
- Emojis como íconos (usar `ionicons` / SF Symbols vía `IonIcon`).
- Botones píldora en todo (píldora solo para chips/filtros; CTA con radio del sistema).
- Tarjetas con borde + sombra + radio grande en todo (elige una: superficie, o borde, o sombra).
- Labels monospace o numeración decorativa "01/02/03".
- Contraste < 4.5:1 en texto (3:1 en controles y texto ≥ 24 px).
- Estados vacíos sin CTA.
- Áreas táctiles < 44×44 pt. Contenido bajo el notch / home indicator (respetar `env(safe-area-inset-*)`).
- Spinners infinitos sin mensaje ni reintento; errores sin acción.
- Texto visible sin `t("…")` (i18n es/en).
