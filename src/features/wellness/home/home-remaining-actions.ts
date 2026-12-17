import foodArt from "../../../assets/explore/nutrition.webp";
import exerciseArt from "../../../assets/explore/exercise.webp";
import vitalsArt from "../../../assets/explore/vitals.webp";
import moonArt from "../../../assets/explore/moon.webp";
import type { Screen } from "../../../types";
import type { ProtocolStepId } from "../state/wellness-home-store";
import type { HomeToday } from "./home-today";

const ACTIONS = [
  { id: "diet", label: "Nutrición", screen: "wellness-diet", art: foodArt },
  { id: "exercise", label: "Ejercicio", screen: "wellness-exercise", art: exerciseArt },
  { id: "vitals", label: "Signos vitales", screen: "wellness-vitals", art: vitalsArt },
  { id: "emotional", label: "Bienestar emocional", screen: "protocol", art: moonArt },
] as const satisfies readonly { id: ProtocolStepId; label: string; screen: Screen; art: string }[];

export function remainingHomeActions(today: HomeToday) {
  const completed = today.completedStepIds;
  if (today.status !== "ready" || today.paused || !completed) return null;
  return {
    pending: ACTIONS.filter(({ id }) => !completed.includes(id)),
    done: ACTIONS.filter(({ id }) => completed.includes(id)),
  };
}
