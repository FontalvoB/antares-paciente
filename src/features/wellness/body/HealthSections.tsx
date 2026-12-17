import { useId, type ReactNode } from "react";
import { IonButton, IonContent, IonIcon, IonItem, IonLabel, IonList, IonModal, IonNote, IonSelect, IonSelectOption } from "@ionic/react";
import {
  bodyOutline, chevronForward, close, ellipseOutline, flagOutline, handLeftOutline, informationCircleOutline, linkOutline,
  pieChartOutline, resizeOutline, scaleOutline, swapHorizontalOutline,
} from "ionicons/icons";
import { MODULE_MARKS } from "../../../components/shell/ModuleHeading";
import { useReducedMotion } from "framer-motion";
import { useI18n } from "../../../i18n/I18nContext";
import { BMI_SCALE, WHO_BMI_CATEGORIES, bmiValue, type WhoBmiCategory } from "./bmi";
import type { BodyOrigin } from "./body-precedence";
import type { MeasureId, MeasureRow, WaistHipRatio } from "./body-measures";
import { inWeightUnit, toWeightUnit, type WeightUnit } from "../home/weight-unit";

/** Aviso del IMC: completo en la hoja, abreviado en la tarjeta. No se recorta. */
export const BMI_NOTICE = "El IMC no distingue músculo de grasa ni aplica igual en embarazo, deportistas o mayores de 65. Es una referencia, no un diagnóstico: habla de tus resultados con tu equipo de salud.";
const BMI_NOTICE_SHORT = "Referencia de la OMS, no un diagnóstico.";

export const ORIGIN_LABEL: Record<BodyOrigin, string> = {
  team: "Tu equipo", lab: "Laboratorio", device: "Dispositivo", patient: "Anotado por ti", "close-day": "Cierre del día", plan: "Inicio del plan",
};

type Formats = {
  bmi: (value: number) => string;
  number: (value: number, digits?: number) => string;
  day: (iso: string) => string;
};

export function useHealthFormats(): Formats {
  const { lang } = useI18n();
  const locale = lang === "en" ? "en-US" : "es-CO";
  const bmi = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const date = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  return {
    bmi: (value) => bmi.format(value),
    number: (value, digits = 1) => new Intl.NumberFormat(locale, { minimumFractionDigits: digits === 2 ? 2 : 0, maximumFractionDigits: digits }).format(value),
    day: (iso) => date.format(new Date(`${iso}T00:00:00Z`)),
  };
}

const portion = (bmi: number) => Math.min(100, Math.max(0, (bmi - BMI_SCALE.min) / (BMI_SCALE.max - BMI_SCALE.min) * 100));

/** Escala de seis tramos de la OMS con la marca del IMC. Decorativa: el valor y la categoría se leen en texto. */
export function BmiBands({ bmi }: { bmi: number }) {
  const { number } = useHealthFormats();
  const reduced = useReducedMotion();
  return (
    <div className="hl-bands" aria-hidden="true">
      <div className="hl-bands-track">
        {WHO_BMI_CATEGORIES.map(({ id, min, max }) => (
          <span key={id} className="hl-band" data-band={id}
            style={{ left: `${portion(min ?? BMI_SCALE.min)}%`, width: `${portion(max ?? BMI_SCALE.max) - portion(min ?? BMI_SCALE.min)}%` }} />
        ))}
        <span className="hl-bands-pin" data-still={reduced || undefined} style={{ left: `${portion(bmi)}%` }} />
      </div>
      <div className="hl-bands-legend">
        {[18.5, 25, 30, 35, 40].map((mark) => (
          <span key={mark} style={{ left: `${portion(mark)}%` }}>{number(mark)}</span>
        ))}
      </div>
    </div>
  );
}

/**
 * Tarjeta del IMC. Sin estatura no inventa un valor; en menores de 18 años
 * muestra solo el valor, porque la tabla de adultos no aplica.
 */
