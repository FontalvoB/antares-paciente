import { useEffect, useRef, useState } from "react";
import { IonButton, IonSkeletonText } from "@ionic/react";
import { motion, useAnimationControls, type PanInfo } from "framer-motion";
import pearlSrc from "../../../assets/home-v2/pearl-home.webp";
import { VitaPearl, type VitaPearlHandle } from "../../../components/brand/vita-pearl/VitaPearl";
import { voicePhaseExpression } from "../../../components/brand/vita-pearl/voice-expression";
import { useApp } from "../../../context/AppContext";
import { useMotionPrefs } from "../../../hooks/useMotionPrefs";
import { light } from "../../../services/haptics";
import { useI18n } from "../../../i18n/I18nContext";
import type { VitaSuggestion } from "../vita/vita-suggestions";
import { readVitaCallLevel, useVitaCallPresence } from "../vita/call-presence";

/** Distancia o velocidad horizontal que descarta la nube al soltar. */
const DISMISS_OFFSET = 88;
const DISMISS_VELOCITY = 600;

/** "Nube nueva = rebote del orbe + haptic light (máx. 1 por sesión)". */
let bouncedThisSession = false;
const seenThisSession = new Set<string>();

/**
 * Nube de Vita junto al orbe (AWA-210). Tocar abre Vita; deslizar a un lado
 * descarta el aviso (también con el botón "Descartar aviso", visible al
 * enfocarlo con teclado o lector de pantalla).
 */
