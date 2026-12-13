import { useEffect, useRef, useState } from "react";
import {
  IonButton,
  IonActionSheet,
  IonProgressBar,
  IonIcon,
  IonItem,
  IonItemOption,
  IonItemOptions,
  IonItemSliding,
  IonList,
  IonModal,
  IonToast,
} from "@ionic/react";
import { closeOutline, createOutline, trashOutline } from "ionicons/icons";
import { parseLocalDate } from "../../state/wellness-home-store";
import { measuredTotals } from "../diet-store";
import type { DietEntry, PhotoDraft, PhotoEstimate, ReviewedMeal } from "../diet-store";
import { MEAL_CATALOG, MEAL_IDS } from "../meal-catalog";
import type { MealId } from "../meal-catalog";
import {
  adherenceGrid,
  formatEntryDate,
  HISTORY_PAGE_SIZE,
  historySummary,
} from "../nutrition-history";
import type { NutritionFormat } from "../nutrition-format";
import { MacroFields } from "./MacroFields";
import { ManualEntry } from "./ManualEntry";
import { FoodIcon } from "./FoodIcon";
import { EMPTY_PHOTO, asDraft, parsePhoto } from "../photo-draft";

const LEVELS = [0, 1, 2, 3, 4] as const;
const mealLabel = (id: MealId) => MEAL_CATALOG[MEAL_IDS.indexOf(id)].label;

function draftFromEntry(entry: DietEntry): PhotoDraft {
  const values = entry.values as Partial<PhotoEstimate>;
  const text = (value: number | null | undefined) =>
    value === null || value === undefined ? "" : String(value);
  return {
    ...EMPTY_PHOTO,
    items: entry.values.items?.every((item) => item.values)
      ? entry.values.items.map((item) => ({
          ...item,
          values: asDraft(item.values!),
        }))
      : undefined,
    grams: text(values.grams),
    kcal: text(values.kcal),
    proteinG: text(values.proteinG),
    carbsG: text(values.carbsG),
    fatG: text(values.fatG),
    fiberG: text(values.fiberG),
  };
}

interface HistoryTabProps {
  syncDate?: string;
  targetKcal?: number;
  today: Date;
  startDate: string;
  entries: DietEntry[];
  meals: Record<string, number>;
  onDelete: (entry: DietEntry) => DietEntry | null;
  onUndo: (entry: DietEntry) => boolean;
  onEdit: (entry: DietEntry, values: ReviewedMeal) => boolean;
  /** Vacío sin filtro (N15): lleva a Hoy para registrar la primera comida. */
  onGoToday?: () => void;
  fmt: NutritionFormat;
}

