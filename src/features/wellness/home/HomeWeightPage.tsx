import { useEffect, useState } from "react";
import { IonButton, IonIcon, IonSkeletonText } from "@ionic/react";
import {
  alertCircleOutline, arrowDownOutline, arrowUpOutline, checkmarkCircle, cloudOfflineOutline, informationCircleOutline,
  refreshOutline, removeOutline, scaleOutline,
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
import { haptics } from "../../../services/haptics";
import { buildHomeBodyWeight, useHomeBodyWeight, type WeightPoint, type WeightTarget } from "./useHomeBodyWeight";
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

/** El límite del rango objetivo más cercano al dato, o null si ya está dentro (o no hay rango). */
function goalEdge(kg: number, target: WeightTarget | null) {
  if (!target) return null;
  if (target.hi !== null && kg > target.hi) return target.hi;
  if (target.lo !== null && kg < target.lo) return target.lo;
  return null;
}

/** Cifra protagonista: entero grande y decimal en el mismo trazo, cifras tabulares. */
function WeightFigure({ kg, locale, unit }: { kg: number; locale: string; unit: string }) {
  const parts = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).formatToParts(kg);
  const whole = parts.filter(({ type }) => type === "integer" || type === "group").map(({ value }) => value).join("");
  const rest = parts.filter(({ type }) => type === "decimal" || type === "fraction").map(({ value }) => value).join("");
  return (
    <p className="hm2-wt-value">
      <span className="hm2-wt-num" aria-hidden="true">{whole}<span className="hm2-wt-frac">{rest}</span></span>
      <span className="hm2-wt-unit" aria-hidden="true">{unit}</span>
      <span className="hm2-wt-sr">{`${whole}${rest} ${unit}`}</span>
    </p>
  );
}

function WeightTrend({ trend, target, format, formatDay }: {
  trend: WeightPoint[]; target: number | null; format: (kg: number) => string; formatDay: (day: string) => string;
}) {
  const { t } = useI18n();
  if (trend.length < 2) return null;
  const values = trend.map(({ kg }) => kg);
  // El límite del rango objetivo entra en la escala: el camino hacia él se ve en su proporción real.
  const domain = target === null ? values : [...values, target];
  const min = Math.min(...domain);
  const max = Math.max(...domain);
  const span = Math.max(max - min, MIN_SPAN_KG);
  const floor = (min + max) / 2 - span / 2;
  const toY = (kg: number) => 84 - (kg - floor) * 68 / span;
  // Coordenadas en % (0–100) para la línea SVG y para los puntos HTML, que no se deforman.
  const points = values.map((kg, index) => ({ x: 4 + index * 92 / (values.length - 1), y: toY(kg) }));
  const line = `M ${points.map(({ x, y }) => `${x} ${y}`).join(" L ")}`;
  const area = `${line} L ${points[points.length - 1].x} 100 L ${points[0].x} 100 Z`;
  const goalY = target === null ? null : toY(target);
  return (
    <section className="hm2-wt-card hm2-wt-trend" aria-labelledby="hm2-wt-trend-title">
      <div className="hm2-wt-card-head">
        <h2 id="hm2-wt-trend-title" className="hm2-wt-label">{t("Tus últimos registros")}</h2>
        <span className="hm2-wt-card-meta" aria-hidden="true">{t("{count} registros", { count: format(trend.length) })}</span>
      </div>
      <div className="hm2-wt-spark" aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path className="hm2-wt-spark-area" d={area} />
          <path className="hm2-wt-spark-line" d={line} vectorEffect="non-scaling-stroke" />
        </svg>
        {goalY !== null && (
          <span className="hm2-wt-spark-goal" style={{ top: `${goalY}%` }}
            data-above={target! > values[values.length - 1] || undefined}>
            <span>{t("Rango objetivo · {value} kg", { value: format(target!) })}</span>
          </span>
        )}
        {points.map(({ x, y }, index) => (
          <span key={trend[index].date} className="hm2-wt-spark-dot"
            data-last={index === points.length - 1 || undefined}
            style={{ left: `${x}%`, top: `${y}%` }} />
        ))}
      </div>
      <div className="hm2-wt-spark-axis" aria-hidden="true">
        <span><strong>{format(values[0])}</strong> {formatDay(trend[0].date)}</span>
        <span><strong>{format(values[values.length - 1])}</strong> {formatDay(trend[trend.length - 1].date)}</span>
      </div>
      <span className="hm2-wt-sr">{t("Tendencia de {count} registros: de {first} a {last} kg.", {
        count: format(trend.length), first: format(values[0]), last: format(values[values.length - 1]),
      })}</span>
    </section>
  );
}

