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
 * Lista de frecuentes (AWA-245, ampliada en AWA-236). Solo nombre, tipo y
 * unidad habitual: elegir uno nunca propone una cantidad (la dosis la indica el
 * profesional). El backend no tiene catálogo de suplementos ni vitaminas: esta
 * lista es local y lo que no esté se escribe como nombre libre.
 */
export const SUPPLEMENT_PRESETS: readonly {
  label: string;
  unit: Unit;
  productType: Exclude<MedicationProductType, "medication">;
}[] = [
  { label: "Vitamina D", unit: "UI", productType: "vitamin" },
  { label: "Magnesio", unit: "mg", productType: "supplement" },
  { label: "Omega-3", unit: "cápsula", productType: "supplement" },
  { label: "Creatina", unit: "g", productType: "supplement" },
  { label: "Vitamina C", unit: "mg", productType: "vitamin" },
  { label: "Proteína en polvo", unit: "g", productType: "supplement" },
  { label: "Complejo B", unit: "tableta", productType: "vitamin" },
  { label: "Vitamina B12", unit: "mcg", productType: "vitamin" },
  { label: "Multivitamínico", unit: "tableta", productType: "vitamin" },
  { label: "Ácido fólico", unit: "mcg", productType: "vitamin" },
  { label: "Biotina", unit: "mcg", productType: "vitamin" },
  { label: "Calcio", unit: "mg", productType: "supplement" },
  { label: "Hierro", unit: "mg", productType: "supplement" },
  { label: "Zinc", unit: "mg", productType: "supplement" },
  { label: "Melatonina", unit: "mg", productType: "supplement" },
  { label: "Colágeno", unit: "g", productType: "supplement" },
  { label: "Probiótico", unit: "cápsula", productType: "supplement" },
  { label: "Fibra (psyllium)", unit: "g", productType: "supplement" },
  { label: "Electrolitos", unit: "g", productType: "supplement" },
  { label: "Potasio", unit: "mg", productType: "supplement" },
];

export type SupplementPreset = (typeof SUPPLEMENT_PRESETS)[number];

/** Minúsculas y sin tildes: «acido» encuentra «Ácido fólico». */
export const fold = (text: string) =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/**
 * Frecuentes que coinciden con lo escrito (por palabra o por inicio), ya
 * traducidos con `label`. Con «Vitamina» solo se listan vitaminas.
 */
export function matchPresets(
  query: string,
  productType: MedicationProductType,
  label: (preset: SupplementPreset) => string = (preset) => preset.label,
): SupplementPreset[] {
  if (productType === "medication") return [];
  const wanted = fold(query);
  return SUPPLEMENT_PRESETS.filter(
    (preset) => productType !== "vitamin" || preset.productType === "vitamin",
  ).filter((preset) => !wanted || fold(label(preset)).includes(wanted));
}

/** Cuántos frecuentes se ven antes de «Ver todos». */
export const PRESETS_PREVIEW = 6;

export const COPY: Record<
  MedicationProductType,
  { title: string; field: string; placeholder: string; missing: string; save: string; saved: string }
> = {
  supplement: {
    title: "Registrar suplemento",
    field: "Nombre del suplemento",
    placeholder: "Busca o escribe el nombre",
    missing: "Escribe el nombre del suplemento.",
    save: "Guardar suplemento",
    saved: "Suplemento guardado",
  },
  vitamin: {
    title: "Registrar vitamina",
    field: "Nombre de la vitamina",
    placeholder: "Busca o escribe el nombre",
    missing: "Escribe el nombre de la vitamina.",
    save: "Guardar vitamina",
    saved: "Vitamina guardada",
  },
  medication: {
    title: "Registrar medicamento",
    field: "Nombre del medicamento",
    placeholder: "Busca en el catálogo o escribe el nombre",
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
