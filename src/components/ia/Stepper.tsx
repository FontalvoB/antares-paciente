import { useId, useRef, useState } from "react";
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
 *
 * Con `editable` (AWA-245) el valor es un `<input>` decimal nativo que conserva
 * la clase, el rol `spinbutton`, los valores ARIA y las flechas ↑/↓: Vita sigue
 * editándolo con las mismas teclas. `IonInput` dejaría el rol y la clase en el
 * host y no en el campo real. Acepta coma o punto; `aria-valuenow` siempre es el
 * último número válido, nunca el texto a medio escribir.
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
  /** Permite escribir el valor (decimal, con coma o punto). */
  editable?: boolean;
  /** Con `editable`: avisa si el texto escrito no es un número dentro del rango. */
  onValidityChange?: (valid: boolean) => void;
  /**
   * − y ↓ solo bajan un paso completo: si ese paso quedaría por debajo de `min`
   * no hacen nada y − se desactiva, en vez de recortar al mínimo (AWA-245: la
   * dosis nunca baja a 0 ni salta a 0,0001). Sin esta opción, bajar recorta a `min`.
   */
  strictStepDown?: boolean;
}

/** Número escrito por la persona: dígitos con coma o punto decimal. */
function parseStepperDraft(text: string): number | null {
  const value = text.trim();
  if (!/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(value)) return null;
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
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
  editable = false,
  onValidityChange,
  strictStepDown = false,
}: StepperProps) {
  const t = useT();
  const { transition, variants } = useMotionPrefs();
  const direction = useRef(1);
  const valueId = useId();
  const text = format(value);
  // Texto en edición (solo `editable`). `null` muestra el valor confirmado.
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const report = (bad: boolean) => {
    if (bad === invalid) return;
    setInvalid(bad);
    onValidityChange?.(!bad);
  };

  const canStepDown = strictStepDown ? value - step >= min : value > min;

  const set = (next: number) => {
    if (disabled) return;
    if (strictStepDown && next < value && next < min) return;
    if (editable) {
      setDraft(null);
      report(false);
    }
    const target = clamp(next, min, max);
    if (target === value) return;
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
        disabled={disabled || !canStepDown}
        aria-label={t("Disminuir {label}", { label })}
        aria-controls={valueId}
        onClick={() => set(value - step)}
      >
        <IonIcon icon={remove} aria-hidden="true" />
      </IonButton>
      {editable ? (
        <input
          id={valueId}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          role="spinbutton"
          aria-label={label}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
          aria-valuetext={text}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          className="ia-stepper-value"
          value={draft ?? text}
          onChange={(event) => {
            const raw = event.target.value;
            setDraft(raw);
            const parsed = parseStepperDraft(raw);
            if (parsed === null || parsed < min || parsed > max) {
              report(true);
              return;
            }
            report(false);
            if (parsed !== value) onChange(parsed);
          }}
          onBlur={() => {
            if (!invalid) setDraft(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              event.currentTarget.blur();
              return;
            }
            // ← → Inicio y Fin mueven el cursor dentro del texto.
            const next = { ArrowUp: value + step, ArrowDown: value - step }[event.key];
            if (next === undefined) return;
            event.preventDefault();
            set(next);
          }}
        />
      ) : (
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
      )}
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
