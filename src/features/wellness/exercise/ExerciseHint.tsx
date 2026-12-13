import { useEffect } from "react";
import { useI18n } from "../../../i18n/I18nContext";
import { vitaBubble } from "../vita";

interface Props {
  state: "rest" | "done" | "resume" | "pending" | "unavailable";
  gentle?: boolean;
  reason?: string;
}

/** R10. La vista solo propone el texto. El shell decide cuándo mostrarlo. */
export function ExerciseHint({ state, gentle, reason }: Props) {
  const { t } = useI18n();
  const kind = state === "pending" && gentle ? "gentle" : state;
  const text = (state === "pending" && reason?.trim()) || (kind === "rest" ? t("Hoy toca descansar.")
    : kind === "done" ? t("¡Sesión de hoy completada!")
      : kind === "resume" ? t("¿Retomamos donde quedaste?")
        : kind === "unavailable" ? t("¿Revisamos tu plan?")
          : kind === "gentle" ? t("Hoy bajamos el ritmo.")
            : t("¿Revisamos tu sesión de hoy?"));
  const prompt = kind === "rest" ? t("Explícame el descanso de hoy.")
    : kind === "done" ? t("¿Qué sigue después de mi sesión?")
      : kind === "unavailable" ? t("¿Cómo consulto mi plan de ejercicio?")
        : t("¿Por qué tengo esta sesión hoy?");
  useEffect(() => {
    return vitaBubble.say({ id: "exercise." + kind, source: "exercise", text, action: { prompt } });
  }, [kind, text, prompt]);
  return null;
}
