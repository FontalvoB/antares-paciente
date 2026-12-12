import { WellnessGuidance } from "../WellnessGuidance";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  IonBadge, IonButton, IonIcon, IonInput, IonSegment, IonSegmentButton,
  IonSelect, IonSelectOption,
} from "@ionic/react";
import {
  checkmarkCircle, chevronForward, footstepsOutline, heart,
  moonOutline, pulseOutline, scaleOutline, thermometerOutline, waterOutline,
} from "ionicons/icons";
import { Screen, Scroll } from "../../../components/Screen";
import { VitalsOverview } from "../../../components/VitalsOverview";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import { formatDateForDisplay, toLocalISODate } from "../../../utils/dates";
import { checkinOwner } from "../checkin/checkin-store";
import { parseNumberInput } from "../domain/draft";
import {
  displayUnit, hasUnitPrefs, loadUnitPrefs, saveUnitPrefs, toDisplayValue, UNIT_OPTIONS,
} from "./unit-prefs";
import {
  loadVitals, saveVital, validVitalValue, VITAL_METRIC_IDS, VITAL_METRICS, VITAL_SOURCES,
} from "./vitals-store";
import type { VitalDay, VitalMetric, VitalReading, Vitals, VitalSource, VitalValue } from "./vitals-store";
import { calendarDays, VITAL_WINDOWS, vitalHistory, vitalSeries } from "./vitals-trend";
import type { VitalWindow } from "./vitals-trend";
import "../protocol/wellness-protocol.css";
import "../wellness-plan-surface.css";
import "./wellness-vitals.css";
import { VitaEntry } from "../vita";
import { captureVital, fetchVitals, importLocalVitals, putVital, recordPilotVital, vitalsApiEnabled } from "./vitals-api";
import type { VitalCapture } from "./vitals-api";
import { haptics } from "../../../services/haptics";
import { motorPlanUserId } from "../calendar/motor-plan-api";
import { creditVitals } from "../protocol/credit-vitals";

const sourceLabels: Readonly<Record<string, string>> = {
  ...VITAL_SOURCES, device: "Dispositivo", "health-connect": "Health Connect",
  patient: "Autorreportado", professional: "Consulta médica", lab: "Laboratorio",
  legacy: "Registro histórico", checkin: "Autorreportado",
};

const metricIcons: Record<VitalMetric, string> = {
  heartRate: heart, bloodPressure: pulseOutline, oxygen: waterOutline,
  steps: footstepsOutline, sleep: moonOutline, weight: scaleOutline,
  temperature: thermometerOutline, glucose: waterOutline,
};

function latestDay(vitals: Vitals, metric: VitalMetric) {
  const days = vitals[metric] ?? {};
  return days[Object.keys(days).sort().at(-1) ?? ""];
}

export function WellnessVitals() {
  const { user, realMode } = useApp();
  const owner = checkinOwner(user);
  const server = Boolean(realMode && user?.id && vitalsApiEnabled);
  return (
    <Screen>
      <div className="wv-notice">
        {/* Volver: lo pinta la barra común con el historial (aw-ux-base). */}
        <WellnessGuidance kind="vitals" />
      </div>
      <Scroll className="wp-scroll wv-scroll">
        <VitalsContent key={owner + ":" + server} owner={owner} server={server} />
      </Scroll>
      <VitaEntry module="vitals" />
    </Screen>
  );
}

