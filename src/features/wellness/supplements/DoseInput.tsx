import { useState } from "react";
import { supplementStep } from "./supplement-step";

/** Número escrito por la persona: dígitos con coma o punto decimal. */
function parseDose(text: string): number | null {
  const value = text.trim();
  if (!/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(value)) return null;
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

interface DoseInputProps {
  label: string;
  value: number;
  min: number;
  max: number;
  /** Unidad visible junto al número (solo visual; la unidad tiene su propio grupo). */
  unit: string;
  format: (value: number) => string;
  disabled?: boolean;
  onChange: (value: number) => void;
  /** Avisa si el texto escrito no es un número dentro del rango. */
  onValidityChange: (valid: boolean) => void;
}

/**
 * Dosis escrita (AWA-236): un campo grande con teclado decimal, sin − ni +.
 * Al enfocarlo se selecciona el número para reemplazarlo de una vez.
 *
 * Conserva el contrato que usa Vita (visible.ts): rol `spinbutton`, valores
 * ARIA y flechas ↑/↓ por pasos de `supplementStep`. ↓ solo baja un paso
 * completo: nunca lleva la dosis a 0 ni la recorta a un mínimo diminuto.
 * `aria-valuenow` es siempre el último número válido, no el texto a medio
 * escribir.
 */
export function DoseInput({
  label,
  value,
  min,
  max,
  unit,
  format,
  disabled = false,
  onChange,
  onValidityChange,
}: DoseInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const report = (bad: boolean) => {
    if (bad === invalid) return;
    setInvalid(bad);
    onValidityChange(!bad);
  };
  const text = format(value);

  const step = (up: boolean) => {
    const next = value + (up ? 1 : -1) * supplementStep(value);
    if (next < min || next > max) return;
    setDraft(null);
    report(false);
    onChange(next);
  };

  return (
    <label className="sp-dose-input" data-invalid={invalid || undefined}>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        enterKeyHint="done"
        role="spinbutton"
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={`${text} ${unit}`}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        className="sp-dose-value"
        value={draft ?? text}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          const raw = event.target.value;
          setDraft(raw);
          const parsed = parseDose(raw);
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
          } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            step(event.key === "ArrowUp");
          }
        }}
      />
      <span className="sp-dose-unit" aria-hidden="true">
        {unit}
      </span>
    </label>
  );
}
