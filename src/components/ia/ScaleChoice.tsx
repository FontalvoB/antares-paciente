import { useEffect, useId, useRef } from "react";
import { motion, useAnimationControls } from "framer-motion";
import { useMotionPrefs } from "../../hooks/useMotionPrefs";
import { scales } from "../../design/motion";
import { selection } from "../../services/haptics";
import { focusRadio, radioKeyTarget } from "./roving";
import "./ia-native.css";

/**
 * Escala de caras (AWA-204, "Cara de ánimo"): pulso a escala 1.08 con el
 * spring `playful` (0.7 · 0.3) en la cara elegida y haptic `selection`. En
 * reposo la cara elegida queda a escala 1 con aro iris, como en el frame.
 * Con reduced motion no hay escala, solo el cambio de estado.
 *
 * Primitivo justificado: las caras son ilustración; `IonRadio` dibuja su
 * propio control y no admite este contenido. Semántica de `radiogroup`.
 */
export type Face = "very-bad" | "bad" | "neutral" | "good" | "great";

export interface ScaleChoiceOption<T extends string | number> {
  value: T;
  label: string;
  face: Face;
}

export interface ScaleChoiceProps<T extends string | number> {
  /** Pregunta visible; también nombra el grupo. */
  label: string;
  options: readonly ScaleChoiceOption<T>[];
  value: T | undefined;
  onChange: (value: T) => void;
  /** Oculta la pregunta (cuando ya hay un título visible que la nombra). */
  hideLabel?: boolean;
  className?: string;
}

// Trazos medidos sobre el frame "Cerrar el día" (cara de 44 pt).
const MOUTHS: Record<Face, { d: string; fill?: boolean }> = {
  "very-bad": { d: "M14.5 31.2 Q21.75 24.8 29 31.2" },
  bad: { d: "M16.5 31 Q21.75 25.4 27 31" },
  neutral: { d: "M15.5 30 H28" },
  good: { d: "M16 26.5 Q22 32.5 28 26.5" },
  great: { d: "M14 26.5 Q22 25 30 26.5 Q27 31.5 22 31.5 Q17 31.5 14 26.5 Z", fill: true },
};

function FaceIcon({ face }: { face: Face }) {
  const mouth = MOUTHS[face];
  return (
    <svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true" focusable="false">
      <ellipse cx="16.75" cy="17.25" rx="1.75" ry="2.4" fill="currentColor" />
      <ellipse cx="27.25" cy="17.25" rx="1.75" ry="2.4" fill="currentColor" />
      <path
        d={mouth.d}
        fill={mouth.fill ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={mouth.fill ? 0.6 : 1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Cara con el pulso de selección: sube a 1.08 y vuelve a 1 con el spring
 * `playful`. Cada selección nueva arranca desde la escala en pantalla
 * (interrumpible). Con reduced motion no hay escala.
 */
function FaceBadge({ face, checked }: { face: Face; checked: boolean }) {
  const { reducedMotion, transition } = useMotionPrefs();
  const controls = useAnimationControls();
  const wasChecked = useRef(checked);

  useEffect(() => {
    const previous = wasChecked.current;
    wasChecked.current = checked;
    if (reducedMotion || checked === previous) return;
    const spring = transition("playful");
    if (!checked) {
      // Deseleccionada a mitad del pulso: vuelve a 1 desde donde esté.
      void controls.start({ scale: 1, transition: spring });
      return;
    }
    let cancelled = false;
    void controls.start({ scale: scales.moodFace, transition: spring }).then(() => {
      if (!cancelled) void controls.start({ scale: 1, transition: spring });
    });
    return () => {
      cancelled = true;
    };
  }, [checked, controls, reducedMotion, transition]);

  useEffect(() => {
    if (reducedMotion) controls.set({ scale: 1 });
  }, [controls, reducedMotion]);

  return (
    <motion.span className="ia-scale-face" initial={false} animate={controls}>
      <FaceIcon face={face} />
    </motion.span>
  );
}

export function ScaleChoice<T extends string | number>({
  label,
  options,
  value,
  onChange,
  hideLabel = false,
  className,
}: ScaleChoiceProps<T>) {
  const labelId = useId();
  const selectedIndex = options.findIndex((option) => option.value === value);

  const choose = (next: T) => {
    if (next === value) return;
    // Mismo handler que el cambio visual: el haptic sale en el mismo frame.
    selection();
    onChange(next);
  };

  return (
    <div className={["ia-scale", className].filter(Boolean).join(" ")}>
      <p id={labelId} className={hideLabel ? "ia-visually-hidden" : "ia-scale-label"}>{label}</p>
      <div role="radiogroup" aria-labelledby={labelId} className="ia-scale-options">
        {options.map((option, index) => {
          const checked = option.value === value;
          const focusable = checked || (selectedIndex === -1 && index === 0);
          return (
            <button
              key={String(option.value)}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={focusable ? 0 : -1}
              className="ia-scale-option"
              data-checked={checked || undefined}
              onClick={() => choose(option.value)}
              onKeyDown={(event) => {
                const target = radioKeyTarget(event, index, options.length);
                if (target === null) return;
                event.preventDefault();
                choose(options[target].value);
                focusRadio(event.currentTarget, target);
              }}
            >
              <FaceBadge face={option.face} checked={checked} />
              <span className="ia-scale-caption">{option.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