export function HealthBmiCard({ bmi, category, minor, onOpen, children }: {
  bmi: number | null;
  category: WhoBmiCategory | null;
  minor: boolean;
  onOpen: () => void;
  /** Detalle fijo (estatura, IMC al comenzar), después del aviso. */
  children?: ReactNode;
}) {
  const { t } = useI18n();
  const fmt = useHealthFormats();
  const label = category && WHO_BMI_CATEGORIES.find(({ id }) => id === category)!.label;
  return (
    <section className="hm2-wt-card hl-bmi" aria-labelledby="hl-bmi-title">
      <div className="hl-card-head">
        <span className="hl-glyph" data-tone="body" aria-hidden="true"><IonIcon icon={bodyOutline} /></span>
        <h2 id="hl-bmi-title" className="hm2-wt-label">{t("Índice de masa corporal")}</h2>
        {label && <span className="hl-chip" data-category={category}>{t("{category} · OMS", { category: t(label) })}</span>}
      </div>
      {bmi === null ? (
        <div className="hl-empty" role="note">
          <p className="hl-empty-title">{t("Sin tu estatura no calculamos el IMC.")}</p>
          <p className="hm2-wt-fine">{t("Tu equipo registra tu estatura en consulta. Cuando la tengamos, verás aquí tu IMC.")}</p>
        </div>
      ) : (
        <>
          <p className="hl-figure">
            <strong>{fmt.bmi(bmi)}</strong> <span>{t("kg/m²")}</span>
          </p>
          <BmiBands bmi={bmi} />
          <p className="hm2-wt-fine hl-note">
            <IonIcon icon={informationCircleOutline} aria-hidden="true" />
            <span>{minor ? t("En menores de 18 años la tabla de adultos no aplica: tu equipo usa otra referencia.") : t(BMI_NOTICE_SHORT)}</span>
          </p>
          {children}
          <IonItem button detail={false} lines="none" className="hl-row-link" onClick={onOpen}>
            <IonLabel>{t("Cómo se calcula y categorías")}</IonLabel>
            <IonIcon slot="end" icon={chevronForward} aria-hidden="true" />
          </IonItem>
        </>
      )}
    </section>
  );
}

/** Hoja del IMC: fórmula con tus números, categorías de la OMS, meta y aviso completo. */
export function HealthBmiSheet({ open, onClose, bmi, category, minor, weightKg, heightM, targetKg, onChangeGoal, unit = "kg" }: {
  open: boolean;
  onClose: () => void;
  bmi: number;
  category: WhoBmiCategory | null;
  minor: boolean;
  weightKg: number;
  heightM: number;
  targetKg: number | null;
  onChangeGoal: () => void;
  /** Unidad de la meta. La fórmula queda en kg: el IMC se define así. */
  unit?: WeightUnit;
}) {
  const { t } = useI18n();
  const fmt = useHealthFormats();
  const reduced = useReducedMotion();
  const titleId = useId();
  const goalBmi = targetKg === null ? null : bmiValue(targetKg, heightM);
  const label = category && WHO_BMI_CATEGORIES.find(({ id }) => id === category)!.label;
  const range = (min: number | null, max: number | null) =>
    min === null ? `< ${fmt.number(max!)}` : max === null ? `≥ ${fmt.number(min)}` : `${fmt.bmi(min)} – ${fmt.bmi(max - 0.1)}`;
  return (
    <IonModal className="hl-sheet" isOpen={open} breakpoints={[0, 1]} initialBreakpoint={1} handle
      animated={!reduced} aria-labelledby={titleId} onDidDismiss={onClose}>
      <IonContent className="hl-sheet-content">
        <div className="hl-sheet-body">
          <header className="hl-sheet-head">
            <h2 id={titleId}>{t("Índice de masa corporal")}</h2>
            <IonButton fill="clear" className="hl-sheet-close" onClick={onClose} aria-label={t("Cerrar")}>
              <IonIcon slot="icon-only" icon={close} aria-hidden="true" />
            </IonButton>
          </header>

          <section className="hl-sheet-card" aria-label={t("Tu IMC hoy")}>
            <div className="hl-card-head">
              <p className="hm2-wt-label">{t("Tu IMC hoy")}</p>
              {label && <span className="hl-chip" data-category={category}>{t(label)}</span>}
            </div>
            <p className="hl-figure"><strong>{fmt.bmi(bmi)}</strong> <span>{t("kg/m²")}</span></p>
            <div className="hl-formula">
              <p className="hm2-wt-fine">{t("Cómo se calcula")}</p>
              <p>{t("peso ÷ estatura²")}</p>
              <p className="hl-formula-numbers">{t("{weight} kg ÷ ({height} m)² = {bmi}", {
                weight: fmt.number(weightKg), height: fmt.number(heightM, 2), bmi: fmt.bmi(bmi),
              })}</p>
            </div>
            {goalBmi !== null && targetKg !== null && (
              <p className="hl-goal">
                <IonIcon icon={flagOutline} aria-hidden="true" />
                <span>{inWeightUnit(t("Con tu meta de {kg} kg quedarías en IMC {bmi}.", { kg: fmt.number(toWeightUnit(targetKg, unit)), bmi: fmt.bmi(goalBmi) }), unit)}</span>
              </p>
            )}
            <IonButton fill="clear" size="small" className="hl-goal-change" onClick={onChangeGoal}>
              {t("Cambiar meta")}
            </IonButton>
          </section>

          {minor ? (
            <p className="hm2-wt-fine hl-note" role="note">
              <IonIcon icon={informationCircleOutline} aria-hidden="true" />
              <span>{t("En menores de 18 años la tabla de adultos no aplica: tu equipo usa otra referencia.")}</span>
            </p>
          ) : (
            <section aria-labelledby="hl-who-title">
              <h3 id="hl-who-title" className="hl-sheet-section">{t("Categorías de la OMS (adultos)")}</h3>
              <IonList inset className="hl-who" lines="full">
                {WHO_BMI_CATEGORIES.map(({ id, label: name, min, max }) => (
                  <IonItem key={id} className="hl-who-row" data-current={id === category || undefined}
                    aria-current={id === category ? "true" : undefined}>
                    <IonLabel>{t(name)}</IonLabel>
                    {id === category && <span className="hl-you" slot="end">{t("Tú")}</span>}
                    <IonNote slot="end" className="hl-who-range">{range(min, max)}</IonNote>
                  </IonItem>
                ))}
              </IonList>
            </section>
          )}
          <p className="hm2-wt-fine hl-note" role="note">
            <IonIcon icon={informationCircleOutline} aria-hidden="true" />
            <span>{t(BMI_NOTICE)}</span>
          </p>
        </div>
      </IonContent>
    </IonModal>
  );
}