/** Distancia al rango objetivo del equipo y, si hubo avance en la ventana, cuánto. */
function WeightGoal({ latest, start, target, format, formatDay }: {
  latest: WeightPoint; start: WeightPoint; target: WeightTarget; format: (kg: number) => string; formatDay: (day: string) => string;
}) {
  const { t } = useI18n();
  const range = target.lo !== null && target.hi !== null
    ? t("{lo}–{hi} kg", { lo: format(target.lo), hi: format(target.hi) })
    : target.hi !== null ? t("Hasta {value} kg", { value: format(target.hi) }) : t("Desde {value} kg", { value: format(target.lo!) });
  const edge = goalEdge(latest.kg, target);
  const away = edge === null ? 0 : Math.round(Math.abs(latest.kg - edge) * 10) / 10;
  const startAway = edge === null ? 0 : (start.kg - edge) * Math.sign(latest.kg - edge);
  // Avance solo si el inicio de la ventana estaba del mismo lado y más lejos.
  const closer = edge !== null && start.date !== latest.date && startAway > away
    ? Math.round((startAway - away) * 10) / 10 : 0;
  const share = closer > 0 ? Math.min(1, closer / startAway) : 0;
  return (
    <section className="hm2-wt-card hm2-wt-goal" aria-labelledby="hm2-wt-goal-title">
      <div className="hm2-wt-card-head">
        <h2 id="hm2-wt-goal-title" className="hm2-wt-label">{t("Rango objetivo")}</h2>
        <strong className="hm2-wt-goal-range">{range}</strong>
      </div>
      {edge === null ? (
        <p className="hm2-wt-goal-line" data-inside="">
          <IonIcon icon={checkmarkCircle} aria-hidden="true" />
          <span>{t("Estás dentro de tu rango objetivo.")}</span>
        </p>
      ) : (
        <>
          <p className="hm2-wt-goal-line">
            <span><strong>{t("{value} kg", { value: format(away) })}</strong> {t("para llegar a tu rango")}</span>
          </p>
          {closer > 0 && (
            <>
              <div className="hm2-wt-goal-track" role="img"
                aria-label={t("{value} kg más cerca desde el {date}", { value: format(closer), date: formatDay(start.date) })}>
                <span className="hm2-wt-goal-fill" style={{ transform: `scaleX(${share})` }} />
              </div>
              <p className="hm2-wt-fine" aria-hidden="true">
                {t("{value} kg más cerca desde el {date}", { value: format(closer), date: formatDay(start.date) })}
              </p>
            </>
          )}
        </>
      )}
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
  const [saved, setSaved] = useState(false);
  const record = () => {
    haptics.light();
    setSaved(false);
    if (admin) setAdminOpen(true);
    else if (weight.canRecordToday) {
      setCloseDayFocus("weight");
      navigate("wellness-checkin");
    }
  };
  return (
    <>
      <HomeWeightView weight={weight} admin={admin} onRecord={record} saved={saved} />
      {adminOpen && <WeightRecordModal onClose={() => setAdminOpen(false)}
        onSaved={() => {
          haptics.success();
          setSaved(true);
          void queryClient.invalidateQueries({ queryKey: measurementsKeys.myMetricsHistory });
        }} />}
    </>
  );
}

export function HomeWeightView({ weight, admin, onRecord, saved = false }: {
  weight: ReturnType<typeof buildHomeBodyWeight> & { reload?: () => unknown };
  admin: boolean;
  onRecord: () => void;
  /** Un registro clínico recién guardado desde esta vista (confirmación breve). */
  saved?: boolean;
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
  const { status, latest, previous, trend, heightM, bmi, category, canRecordToday, target, loadFailed } = weight;
  const today = localISODate(new Date());
  const age = latest ? Math.round(dayNumber(today) - dayNumber(latest.date)) : null;
  const when = latest === null ? "" : age === 0 ? t("Hoy") : age === 1 ? t("Ayer") : formatDay(latest.date);
  const recordedToday = latest?.date === today && latest.source === "close-day";
  const delta = latest && previous ? Math.round((latest.kg - previous.kg) * 10) / 10 : 0;
  const canRecord = admin || canRecordToday;
  const loading = status === "loading";
  const edge = latest ? goalEdge(latest.kg, target) : null;
  const retry = () => { haptics.light(); void weight.reload?.(); };

  const footer = canRecord ? (
    <>
      <IonButton expand="block" className="hm2-page-primary hm2-wt-cta" onClick={onRecord}>
        <IonIcon slot="start" icon={scaleOutline} aria-hidden="true" />
        {t(admin ? "Registrar peso" : "Registrar peso de hoy")}
      </IonButton>
      {!admin && <p className="hm2-wt-fine hm2-wt-cta-note">{t("Se guarda en tu cierre del día.")}</p>}
    </>
  ) : (
    <p className="hm2-wt-closed" role="note" data-done={recordedToday || undefined}>
      <IonIcon icon={recordedToday ? checkmarkCircle : informationCircleOutline} aria-hidden="true" />
      <span>{recordedToday
        ? t("Tu peso de hoy ya quedó en el cierre del día.")
        : t("Podrás registrar tu peso en tu próximo cierre del día.")}</span>
    </p>
  );

  const retryButton = (
    <IonButton fill="outline" size="small" className="hm2-wt-retry" onClick={retry}>
      <IonIcon slot="start" icon={refreshOutline} aria-hidden="true" />
      {t("Reintentar")}
    </IonButton>
  );

  return (
    <HomeActionPage kind="weight" title={t("Peso e IMC")} footer={footer}>
      <div className="hm2-wt">
        {saved && (
          <p className="hm2-wt-saved" role="status">
            <IonIcon icon={checkmarkCircle} aria-hidden="true" />
            <span>{t("Peso guardado.")}</span>
          </p>
        )}
        {!online && latest && (
          <p className="hm2-wt-notice" role="status">
            <IonIcon icon={cloudOfflineOutline} aria-hidden="true" />
            <span>{t("Sin conexión. Te mostramos lo último guardado.")}</span>
          </p>
        )}
        {online && loadFailed && latest && (
          <div className="hm2-wt-notice" role="status">
            <IonIcon icon={alertCircleOutline} aria-hidden="true" />
            <span>{t("No pudimos cargar los registros de tu equipo de salud.")}</span>
            {retryButton}
          </div>
        )}

        {loading ? (
          <div className="hm2-wt-loading" role="status" aria-label={t("Cargando…")}>
            <div className="hm2-wt-hero">
              <IonSkeletonText animated className="hm2-wt-skel hm2-wt-skel-eyebrow" />
              <IonSkeletonText animated className="hm2-wt-skel hm2-wt-skel-value" />
              <IonSkeletonText animated className="hm2-wt-skel hm2-wt-skel-line" />
            </div>
            <div className="hm2-wt-card">
              <IonSkeletonText animated className="hm2-wt-skel hm2-wt-skel-eyebrow" />
              <IonSkeletonText animated className="hm2-wt-skel hm2-wt-skel-chart" />
            </div>
          </div>
        ) : latest ? (
          <>
            <section className="hm2-wt-hero" aria-labelledby="hm2-wt-hero-label" data-fresh={saved || recordedToday || undefined}>
              <div className="hm2-wt-hero-top">
                <h2 id="hm2-wt-hero-label" className="hm2-wt-label">{t("Último registro")}</h2>
                {recordedToday && (
                  <span className="hm2-wt-today">
                    <IonIcon icon={checkmarkCircle} aria-hidden="true" />
                    {t("Registrado hoy")}
                  </span>
                )}
              </div>
              <WeightFigure kg={latest.kg} locale={locale} unit={t("kg")} />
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

            {target && <WeightGoal latest={latest} start={trend[0]} target={target} format={number.format} formatDay={formatDay} />}

            <WeightTrend trend={trend} target={edge} format={number.format} formatDay={formatDay} />

            {bmi !== null && category ? (
              <section className="hm2-wt-card hm2-wt-bmi" aria-labelledby="hm2-wt-bmi-label">
                <div className="hm2-wt-card-head">
                  <h2 id="hm2-wt-bmi-label" className="hm2-wt-label">{t("IMC")}</h2>
                  <span className="hm2-wt-bmi-cat">{t("{category} · OMS", { category: t(CATEGORY[category]) })}</span>
                </div>
                <strong className="hm2-wt-bmi-value">{bmiNumber.format(bmi)}</strong>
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
        ) : online && loadFailed ? (
          <section className="hm2-wt-empty" aria-labelledby="hm2-wt-empty-title" role="alert">
            <span className="hm2-wt-empty-art" aria-hidden="true"><IonIcon icon={alertCircleOutline} /></span>
            <h2 id="hm2-wt-empty-title">{t("No pudimos cargar tus registros de peso")}</h2>
            <p>{t("Revisa tu conexión e inténtalo de nuevo. Puedes registrar el peso de hoy igual.")}</p>
            {retryButton}
          </section>
        ) : (
          <section className="hm2-wt-empty" aria-labelledby="hm2-wt-empty-title" role={online ? undefined : "status"}>
            <span className="hm2-wt-empty-art" aria-hidden="true"><IonIcon icon={online ? scaleOutline : cloudOfflineOutline} /></span>
            <h2 id="hm2-wt-empty-title">{online ? t("Aún no hay registros de peso.") : t("Sin conexión")}</h2>
            <p>{online
              ? t("Cuando registres tu peso, aquí verás tu último dato y cómo cambia con el tiempo.")
              : t("Cuando vuelvas a estar en línea verás tus registros.")}</p>
          </section>
        )}
      </div>
    </HomeActionPage>
  );
}
