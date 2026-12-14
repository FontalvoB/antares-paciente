import { useRef } from "react";
import { useI18n } from "../../i18n/I18nContext";
import { getAccessToken } from "../../utils/authApi";
import { sessionUserId } from "../../utils/sessionIdentity";
import { confirmCapture, hasCaptureDetails, type CaptureAction } from "../../services/chat/vita-capture";
import { VitaCaptureCard } from "./VitaCaptureCard";

import { captureLabels as labels, displayValue } from "./captureFields";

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
