import { useEffect, useRef } from "react";
import { useI18n } from "../../i18n/I18nContext";
import { getAccessToken } from "../../utils/authApi";
import { sessionUserId } from "../../utils/sessionIdentity";
import { confirmCapture, hasCaptureDetails, type CaptureAction } from "../../services/chat/vita-capture";
import { voiceEvent } from "../../services/chat/vita-voice-events";
import { VitaCaptureCard } from "./VitaCaptureCard";

import { captureRows } from "./captureFields";

export function VitaCapture({ action, channel, onEdit, onDecision }: {
  action: CaptureAction;
  channel: "voice" | "chat";
  onEdit?: () => void;
  onDecision?: (status: "saved" | "cancelled") => void;
}) {
  const { t, lang } = useI18n();
  const owner = sessionUserId(getAccessToken());
  const initialOwner = useRef(owner);
  const { proposalId, kind } = action;
  useEffect(() => {
    if (channel === "voice") voiceEvent("card_shown", "shown", { tool: kind });
  }, [channel, proposalId, kind]);
  if (!owner || initialOwner.current !== owner) return null;
  return (
    <VitaCaptureCard
      proposal={{
        id: action.proposalId,
        incomplete: !hasCaptureDetails(action),
        summary: action.resumen,
        fields: captureRows(action.campos, lang, t),
        expiresAt: action.expiresAt,
        unusual: action.requiresAdditionalConfirmation,
      }}
      decide={async (decision, signal) => {
        if (decision === "cancel") {
          if (channel === "voice") voiceEvent("confirm", "declined", { tool: kind });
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
