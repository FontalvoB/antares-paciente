import { useEffect, useRef } from "react";
import { useI18n } from "../../i18n/I18nContext";
import { CompanionOrb, type VitaOrbState } from "./CompanionOrb";
import type { VitaPearlHandle } from "./vita-pearl/VitaPearl";
import { VitaVoiceCadence } from "./VitaVoicePresence";

/** Punto de integración de ios-assistant. No inicia audio ni solicita permisos. */
export interface DockVitaOrbProps {
  state?: VitaOrbState;
  onPress?: () => void;
  onLongPress?: () => void;
}

const HOLD_MS = 500;
const SLOP = 10;

export function DockVitaOrb({
  onPress, onLongPress, state, paused, expanded, activeCall,
}: DockVitaOrbProps & { paused: boolean; expanded: boolean; activeCall: boolean }) {
  const { t } = useI18n();
  const pearl = useRef<VitaPearlHandle>(null);
  const hold = useRef<number | undefined>(undefined);
  const origin = useRef<{ x: number; y: number; id: number } | null>(null);
  const consumed = useRef(false);
  const latest = useRef(onLongPress);
  latest.current = onLongPress;

  function finish(cancelled: boolean) {
    window.clearTimeout(hold.current);
    if (!origin.current) return;
    origin.current = null;
    if (cancelled) consumed.current = true;
    pearl.current?.release(!cancelled);
  }

  useEffect(() => {
    const cancel = () => finish(true);
    document.addEventListener("visibilitychange", cancel);
    window.addEventListener("blur", cancel);
    return () => {
      window.clearTimeout(hold.current);
      document.removeEventListener("visibilitychange", cancel);
      window.removeEventListener("blur", cancel);
    };
  }, []);
  useEffect(() => { if (paused) finish(true); }, [paused]);

  return (
    <button
      type="button"
      className="hm2-dock-vita"
      aria-label={t(activeCall ? "Restaurar llamada" : "Abrir conversación con Vita")}
      aria-description={activeCall ? undefined : t("Vita, tu acompañante. Toca para hablar.")}
      aria-haspopup="dialog"
      aria-expanded={!activeCall && expanded}
      onPointerDown={(event) => {
        if (event.button !== 0 || event.isPrimary === false) return;
        finish(true);
        consumed.current = false;
        origin.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
        pearl.current?.press();
        if (onLongPress) hold.current = window.setTimeout(() => {
          if (!origin.current || !latest.current) return;
          consumed.current = true;
          latest.current();
        }, HOLD_MS);
      }}
      onPointerMove={(event) => {
        const start = origin.current;
        if (start && start.id === event.pointerId &&
            Math.hypot(start.x - event.clientX, start.y - event.clientY) > SLOP) finish(true);
      }}
      onPointerUp={(event) => { if (event.pointerId === origin.current?.id) finish(false); }}
      onPointerCancel={() => finish(true)}
      onPointerLeave={() => finish(true)}
      onContextMenu={(event) => { if (onLongPress) event.preventDefault(); }}
      onClick={(event) => {
        const skip = consumed.current && event.detail !== 0;
        consumed.current = false;
        if (!skip) onPress?.();
      }}
    >
      <span className="hm2-dock-vita-art" aria-hidden="true">
        <CompanionOrb ref={pearl} state={state} paused={paused} />
      </span>
      <span className="hm2-dock-call-meter" aria-hidden="true">
        <VitaVoiceCadence />
        Vita
      </span>
    </button>
  );
}
