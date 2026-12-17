import { giftOutline, happyOutline } from "ionicons/icons";
import { MODULE_MARKS } from "../../../components/shell/ModuleHeading";
import type { Screen as ScreenId } from "../../../types";
import type { ProtocolStepId } from "../state/wellness-home-store";

/** Qué hace cada paso y dónde se hace (módulo existente). */
export const STEP_META: Record<
  ProtocolStepId,
  { icon: string; description: string; module?: ScreenId; moduleLabel?: string }
> = {
  exercise: {
    icon: MODULE_MARKS.exercise.icon,
    description: "Haz la sesión de hoy a tu ritmo.",
    module: "wellness-exercise",
    moduleLabel: "Ir a Ejercicio",
  },
  diet: {
    icon: MODULE_MARKS.nutrition.icon,
    description: "Registra tu próxima comida.",
    module: "wellness-diet",
    moduleLabel: "Ir a Nutrición",
  },
  vitals: {
    icon: MODULE_MARKS.vitals.icon,
    description: "Anota tus medidas de hoy.",
    module: "wellness-vitals",
    moduleLabel: "Ir a Signos vitales",
  },
  emotional: {
    icon: happyOutline,
    description: "Elige la cara que refleja tu ánimo.",
  },
  chest: {
    icon: giftOutline,
    description: "Se abre cuando completas los otros cuatro pasos del día.",
  },
};
