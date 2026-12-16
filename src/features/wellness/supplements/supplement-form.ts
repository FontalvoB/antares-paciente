import type { MedicationProductType } from "../../../utils/medicationsApi";

/** Datos del formulario de registro (AWA-245), sin componentes. */

export type Unit = "g" | "mg" | "mcg" | "UI" | "cápsula" | "tableta" | "ml";

/** Tipo de producto (AWA-245): el mismo formulario registra un medicamento. */
export const PRODUCT_TYPES: readonly { value: MedicationProductType; label: string }[] = [
  { value: "supplement", label: "Suplemento" },
  { value: "vitamin", label: "Vitamina" },
  { value: "medication", label: "Medicamento" },
];

/**
 * Atajos frecuentes (AWA-245). Solo nombre, tipo y unidad habitual: elegir uno
 * nunca propone una cantidad (la dosis la indica el profesional).
 */
export const SUPPLEMENT_PRESETS: readonly {
  label: string;
  unit: Unit;
  productType: Exclude<MedicationProductType, "medication">;
}[] = [
  { label: "Vitamina D", unit: "UI", productType: "vitamin" },
  { label: "Vitamina C", unit: "mg", productType: "vitamin" },
  { label: "Complejo B", unit: "tableta", productType: "vitamin" },
  { label: "Magnesio", unit: "mg", productType: "supplement" },
  { label: "Omega-3", unit: "cápsula", productType: "supplement" },
  { label: "Calcio", unit: "mg", productType: "supplement" },
  { label: "Hierro", unit: "mg", productType: "supplement" },
  { label: "Zinc", unit: "mg", productType: "supplement" },
  { label: "Proteína en polvo", unit: "g", productType: "supplement" },
  { label: "Creatina", unit: "g", productType: "supplement" },
];

export const COPY: Record<
  MedicationProductType,
  { title: string; field: string; placeholder: string; missing: string; save: string; saved: string }
> = {
  supplement: {
    title: "Registrar suplemento",
    field: "Nombre del suplemento",
    placeholder: "Ej.: creatina, omega 3",
    missing: "Escribe el nombre del suplemento.",
    save: "Guardar suplemento",
    saved: "Suplemento guardado",
  },
  vitamin: {
    title: "Registrar vitamina",
    field: "Nombre de la vitamina",
    placeholder: "Ej.: vitamina D",
    missing: "Escribe el nombre de la vitamina.",
    save: "Guardar vitamina",
    saved: "Vitamina guardada",
  },
  medication: {
    title: "Registrar medicamento",
    field: "Nombre del medicamento",
    placeholder: "Nombre como aparece en la caja",
    missing: "Escribe el nombre del medicamento.",
    save: "Guardar medicamento",
    saved: "Medicamento guardado",
  },
};

/** Claves i18n del título y del aviso de guardado según el tipo. */
export const supplementCopy = (type: MedicationProductType) => COPY[type];

/**
 * Rango de la dosis escrita o con el selector. Regla del servidor: `dosage > 0`
 * con hasta 4 decimales, así que la menor dosis válida es 0,0001 (p. ej. 0,25
 * se guarda). El selector nunca baja a 0 ni recorta a ese mínimo: − solo baja
 * un paso completo (`strictStepDown`).
 */
export const DOSE_RANGE = { min: 0.0001, max: 100000 } as const;