const MEASURE_META: Record<MeasureId, { label: string; icon: string; unit: "cm" | "%"; empty: string }> = {
  waist: { label: "Cintura", icon: resizeOutline, unit: "cm", empty: "Anótala en tu cierre del día" },
  hip: { label: "Cadera", icon: ellipseOutline, unit: "cm", empty: "La registra tu equipo en consulta" },
  wrist: { label: "Muñeca", icon: handLeftOutline, unit: "cm", empty: "La registra tu equipo en consulta" },
  body_fat: { label: "% de grasa", icon: pieChartOutline, unit: "%", empty: "Lo registra tu equipo con bioimpedancia" },
};

/**
 * Medidas: cintura y cadera primero, el índice cintura/cadera cuando aplica y
 * después el resto. Cada fila dice su origen; sin dato, quién la registra.
 */
export function HealthMeasures({ rows, ratio, format, loading, failed, onRetry }: {
  rows: MeasureRow[];
  ratio: WaistHipRatio | null;
  /** Formatea una longitud en cm con las unidades de la persona (`delta` con signo). */
  format: (cm: number, delta?: boolean) => string;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
}) {
  const { t } = useI18n();
  const fmt = useHealthFormats();
  const [main, rest] = [rows.slice(0, 2), rows.slice(2)];
  const row = ({ id, latest, change }: MeasureRow) => {
    const meta = MEASURE_META[id];
    const value = latest && (meta.unit === "%" ? `${fmt.number(latest.value)} %` : format(latest.value));
    const delta = change !== null && change !== 0
      // Un solo signo, el tipográfico: sin flecha que lo repita.
      ? `${change > 0 ? "+" : "−"}${meta.unit === "%" ? `${fmt.number(Math.abs(change))} %` : format(Math.abs(change))}`
      : null;
    return (
      <IonItem key={id} className="hl-measure" lines="full" data-measure={id}>
        <span className="hl-glyph" slot="start" aria-hidden="true"><IonIcon icon={meta.icon} /></span>
        {/* Nombre y valor en una fila propia que se envuelve: con texto grande el valor baja. */}
        <div className="hl-measure-body">
        <IonLabel>
          <h3>{t(meta.label)}</h3>
          <p>{latest ? `${t(ORIGIN_LABEL[latest.origin])} · ${fmt.day(latest.date)}` : t(meta.empty)}</p>
        </IonLabel>
        <div className="hl-measure-value">
          {value ? <strong>{value}</strong> : <span className="hl-dash">{t("Sin datos")}</span>}
          {delta && (
            <span className="hl-delta" data-down={change! < 0 || undefined}>
              {t("{delta} en 30 días", { delta })}
            </span>
          )}
        </div>
        </div>
      </IonItem>
    );
  };
  return (
    <section className="hl-section" aria-labelledby="hl-measures-title">
      <h2 id="hl-measures-title" className="hl-section-title">
        <IonIcon icon={resizeOutline} aria-hidden="true" />
        {t("Medidas")}
      </h2>
      {failed && (
        <div className="hm2-wt-notice" role="status">
          <IonIcon icon={informationCircleOutline} aria-hidden="true" />
          <span>{t("No pudimos cargar las medidas de tu equipo.")}</span>
          <IonButton fill="outline" size="small" className="hm2-wt-retry" onClick={onRetry}>{t("Reintentar")}</IonButton>
        </div>
      )}
      {/* Valor explícito: en un web component React 19 no retira el atributo al pasar a undefined. */}
      <IonList inset className="hl-list" aria-busy={loading ? "true" : "false"}>
        {main.map(row)}
        {ratio && (
          <IonItem className="hl-measure" lines="full" data-measure="ratio">
            <span className="hl-glyph" slot="start" aria-hidden="true"><IonIcon icon={swapHorizontalOutline} /></span>
            <div className="hl-measure-body">
            <IonLabel>
              <h3>{t("Cintura / cadera")}</h3>
              <p>{ratio.limit === null
                ? t("Referencia de la OMS: 0,90 en hombres y 0,85 en mujeres")
                : t("Referencia de la OMS: menos de {limit}", { limit: fmt.number(ratio.limit, 2) })}</p>
            </IonLabel>
            <div className="hl-measure-value">
              <strong>{fmt.number(ratio.value, 2)}</strong>
              {ratio.within !== null && (
                <span className="hl-delta" data-down={ratio.within || undefined}>{ratio.within ? t("Dentro") : t("Por encima")}</span>
              )}
            </div>
            </div>
          </IonItem>
        )}
        {rest.map(row)}
      </IonList>
      {ratio && <p className="hm2-wt-fine hl-note hl-note-inset">
        <IonIcon icon={informationCircleOutline} aria-hidden="true" />
        <span>{t("El índice cintura/cadera es una referencia de riesgo, no un diagnóstico.")}</span>
      </p>}
    </section>
  );
}

