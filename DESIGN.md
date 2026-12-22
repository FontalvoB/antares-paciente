# DESIGN.md — Vita by Antares (app iOS)

Fuente de verdad visual para los agentes. Si algo de aquí choca con el código, gana este archivo
(y se anota la diferencia en TASKS.md como tarea).

## Producto

App móvil del programa de bienestar Vita by Antares (antes Agentic Wellness AI y Copp Adresd). La persona sigue un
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

Se toma el **principio**, nunca la estética ni los assets. Cada módulo tiene sus referencias principales;
ante una duda, gana la que reduzca pasos y ansiedad del usuario.

### Protocolo (hábitos diarios, el plan de 365 días)

| App | Qué tomar | Qué NO copiar |
|---|---|---|
| **Apple Fitness / Salud** (anillos) | Progreso del día de un vistazo, cierre del día con celebración sobria + haptic, resúmenes semanales | Métricas sin explicación |
| **Gentler Streak** | Tono compasivo: el descanso cuenta, sin castigar rachas rotas; gráficos con personalidad propia | Ilustraciones copiadas |
| **Oura** | Un "puntaje del día" con explicación en una frase y qué hacer hoy; detalle bajo demanda | Densidad de datos en el home |
| **Headspace / Calm** | Cada paso del protocolo explica *por qué* importa en 1–2 líneas; contenido corto y cálido | Ilustraciones infantiles, fondos de gradiente |
| **Noom** | Cambio de hábito por lecciones cortas diarias y progreso por etapas | Gamificación ruidosa, presión |
| **Finch / Streaks** | Marcar un hábito en 1 toque; feedback inmediato y satisfactorio | Mascotas o tono infantil |
| **Duolingo** | Siguiente paso siempre evidente ("qué sigue hoy") y camino visible del plan | Racha como castigo, notificaciones culposas |

### Nutrición (plan, registro con foto, historial)

| App | Qué tomar | Qué NO copiar |
|---|---|---|
| **Yazio / Lifesum** | Resumen del día limpio (meta, consumido, restante), comidas por momento del día, plantillas de plato | Muros de paywall a mitad del flujo |
| **Cronometer** | Detalle nutricional serio y confiable, pero bajo demanda | Tablas densas como vista principal |
| **Nourish** | Plan guiado por un profesional, lenguaje sin culpa | — |
| **Foto → resultado** (apps de calorías por IA) | Foto → resultado editable en segundos, con confianza visible y corrección fácil | Prometer precisión clínica |
| **Wolt / Rappi** | Fotografía de comida grande y apetitosa, tarjetas sin bordes; formatos locales es-CO y confianza LATAM | Banners y promos, saturación del home |

### Ejercicio (rutina Motor 365, guía, chequeo previo)

| App | Qué tomar | Qué NO copiar |
|---|---|---|
| **Nike Training Club** | Sesión guiada paso a paso: ejercicio actual grande, siguiente visible, temporizador claro, video corto | Estética deportiva agresiva |
| **Fitbod** | Adaptar la sesión al estado del día (tiempo, equipo, energía) y sustituir un ejercicio sin romper el plan | Jerga de gimnasio |
| **ASICS Studio / Ladder** | Audio + guía visual sincronizados; la sesión se sigue sin mirar la pantalla todo el tiempo | Comunidad / ranking como foco |
| **Apple Fitness+** | Resumen post-sesión con lo logrado y una celebración breve | — |

### Datos, vitales e IA (Vita)

| App | Qué tomar | Qué NO copiar |
|---|---|---|
| **Whoop** | Recuperación/esfuerzo traducidos a una recomendación concreta del día | Paleta negra genérica, jerga atlética |
| **Welltory / Bearable** | Correlaciones explicadas en lenguaje simple ("duermes mejor los días que caminas") | Gráficos que el usuario tenga que interpretar solo |
| **Perplexity / ChatGPT** | Respuestas con tarjetas y chips de siguiente paso; "pensando" discreto; voz de primera clase | Home solo de chat |
| **Nubank / Revolut** | Onboarding corto y progresivo; cifras tabulares protagonistas; confianza visual | Exceso de widgets |

### Transversales
- **Apple HIG / Liquid Glass**: materiales de barra nativos, SF Symbols, Dynamic Type, sheets con detents, haptics sutiles.
- **Airbnb**: jerarquía tipográfica, transiciones lista → detalle con continuidad, modo oscuro cuidado.
- **Linear**: precisión y consistencia de tokens (no su estética oscura).
- Dirección completa del estudio: `~/.config/agent-kit/DESIGN.base.md` §2–§10 (lo que no defina este archivo).

## Tokens

- **Contrato actual**: `src/theme/variables.css`, bloque `:root` desde la línea ~333 → `--ui-*`
  (canvas, surface, text, border, primary, success, warning, danger, sos, focus, glass, scrim) y
  `--motion-*` (final del archivo). **Todo CSS nuevo usa `--ui-*` y `--motion-*`.**
- Legado (no usar en CSS nuevo; migrar cuando se toque la pantalla): `--aw-*`, `--ia-*`, `--wellness-*`
  (mismo archivo, líneas 9–265).
- Estilos por módulo: `src/features/wellness/protocol/wellness-protocol.css`,
  `src/features/wellness/nutrition/wellness-diet.css`, `src/features/wellness/exercise/exercise-screen.css`,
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
- Vita puede respirar y flotar en ciclos ambientales de 4 s. Sus transiciones duran hasta 400 ms. Se detiene fuera de vista y con Reduce Motion.
- Haptics (`@capacitor/haptics`): ligero al completar un paso, éxito al cerrar el día. Nunca en scroll.

## Modo oscuro

Hoy **no existe** (AGENTS.md lo lista como migración futura). Las capturas en oscuro sirven para
detectar roturas (texto invisible, superficies Ionic que cambian solas). Implementarlo es un módulo
aparte, después de Protocolo/Nutrición/Ejercicio.

## Identidad que se conserva

El índigo, los lilas, los degradados suaves, las superficies redondeadas y los botones píldora que ya usa la
app son parte de su identidad: se conservan y se pulen (decisión de Luis, 2026-12-16). Los degradados salen de
tokens, acompañan a la jerarquía y nunca bajan el contraste del texto ni tapan un dato.

## PROHIBIDO

- Degradados morado/azul decorativos, sin función ni relación con los que ya usa la app.
- Emojis como íconos (usar `ionicons` / SF Symbols vía `IonIcon`).
- Píldoras en todo: solo en el botón principal, tabs, chips y filtros.
- Tarjetas con borde + sombra + radio grande en todo (elige una: superficie, o borde, o sombra).
- Labels monospace o numeración decorativa "01/02/03".
- Contraste < 4.5:1 en texto (3:1 en controles y texto ≥ 24 px).
- Estados vacíos sin CTA.
- Áreas táctiles < 44×44 pt. Contenido bajo el notch / home indicator (respetar `env(safe-area-inset-*)`).
- Spinners infinitos sin mensaje ni reintento; errores sin acción.
- Texto visible sin `t("…")` (i18n es/en).
