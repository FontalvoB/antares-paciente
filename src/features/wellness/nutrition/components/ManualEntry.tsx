import { useState } from "react";
import {
  IonButton,
  IonIcon,
  IonSearchbar,
  IonSegment,
  IonSegmentButton,
} from "@ionic/react";
import { addOutline, closeOutline, removeOutline } from "ionicons/icons";
import type { PhotoDraft } from "../diet-store";
import { FOODS } from "../meal-catalog";
import { FoodIcon } from "./FoodIcon";
import type { FoodId } from "../meal-catalog";
import {
  defaultItem,
  draftFromItems,
  searchFoods,
  stepItem,
  unitGrams,
} from "../manual-entry";
import type { ManualItem } from "../manual-entry";
import type { NutritionFormat } from "../nutrition-format";
import { MacroFields } from "./MacroFields";

interface ManualEntryProps {
  draft: PhotoDraft;
  onDraftChange: (draft: PhotoDraft) => void;
  showAllErrors: boolean;
  fmt: NutritionFormat;
}

/**
 * Registro manual (AWA-198): busca en el catálogo local, ajusta unidades y
 * cantidades con steppers de 44 px y deja editar los valores antes de confirmar.
 */
export function ManualEntry({
  draft,
  onDraftChange,
  showAllErrors,
  fmt,
}: ManualEntryProps) {
  const { t, lang, format } = fmt;
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<ManualItem[]>([]);
  const results = searchFoods(query).filter(
    (id) => !items.some((item) => item.food === id),
  );
  const foodName = (id: FoodId) =>
    lang === "en" ? FOODS[id][1] : t(FOODS[id][0]);

  const commit = (next: ManualItem[]) => {
    setItems(next);
    onDraftChange(draftFromItems(next));
  };

  return (
    <div className="wl-diet-manual">
      <IonSearchbar
        value={query}
        debounce={0}
        placeholder={t("Buscar alimento")}
        aria-label={t("Buscar alimento")}
        onIonInput={(event) => setQuery(event.detail.value ?? "")}
      />
      {query.trim() !== "" &&
        (results.length ? (
          <ul className="wl-diet-results" aria-label={t("Resultados")}>
            {results.map((id) => (
              <li key={id}>
                <button
                  type="button"
                  className="wl-diet-search-result wl-press"
                  onClick={() => {
                    commit([...items, defaultItem(id)]);
                    setQuery("");
                  }}
                >
                  <FoodIcon code={id} className="wl-diet-result-icon" />
                  <span>{foodName(id)}</span>
                  <IonIcon icon={addOutline} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p role="status">{t("Sin resultados. Escribe los valores abajo.")}</p>
        ))}
      {items.length > 0 && (
        <ul className="wl-diet-items" aria-label={t("Alimentos añadidos")}>
          {items.map((item, index) => {
            const name = foodName(item.food);
            const amount =
              item.unit === "unit"
                ? t("{count} u.", { count: format(item.amount) })
                : t("{value} g", { value: format(item.amount) });
            const replace = (next: ManualItem) =>
              commit(
                items.map((current, position) =>
                  position === index ? next : current,
                ),
              );
            return (
              <li key={item.food} className="wl-diet-item">
                <FoodIcon code={item.food} />
                <span className="wl-diet-item-name">{name}</span>
                {unitGrams(item.food) > 0 && (
                  <IonSegment
                    className="wl-diet-unit"
                    value={item.unit}
                    aria-label={t("Unidad de {food}", { food: name })}
                    onIonChange={(event) => {
                      const unit = event.detail.value === "unit" ? "unit" : "g";
                      if (unit !== item.unit)
                        replace(
                          unit === "unit"
                            ? { ...item, unit, amount: 1 }
                            : { ...item, unit, amount: unitGrams(item.food) },
                        );
                    }}
                  >
                    <IonSegmentButton value="unit">
                      {t("Unidad")}
                    </IonSegmentButton>
                    <IonSegmentButton value="g">{t("g")}</IonSegmentButton>
                  </IonSegment>
                )}
                <div
                  className="wl-stepper"
                  role="group"
                  aria-label={t("Cantidad de {food}", { food: name })}
                >
                  <button
                    type="button"
                    aria-label={t("Menos {food}", { food: name })}
                    onClick={() => replace(stepItem(item, -1))}
                  >
                    <IonIcon icon={removeOutline} aria-hidden="true" />
                  </button>
                  <output aria-live="polite" className="wl-num">
                    {amount}
                  </output>
                  <button
                    type="button"
                    aria-label={t("Más {food}", { food: name })}
                    onClick={() => replace(stepItem(item, 1))}
                  >
                    <IonIcon icon={addOutline} aria-hidden="true" />
                  </button>
                </div>
                <IonButton
                  fill="clear"
                  aria-label={t("Quitar {food}", { food: name })}
                  onClick={() =>
                    commit(items.filter((_, position) => position !== index))
                  }
                >
                  <IonIcon
                    icon={closeOutline}
                    slot="icon-only"
                    aria-hidden="true"
                  />
                </IonButton>
              </li>
            );
          })}
        </ul>
      )}
      <p>
        {t(
          "Revisa y ajusta los valores antes de confirmar. El registro solo se aplica al confirmar.",
        )}
      </p>
      <p>{t("La porción y la fibra son opcionales.")}</p>
      <MacroFields
        draft={draft}
        onChange={onDraftChange}
        showAllErrors={showAllErrors}
      />
    </div>
  );
}
