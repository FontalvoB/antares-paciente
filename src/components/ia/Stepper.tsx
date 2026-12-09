import { useId, useRef } from "react";
import { IonButton, IonIcon } from "@ionic/react";
import { AnimatePresence, motion } from "framer-motion";
import { add, remove } from "ionicons/icons";
import { useMotionPrefs } from "../../hooks/useMotionPrefs";
import { selection } from "../../services/haptics";
import { useT } from "../../i18n/I18nContext";
import "./ia-native.css";

/**
 * Stepper IA-native (AWA-204): píldora lavanda con − / + en iris y el valor
 * en el centro. Cada paso dispara `selection`; el número entra con el spring
 * `default` en la dirección del cambio (con reduced motion, fundido de 150 ms).
 * La animación usa `popLayout`, así que pulsaciones rápidas la interrumpen
 * desde el valor en pantalla.
 *
 * Primitivo justificado: Ionic no tiene stepper numérico. El valor es un
 * `spinbutton` accesible (flechas, Inicio/Fin) y los botones son `IonButton`.
 */
export interface StepperProps {
  /** Nombre accesible (p. ej. "Dolor"). */
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  /** Texto visible y accesible del valor (p. ej. `v => \`${v} / 10\``). */
  format?: (value: number) => string;
  /** `sm` 36 px (Cerrar el día) o `md` 40 px (sheet de suplemento). */
  size?: "sm" | "md";
  disabled?: boolean;
  className?: string;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function Stepper({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  format = String,
  size = "md",
  disabled = false,
  className,
}: StepperProps) {
  const t = useT();
  const { transition, variants } = useMotionPrefs();
  const direction = useRef(1);
  const valueId = useId();
  const text = format(value);

  const set = (next: number) => {
    const target = clamp(next, min, max);
    if (disabled || target === value) return;
    direction.current = target > value ? 1 : -1;
    selection();
    onChange(target);
  };

  const digit = variants({
    enter: (dir: number) => ({ opacity: 0, y: dir * 8 }),
    center: { opacity: 1, y: 0 },
    exit: (dir: number) => ({ opacity: 0, y: dir * -8 }),
  });

  return (
    <div
      className={["ia-stepper", className].filter(Boolean).join(" ")}
      data-size={size}
      aria-disabled={disabled || undefined}
    >
      <IonButton
        fill="clear"
        className="ia-stepper-button"
        disabled={disabled || value <= min}
        aria-label={t("Disminuir {label}", { label })}
        aria-controls={valueId}
        onClick={() => set(value - step)}
      >
        <IonIcon icon={remove} aria-hidden="true" />
      </IonButton>
      <span
        id={valueId}
        role="spinbutton"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={text}
        aria-disabled={disabled || undefined}
        className="ia-stepper-value"
        onKeyDown={(event) => {
          const next = {
            ArrowUp: value + step,
            ArrowRight: value + step,
            ArrowDown: value - step,
            ArrowLeft: value - step,
            Home: min,
            End: max,
          }[event.key];
          if (next === undefined) return;
          event.preventDefault();
          set(next);
        }}
      >
        <AnimatePresence mode="popLayout" initial={false} custom={direction.current}>
          <motion.span
            key={text}
            custom={direction.current}
            variants={digit}
            initial="enter"
            animate="center"
            exit="exit"
            transition={transition("default")}
          >
            {text}
          </motion.span>
        </AnimatePresence>
      </span>
      <IonButton
        fill="clear"
        className="ia-stepper-button"
        disabled={disabled || value >= max}
        aria-label={t("Aumentar {label}", { label })}
        aria-controls={valueId}
        onClick={() => set(value + step)}
      >
        <IonIcon icon={add} aria-hidden="true" />
      </IonButton>
    </div>
  );
}