/** «También es tu salud»: Signos vitales y Progreso se enlazan, no se copian. */
export function HealthLinks({ vitals, progress, onVitals, onProgress }: {
  vitals: string | null;
  progress: string | null;
  onVitals: () => void;
  onProgress: () => void;
}) {
  const { t } = useI18n();
  return (
    <section className="hl-section" aria-labelledby="hl-links-title">
      <h2 id="hl-links-title" className="hl-section-title">
        <IonIcon icon={linkOutline} aria-hidden="true" />
        {t("También es tu salud")}
      </h2>
      <IonList inset className="hl-list">
        <IonItem button detail className="hl-link" lines="full" onClick={onVitals}>
          <span className="hl-glyph" data-tone={MODULE_MARKS.vitals.accent} slot="start" aria-hidden="true"><IonIcon icon={MODULE_MARKS.vitals.icon} /></span>
          <IonLabel>
            <h3>{t("Signos vitales")}</h3>
            <p>{vitals ?? t("Pulso, presión, oxígeno, sueño y más")}</p>
          </IonLabel>
        </IonItem>
        <IonItem button detail className="hl-link" lines="none" onClick={onProgress}>
          <span className="hl-glyph" data-tone={MODULE_MARKS.year.accent} slot="start" aria-hidden="true"><IonIcon icon={MODULE_MARKS.year.icon} /></span>
          <IonLabel>
            <h3>{t("Progreso del año")}</h3>
            <p>{progress ?? t("Tu adherencia y tus curvas del plan")}</p>
          </IonLabel>
        </IonItem>
      </IonList>
    </section>
  );
}

/** Unidades de peso y medidas. Estaban en la pestaña Peso de Vitales; kg/lb decide también cm/in. */
export function HealthUnits({ value, onChange, error }: {
  value: WeightUnit;
  onChange: (unit: WeightUnit) => void;
  error?: boolean;
}) {
  const { t } = useI18n();
  return (
    <section className="hl-section" aria-labelledby="hl-units-title">
      <h2 id="hl-units-title" className="hl-section-title">
        <IonIcon icon={scaleOutline} aria-hidden="true" />
        {t("Unidades")}
      </h2>
      <IonList inset className="hl-list">
        <IonItem className="hl-units" lines="none">
          <IonSelect label={t("Peso y medidas")} value={value} interface="popover"
            onIonChange={(event) => onChange(event.detail.value === "lb" ? "lb" : "kg")}>
            <IonSelectOption value="kg">{t("kg · cm")}</IonSelectOption>
            <IonSelectOption value="lb">{t("lb · in")}</IonSelectOption>
          </IonSelect>
        </IonItem>
      </IonList>
      {error && <p className="hm2-wt-fine hl-note hl-note-inset" role="alert">{t("No se pudo guardar la unidad de visualización.")}</p>}
    </section>
  );
}
