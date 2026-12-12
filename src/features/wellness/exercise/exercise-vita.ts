/** Porqué del día de Ejercicio en la voz de Vita. */
type Translate = (key: string, params?: Record<string, string>) => string;

const PHASE_WHY = [
  "Estás en Adaptación: tu cuerpo se acostumbra a moverse cada día. La constancia pesa más que la intensidad.",
  "Estás en Construcción: sumamos fuerza poco a poco, semana a semana.",
  "Estás en Intensificación: las sesiones piden un poco más, y el descanso también cuenta.",
  "Estás en Consolidación: afianzas lo que lograste para que se quede contigo.",
];

/**
 * Por qué la sesión de hoy es así, en la voz de Vita: primero lo que explica
 * el Motor (`why[]`: sueño, energía, dolor, racha), luego el ajuste de hoy,
 * la semana de descarga, el día suave y, si no hay nada más, la fase.
 */
export function exerciseVitaReason(input: {
  t: Translate;
  lang: string;
  why?: { es: string; en: string }[];
  adjust?: string;
  deload: boolean;
  mobilityDay: boolean;
  phaseLevel: number;
}): string {
  const { t, lang } = input;
  const first = input.why?.find((item) => item?.es || item?.en);
  if (first) return lang.startsWith("en") ? first.en || first.es : first.es || first.en;
  if (input.adjust) return input.adjust;
  if (input.deload) return t("Esta semana es de descarga: entrenas más suave para que tu cuerpo asimile lo trabajado.");
  if (input.mobilityDay) return t("Hoy toca un día suave de movilidad: también suma a tu progreso.");
  return t(PHASE_WHY[Math.min(3, Math.max(0, input.phaseLevel))]);
}
