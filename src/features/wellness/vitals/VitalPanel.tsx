import { IonButton, IonIcon, IonSegment, IonSegmentButton, IonSkeletonText } from "@ionic/react";
import { add, checkmarkCircle, informationCircleOutline } from "ionicons/icons";
import { animate } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { easeEnter } from "../../../design/motion";
import { useMotionPrefs } from "../../../hooks/useMotionPrefs";
import { useI18n } from "../../../i18n/I18nContext";
import { haptics } from "../../../services/haptics";
import type { CaptureScope } from "./useVitalCapture";
import { useVitalCapture } from "./useVitalCapture";
import { firstUsefulWindow } from "./vital-chart-scale";
import { VITAL_TABS } from "./vital-metrics-ui";
import { VitalCaptureSheet } from "./VitalCaptureSheet";
import { VitalRecords, VitalRecordsSheet } from "./VitalRecords";
import type { VitalsFormat } from "./vitals-format";
import { VITAL_METRICS } from "./vitals-store";
import type { VitalMetric, Vitals } from "./vitals-store";
import { VITAL_WINDOWS, vitalHistory, vitalSeries } from "./vitals-trend";
import type { VitalWindow } from "./vitals-trend";
import { VitalTrendChart } from "./VitalTrendChart";

const RECENT = 3;
/** Amplitud mínima y paso del eje por medición. */
const SCALE = { minSpan: 40, step: 20 };

export interface VitalPanelProps {
  metric: VitalMetric;
  vitals: Vitals;
  today: string;
  loading: boolean;
  unavailable: boolean;
  format: VitalsFormat;
  scope: CaptureScope;
}

/** La cifra cuenta hasta su nuevo valor; al recorrer la gráfica cambia al instante. */
function Figure({ value, instant, print }: { value: number; instant: boolean; print: (value: number) => string }) {
  const { reducedMotion } = useMotionPrefs();
  const node = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  const printer = useRef(print);
  printer.current = print;
  useEffect(() => {
    const write = (next: number) => {
      shown.current = next;
      if (node.current) node.current.textContent = printer.current(next);
    };
    if (instant || reducedMotion || shown.current === value) {
      write(value);
      return;
    }
    const whole = Number.isInteger(value);
    const run = animate(shown.current, value, {
      duration: .4, ease: easeEnter,
      onUpdate: next => write(whole ? Math.round(next) : next),
      onComplete: () => write(value),
    });
    return () => run.stop();
  }, [value, instant, reducedMotion]);
  return <span ref={node} aria-hidden="true">{print(value)}</span>;
}

export function VitalPanel({ metric, vitals, today, loading, unavailable, format, scope, chosen, onChoose }: VitalPanelProps & {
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
  const figure = shown && vitalSeries(shown.value)[0];
  const values = history.flatMap(day => vitalSeries(day.value));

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
        ) : shown && figure !== undefined && (
          <p className="wv-now-value">
            <Figure value={figure} instant={selected !== null} print={format.number.format} />
            <span className="wv-now-side" aria-hidden="true">
              <b>{unit}<IonIcon key={`${figure}:${shown.date}`} className={figure ? "wv-now-icon is-beating" : "wv-now-icon"}
                style={figure ? { "--wv-beat": `${60 / figure}s` } as CSSProperties : undefined}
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
            {history.length ? (
              <VitalTrendChart days={days} today={today} locale={format.locale} label={chartLabel}
                minSpan={SCALE.minSpan} step={SCALE.step} selected={selected} onSelect={setSelected}
                points={all.map(day => {
                  const entries = [day, ...day.previous].map(entry => vitalSeries(entry.value)[0]);
                  return { date: day.date, value: entries[0], low: Math.min(...entries), high: Math.max(...entries) };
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
                {all.length > RECENT && (
                  <IonButton fill="clear" aria-haspopup="dialog" onClick={() => setRecords(true)}>{t("Ver todos")}</IonButton>
                )}
              </div>
              <VitalRecords days={recent} metric={metric} today={today} format={format} />
            </div>
          </>
        ) : !unavailable && (
          <div className="wv-first">
            <IonIcon icon={VITAL_TABS[metric].icon} aria-hidden="true" />
            <p>{t("Aún no hay registros")}</p>
            <span>{t("Anota la primera y aquí verás cómo cambia.")}</span>
            {register}
          </div>
        )}
      </section>

      <VitalCaptureSheet metric={metric} unit={unit} server={scope.server} blocked={scope.blocked || loading}
        capture={capture} open={sheet} onClose={() => setSheet(false)} />
      <VitalRecordsSheet open={records} onClose={() => setRecords(false)}
        days={[...all].reverse()} metric={metric} today={today} format={format} />
    </div>
  );
}