/** Historial (AWA-196): 5 semanas de adherencia, resumen y registros paginados localmente. */
export function HistoryTab({
  syncDate,
  today,
  targetKcal,
  startDate,
  entries,
  meals,
  onDelete,
  onUndo,
  onEdit,
  onGoToday,
  fmt,
}: HistoryTabProps) {
  const { t, locale, format, energy, macros } = fmt;
  const [filter, setFilter] = useState<string | null>(null);
  const [visible, setVisible] = useState(HISTORY_PAGE_SIZE);
  const [deleting, setDeleting] = useState<DietEntry | null>(null);
  const [searching, setSearching] = useState(false);
  const [removed, setRemoved] = useState<DietEntry | null>(null);
  const [editing, setEditing] = useState<DietEntry | null>(null);
  const [draft, setDraft] = useState<PhotoDraft>(EMPTY_PHOTO);
  const [editError, setEditError] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const grid = adherenceGrid(meals, today, startDate);
  const summary = historySummary(grid, meals, today);
  const filtered = filter
    ? entries.filter((entry) => entry.date === filter)
    : entries;
  const totals = new Map<string, number | null>();
  for (const entry of filtered) {
    const { kcal } = measuredTotals([entry]);
    const previous = totals.get(entry.date);
    totals.set(
      entry.date,
      previous === null || kcal == null ? null : (previous ?? 0) + kcal,
    );
  }
  const nutrients = (entry: DietEntry) => {
    const { kcal, proteinG, carbsG, fatG } = measuredTotals([entry]);
    const parts =
      proteinG != null && carbsG != null && fatG != null
        ? [macros({ proteinG, carbsG, fatG })]
        : [
            proteinG != null &&
              t("{value} g proteína", { value: format(proteinG) }),
            carbsG != null &&
              t("{value} g carbohidratos", { value: format(carbsG) }),
            fatG != null && t("{value} g grasas", { value: format(fatG) }),
          ].filter(Boolean);
    return (
      <>
        <strong>{kcal == null ? t("Calorías sin dato") : energy(kcal)}</strong>
        {parts.length ? " · " + parts.join(" · ") : ""}
      </>
    );
  };
  const foods = (entry: DietEntry) => {
    const rows = entry.confirmedItems ?? entry.values.items?.map(food => ({
      name: food.name,
      code: food.code,
      portion: food.unit === "unit"
        ? t("{count} u.", { count: format(food.amount) })
        : fmt.grams(food.amount),
      calories: food.values?.kcal,
    }));
    if (!rows?.length) return <span>{t("Sin detalle de alimentos")}</span>;
    return rows.map((food, i) => (
      <span className="meal-food" key={i}>
        <FoodIcon code={"code" in food ? food.code : undefined} name={food.name} />
        <span>{food.name}<small>{food.portion}</small></span>
        {typeof food.calories === "number" && Number.isFinite(food.calories) &&
          food.calories >= 0 && <small>{energy(food.calories)}</small>}
      </span>
    ));
  };
  const shown = filtered.slice(0, visible);
  const hasMore = shown.length < filtered.length;

  // Paginación local: carga la siguiente página al acercarse al final (botón como alternativa accesible).
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasMore || typeof IntersectionObserver === "undefined")
      return;
    const observer = new IntersectionObserver(
      (items) => {
        if (items.some((item) => item.isIntersecting))
          setVisible((count) => count + HISTORY_PAGE_SIZE);
      },
      { rootMargin: "240px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, visible]);

  const remove = (entry: DietEntry) => {
    const result = onDelete(entry);
    if (result) {
      setRemoved(result);
      setEditing(null);
    }
  };
  const startEdit = (entry: DietEntry) => {
    setSearching(false);
    setDraft(draftFromEntry(entry));
    setEditError(false);
    setShowErrors(false);
    setEditing(entry);
  };
  const saveEdit = () => {
    const values = parsePhoto(draft);
    if (!editing) return;
    if (!values) {
      setShowErrors(true);
      return;
    }
    if (!draft.items && editing.values.items)
      values.items = editing.values.items;
    if (onEdit(editing, values)) setEditing(null);
    else setEditError(true);
  };

  return (
    <div className="wl-diet-history">
      <section
        className="wl-glass wl-diet-calendar"
        aria-labelledby="wl-diet-calendar-title"
      >
        <div className="wl-diet-calendar-head">
          <h2 id="wl-diet-calendar-title">{t("Últimas 5 semanas")}</h2>
          {filter && (
            <IonButton
              fill="clear"
              size="small"
              onClick={() => setFilter(null)}
            >
              {t("Ver todo")}
            </IonButton>
          )}
        </div>
        <table className="wl-diet-grid">
          <caption className="wl-sr-only">
            {t(
              "Comidas registradas por día. Toca un día para filtrar los registros.",
            )}
          </caption>
          <thead>
            <tr>
              {grid[0].map((cell) => {
                const date = parseLocalDate(cell.date);
                return (
                  <th
                    key={cell.date}
                    scope="col"
                    abbr={date?.toLocaleDateString(locale, { weekday: "long" })}
                  >
                    {date?.toLocaleDateString(locale, { weekday: "narrow" })}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {grid.map((week) => (
              <tr key={week[0].date}>
                {week.map((cell) => {
                  const label = `${formatEntryDate(cell.date, locale, "long")}: ${t("{count} de 4 comidas registradas", { count: format(cell.meals) })}`;
                  return (
                    <td key={cell.date}>
                      <button
                        type="button"
                        className={`wl-diet-cell is-level-${cell.meals}${cell.isToday ? " is-today" : ""}${filter === cell.date ? " is-selected" : ""}`}
                        disabled={cell.isFuture || cell.beforeStart}
                        aria-pressed={filter === cell.date}
                        aria-label={label}
                        onClick={() => {
                          setFilter((current) =>
                            current === cell.date ? null : cell.date,
                          );
                          setVisible(HISTORY_PAGE_SIZE);
                        }}
                      >
                        <span aria-hidden="true" className="wl-num">
                          {Number(cell.date.slice(8))}
                        </span>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="wl-diet-legend" aria-hidden="true">
          <span>{t("Menos")}</span>
          {LEVELS.map((level) => (
            <i key={level} className={`is-level-${level}`} />
          ))}
          <span>{t("Más")}</span>
        </div>
      </section>

      <dl className="wl-glass wl-diet-stats">
        <div>
          <dt>{t("Adherencia")}</dt>
          <dd className="wl-num">
            {t("{pct} %", { pct: format(summary.adherencePct) })}
          </dd>
        </div>
        <div>
          <dt>{t("Racha")}</dt>
          <dd className="wl-num">
            {t(summary.streakDays === 1 ? "{count} día" : "{count} días", {
              count: format(summary.streakDays),
            })}
          </dd>
        </div>
        <div>
          <dt>{t("Registros")}</dt>
          <dd className="wl-num">{format(summary.entries)}</dd>
        </div>
      </dl>

      <section aria-labelledby="wl-diet-entries-title">
        <h2 id="wl-diet-entries-title">
          {filter ? formatEntryDate(filter, locale, "long") : t("Registros")}
        </h2>
        {shown.length ? (
          <IonList className="wl-diet-entries" lines="none">
            {shown.map((entry, index) => {
              const label = t(mealLabel(entry.id));
              const when = formatEntryDate(entry.date, locale);
              const dayKcal = totals.get(entry.date);
              const adjusted = "grams" in entry.values;
              return (
                <div key={`${entry.date}-${entry.id}`}>
                  {shown[index - 1]?.date !== entry.date && (
                    <div className="meal-day">
                      <strong>
                        {formatEntryDate(entry.date, locale, "long")}
                      </strong>
                      <span>
                        {dayKcal == null
                          ? t("Calorías sin dato")
                          : energy(dayKcal)}
                        {dayKcal != null && targetKcal
                          ? " · " +
                            t("Meta actual {energy}", {
                              energy: energy(targetKcal),
                            })
                          : ""}
                      </span>
                      {dayKcal != null && targetKcal && targetKcal > 0 ? (
                        <IonProgressBar
                          aria-label={t("Progreso diario")}
                          value={Math.min(1, dayKcal / targetKcal)}
                        />
                      ) : null}
                    </div>
                  )}
                  <IonItemSliding>
                    <IonItem className="wl-diet-entry">
                      <IonButton
                        fill="clear"
                        className="wl-diet-entry-body"
                        onClick={() => startEdit(entry)}
                      >
                        <div>
                          <p className="wl-diet-entry-when">
                            <span>{label}</span>
                            <span
                              className={`wl-diet-badge ${adjusted ? "is-neutral" : "is-high"}`}
                            >
                              {entry.confirmed
                                ? t("Registrada")
                                : adjusted
                                  ? t("Ajustado")
                                  : t("Del plan")}
                            </span>
                          </p>
                          {entry.localOnly && <p>{t("Solo en este dispositivo")}</p>}
                          {foods(entry)}
                          <p className="wl-diet-entry-kcal wl-num">
                            {nutrients(entry)}
                          </p>
                        </div>
                      </IonButton>
                      {!entry.confirmed && (
                        <IonButton
                          slot="end"
                          fill="clear"
                          aria-label={t("Editar {meal} del {date}", {
                            meal: label,
                            date: when,
                          })}
                          onClick={() => startEdit(entry)}
                        >
                          <IonIcon
                            icon={createOutline}
                            slot="icon-only"
                            aria-hidden="true"
                          />
                        </IonButton>
                      )}
                      {!entry.confirmed && (
                        <IonButton
                          slot="end"
                          fill="clear"
                          aria-label={t("Eliminar {meal} del {date}", {
                            meal: label,
                            date: when,
                          })}
                          onClick={() => setDeleting(entry)}
                        >
                          <IonIcon
                            icon={trashOutline}
                            slot="icon-only"
                            aria-hidden="true"
                          />
                        </IonButton>
                      )}
                    </IonItem>
                    {!entry.confirmed && (
                      <IonItemOptions
                        side="end"
                        onIonSwipe={() => setDeleting(entry)}
                      >
                        <IonItemOption
                          color="danger"
                          expandable
                          onClick={() => setDeleting(entry)}
                        >
                          {t("Eliminar")}
                        </IonItemOption>
                      </IonItemOptions>
                    )}
                  </IonItemSliding>
                </div>
              );
            })}
          </IonList>
        ) : (
          <div className="wl-glass wl-diet-empty">
            <p role="status">
              {filter
                ? t("Sin registros ese día.")
                : t(
                    "Aún no tienes registros. Registra tu primera comida en Hoy.",
                  )}
            </p>
            {!filter && onGoToday && (
              <IonButton onClick={onGoToday}>{t("Registrar comida")}</IonButton>
            )}
          </div>
        )}
        {hasMore && (
          <div ref={sentinel} className="wl-diet-more">
            <IonButton
              fill="outline"
              onClick={() => setVisible((count) => count + HISTORY_PAGE_SIZE)}
            >
              {t("Ver más registros ({count} de {total})", {
                count: format(shown.length),
                total: format(filtered.length),
              })}
            </IonButton>
          </div>
        )}
      </section>

      <IonActionSheet
        isOpen={!!deleting}
        header={t("¿Eliminar este registro?")}
        subHeader={t("Solo se eliminará del diario de este dispositivo.")}
        buttons={[
          {
            text: t("Eliminar registro"),
            role: "destructive",
            handler: () => {
              if (deleting) remove(deleting);
              setDeleting(null);
            },
          },
          {
            text: t("Cancelar"),
            role: "cancel",
            handler: () => setDeleting(null),
          },
        ]}
        onDidDismiss={() => setDeleting(null)}
      />
      <IonToast
        isOpen={Boolean(removed)}
        message={
          removed
            ? t("Registro de {meal} eliminado.", {
                meal: t(mealLabel(removed.id)).toLowerCase(),
              })
            : ""
        }
        duration={5000}
        buttons={[
          {
            text: t("Deshacer"),
            role: "cancel",
            handler: () => {
              if (removed) onUndo(removed);
            },
          },
        ]}
        onDidDismiss={() => setRemoved(null)}
      />

      <IonModal
        className="wl-diet-modal wl-diet-sheet"
        isOpen={Boolean(editing)}
        handle
        breakpoints={[0, 1]}
        initialBreakpoint={1}
        aria-labelledby="wl-diet-edit-title"
        onDidDismiss={() => setEditing(null)}
      >
        {editing && (
          <div className="wl-diet-dialog">
            <header className="wl-diet-dialog-head">
              <h2 id="wl-diet-edit-title">
                {editing.confirmed
                  ? t("Registro confirmado")
                  : t("Editar registro")}{" "}
                · {t(mealLabel(editing.id))} ·{" "}
                {formatEntryDate(editing.date, locale)}
              </h2>
              <IonButton
                fill="clear"
                className="wl-diet-close"
                aria-label={t("Cerrar")}
                onClick={() => setEditing(null)}
              >
                <IonIcon
                  icon={closeOutline}
                  slot="icon-only"
                  aria-hidden="true"
                />
              </IonButton>
            </header>
            {!editing.confirmed && (editing.date !== syncDate || !editing.values.items?.length
              ? <p role="status">{t("Los cambios se guardarán solo en este dispositivo.")}</p>
              : entries.find(item => item.id === editing.id && item.date === editing.date)?.localOnly &&
                <p role="status">{t("Solo en este dispositivo. Guarda de nuevo para sincronizar.")}</p>)}
            {editing.confirmed ? (
              <div>
                {foods(editing)}
                <p>{nutrients(editing)}</p>
              </div>
            ) : draft.items ? (
              <ManualEntry
                fmt={fmt}
                draft={draft}
                onDraftChange={setDraft}
                showAllErrors={showErrors}
                onSearching={setSearching}
              />
            ) : (
              <MacroFields
                draft={draft}
                onChange={setDraft}
                showAllErrors={showErrors}
              />
            )}
            {editError && (
              <p role="alert">
                {t("No se pudo guardar el registro. Inténtalo de nuevo.")}
              </p>
            )}
            <div className="wl-diet-dialog-actions">
              {!editing.confirmed && (
                <>
                  <IonButton disabled={searching} onClick={saveEdit}>
                    {t("Guardar cambios")}
                  </IonButton>
                  <IonButton
                    fill="clear"
                    color="danger"
                    onClick={() => setDeleting(editing)}
                  >
                    {t("Eliminar")}
                  </IonButton>
                </>
              )}
              <IonButton fill="outline" onClick={() => setEditing(null)}>
                {t("Cancelar")}
              </IonButton>
            </div>
          </div>
        )}
      </IonModal>
    </div>
  );
}
