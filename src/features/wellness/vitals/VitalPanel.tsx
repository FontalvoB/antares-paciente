import { IonButton, IonIcon, IonSegment, IonSegmentButton, IonSelect, IonSelectOption, IonSkeletonText } from "@ionic/react";
import { add, checkmarkCircle, informationCircleOutline } from "ionicons/icons";
import { animate } from "framer-motion";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { easeEnter } from "../../../design/motion";
import { useMotionPrefs } from "../../../hooks/useMotionPrefs";
import { useI18n } from "../../../i18n/I18nContext";
import { haptics } from "../../../services/haptics";
import { hasUnitPrefs, saveUnitPrefs, UNIT_OPTIONS } from "./unit-prefs";
import type { UnitPrefs } from "./unit-prefs";
import type { CaptureScope } from "./useVitalCapture";
import { useVitalCapture } from "./useVitalCapture";
import { firstUsefulWindow } from "./vital-chart-scale";
import { VITAL_TABS, vitalChart } from "./vital-metrics-ui";
import { VitalCaptureSheet } from "./VitalCaptureSheet";
import { VitalRecords, VitalRecordsSheet } from "./VitalRecords";
import type { VitalsFormat } from "./vitals-format";
import { VITAL_METRICS } from "./vitals-store";
import type { VitalMetric, Vitals } from "./vitals-store";
import { VITAL_WINDOWS, vitalHistory } from "./vitals-trend";
import type { VitalWindow } from "./vitals-trend";
import { VitalTrendChart } from "./VitalTrendChart";

const RECENT = 3;
const decimals = (value: number) => Number.isInteger(value) ? 0 : Number.isInteger(Math.round(value * 1000) / 100) ? 1 : 2;

export interface VitalPanelProps {
  metric: VitalMetric;
  vitals: Vitals;
  today: string;
  loading: boolean;
  unavailable: boolean;
  format: VitalsFormat;
  scope: CaptureScope;
  prefs: UnitPrefs;
  onPrefs: (prefs: UnitPrefs) => void;
}

/** La cifra cuenta hasta su nuevo valor; al recorrer la gráfica cambia al instante. */
function Figure({ values, instant, print }: { values: readonly number[]; instant: boolean; print: (value: number) => string }) {
  const { reducedMotion } = useMotionPrefs();
  const node = useRef<HTMLSpanElement>(null);
  const shown = useRef(values);
  const printer = useRef(print);
  printer.current = print;
  const key = values.join();
  useEffect(() => {
    const to = key.split(",").map(Number);
    const write = (next: readonly number[]) => {
      shown.current = next;
      node.current?.querySelectorAll("span").forEach((part, i) => { part.textContent = printer.current(next[i]); });
    };
    const from = shown.current;
    if (instant || reducedMotion || from.join() === key) {
      write(to);
      return;
    }
    const run = animate(0, 1, {
      duration: .4, ease: easeEnter,
      // Durante el conteo conserva los decimales del destino: la cifra no tiembla.
      onUpdate: progress => write(to.map((value, i) =>
        Number((from[i] + (value - from[i]) * progress).toFixed(decimals(value))))),
      onComplete: () => write(to),
    });
    return () => run.stop();
  }, [key, instant, reducedMotion]);
  return (
    <span ref={node} className="wv-figure" aria-hidden="true">
      {values.map((value, i) => <Fragment key={i}>{i > 0 && <i>/</i>}<span>{print(value)}</span></Fragment>)}
    </span>
  );
}

