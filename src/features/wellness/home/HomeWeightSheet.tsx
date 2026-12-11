import { IonBadge, IonButton, IonIcon, IonSkeletonText } from "@ionic/react";
import { arrowDownOutline, arrowUpOutline, removeOutline } from "ionicons/icons";
import { BmiScale } from "../../../components/body/BmiScale";
import { useI18n } from "../../../i18n/I18nContext";
import { HomeActionSheet, type HomeActionSheetState } from "./HomeActionSheet";
import type { useHomeBodyWeight, WeightPoint } from "./useHomeBodyWeight";

const CATEGORY = { under: "Bajo peso", reference: "Rango de referencia", over: "Sobrepeso", obesity: "Obesidad" } as const;

function WeightTrend({ trend, format }: { trend: WeightPoint[]; format: (kg: number) => string }) {
  const { t } = useI18n();
  if (trend.length < 2) return null;
  const values = trend.map(({ kg }) => kg);
  const min = Math.min(...values);
  const range = Math.max(...values) - min;
  const points = values.map((kg, index) => [4 + index * 112 / (values.length - 1), range ? 30 - (kg - min) * 24 / range : 18]);
  const [lastX, lastY] = points[points.length - 1];
  const line = `M ${points.map(([x, y]) => `${x} ${y}`).join(" L ")}`;
  return (
    <>
      <svg className="hm2-weight-spark" viewBox="0 0 120 36" preserveAspectRatio="none" aria-hidden="true">
        <path d={`${line} L ${lastX} 36 L 4 36 Z`} fill="color-mix(in srgb, var(--aw-iris-soft) 70%, transparent)" />
        <path d={line} fill="none" stroke="var(--aw-iris)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <circle cx={lastX} cy={lastY} r="3" fill="var(--aw-iris-ink)" />
      </svg>
      <span className="wl-sr-only">{t("Tendencia de {count} registros: de {first} a {last} kg.", {
        count: format(trend.length), first: format(values[0]), last: format(values[values.length - 1]),
      })}</span>
    </>
  );
}

export function HomeWeightSheet({ weight, admin, onRecord, ...sheet }: HomeActionSheetState & {
  weight: ReturnType<typeof useHomeBodyWeight>;
  admin: boolean;
  onRecord: () => void;
}) {
  const { t, lang } = useI18n();
  const locale = lang === "en" ? "en-US" : "es-CO";
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const bmiNumber = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const height = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const date = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const formatDay = (day: string) => date.format(new Date(`${day}T00:00:00Z`));
  const { status, latest, previous, trend, heightM, bmi, category, canRecordToday } = weight;
  const delta = latest && previous ? Math.round((latest.kg - previous.kg) * 10) / 10 : 0;
  const signed = new Intl.NumberFormat(locale, { maximumFractionDigits: 1, signDisplay: "exceptZero" });
  return (
    <HomeActionSheet kind="weight" title={t("Peso e IMC")} {...sheet}>
      {status === "loading" ? (
        <div className="hm2-weight-card" role="status" aria-label={t("Cargando…")}>
          <IonSkeletonText animated style={{ width: "60%", height: 26 }} />
          <IonSkeletonText animated style={{ width: "90%", height: 16 }} />
        </div>
      ) : latest ? (
        <>
          <div className="hm2-weight-card">
            <div className="hm2-weight-head">
              <strong className="hm2-weight-kg">{t("{value} kg", { value: number.format(latest.kg) })}</strong>
              {bmi !== null && <strong className="hm2-weight-bmi">{t("IMC {value}", { value: bmiNumber.format(bmi) })}</strong>}
            </div>
            {previous && (
              <span className="hm2-weight-delta">
                <IonIcon icon={delta < 0 ? arrowDownOutline : delta > 0 ? arrowUpOutline : removeOutline} aria-hidden="true" />
                {delta === 0 ? t("Sin cambios desde el {date}", { date: formatDay(previous.date) })
                  : <>
                      <span aria-hidden="true">{t("{delta} kg desde el {date}", { delta: number.format(Math.abs(delta)), date: formatDay(previous.date) })}</span>
                      <span className="wl-sr-only">{t("{delta} kg desde el {date}", { delta: signed.format(delta), date: formatDay(previous.date) })}</span>
                    </>}
              </span>
            )}
            <WeightTrend trend={trend} format={number.format} />
            {bmi !== null && category && (
              <>
                <BmiScale bmi={bmi} locale={locale} />
                <IonBadge className="hm2-weight-cat">{t("{category} · OMS", { category: t(CATEGORY[category]) })}</IonBadge>
              </>
            )}
          </div>
          <p className="hm2-weight-meta">
            {heightM !== null && <>{t("Talla {value} m", { value: height.format(heightM) })} · </>}
            {t("Último registro {date}", { date: formatDay(latest.date) })}
          </p>
          {bmi === null && <p className="hm2-sheet-note">{t("Falta tu talla para calcular el IMC. Tu equipo de salud puede registrarla.")}</p>}
        </>
      ) : <p className="hm2-sheet-note">{t("Aún no hay registros de peso.")}</p>}
      <IonButton shape="round" expand="block" className="hm2-sheet-primary" disabled={!admin && !canRecordToday} onClick={onRecord}>
        {t(admin ? "Registrar peso" : "Registrar peso de hoy")}
      </IonButton>
      {!admin && !canRecordToday && <p className="hm2-sheet-note">{t("Ya cerraste el día de hoy. Podrás registrar tu peso en tu próximo cierre.")}</p>}
      {bmi !== null && <p className="hm2-sheet-note">{t("El IMC es una referencia general y no distingue músculo de grasa. Consulta a tu equipo de salud.")}</p>}
    </HomeActionSheet>
  );
}
