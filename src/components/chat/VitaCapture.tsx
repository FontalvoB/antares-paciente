import { useRef } from "react";
import { useI18n } from "../../i18n/I18nContext";
import { getAccessToken } from "../../utils/authApi";
import { sessionUserId } from "../../utils/sessionIdentity";
import { confirmCapture, hasCaptureDetails, type CaptureAction } from "../../services/chat/vita-capture";
import { VitaCaptureCard } from "./VitaCaptureCard";

const labels: Record<string, string> = {
  metricCode: "Medición", value: "Valor", unitCode: "Unidad", observedAt: "Fecha y hora",
  scheduledAt: "Hora programada", status: "Estado", snoozeMinutes: "Posponer (min)",
  mealCode: "Comida", calories: "Energía (kcal)", proteinG: "Proteína (g)",
  carbsG: "Carbohidratos (g)", fatG: "Grasa (g)", fiberG: "Fibra (g)",
  amountMl: "Agua (ml)", moodScore: "Ánimo", localDate: "Fecha",
  step: "Paso", symptom: "Síntoma", day: "Día del plan", minutes: "Duración (min)",
};

function displayValue(field: string, value: string | number, language: string) {
  if (field === "mealCode" && typeof value === "string") {
    const meals: Record<string, [string, string]> = {
      des: ["Desayuno", "Breakfast"], alm: ["Almuerzo", "Lunch"],
      mer: ["Merienda", "Snack"], cen: ["Cena", "Dinner"],
    };
    return meals[value]?.[language === "en" ? 1 : 0] ?? value;
  }
  if (typeof value === "number") return new Intl.NumberFormat(language, { maximumFractionDigits: 10 }).format(value);
  if (field === "observedAt" || field === "scheduledAt") {
    const instant = Date.parse(value);
    if (Number.isFinite(instant)) return new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" }).format(instant);
  }
  return value;
}

export function VitaCapture({ action, channel, onEdit, onDecision }: {
  action: CaptureAction;
  channel: "voice" | "chat";
  onEdit?: () => void;
  onDecision?: (status: "saved" | "cancelled") => void;
}) {
  const { t, lang } = useI18n();
  const owner = sessionUserId(getAccessToken());
  const initialOwner = useRef(owner);
  if (!owner || initialOwner.current !== owner) return null;
  return (
    <VitaCaptureCard
      proposal={{
        id: action.proposalId,
        incomplete: !hasCaptureDetails(action),
        summary: action.resumen,
        fields: Object.entries(action.campos).map(([key, value]) => ({
          label: t(labels[key]), value: displayValue(key, value, lang),
        })),
        expiresAt: action.expiresAt,
        unusual: action.requiresAdditionalConfirmation,
      }}
      decide={async (decision, signal) => {
        if (decision === "cancel") {
          onDecision?.("cancelled");
          return { status: "cancelled" };
        }
        if (decision === "edit") {
          onEdit?.();
          return { status: "editing" };
        }
        if (decision === "undo") return { status: "blocked" };
        const status = await confirmCapture(action, decision === "confirmUnusual", { owner, signal, language: lang }, channel);
        if (status === "saved") onDecision?.("saved");
        return { status };
      }}
    />
  );
}
