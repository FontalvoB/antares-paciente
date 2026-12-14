import { useState } from "react";
import {
  IonButton,
  IonIcon,
  IonInput,
  IonSearchbar,
  IonSegment,
  IonSegmentButton,
} from "@ionic/react";
import { addOutline, closeOutline, removeOutline } from "ionicons/icons";
import type { FoodDraft, PhotoDraft } from "../diet-store";
import { FOODS, type FoodId } from "../meal-catalog";
import {
  catalogDraft,
  defaultItem,
  searchFoods,
  unitGrams,
} from "../manual-entry";
import { EMPTY_PHOTO, mealDraft, parsePhoto, resizeFood } from "../photo-draft";
import type { NutritionFormat } from "../nutrition-format";
import { MacroFields } from "./MacroFields";
import { FoodIcon } from "./FoodIcon";

interface ManualEntryProps {
  draft: PhotoDraft;
  onDraftChange: (draft: PhotoDraft) => void;
  showAllErrors: boolean;
  fmt: NutritionFormat;
  detected?: boolean;
  onSearching?: (active: boolean) => void;
}

/** Catálogo, texto libre y análisis comparten las mismas filas persistidas. */
export function ManualEntry({
  draft,
  onDraftChange,
  showAllErrors,
  fmt,
  detected,
  onSearching,
}: ManualEntryProps) {
  const { t, lang, format, energy, grams } = fmt;
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<number>();
  const items = draft.items ?? [];
  const results = searchFoods(query).filter(
    (id) => !items.some((item) => item.code === id),
  );
  const nameOf = (id: FoodId) =>
    lang === "en" ? FOODS[id][1] : t(FOODS[id][0]);
  const commit = (next: FoodDraft[]) => onDraftChange(mealDraft(next));
  const add = (id?: FoodId) => {
    const line: FoodDraft = id
      ? catalogDraft(defaultItem(id), lang)
      : {
          name: query.trim(),
          amount: 0,
          unit: "g",
          values: { ...EMPTY_PHOTO },
        };
    setQuery("");
    onSearching?.(false);
    setEditing(id ? undefined : items.length);
    commit([...items, line]);
  };
  const text = query.trim();
  return (
    <div className="wl-diet-manual" data-vita-dirty={items.length > 0 || editing != null || undefined}>
      <IonSearchbar
        value={query}
        debounce={0}
        placeholder={t("Buscar alimento")}
        aria-label={t("Buscar alimento")}
        onIonInput={(event) => {
          const next = event.detail.value ?? "";
          setQuery(next);
          onSearching?.(!!next.trim());
        }}
      />
      {text && (
        <ul className="wl-diet-results" aria-label={t("Resultados")}>
          {results.map((id) => (
            <li key={id}>
              <IonButton
                fill="clear"
                className="wl-diet-search-result"
                onClick={() => add(id)}
              >
                <FoodIcon code={id} className="wl-diet-result-icon" />
                <span>{nameOf(id)}</span>
                <IonIcon slot="end" icon={addOutline} aria-hidden="true" />
              </IonButton>
            </li>
          ))}
          {!results.some(
            (id) => nameOf(id).toLowerCase() === text.toLowerCase(),
          ) && (
            <li>
              <IonButton
                fill="clear"
                className="meal-free"
                onClick={() => add()}
              >
                <IonIcon slot="start" icon={addOutline} aria-hidden="true" />
                {t("Añadir «{food}» a mano", { food: text })}
              </IonButton>
            </li>
          )}
        </ul>
      )}
      {!items.length && !text && (
        <p className="meal-help" role={showAllErrors ? "alert" : "status"}>
          {t(
            "Busca un alimento para calcular sus nutrientes o añade uno a mano.",
          )}
        </p>
      )}
      {!!items.length && (
        <ul
          className="wl-diet-items"
          aria-label={t(
            detected ? "Alimentos detectados" : "Alimentos añadidos",
          )}
        >
          {items.map((item, index) => {
            const { name, values, unit } = item;
            const code = item.code as FoodId | undefined;
            const amount =
              unit === "unit"
                ? item.amount
                : Number(values.grams.replace(",", "."));
            const step = unit === "unit" ? 1 : 10;
            const complete = parsePhoto(values) && amount > 0;
            const expanded =
              editing === index || (!complete && (showAllErrors || !code));
            const replace = (next: FoodDraft) =>
              commit(items.map((v, i) => (i === index ? next : v)));
            const label = name || t("Alimento");
            return (
              <li key={index} className="meal-line">
                <div className="meal-line-top">
                  <FoodIcon code={code} name={name} />
                  <IonInput
                    aria-label={t("Nombre del alimento")}
                    placeholder={t("Nombre del alimento")}
                    className={
                      showAllErrors && !name.trim()
                        ? "ion-invalid ion-touched"
                        : ""
                    }
                    errorText={t("Campo obligatorio.")}
                    value={name}
                    required
                    onIonInput={(event) =>
                      replace({ ...item, name: event.detail.value ?? "" })
                    }
                  />
                  <IonButton
                    fill="clear"
                    aria-label={t("Quitar {food}", { food: label })}
                    onClick={() => {
                      setEditing(undefined);
                      commit(items.filter((_, i) => i !== index));
                    }}
                  >
                    <IonIcon
                      icon={closeOutline}
                      slot="icon-only"
                      aria-hidden="true"
                    />
                  </IonButton>
                </div>
                {code && unitGrams(code) > 0 && (
                  <IonSegment
                    className="wl-diet-unit"
                    value={unit}
                    aria-label={t("Unidad de {food}", { food: label })}
                    onIonChange={(event) => {
                      const next = event.detail.value === "unit" ? "unit" : "g";
                      if (unit === next) return;
                      const size = unitGrams(code);
                      const count =
                        next === "unit"
                          ? Math.max(1, Math.round(amount / size))
                          : amount * size;
                      const resized =
                        next === "unit" ? resizeFood(item, count * size) : item;
                      replace({ ...resized, amount: count, unit: next });
                    }}
                  >
                    <IonSegmentButton value="unit">
                      {t("Unidad")}
                    </IonSegmentButton>
                    <IonSegmentButton value="g">{t("g")}</IonSegmentButton>
                  </IonSegment>
                )}
                <div className="meal-line-bottom">
                  {amount > 0 && Number.isFinite(amount) && (
                    <div
                      className="wl-stepper"
                      role="group"
                      aria-label={t("Cantidad de {food}", { food: label })}
                    >
                      <IonButton
                        fill="clear"
                        disabled={amount <= step}
                        aria-label={t("Menos {food}", { food: label })}
                        onClick={() => replace(resizeFood(item, amount - step))}
                      >
                        <IonIcon
                          slot="icon-only"
                          icon={removeOutline}
                          aria-hidden="true"
                        />
                      </IonButton>
                      <output className="wl-num" aria-live="polite">
                        {unit === "unit"
                          ? t("{count} u.", { count: format(amount) })
                          : grams(amount)}
                      </output>
                      <IonButton
                        fill="clear"
                        aria-label={t("Más {food}", { food: label })}
                        onClick={() => replace(resizeFood(item, amount + step))}
                      >
                        <IonIcon
                          slot="icon-only"
                          icon={addOutline}
                          aria-hidden="true"
                        />
                      </IonButton>
                    </div>
                  )}
                  <IonButton
                    fill="clear"
                    disabled={!complete}
                    aria-expanded={Boolean(expanded)}
                    onClick={() => setEditing(expanded ? undefined : index)}
                  >
                    {values.kcal &&
                    Number.isFinite(Number(values.kcal.replace(",", ".")))
                      ? energy(Number(values.kcal.replace(",", "."))) + " · "
                      : ""}
                    {t(
                      !complete
                        ? "Completa los valores"
                        : expanded
                          ? "Listo"
                          : "Editar",
                    )}
                  </IonButton>
                </div>
                {expanded && (
                  <MacroFields
                    draft={values}
                    requireGrams
                    showAllErrors={showAllErrors}
                    onChange={(next) => {
                      setEditing(index);
                      const changed = next.grams !== values.grams;
                      const weight = Number(next.grams.replace(",", "."));
                      replace({
                        ...item,
                        values: next,
                        ...(changed && {
                          unit: "g" as const,
                          amount: weight || 0,
                        }),
                      });
                    }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!!items.length && (
        <p className="meal-total">
          <span>{t("Total")}</span>
          <strong>{draft.kcal ? energy(Number(draft.kcal)) : "—"}</strong>
        </p>
      )}
    </div>
  );
}
