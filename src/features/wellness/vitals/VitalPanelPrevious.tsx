import { IonBadge, IonButton, IonIcon, IonInput, IonSegment, IonSegmentButton, IonSelect, IonSelectOption } from "@ionic/react";
import { checkmarkCircle } from "ionicons/icons";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useI18n } from "../../../i18n/I18nContext";
import { formatDateForDisplay } from "../../../utils/dates";
import { hasUnitPrefs, saveUnitPrefs, toDisplayValue, UNIT_OPTIONS } from "./unit-prefs";
import type { UnitPrefs } from "./unit-prefs";
import { useVitalCapture } from "./useVitalCapture";
import { VITAL_TABS } from "./vital-metrics-ui";
import type { VitalPanelProps } from "./VitalPanel";
import { sourceLabel } from "./vitals-format";
import { VITAL_METRICS, VITAL_SOURCES } from "./vitals-store";
import type { VitalDay, VitalMetric, VitalReading, VitalValue } from "./vitals-store";
import { calendarDays, VITAL_WINDOWS, vitalHistory, vitalSeries } from "./vitals-trend";
import type { VitalWindow } from "./vitals-trend";

/**
 * AWA-230: formulario e historial previos, sin rediseñar. Los usan las mediciones
 * que aún no pasan al patrón de `VitalPanel`; se borra cuando migre la última.
 */
export function VitalPanelPrevious({ metric, vitals, today, format, scope, prefs, onPrefs }: VitalPanelProps & {
  prefs: UnitPrefs;
  onPrefs: (prefs: UnitPrefs) => void;
}) {
  const { t } = useI18n();
  const capture = useVitalCapture(metric, scope);
  const { pressure, pending, validation, primaryInvalid, secondaryInvalid, credit } = capture;
  const [windowDays, setWindowDays] = useState<VitalWindow>(7);
  const [unitError, setUnitError] = useState<string>();
  const primaryInput = useRef<HTMLIonInputElement>(null);
  const secondaryInput = useRef<HTMLIonInputElement>(null);
  const errorMessage = useRef<HTMLParagraphElement>(null);
  const meta = VITAL_METRICS[metric];
  const unit = format.unit(metric);
  const history = vitalHistory(vitals, metric, windowDays, today);

  useEffect(() => { if (capture.failure) errorMessage.current?.focus(); }, [capture.failure]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const focus = pressure && capture.value !== null && capture.value > 0 ? secondaryInput : primaryInput;
    void capture.save().then(saved => { if (!saved && !pending) void focus.current?.setFocus?.(); });
  }

  function changeUnit(next: string) {
    const updated = { ...prefs, [metric]: next };
    try {
      saveUnitPrefs(scope.owner, updated);
      onPrefs(updated);
      setUnitError(undefined);
    } catch {
      setUnitError(t("No se pudo guardar la unidad de visualización."));
    }
  }

  const formatValue = (id: VitalMetric, value: VitalValue) => `${format.value(id, value)} ${format.unit(id)}`;

  function details(entry: VitalReading, date: string) {
    return (
      <span className="wv-meta">
        <IonBadge className={`wv-source wv-source-${entry.source}`}>{t(sourceLabel(entry.source))}</IonBadge>
        <time dateTime={entry.measuredAt}>{formatDateForDisplay(date)} · {format.time(entry)}</time>
        {entry.device && <span>{entry.device}</span>}
        {entry.note && <span>{entry.note}</span>}
      </span>
    );
  }

  return (
    <div className="wv-panel wv-previous-panel" data-metric={metric}>
      <h2 className="wv-previous-title">
        <IonIcon className="wv-symbol" icon={VITAL_TABS[metric].icon} aria-hidden="true" />
        {t(meta.label)}
      </h2>
        <form className="wv-form" noValidate onSubmit={onSubmit}>
          <h3>{t("Registrar medición")}</h3>
          <div className={pressure ? "wv-fields wv-fields-pressure" : "wv-fields"}>
            <IonInput ref={primaryInput} name="vital-value" label={t("{measurement} ({unit})", {
              measurement: t(pressure ? "Sistólica" : meta.label), unit: format.unitName(meta.unit),
            })} labelPlacement="stacked" fill="outline" type="text"
              inputmode={metric === "steps" ? "numeric" : "decimal"} value={capture.raw} required disabled={pending}
              className={primaryInvalid ? "ion-invalid ion-touched" : undefined} errorText={validation}
              onIonInput={(event) => capture.setRaw(event.detail.value ?? "")} />
            {pressure && (
              <IonInput ref={secondaryInput} name="vital-diastolic" label={t("{measurement} ({unit})", {
                measurement: t("Diastólica"), unit: meta.unit,
              })} labelPlacement="stacked" fill="outline" type="text" inputmode="decimal"
                value={capture.secondRaw} required disabled={pending}
                className={secondaryInvalid ? "ion-invalid ion-touched" : undefined} errorText={validation}
                onIonInput={(event) => capture.setSecondRaw(event.detail.value ?? "")} />
            )}
          </div>
          <IonSelect label={t("Origen de la medición")} value={capture.source} disabled={pending}
            labelPlacement="stacked" fill="outline" cancelText={t("Cancelar")} okText={t("Aceptar")}
            onIonChange={(event) => capture.setSource(event.detail.value)}>
            {Object.entries(VITAL_SOURCES).map(([id, label]) => (
              <IonSelectOption key={id} value={id}>{t(label)}</IonSelectOption>
            ))}
          </IonSelect>
          {scope.server && <>
            {capture.source !== "manual" && <IonInput name="vital-device" label={t("Dispositivo")} labelPlacement="stacked"
              fill="outline" maxlength={120} value={capture.device} disabled={pending}
              onIonInput={event => capture.setDevice(event.detail.value ?? "")} />}
            <IonInput name="vital-note" label={t("Nota (opcional)")} labelPlacement="stacked" fill="outline"
              maxlength={600} value={capture.note} disabled={pending}
              onIonInput={event => capture.setNote(event.detail.value ?? "")} />
          </>}
          <IonButton className="wp-primary" expand="block" type="submit" disabled={pending || scope.blocked}>
            {t("Guardar medición")}
          </IonButton>
        </form>
        <div className="wv-message wv-receipt" role="status">
          {capture.saved && <>
            <IonIcon icon={checkmarkCircle} aria-hidden="true" />
            <span>{t(scope.server ? "Medición guardada en tu cuenta." : "Medición guardada en este dispositivo.")}</span>
            {typeof credit === "number" && credit > 0 &&
              <strong>{t("+{points} puntos", { points: String(credit) })}</strong>}
          </>}
        </div>
        {capture.saved && credit instanceof Date && (
          <IonButton expand="block" fill="clear" disabled={pending} onClick={capture.retryStep}>
            {t("Reintentar el paso de Vitales")}
          </IonButton>
        )}
        {(capture.failure ?? unitError) && (
          <p className="wv-message wv-error" ref={errorMessage} tabIndex={-1} role="alert">{capture.failure ?? unitError}</p>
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
            !scope.blocked && <p className="wv-empty">{t("Sin registros en este período.")}</p>
          ) : (
            <>
              <VitalChart history={history} metric={metric} unit={unit}
                convert={(value) => toDisplayValue(metric, value, prefs)} format={(value) => format.number.format(value)} />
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
    </div>
  );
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
