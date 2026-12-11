import { useEffect, useState } from "react";
import { IonBadge, IonButton, IonIcon, IonSkeletonText } from "@ionic/react";
import {
  arrowDownOutline, arrowUpOutline, checkmarkCircle, cloudOfflineOutline, informationCircleOutline,
  removeOutline, scaleOutline,
} from "ionicons/icons";
import { useQueryClient } from "@tanstack/react-query";
import { BmiScale } from "../../../components/body/BmiScale";
import { WeightRecordModal } from "../../../components/avatar/WeightRecordModal";
import { useApp } from "../../../context/AppContext";
import { useCanRecordWeight } from "../../../hooks/useCanRecordWeight";
import { measurementsKeys } from "../../../hooks/queryKeys";
import { useI18n } from "../../../i18n/I18nContext";
import { setCloseDayFocus } from "../checkin/close-day-focus";
import { motorPlanUserId } from "../calendar/motor-plan-api";
import { useMotorDay } from "../calendar/useMotorDay";
import { localISODate } from "../state/wellness-home-store";
import { HomeActionPage } from "./HomeActionPage";
import { useHomeBodyWeight, type WeightPoint } from "./useHomeBodyWeight";
import "./home-weight-page.css";

const CATEGORY = { under: "Bajo peso", reference: "Rango de referencia", over: "Sobrepeso", obesity: "Obesidad" } as const;
/** Rango mínimo del eje vertical (kg): cambios pequeños se ven pequeños, sin dramatizar. */
const MIN_SPAN_KG = 2;

function useOnline() {
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine !== false);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine !== false);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;

function WeightTrend({ trend, format, formatDay }: {
  trend: WeightPoint[]; format: (kg: number) => string; formatDay: (day: string) => string;
}) {
  const { t } = useI18n();
  if (trend.length < 2) return null;
  const values = trend.map(({ kg }) => kg);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, MIN_SPAN_KG);
  const floor = (min + max) / 2 - span / 2;
  // Coordenadas en % (0–100) para la línea SVG y para los puntos HTML, que no se deforman.
  const points = values.map((kg, index) => ({
    x: 4 + index * 92 / (values.length - 1),
    y: 86 - (kg - floor) * 72 / span,
  }));
  const line = `M ${points.map(({ x, y }) => `${x} ${y}`).join(" L ")}`;
  const area = `${line} L ${points[points.length - 1].x} 100 L ${points[0].x} 100 Z`;
  return (
    <section className="hm2-wt-card hm2-wt-trend" aria-labelledby="hm2-wt-trend-title">
      <h3 id="hm2-wt-trend-title" className="hm2-wt-label">{t("Tus últimos registros")}</h3>
      <div className="hm2-wt-spark" aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path className="hm2-wt-spark-area" d={area} />
          <path className="hm2-wt-spark-line" d={line} vectorEffect="non-scaling-stroke" />
        </svg>
        {points.map(({ x, y }, index) => (
          <span key={trend[index].date} className="hm2-wt-spark-dot"
            data-last={index === points.length - 1 || undefined}
            style={{ left: `${x}%`, top: `${y}%` }} />
        ))}
      </div>
      <div className="hm2-wt-spark-axis" aria-hidden="true">
        <span>{formatDay(trend[0].date)}</span>
        <span>{formatDay(trend[trend.length - 1].date)}</span>
      </div>
      <span className="hm2-wt-sr">{t("Tendencia de {count} registros: de {first} a {last} kg.", {
        count: format(trend.length), first: format(values[0]), last: format(values[values.length - 1]),
      })}</span>
    </section>
  );
}

/**
 * Peso e IMC (Inicio ▸ Para ahora ▸ Registrar peso) como vista completa. Lee
 * sus propios datos (Motor, historial clínico y cierres locales), así que no
 * depende de Inicio. «Registrar» abre el registro clínico a un administrador y
 * lleva al paciente al cierre del día con el foco en el peso.
 */
export function HomeWeightPage() {
  const { navigate } = useApp();
  const queryClient = useQueryClient();
  const motor = useMotorDay();
  const planOwner = motorPlanUserId();
  const weight = useHomeBodyWeight(motor, planOwner);
  const admin = useCanRecordWeight(true, planOwner);
  const [adminOpen, setAdminOpen] = useState(false);
  const record = () => {
    if (admin) setAdminOpen(true);
    else if (weight.canRecordToday) {
      setCloseDayFocus("weight");
      navigate("wellness-checkin");
    }
  };
  return (
    <>
      <HomeWeightView weight={weight} admin={admin} onRecord={record} />
      {adminOpen && <WeightRecordModal onClose={() => setAdminOpen(false)}
        onSaved={() => { void queryClient.invalidateQueries({ queryKey: measurementsKeys.myMetricsHistory }); }} />}
    </>
  );
}