export function HomeVitaCloud({
  suggestion,
  loading,
  expanded,
  onOpen,
  onDismiss,
  intro,
  activeCallLabel,
  delay = 0,
}: {
  suggestion: VitaSuggestion | null;
  loading: boolean;
  expanded: boolean;
  onOpen: () => void;
  onDismiss?: () => void;
  intro?: { text: string; startVoice: () => void };
  activeCallLabel?: string;
  /** Retraso de la capa "nube" en la entrada de Inicio. */
  delay?: number;
}) {
  const { t } = useI18n();
  const { reducedMotion, transition } = useMotionPrefs();
  const { voiceOpen, voiceMinimized } = useApp();
  // AWA-216: con la llamada minimizada, la Perla de Inicio sigue la fase real
  // y lee el nivel que la llamada ya muestreó (voz del paciente al escuchar,
  // de Vita al hablar). Sin llamada minimizada, reposa.
  const call = useVitaCallPresence();
  const liveCall = voiceOpen && voiceMinimized && call ? call : null;
  const expression = liveCall ? voicePhaseExpression(liveCall.phase, liveCall.muted) : "rest";
  const orb = useAnimationControls();
  const pearl = useRef<VitaPearlHandle>(null);
  // Abrir Vita no espera a la Perla: la acción original va primero y el saludo la acompaña.
  const withGreeting = (open: () => void) => () => {
    open();
    pearl.current?.greet();
  };
  const openVita = withGreeting(onOpen);
  const [dragging, setDragging] = useState(false);
  const dragged = useRef(false);
  const id = suggestion?.id;

  useEffect(() => {
    if (!id || loading || seenThisSession.has(id)) return;
    const first = seenThisSession.size === 0;
    seenThisSession.add(id);
    // La primera nube de la sesión llega con la entrada; el rebote marca la nube nueva.
    if (first || bouncedThisSession) return;
    bouncedThisSession = true;
    light();
    if (!reducedMotion) void orb.start({ scale: [1, 1.08, 1], transition: transition("playful") });
  }, [id, loading, orb, reducedMotion, transition]);

  const endDrag = (_: unknown, info: PanInfo) => {
    setDragging(false);
    if (Math.abs(info.offset.x) > DISMISS_OFFSET || Math.abs(info.velocity.x) > DISMISS_VELOCITY) onDismiss?.();
  };

  return (
    <motion.div
      className="hm2-vita"
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      // "Nube con pop 0.8/0.35": spring `momentum`; con reduced motion, fundido.
      transition={{ ...transition("momentum"), delay }}
    >
      <motion.div className="hm2-hero-orb" animate={orb}>
        <span className="hm2-call-wave hm2-call-wave-one" aria-hidden="true" />
        <span className="hm2-call-wave hm2-call-wave-two" aria-hidden="true" />
        <span className="hm2-call-wave hm2-call-wave-three" aria-hidden="true" />
        <span className="hm2-orb-art" aria-hidden="true">
          <VitaPearl
            ref={pearl}
            variant="home"
            expression={expression}
            reducedMotion={reducedMotion}
            ambient
            readInputLevel={expression === "listening" ? readVitaCallLevel : undefined}
            readOutputLevel={expression === "speaking" ? readVitaCallLevel : undefined}
            // Con la llamada a pantalla completa encima, Inicio no se ve: la Perla duerme.
            paused={Boolean(voiceOpen && !voiceMinimized)}
            fallback={<img className="hm2-pearl" src={pearlSrc} alt="" width={318} height={360} draggable={false} />}
          />
        </span>
        <IonButton fill="clear" className="hm2-hero-orb-action" onClick={openVita}
          aria-label={t("Abrir Vita")} aria-haspopup="dialog" aria-expanded={expanded}
          // Presionar aplasta la Perla; un scroll que cancela el toque la suelta sin rebote.
          onPointerDown={(event) => { if (event.button === 0) pearl.current?.press(); }}
          onPointerUp={() => pearl.current?.release(true)}
          onPointerCancel={() => pearl.current?.release(false)}
          onPointerLeave={() => pearl.current?.release(false)}
          onKeyDown={(event) => { if ((event.key === " " || event.key === "Enter") && !event.repeat) pearl.current?.press(); }}
          onKeyUp={(event) => { if (event.key === " " || event.key === "Enter") pearl.current?.release(true); }}
          onBlur={() => pearl.current?.release(false)} />
      </motion.div>
      {activeCallLabel ? (
        <div className="hm2-cloud-track hm2-live-call">
          <button type="button" className="hm2-cloud" aria-haspopup="dialog" onClick={openVita}>
            <span className="hm2-cloud-name">{t("Vita")}</span>
            <span className="hm2-cloud-text">{activeCallLabel}</span>
            <span className="hm2-intro-voice-link">{t("Restaurar llamada")}</span>
          </button>
        </div>
      ) : intro ? (
        <div className="hm2-cloud-track hm2-cloud-intro">
          <button type="button" className="hm2-cloud" aria-haspopup="dialog" onClick={withGreeting(intro.startVoice)}>
            <span className="hm2-cloud-name">{t("Vita")}</span>
            <span className="hm2-cloud-text">{intro.text}</span>
            <span className="hm2-intro-voice-link">{t("Hablar con Vita")}</span>
          </button>
        </div>
      ) : loading || !suggestion ? (
        <div className="hm2-cloud hm2-cloud-skeleton" role="status" aria-label={t("Cargando…")}>
          <IonSkeletonText animated style={{ width: "88%", height: 12 }} />
          <IonSkeletonText animated style={{ width: "62%", height: 12 }} />
        </div>
      ) : (
        <motion.div
          key={suggestion.id}
          className="hm2-cloud-track"
          drag={onDismiss ? "x" : false}
          dragSnapToOrigin
          dragElastic={0.5}
          dragMomentum={false}
          onDragStart={() => { setDragging(true); dragged.current = true; }}
          onDragEnd={endDrag}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={transition("default")}
          data-dragging={dragging || undefined}
        >
          <button
            type="button"
            className="hm2-cloud"
            aria-haspopup="dialog"
            aria-expanded={expanded}
            aria-label={`${t(suggestion.text, suggestion.params)} ${t("Abrir Vita")}`}
            onPointerDown={() => { dragged.current = false; }}
            onClick={(event) => {
              // Un arrastre que termina sobre la nube no cuenta como toque.
              if (dragged.current) { event.preventDefault(); dragged.current = false; return; }
              openVita();
            }}
          >
            <span className="hm2-cloud-name">{t("Vita")}</span>
            <span className="hm2-cloud-text">{t(suggestion.text, suggestion.params)}</span>
          </button>
          {onDismiss && (
            <button type="button" className="hm2-cloud-dismiss" onClick={onDismiss}>
              {t("Descartar aviso")}
            </button>
          )}
        </motion.div>
      )}
    </motion.div>
  );
}
