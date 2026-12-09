import type { ReactNode } from "react";
import { IonButton, IonIcon } from "@ionic/react";
import { motion } from "framer-motion";
import { sparkles } from "ionicons/icons";
import pearlSrc from "../../assets/vita/vita-insight-pearl@3x.png";
import { pearlBreathKeyframes, pearlBreathTransition } from "../../design/motion";
import { useMotionPrefs } from "../../hooks/useMotionPrefs";
import "./ia-native.css";

/**
 * Tarjeta aura de Vita (AWA-204): relleno lavanda con borde degradado
 * perla-iris y, a la izquierda, la orbe de Vita (Nutrición) o el destello
 * (Vita). La orbe es el export del nodo original de Figma (80:1188, "Orbe A ·
 * Burbuja", 32 pt) a 3×: la esfera ocupa 32 pt y el halo desborda su caja. Acciones opcionales en píldora: principal en iris y secundaria clara.
 *
 * Entra con fundido y 8 px hacia arriba en el spring `default`; con reduced
 * motion, solo el fundido de 150 ms. El relleno es opaco, así que no cambia
 * con reduced transparency. En reposo la orbe respira (1 → 1.02 → 1 en 6,4 s,
 * fila "Orbe Perla en reposo"); con reduced motion queda estática, también si
 * la preferencia cambia con la tarjeta montada. Sin haptic propio: el spec lo asigna a la acción
 * concreta (p. ej. `success` al guardar el suplemento), no a la tarjeta.
 */
export interface VitaInsightAction {
  label: string;
  onClick: () => void;
}

export interface VitaInsightProps {
  children: ReactNode;
  /** `orb`: orbe perla de Vita; `sparkle`: destello iris. */
  leading?: "orb" | "sparkle";
  primaryAction?: VitaInsightAction;
  secondaryAction?: VitaInsightAction;
  className?: string;
}

export function VitaInsight({ children, leading = "orb", primaryAction, secondaryAction, className }: VitaInsightProps) {
  const { reducedMotion, transition, variants } = useMotionPrefs();
  const appear = variants({
    hidden: { opacity: 0, y: 8 },
    shown: { opacity: 1, y: 0 },
  });

  return (
    <motion.aside
      className={["ia-aura", className].filter(Boolean).join(" ")}
      data-leading={leading}
      initial="hidden"
      animate="shown"
      variants={appear}
      transition={transition("default")}
    >
      <span className="ia-aura-leading" aria-hidden="true">
        {leading === "orb"
          ? (
            <motion.img
              className="ia-aura-pearl"
              src={pearlSrc}
              alt=""
              width={65}
              height={65}
              draggable={false}
              data-breathing={reducedMotion ? "off" : "on"}
              initial={false}
              animate={{ scale: reducedMotion ? 1 : [...pearlBreathKeyframes] }}
              transition={reducedMotion ? { duration: 0 } : pearlBreathTransition}
            />
          )
          : <IonIcon icon={sparkles} />}
      </span>
      <div className="ia-aura-body">
        <div className="ia-aura-text">{children}</div>
        {(primaryAction || secondaryAction) && (
          <div className="ia-aura-actions">
            {primaryAction && (
              <IonButton
                shape="round"
                className="ia-aura-primary"
                onClick={primaryAction.onClick}
              >
                {primaryAction.label}
              </IonButton>
            )}
            {secondaryAction && (
              <IonButton shape="round" className="ia-aura-secondary" onClick={secondaryAction.onClick}>
                {secondaryAction.label}
              </IonButton>
            )}
          </div>
        )}
      </div>
    </motion.aside>
  );
}