export function VitalPanel({ metric, vitals, today, loading, unavailable, format, scope, prefs, onPrefs, chosen, onChoose }: VitalPanelProps & {
  /** Período elegido a mano; la pantalla lo recuerda al cambiar de tab. */
  chosen?: VitalWindow;
  onChoose: (days: VitalWindow) => void;
}) {
  const { t } = useI18n();
  const capture = useVitalCapture(metric, scope);
  const all = Object.values(vitals[metric] ?? {})
    .filter(day => day.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  // Se elige una vez, con el historial ya leído: guardar no cambia el período.
  const [initial, setInitial] = useState<VitalWindow>();
  if (!initial && !loading && all.length) setInitial(firstUsefulWindow(all.map(day => day.date), today));
  const days = chosen ?? initial ?? 7;
  const history = vitalHistory(vitals, metric, days, today);
  const recent = (history.length ? history : all).slice(-RECENT).reverse();
  const [selected, setSelected] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [about, setAbout] = useState(false);
  const [records, setRecords] = useState(false);
  const latest = all.at(-1);
  const shown = all.find(day => day.date === selected) ?? latest;
  const label = t(VITAL_METRICS[metric].label);
  const unit = format.unit(metric);
  const figure = shown && format.values(metric, shown.value);
  const values = history.flatMap(day => format.values(metric, day.value));
  const spec = useMemo(() => vitalChart(metric, prefs), [metric, prefs]);
  const series = VITAL_METRICS[metric].series;
  // Solo la frecuencia late: es el ritmo que se midió.
  const beat = metric === "heartRate" && figure?.[0] ? { "--wv-beat": `${60 / figure[0]}s` } as CSSProperties : undefined;
  const [unitError, setUnitError] = useState(false);

  function changeUnit(next: string) {
    const updated = { ...prefs, [metric]: next };
    try {
      saveUnitPrefs(scope.owner, updated);
      onPrefs(updated);
      setUnitError(false);
    } catch {
      setUnitError(true);
    }
  }

  const chartLabel = history.length ? t("{dates}. Mínimo {min}, máximo {max} {unit}. Los valores por fecha están en el historial.", {
    dates: `${label}: ${format.day(history[0].date, today)} – ${format.day(history.at(-1)!.date, today)}`,
    min: format.number.format(Math.min(...values)), max: format.number.format(Math.max(...values)), unit,
  }) : "";

  const register = (
    <IonButton className="wv-cta" expand="block" disabled={loading || unavailable}
      onClick={() => { haptics.light(); setSheet(true); }}>
      <IonIcon slot="start" icon={add} aria-hidden="true" />
      {t("Registrar")}
    </IonButton>
  );

  const unitChoice = hasUnitPrefs(metric) && (
    <IonSelect className="wv-unit" aria-label={t("Unidad de visualización")} value={prefs[metric]} interface="popover"
      onIonChange={event => changeUnit(event.detail.value)}>
      {UNIT_OPTIONS[metric].map(option => <IonSelectOption key={option} value={option}>{option}</IonSelectOption>)}
    </IonSelect>
  );
  const unitFailure = unitError && (
    <p className="wv-unit-error" role="alert">{t("No se pudo guardar la unidad de visualización.")}</p>
  );

  return (
    <div className="wv-panel" data-metric={metric}>
      <header className="wv-now">
        {/* El tab ya dice qué medición es; el nombre completo queda para el lector. */}
        <h2 className="wl-sr-only">{label}</h2>
        <div className="wv-receipt" role="status">
          {capture.saved && <>
            <span className="wl-sr-only">{t(scope.server ? "Medición guardada en tu cuenta." : "Medición guardada en este dispositivo.")}</span>
            <span className="wv-receipt-mark" aria-hidden="true"><IonIcon icon={checkmarkCircle} />{t("Guardada")}</span>
            {typeof capture.credit === "number" && capture.credit > 0 &&
              <strong>{t("+{points} puntos", { points: String(capture.credit) })}</strong>}
          </>}
        </div>
        {loading && !latest ? (
          <div className="wv-now-loading" role="status" aria-label={t("Cargando…")}>
            <IonSkeletonText animated /><IonSkeletonText animated />
          </div>
        ) : shown && figure && (
          <p className="wv-now-value" style={{ "--wv-chars": figure.map(value => format.number.format(value)).join("/").length } as CSSProperties}>
            <Figure values={figure} instant={selected !== null} print={format.number.format} />
            <span className="wv-now-side" aria-hidden="true">
              <b>{unit}<IonIcon key={`${figure}:${shown.date}`} className={beat ? "wv-now-icon is-beating" : "wv-now-icon"} style={beat}
                icon={VITAL_TABS[metric].icon} /></b>
              <span>{selected ? `${format.day(shown.date, today)}, ${format.time(shown)}` : format.ago(shown.date, today)}</span>
            </span>
            <span className="wl-sr-only" aria-live={selected ? "polite" : undefined}>
              {`${format.value(metric, shown.value)} ${unit}. ${format.ago(shown.date, today)}, ${format.time(shown)}`}
            </span>
          </p>
        )}
      </header>

      {capture.saved && capture.credit instanceof Date && (
        <IonButton expand="block" fill="clear" disabled={capture.pending} onClick={capture.retryStep}>
          {t("Reintentar el paso de Vitales")}
        </IonButton>
      )}

      <section className="wv-history wv-trend-block" aria-label={t("Historial")}>
        {loading && !latest ? <IonSkeletonText className="wv-chart-loading" animated /> : all.length > 0 ? (
          <>
            {series.length > 1 && (
              <ul className="wv-legend">{series.map(name => <li key={name}>{t(name)}</li>)}</ul>
            )}
            {history.length ? (
              <VitalTrendChart days={days} today={today} locale={format.locale} label={chartLabel}
                spec={spec} print={format.number.format} selected={selected} onSelect={setSelected}
                points={all.map(day => {
                  // De un total manda el último registro del día; las revisiones no se suman.
                  const entries = (spec.kind === "bars" ? [day] : [day, ...day.previous]).map(entry => format.values(metric, entry.value));
                  return {
                    date: day.date,
                    marks: entries[0].map((value, i) => {
                      const same = entries.map(entry => entry[i]);
                      return { value, low: Math.min(...same), high: Math.max(...same) };
                    }),
                  };
                })} />
            ) : (
              <p className="wv-chart-empty">{t("Sin registros en este período.")}</p>
            )}
            <IonSegment data-no-pager swipeGesture={false} className="wv-range" aria-label={t("Período del historial")} value={String(days)}
              onIonChange={event => {
                const next = VITAL_WINDOWS.find(option => String(option) === event.detail.value);
                if (!next || next === days) return;
                haptics.selection();
                setSelected(null);
                onChoose(next);
              }}>
              {VITAL_WINDOWS.map(option => (
                <IonSegmentButton key={option} value={String(option)}>
                  {t("{days} días", { days: String(option) })}
                </IonSegmentButton>
              ))}
            </IonSegment>
            {register}
            {/* KAN-161: no inferir categorías mientras no existan criterios profesionales en el servidor. */}
            {history.length > 0 && (
              <div className="wv-trend">
                <p role="status">
                  {t(history.length < 3 ? "Faltan datos para mostrar una tendencia." : "Tendencia no disponible.")}
                </p>
                <button type="button" aria-label={t("Qué muestra la gráfica")} aria-expanded={about} aria-controls={`wv-about-${metric}`}
                  onClick={() => { haptics.light(); setAbout(open => !open); }}>
                  <IonIcon icon={informationCircleOutline} aria-hidden="true" />
                </button>
                <p id={`wv-about-${metric}`} className="wv-about" hidden={!about}>
                  {t("La gráfica muestra tus registros. No es un diagnóstico ni una alerta médica.")}
                </p>
              </div>
            )}
            <div className="wv-recent">
              <div className="wv-recent-head">
                <h3>{t("Registros")}</h3>
                {unitChoice}
                {all.length > RECENT && (
                  <IonButton fill="clear" aria-haspopup="dialog" onClick={() => setRecords(true)}>{t("Ver todos")}</IonButton>
                )}
              </div>
              {unitFailure}
              <VitalRecords days={recent} metric={metric} today={today} format={format} />
            </div>
          </>
        ) : !unavailable && (
          <div className="wv-first">
            <IonIcon icon={VITAL_TABS[metric].icon} aria-hidden="true" />
            <p>{t("Aún no hay registros")}</p>
            <span>{t("Anota la primera y aquí verás cómo cambia.")}</span>
            {register}
            {unitChoice}
            {unitFailure}
          </div>
        )}
      </section>

      <VitalCaptureSheet metric={metric} unit={format.unitName(VITAL_METRICS[metric].unit)} shownUnit={unit} server={scope.server} blocked={scope.blocked || loading}
        capture={capture} open={sheet} onClose={() => setSheet(false)} />
      <VitalRecordsSheet open={records} onClose={() => setRecords(false)}
        days={[...all].reverse()} metric={metric} today={today} format={format} />
    </div>
  );
}