function VitalsContent({ owner, server }: { owner: string; server: boolean }) {
  const { realMode } = useApp();
  const [account] = useState(() => realMode ? motorPlanUserId() ?? undefined : undefined);
  const [credit, setCredit] = useState<number | Date>(0);
  const { t, lang } = useI18n();
  const title = useRef<HTMLHeadingElement>(null);
  const recordsTitle = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus({ preventScroll: true }); }, []);
  const [ledger, setLedger] = useState<{ vitals: Vitals; error: boolean; today?: string }>(
    () => server ? { vitals: {}, error: false } : readLedger(owner),
  );
  const [loading, setLoading] = useState(server);
  const [reload, setReload] = useState(0);
  const [migrationError, setMigrationError] = useState(false);
  const [device, setDevice] = useState("");
  const [note, setNote] = useState("");
  const retryCapture = useRef<VitalCapture | null>(null);
  const request = useRef<AbortController | null>(null);
  const [prefs, setPrefs] = useState(() => loadUnitPrefs(owner));
  const [metric, setMetric] = useState<VitalMetric>("heartRate");
  const [windowDays, setWindowDays] = useState<VitalWindow>(7);
  const [now, setNow] = useState(() => new Date());
  const [source, setSource] = useState<VitalSource>("manual");
  const [raw, setRaw] = useState("");
  const [secondRaw, setSecondRaw] = useState("");
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const saveInProgress = useRef(false);
  const formTitle = useRef<HTMLHeadingElement>(null);
  const errorMessage = useRef<HTMLParagraphElement>(null);
  const primaryInput = useRef<HTMLIonInputElement>(null);
  const secondaryInput = useRef<HTMLIonInputElement>(null);

  useEffect(() => {
    if (!server) return;
    const abort = new AbortController();
    request.current = abort;
    setLoading(true);
    void (async () => {
      try {
        try {
          await importLocalVitals(owner, abort.signal);
          if (!abort.signal.aborted) setMigrationError(false);
        } catch {
          if (abort.signal.aborted) return;
          setMigrationError(true);
        }
        const history = await fetchVitals(owner, abort.signal);
        if (!abort.signal.aborted) setLedger({ ...history, error: false });
      } catch {
        if (!abort.signal.aborted) setLedger(old => ({ ...old, error: true }));
      } finally {
        if (!abort.signal.aborted) setLoading(false);
      }
    })();
    return () => abort.abort();
  }, [owner, server, reload]);

  useEffect(() => {
    const refresh = () => {
      if (!server) setLedger(readLedger(owner));
      setNow(new Date());
    };
    const onVisibility = () => {
      refresh();
      if (server && document.visibilityState === "visible" && !saveInProgress.current)
        setReload(x => x + 1);
    };
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = window.setTimeout(refresh, Math.max(1, midnight.getTime() - Date.now()));
    window.addEventListener("storage", refresh);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", refresh);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [owner, now, server]);

  const number = new Intl.NumberFormat(lang === "en" ? "en-US" : "es-CO", {
    maximumFractionDigits: 2,
  });
  const time = new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "es-CO", {
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZone: "UTC",
  });
  const showUnit = (unit: string) => unit === "pasos" ? t("pasos") : unit === "lpm" ? t("lpm") : unit;
  const unit = showUnit(displayUnit(metric, prefs));
  const meta = VITAL_METRICS[metric];
  const history = vitalHistory(ledger.vitals, metric, windowDays, ledger.today ?? now);
  const pressure = metric === "bloodPressure";
  const value = parseNumberInput(raw.trim());
  const second = parseNumberInput(secondRaw.trim());
  const reading = pressure
    ? value !== null && second !== null ? { systolic: value, diastolic: second } : null
    : value;
  const validation = t(pressure
    ? "Ingresa dos valores positivos. La sistólica debe ser mayor que la diastólica."
    : "Revisa el valor y la unidad de la medición.");
  const primaryInvalid = error === validation && (pressure ? value === null || value <= 0 : true);
  const secondaryInvalid = error === validation && pressure && !primaryInvalid &&
    (second === null || second <= 0 || (value !== null && value <= second));

  function clearFeedback() {
    setCredit(0);
    setError(undefined);
    setSaved(false);
  }

  function editCapture() {
    retryCapture.current = null;
    clearFeedback();
  }

  function selectMetric(next: VitalMetric) {
    if (saveInProgress.current) return;
    if (next !== metric) {
      setMetric(next);
      setRaw("");
      setSecondRaw("");
      setSource("manual");
      setDevice("");
      setNote("");
      editCapture();
    }
    formTitle.current?.focus({ preventScroll: true });
    formTitle.current?.scrollIntoView?.({ block: "start" });
  }

  async function syncStep(measuredAt: Date) {
    try {
      const points = await creditVitals(account, Boolean(realMode), measuredAt);
      setCredit(points);
      if (points > 0) haptics.success();
    } catch {
      setCredit(measuredAt);
    }
  }

  async function retryStep() {
    if (!(credit instanceof Date) || saveInProgress.current) return;
    saveInProgress.current = true;
    setPending(true);
    await syncStep(credit);
    saveInProgress.current = false;
    setPending(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saveInProgress.current || ledger.error || loading) return;
    if (reading === null || !validVitalValue(metric, reading)) {
      setSaved(false);
      setError(validation);
      const ref = pressure && value !== null && value > 0 ? secondaryInput : primaryInput;
      void ref.current?.setFocus?.();
      return;
    }
    saveInProgress.current = true;
    setPending(true);
    clearFeedback();
    try {
      const measuredAt = retryCapture.current ? new Date(retryCapture.current.observedAt) : new Date();
      if (server) {
        const capture = retryCapture.current ?? captureVital(metric, reading, source, measuredAt.toISOString(), undefined,
          { device: device.trim() || undefined, note: note.trim() || undefined });
        retryCapture.current = capture;
        await putVital(owner, capture, request.current?.signal);
        recordPilotVital(capture.metric, "manual", capture.id);
        retryCapture.current = null;
        setReload(x => x + 1);
      } else {
        const vitals = await saveVital(owner, metric, reading, source, measuredAt);
        recordPilotVital(metric, "manual", `local:${metric}:${measuredAt.toISOString()}`);
        setLedger({ vitals, error: false });
      }
      setNow(measuredAt);
      setRaw("");
      setSecondRaw("");
      setDevice("");
      setNote("");
      setSaved(true);
      await syncStep(measuredAt);
    } catch {
      setError(t("No se pudo guardar la medición. Inténtalo de nuevo."));
    } finally {
      saveInProgress.current = false;
      setPending(false);
    }
  }

  useEffect(() => {
    if (error && error !== validation) errorMessage.current?.focus();
  }, [error, validation]);

  function changeUnit(next: string) {
    const updated = { ...prefs, [metric]: next };
    try {
      saveUnitPrefs(owner, updated);
      setPrefs(updated);
      setError(undefined);
    } catch {
      setError(t("No se pudo guardar la unidad de visualización."));
    }
  }

  function formatNumber(id: VitalMetric, value: VitalValue) {
    return vitalSeries(value).map(entry => number.format(toDisplayValue(id, entry, prefs))).join("/");
  }

  function formatValue(id: VitalMetric, value: VitalValue) {
    return formatNumber(id, value) + " " + showUnit(displayUnit(id, prefs));
  }

  function details(entry: VitalReading, date: string) {
    const recordedTime = new Date(Date.parse(entry.measuredAt) - entry.timezoneOffset * 60_000);
    return (
      <span className="wv-meta">
        <IonBadge className={`wv-source wv-source-${entry.source}`}>{t(sourceLabels[entry.source] ?? "Registro histórico")}</IonBadge>
        <time dateTime={entry.measuredAt}>{formatDateForDisplay(date)} · {time.format(recordedTime)}</time>
        {entry.device && <span>{entry.device}</span>}
        {entry.note && <span>{entry.note}</span>}
      </span>
    );
  }

  const today = ledger.today ?? toLocalISODate(now);
  const filled = VITAL_METRIC_IDS.filter(id => ledger.vitals[id]?.[today]).length;

  return (
    <div className="wv-content">
      <VitalsOverview title={t("Signos vitales")} titleRef={title}
        onOpenRecords={() => recordsTitle.current?.focus()}
        reading={id => {
          const entry = ledger.vitals[id]?.[today];
          return { value: entry && formatNumber(id, entry.value), unit: showUnit(displayUnit(id, prefs)) };
        }} />
      <section aria-labelledby="wv-metrics">
        <div className="wv-section-head">
          <div><span className="vo-kicker">{t("Registro diario")}</span><h2 id="wv-metrics" ref={recordsTitle} tabIndex={-1}>{t("Mediciones")}</h2></div>
          <IonBadge className="wv-count">{loading || ledger.error ? "—" : filled}/{VITAL_METRIC_IDS.length}</IonBadge>
        </div>
        {loading && <p className="wv-message" role="status">{t("Cargando…")}</p>}
        {migrationError && !ledger.error && (
          <>
            <p className="wv-message wv-error" role="alert">{t("Quedan mediciones de este dispositivo por sincronizar.")}</p>
            <IonButton fill="clear" disabled={loading || pending} onClick={() => setReload(x => x + 1)}>{t("Reintentar")}</IonButton>
          </>
        )}
        {ledger.error && (
          <>
            <p className="wv-message wv-error" role="alert">{t("No se pudo leer el historial de signos vitales.")}</p>
            {server && <IonButton fill="clear" disabled={loading} onClick={() => setReload(x => x + 1)}>{t("Reintentar")}</IonButton>}
          </>
        )}
        <ul className="wv-metrics">
          {VITAL_METRIC_IDS.map((id) => {
            const latest = latestDay(ledger.vitals, id);
            return (
              <li key={id} data-metric={id}>
                <IonButton className={id === metric ? "wv-metric is-selected" : "wv-metric"} fill="outline" aria-pressed={id === metric}
                  aria-controls="wv-detail" onClick={() => selectMetric(id)}>
                  <span className="wv-metric-content">
                    <IonIcon className="wv-symbol" icon={metricIcons[id]} aria-hidden="true" />
                    <span className="wv-metric-label">{t(VITAL_METRICS[id].label)}</span>
                    <IonIcon className="wv-selection" icon={id === metric ? checkmarkCircle : chevronForward} aria-hidden="true" />
                    {latest
                      ? <><strong>{formatValue(id, latest.value)}</strong>{details(latest, latest.date)}</>
                      : <span className="wv-empty">{t(ledger.error ? "No disponible" : "Sin registros")}</span>}
                  </span>
                </IonButton>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="wp-card wv-detail" id="wv-detail" data-metric={metric} aria-labelledby="wv-detail-title">
        <h2 ref={formTitle} tabIndex={-1} id="wv-detail-title">
          <IonIcon className="wv-symbol" icon={metricIcons[metric]} aria-hidden="true" />
          {t(meta.label)}
        </h2>
        <form className="wv-form" noValidate onSubmit={submit}>
          <h3>{t("Registrar medición")}</h3>
          <div className={pressure ? "wv-fields wv-fields-pressure" : "wv-fields"}>
            <IonInput ref={primaryInput} name="vital-value" label={t("{measurement} ({unit})", {
              measurement: t(pressure ? "Sistólica" : meta.label), unit: showUnit(meta.unit),
            })} labelPlacement="stacked" fill="outline" type="text"
              inputmode={metric === "steps" ? "numeric" : "decimal"} value={raw} required disabled={pending}
              className={primaryInvalid ? "ion-invalid ion-touched" : undefined} errorText={validation}
              onIonInput={(event) => { setRaw(event.detail.value ?? ""); editCapture(); }} />
            {pressure && (
              <IonInput ref={secondaryInput} name="vital-diastolic" label={t("{measurement} ({unit})", {
                measurement: t("Diastólica"), unit: meta.unit,
              })} labelPlacement="stacked" fill="outline" type="text" inputmode="decimal"
                value={secondRaw} required disabled={pending}
                className={secondaryInvalid ? "ion-invalid ion-touched" : undefined} errorText={validation}
                onIonInput={(event) => { setSecondRaw(event.detail.value ?? ""); editCapture(); }} />
            )}
          </div>
          <IonSelect label={t("Origen de la medición")} value={source} disabled={pending}
            labelPlacement="stacked" fill="outline" cancelText={t("Cancelar")} okText={t("Aceptar")}
            onIonChange={(event) => {
              setSource(event.detail.value);
              if (event.detail.value === "manual") setDevice("");
              editCapture();
            }}>
            {Object.entries(VITAL_SOURCES).map(([id, label]) => (
              <IonSelectOption key={id} value={id}>{t(label)}</IonSelectOption>
            ))}
          </IonSelect>
          {server && <>
            {source !== "manual" && <IonInput name="vital-device" label={t("Dispositivo")} labelPlacement="stacked"
              fill="outline" maxlength={120} value={device} disabled={pending}
              onIonInput={event => { setDevice(event.detail.value ?? ""); editCapture(); }} />}
            <IonInput name="vital-note" label={t("Nota (opcional)")} labelPlacement="stacked" fill="outline"
              maxlength={600} value={note} disabled={pending}
              onIonInput={event => { setNote(event.detail.value ?? ""); editCapture(); }} />
          </>}
          <IonButton className="wp-primary" expand="block" type="submit" disabled={pending || ledger.error || loading}>
            {t("Guardar medición")}
          </IonButton>
        </form>
        <div className="wv-message wv-receipt" role="status">
          {saved && <>
            <IonIcon icon={checkmarkCircle} aria-hidden="true" />
            <span>{t(server ? "Medición guardada en tu cuenta." : "Medición guardada en este dispositivo.")}</span>
            {typeof credit === "number" && credit > 0 &&
              <strong>{t("+{points} puntos", { points: String(credit) })}</strong>}
          </>}
        </div>
        {saved && credit instanceof Date && (
          <IonButton expand="block" fill="clear" disabled={pending} onClick={retryStep}>
            {t("Reintentar el paso de Vitales")}
          </IonButton>
        )}
        {error && error !== validation && (
          <p className="wv-message wv-error" ref={errorMessage} tabIndex={-1} role="alert">{error}</p>
        )}

        <section className="wv-history" aria-labelledby="wv-history-title">
          <h3 id="wv-history-title">{t("Historial")}</h3>
          {hasUnitPrefs(metric) && (
            <IonSelect label={t("Unidad de visualización")} labelPlacement="stacked"
              fill="outline" value={prefs[metric]} interface="popover"
              onIonChange={(event) => changeUnit(event.detail.value)}>
              {UNIT_OPTIONS[metric].map((option) => (
                <IonSelectOption key={option} value={option}>{option}</IonSelectOption>
              ))}
            </IonSelect>
          )}
          <IonSegment aria-label={t("Período del historial")} value={String(windowDays)}
            onIonChange={(event) => {
              const days = VITAL_WINDOWS.find((option) => String(option) === event.detail.value);
              if (days) setWindowDays(days);
            }}>
            {VITAL_WINDOWS.map((days) => (
              <IonSegmentButton key={days} value={String(days)}>
                {t("{days} días", { days: String(days) })}
              </IonSegmentButton>
            ))}
          </IonSegment>
          {!history.length ? (
            !ledger.error && !loading && <p className="wv-empty">{t("Sin registros en este período.")}</p>
          ) : (
            <>
              <VitalChart history={history} metric={metric} unit={unit}
                convert={(value) => toDisplayValue(metric, value, prefs)} format={(value) => number.format(value)} />
              {/* KAN-161: no inferir categorías mientras no existan criterios profesionales en el servidor. */}
              <div className="wv-trend" role="status">
                {history.length < 3 ? (
                  <p>{t("No hay datos suficientes para mostrar una tendencia.")}</p>
                ) : (
                  <>
                    <strong>{t("Tendencia no disponible.")}</strong>
                    <p>{t("La gráfica muestra tus registros. No es un diagnóstico ni una alerta médica.")}</p>
                  </>
                )}
              </div>
              <ol className="wv-days">
                {[...history].reverse().map((day) => (
                  <li key={day.date} className="wv-day">
                    <div className="wv-reading"><strong>{formatValue(metric, day.value)}</strong>{details(day, day.date)}</div>
                    {day.previous.length > 0 && (
                      <div className="wv-previous">
                        <h4>{t("Cambios del día")}</h4>
                        <ol>
                          {day.previous.map((entry, index) => (
                            <li className="wv-reading" key={index}>
                              <span>{formatValue(metric, entry.value)}</span>{details(entry, day.date)}
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>
      </section>
    </div>
  );
}

function readLedger(owner: string): { vitals: Vitals; error: boolean } {
  try {
    return { vitals: loadVitals(owner), error: false };
  } catch {
    return { vitals: {}, error: true };
  }
}

function VitalChart({ history, metric, unit, convert, format }: {
  history: VitalDay[];
  metric: VitalMetric;
  unit: string;
  convert: (value: number) => number;
  format: (value: number) => string;
}) {
  const { t } = useI18n();
  const first = history[0].date;
  const last = history[history.length - 1].date;
  const duration = calendarDays(first, last);
  const series = VITAL_METRICS[metric].series.map((_, index) =>
    history.map(({ date, value }) => ({ date, value: convert(vitalSeries(value)[index]) })),
  );
  const values = series.flatMap((points) => points.map((point) => point.value));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;
  const x = (date: string) => duration ? 8 + 224 * calendarDays(first, date) / duration : 120;
  const y = (value: number) => range ? 70 - 60 * (value - min) / range : 40;
  const dates = first === last ? formatDateForDisplay(first)
    : formatDateForDisplay(first) + " – " + formatDateForDisplay(last);
  return (
    <figure className="wv-chart">
      <figcaption>
        {t("Gráfica de {measurement} ({unit})", { measurement: t(VITAL_METRICS[metric].label), unit })}
      </figcaption>
      <div className="wv-plot">
        <span aria-hidden="true" className="wv-y-axis">
          <span>{format(max)}</span>{range > 0 && <span>{format(min)}</span>}
        </span>
        <svg viewBox="0 0 240 80" role="img"
          aria-label={t("{dates}. Mínimo {min}, máximo {max} {unit}. Los valores por fecha están en el historial.", {
            dates, min: format(min), max: format(max), unit,
          })}>
          <path className="wv-grid" d="M8 10H232 M8 40H232 M8 70H232" />
          {series.map((points, index) => (
            <g key={index} className={`wv-series wv-series-${index}`}>
              <polyline points={points.map((point) => `${x(point.date)},${y(point.value)}`).join(" ")} />
              {points.map((point) => <circle key={point.date} cx={x(point.date)} cy={y(point.value)} r="3" />)}
            </g>
          ))}
        </svg>
      </div>
      <p className="wv-dates" aria-hidden="true">{dates}</p>
      {metric === "bloodPressure" && (
        <ul className="wv-legend">
          {VITAL_METRICS[metric].series.map((label, index) => (
            <li key={label}><span aria-hidden="true" className={`wv-key wv-key-${index}`} />{t(label)}</li>
          ))}
        </ul>
      )}
    </figure>
  );
}