export function HomeWeightView({ weight, admin, onRecord }: {
  weight: ReturnType<typeof useHomeBodyWeight>;
  admin: boolean;
  onRecord: () => void;
}) {
  const { t, lang } = useI18n();
  const online = useOnline();
  const locale = lang === "en" ? "en-US" : "es-CO";
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const bmiNumber = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const height = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const signed = new Intl.NumberFormat(locale, { maximumFractionDigits: 1, signDisplay: "exceptZero" });
  const date = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const formatDay = (day: string) => date.format(new Date(`${day}T00:00:00Z`));
  const { status, latest, previous, trend, heightM, bmi, category, canRecordToday } = weight;
  const today = localISODate(new Date());
  const age = latest ? Math.round(dayNumber(today) - dayNumber(latest.date)) : null;
  const when = latest === null ? "" : age === 0 ? t("Hoy") : age === 1 ? t("Ayer") : formatDay(latest.date);
  const recordedToday = latest?.date === today && latest.source === "close-day";
  const delta = latest && previous ? Math.round((latest.kg - previous.kg) * 10) / 10 : 0;
  const canRecord = admin || canRecordToday;
  const loading = status === "loading";

  const footer = canRecord ? (
    <>
      <IonButton shape="round" expand="block" className="hm2-page-primary hm2-wt-cta" onClick={onRecord}>
        {t(admin ? "Registrar peso" : "Registrar peso de hoy")}
      </IonButton>
      {!admin && <p className="hm2-wt-fine hm2-wt-cta-note">{t("Se guarda en tu cierre del día.")}</p>}
    </>
  ) : (
    <p className="hm2-wt-closed" role="note">
      <IonIcon icon={recordedToday ? checkmarkCircle : informationCircleOutline} aria-hidden="true" />
      <span>{recordedToday
        ? t("Tu peso de hoy ya quedó en el cierre del día.")
        : t("Podrás registrar tu peso en tu próximo cierre del día.")}</span>
    </p>
  );

  return (
    <HomeActionPage kind="weight" title={t("Peso e IMC")} footer={footer}>
      <div className="hm2-wt">
        {!online && latest && (
          <p className="hm2-wt-offline" role="status">
            <IonIcon icon={cloudOfflineOutline} aria-hidden="true" />
            <span>{t("Sin conexión. Te mostramos lo último guardado.")}</span>
          </p>
        )}

        {loading ? (
          <div className="hm2-wt-hero" role="status" aria-label={t("Cargando…")}>
            <IonSkeletonText animated className="hm2-wt-skel hm2-wt-skel-eyebrow" />
            <IonSkeletonText animated className="hm2-wt-skel hm2-wt-skel-value" />
            <IonSkeletonText animated className="hm2-wt-skel hm2-wt-skel-line" />
          </div>
        ) : latest ? (
          <>
            <section className="hm2-wt-hero" aria-labelledby="hm2-wt-hero-label">
              <div className="hm2-wt-hero-top">
                <h3 id="hm2-wt-hero-label" className="hm2-wt-label">{t("Último registro")}</h3>
                {recordedToday && (
                  <span className="hm2-wt-today">
                    <IonIcon icon={checkmarkCircle} aria-hidden="true" />
                    {t("Registrado hoy")}
                  </span>
                )}
              </div>
              <p className="hm2-wt-value">
                <span className="hm2-wt-num">{number.format(latest.kg)}</span>
                <span className="hm2-wt-unit">{t("kg")}</span>
              </p>
              <p className="hm2-wt-when">
                {when} · {latest.source === "clinical" ? t("Registrado por tu equipo de salud") : t("Cierre del día")}
              </p>
              {previous && (
                <p className="hm2-wt-delta">
                  <IonIcon icon={delta < 0 ? arrowDownOutline : delta > 0 ? arrowUpOutline : removeOutline} aria-hidden="true" />
                  {delta === 0 ? <span>{t("Sin cambios desde el {date}", { date: formatDay(previous.date) })}</span>
                    : <>
                        <span aria-hidden="true">{t("{delta} kg desde el {date}", { delta: number.format(Math.abs(delta)), date: formatDay(previous.date) })}</span>
                        <span className="hm2-wt-sr">{t("{delta} kg desde el {date}", { delta: signed.format(delta), date: formatDay(previous.date) })}</span>
                      </>}
                </p>
              )}
            </section>

            <WeightTrend trend={trend} format={number.format} formatDay={formatDay} />

            {bmi !== null && category ? (
              <section className="hm2-wt-card hm2-wt-bmi" aria-labelledby="hm2-wt-bmi-label">
                <div className="hm2-wt-bmi-head">
                  <h3 id="hm2-wt-bmi-label" className="hm2-wt-label">{t("IMC")}</h3>
                  <strong className="hm2-wt-bmi-value">{bmiNumber.format(bmi)}</strong>
                  <IonBadge className="hm2-wt-bmi-cat">{t("{category} · OMS", { category: t(CATEGORY[category]) })}</IonBadge>
                </div>
                <BmiScale bmi={bmi} locale={locale} />
                <p className="hm2-wt-fine">
                  {heightM !== null && <>{t("Talla {value} m", { value: height.format(heightM) })}. </>}
                  {t("El IMC es una referencia general y no distingue músculo de grasa. Consulta a tu equipo de salud.")}
                </p>
              </section>
            ) : (
              <p className="hm2-wt-card hm2-wt-hint">
                <IonIcon icon={informationCircleOutline} aria-hidden="true" />
                <span>{t("Falta tu talla para calcular el IMC. Tu equipo de salud puede registrarla.")}</span>
              </p>
            )}
          </>
        ) : (
          <section className="hm2-wt-empty" aria-labelledby="hm2-wt-empty-title" role={online ? undefined : "status"}>
            <span className="hm2-wt-empty-art" aria-hidden="true"><IonIcon icon={online ? scaleOutline : cloudOfflineOutline} /></span>
            <h3 id="hm2-wt-empty-title">{online ? t("Aún no hay registros de peso.") : t("Sin conexión")}</h3>
            <p>{online
              ? t("Cuando registres tu peso, aquí verás tu último dato y cómo cambia con el tiempo.")
              : t("Cuando vuelvas a estar en línea verás tus registros.")}</p>
          </section>
        )}
      </div>
    </HomeActionPage>
  );
}
