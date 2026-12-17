import { IonContent } from "@ionic/react";
import { PatientSheet } from "../../../components/shell/PatientSheet";
import { useI18n } from "../../../i18n/I18nContext";
import { deviceLabel, sourceLabel } from "./vitals-format";
import type { VitalsFormat } from "./vitals-format";
import { VITAL_METRICS } from "./vitals-store";
import type { VitalDay, VitalMetric, VitalReading } from "./vitals-store";

/** Filas de lecturas: cuándo y de dónde, a la izquierda; el valor, en su columna. */
export function VitalRecords({ days, metric, today, format }: {
  days: readonly VitalDay[];
  metric: VitalMetric;
  today: string;
  format: VitalsFormat;
}) {
  const { t } = useI18n();
  const reading = (entry: VitalReading, date: string) => (
    <>
      <span className="wv-row-meta">
        <time dateTime={entry.measuredAt}><b>{format.day(date, today)}</b><span className="wl-sr-only">, </span><span>{format.time(entry)}</span></time>
        <span className="wv-row-source"><span>{t(sourceLabel(entry.source))}</span>{entry.device && <span>{deviceLabel(entry.device, t)}</span>}</span>
        {entry.note && <span className="wv-row-note">{entry.note}</span>}
      </span>
      <strong><span>{format.value(metric, entry.value)}</span> <small>{format.unit(metric)}</small></strong>
    </>
  );
  return (
    <ol className="wv-days wv-rows">
      {days.map(day => (
        <li key={day.date} className="wv-day">
          <div className="wv-reading">{reading(day, day.date)}</div>
          {day.previous.length > 0 && (
            <div className="wv-previous">
              <h4>{t("Cambios del día")}</h4>
              <ol>
                {day.previous.map((entry, index) => (
                  <li className="wv-reading" key={index}>{reading(entry, day.date)}</li>
                ))}
              </ol>
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}

export function VitalRecordsSheet({ open, onClose, ...records }: {
  open: boolean;
  onClose: () => void;
} & Parameters<typeof VitalRecords>[0]) {
  const { t } = useI18n();
  return (
    <PatientSheet className="wv-records-sheet" heading={t(VITAL_METRICS[records.metric].label)} headingId="wv-records-title"
      isOpen={open} onRequestClose={onClose} onDidDismiss={onClose}>
      <IonContent>
        <div className="wv-records-all"><VitalRecords {...records} /></div>
      </IonContent>
    </PatientSheet>
  );
}
