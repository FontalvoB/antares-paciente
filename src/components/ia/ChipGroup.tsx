import { useId } from "react";
import type { KeyboardEvent } from "react";
import { IonChip } from "@ionic/react";
import { selection } from "../../services/haptics";
import { focusRadio, radioKeyTarget } from "./roving";
import "./ia-native.css";

/**
 * Grupo de chips IA-native (AWA-204) sobre `IonChip`: blanco sobre vidrio y
 * relleno iris al elegirlos. Selección múltiple (`checkbox`) o única
 * (`radiogroup`), con haptic `selection` en el mismo handler del cambio.
 * El cambio de estado es directo (sin desplazamientos), igual con reduced
 * motion.
 */
export interface ChipOption<T extends string> {
  value: T;
  label: string;
}

interface BaseProps<T extends string> {
  /** Nombre accesible del grupo; visible salvo `hideLabel`. */
  label: string;
  hideLabel?: boolean;
  options: readonly ChipOption<T>[];
  disabled?: boolean;
  className?: string;
}

export interface MultiChipGroupProps<T extends string> extends BaseProps<T> {
  multiple: true;
  value: readonly T[];
  onChange: (value: T[]) => void;
}

export interface SingleChipGroupProps<T extends string> extends BaseProps<T> {
  multiple?: false;
  value: T | undefined;
  onChange: (value: T) => void;
}

export type ChipGroupProps<T extends string> = MultiChipGroupProps<T> | SingleChipGroupProps<T>;

const activates = (event: KeyboardEvent) => event.key === " " || event.key === "Enter";

export function ChipGroup<T extends string>(props: ChipGroupProps<T>) {
  const { label, hideLabel = false, options, disabled = false, className } = props;
  const labelId = useId();
  const isChecked = (value: T) =>
    props.multiple ? props.value.includes(value) : props.value === value;
  const selectedIndex = options.findIndex((option) => isChecked(option.value));

  const toggle = (value: T) => {
    if (disabled) return;
    if (props.multiple) {
      selection();
      props.onChange(props.value.includes(value)
        ? props.value.filter((item) => item !== value)
        : [...props.value, value]);
      return;
    }
    if (props.value === value) return;
    selection();
    props.onChange(value);
  };

  return (
    <div className={["ia-chips", className].filter(Boolean).join(" ")}>
      <p id={labelId} className={hideLabel ? "ia-visually-hidden" : "ia-chips-label"}>{label}</p>
      <div
        role={props.multiple ? "group" : "radiogroup"}
        aria-labelledby={labelId}
        aria-disabled={disabled || undefined}
        className="ia-chips-list"
      >
        {options.map((option, index) => {
          const checked = isChecked(option.value);
          const focusable = props.multiple || checked || (selectedIndex === -1 && index === 0);
          return (
            <IonChip
              key={option.value}
              role={props.multiple ? "checkbox" : "radio"}
              aria-label={option.label}
              aria-checked={checked ? "true" : "false"}
              aria-disabled={disabled ? "true" : undefined}
              tabIndex={disabled ? -1 : focusable ? 0 : -1}
              className="ia-chip"
              disabled={disabled}
              onClick={() => toggle(option.value)}
              onKeyDown={(event: KeyboardEvent<HTMLIonChipElement>) => {
                if (activates(event)) {
                  event.preventDefault();
                  toggle(option.value);
                  return;
                }
                if (props.multiple) return;
                const target = radioKeyTarget(event, index, options.length);
                if (target === null) return;
                event.preventDefault();
                toggle(options[target].value);
                focusRadio(event.currentTarget, target);
              }}
            >
              {option.label}
            </IonChip>
          );
        })}
      </div>
    </div>
  );
}
