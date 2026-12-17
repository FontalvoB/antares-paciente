import { useEffect, useState } from "react";
import { IonButton, IonIcon, IonSkeletonText } from "@ionic/react";
import {
  alertCircleOutline, arrowDownOutline, lockClosedOutline, arrowUpOutline, checkmarkCircle, cloudOfflineOutline, informationCircleOutline,
  bodyOutline, refreshOutline, removeOutline, scaleOutline,
} from "ionicons/icons";
import { useQueryClient } from "@tanstack/react-query";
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
import { formatWeightTarget, goalEdge, weightGoalProgress } from "./weight-goal";
import { WeightArt } from "./WeightArt";
import { useMotorWeight, type MotorWeightState } from "./useMotorWeight";
import {
  WeightGoalCard, WeightHistory, WeightJourney, WeightNudge, WeightPlanExpects, WeightRoad, WeightStartRoute, WeightStats,
  WeightUnlocks, WeightWeeks, useWeightFormats,
} from "./HomeWeightSections";
import { ADULT_AGE, WHO_BMI_CATEGORIES, bmiValue, whoBmiCategory } from "../body/bmi";
import { HealthBmiCard, HealthBmiSheet, HealthLinks, HealthMeasures, HealthUnits } from "../body/HealthSections";
import { useHealthExtras, type HealthExtras } from "../body/useHealthExtras";
import { checkinOwner } from "../checkin/checkin-store";
import { loadUnitPrefs, saveUnitPrefs, type UnitPrefs } from "../vitals/unit-prefs";
import { toWeightUnit, type WeightUnit } from "./weight-unit";
import "./home-weight-page.css";
import "../body/health.css";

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

function WeightTrend({ trend, target, format, formatDay, u }: {
  trend: WeightPoint[]; target: number | null; format: (kg: number) => string; formatDay: (day: string) => string;
  /** Pone el texto en la unidad elegida. */
  u: (text: string) => string;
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
        <span className="hm2-wt-card-meta" aria-hidden="true">{t("{count} registros", { count: String(trend.length) })}</span>
      </div>
      <div className="hm2-wt-spark" aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path className="hm2-wt-spark-area" d={area} />
          <path className="hm2-wt-spark-line" d={line} vectorEffect="non-scaling-stroke" />
        </svg>
        {goalY !== null && (
          <span className="hm2-wt-spark-goal" style={{ top: `${goalY}%` }}
            data-above={target! > values[values.length - 1] || undefined}>
            <span>{u(t("Rango objetivo · {value} kg", { value: format(target!) }))}</span>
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
      <span className="hm2-wt-sr">{u(t("Tendencia de {count} registros: de {first} a {last} kg.", {
        count: String(trend.length), first: format(values[0]), last: format(values[values.length - 1]),
      }))}</span>
    </section>
  );
}

/** Distancia al rango objetivo del equipo y, si hubo avance en la ventana, cuánto. */
function WeightGoal({ latest, start, target, format, formatDay, u }: {
  latest: WeightPoint; start: WeightPoint; target: WeightTarget; format: (kg: number) => string; formatDay: (day: string) => string;
  u: (text: string) => string;
}) {
  const { t } = useI18n();
  const range = u(formatWeightTarget(target, format, t));
  const exact = target.lo !== null && target.lo === target.hi;
  const { inside, away, closer, share } = weightGoalProgress(start, latest, target);
  return (
    <section className="hm2-wt-card hm2-wt-goal" aria-labelledby="hm2-wt-goal-title">
      <div className="hm2-wt-card-head">
        <div className="hm2-wt-heading">
          <WeightArt name="goal" size="md" />
          <h2 id="hm2-wt-goal-title" className="hm2-wt-label">{exact ? t("Peso meta") : t("Rango objetivo")}</h2>
        </div>
        <strong className="hm2-wt-goal-range">{range}</strong>
      </div>
      {inside ? (
        <p className="hm2-wt-goal-line" data-inside="">
          <IonIcon icon={checkmarkCircle} aria-hidden="true" />
          <span>{exact ? t("Meta alcanzada") : t("Estás dentro de tu rango objetivo.")}</span>
        </p>
      ) : (
        <>
          <p className="hm2-wt-goal-line">
            <span><strong>{u(t("{value} kg", { value: format(away) }))}</strong> {exact ? t("para llegar a tu meta") : t("para llegar a tu rango")}</span>
          </p>
          {closer > 0 && (
            <>
              <div className="hm2-wt-goal-track" role="img"
                aria-label={u(t("{value} kg más cerca desde el {date}", { value: format(closer), date: formatDay(start.date) }))}>
                <span className="hm2-wt-goal-fill" style={{ transform: `scaleX(${share})` }} />
              </div>
              <p className="hm2-wt-fine" aria-hidden="true">
                {u(t("{value} kg más cerca desde el {date}", { value: format(closer), date: formatDay(start.date) }))}
              </p>
            </>
          )}
        </>
      )}
    </section>
  );
}

/**
 * Salud (antes «Peso e IMC»; Inicio ▸ Para ahora ▸ Registrar peso) como vista completa. Lee
 * sus propios datos (Motor, historial clínico y cierres locales), así que no
 * depende de Inicio. «Registrar» abre el registro clínico a un administrador y
 * lleva al paciente al cierre del día con el foco en el peso.
 */
export function HomeWeightPage() {
  const { navigate, user } = useApp();
  const { lang } = useI18n();
  const queryClient = useQueryClient();
  const motor = useMotorDay({ historyDays: 365 });
  const planOwner = motorPlanUserId();
  // Las unidades viven aquí desde que el peso dejó Vitales: kg/lb decide también cm/in.
  const unitOwner = checkinOwner(user);
  const [prefs, setPrefs] = useState(() => loadUnitPrefs(unitOwner, lang === "en" ? "en-US" : "es-CO"));
  const [unitError, setUnitError] = useState(false);
  const changeUnit = (weight: WeightUnit) => {
    const next: UnitPrefs = { ...prefs, weight };
    try {
      saveUnitPrefs(unitOwner, next);
      setUnitError(false);
    } catch {
      setUnitError(true);
    }
    setPrefs(next);
  };
  const { items, health } = useHealthExtras(motor, planOwner, prefs);
  const weight = useHomeBodyWeight(motor, planOwner, items);
  // El progreso (promedios, ritmo, fecha estimada) lo calcula el motor; la vista básica sigue funcionando sin él.
  const progress = useMotorWeight(planOwner, motor.kind === "ready");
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
      <HomeWeightView weight={weight} admin={admin} onRecord={record} saved={saved} progress={progress.state} health={health}
        units={{ value: prefs.weight, onChange: changeUnit, error: unitError }} />
      {adminOpen && <WeightRecordModal onClose={() => setAdminOpen(false)}
        onSaved={() => {
          haptics.success();
          setSaved(true);
          void queryClient.invalidateQueries({ queryKey: measurementsKeys.myMetricsHistory });
          progress.reload();
        }} />}
    </>
  );
}

export function HomeWeightView({ weight, admin, onRecord, saved = false, progress, health, units }: {
  weight: ReturnType<typeof buildHomeBodyWeight> & { reload?: () => unknown };
  admin: boolean;
  onRecord: () => void;
  /** Un registro clínico recién guardado desde esta vista (confirmación breve). */
  saved?: boolean;
  /** Progreso calculado por el motor. Sin él (o sin pesajes) la vista muestra solo lo básico. */
  progress?: MotorWeightState;
  /** Lo que Salud suma al peso: medidas, enlaces, estatura clínica y edad. Sin esto, solo peso e IMC. */
  health?: HealthExtras;
  /** Unidad de peso elegida y cómo cambiarla. Sin esto, kg y sin selector. */
  units?: { value: WeightUnit; onChange: (unit: WeightUnit) => void; error?: boolean };
}) {
  const { t, lang } = useI18n();
  const unit = units?.value ?? "kg";
  const fmt = useWeightFormats(unit);
  const u = fmt.u;
  const data = progress && "progress" in progress && progress.progress && progress.progress.entries.length > 0 ? progress.progress : null;
  // Solo el peso inicial del plan, sin ningún pesaje: se muestra la ruta y lo que se desbloquea en vez de una vista vacía.
  const startProgress = progress && "progress" in progress && progress.progress ? progress.progress : null;
  const online = useOnline();
  const locale = lang === "en" ? "en-US" : "es-CO";
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const bmiNumber = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const height = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const signed = new Intl.NumberFormat(locale, { maximumFractionDigits: 1, signDisplay: "exceptZero" });
  const date = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const formatDay = (day: string) => date.format(new Date(`${day}T00:00:00Z`));
  const weightText = (kg: number) => number.format(toWeightUnit(kg, unit));
  const { status, latest, previous, trend, canRecordToday, target, loadFailed } = weight;
  // El IMC y la talla los calcula el motor con el último peso; sin él se usa el cálculo local.
  // Estatura: la medida clínica manda; luego la del motor; luego la del historial o el cuestionario.
  const heightM = health?.heightM ?? (data?.heightCm ? data.heightCm / 100 : weight.heightM);
  // IMC con la estatura vigente y el último peso (1 decimal); sin estatura no hay IMC.
  const bmi = latest ? bmiValue(latest.kg, heightM) ?? data?.bmi?.value ?? null : null;
  const minor = health?.age != null && health.age < ADULT_AGE;
  const who = whoBmiCategory(bmi, health?.age ?? null);
  const [bmiOpen, setBmiOpen] = useState(false);
  const startBmi = data?.startBmi ?? null;
  const today = localISODate(new Date());
  const age = latest ? Math.round(dayNumber(today) - dayNumber(latest.date)) : null;
  const when = latest === null ? "" : age === 0 ? t("Hoy") : age === 1 ? t("Ayer") : formatDay(latest.date);
  const recordedToday = latest?.date === today && latest.source === "close-day";
  const delta = latest && previous ? Math.round((latest.kg - previous.kg) * 10) / 10 : 0;
  const canRecord = admin || canRecordToday;
  const loading = status === "loading";
  const edge = latest ? goalEdge(latest.kg, target) : null;
  const startOnly = !data && latest?.source === "plan";
  const roadStart = data?.startWeightKg ?? startProgress?.startWeightKg ?? weight.start?.kg ?? null;
  const roadTarget = data?.targetWeightKg ?? startProgress?.targetWeightKg ?? edge;
  const retry = () => { haptics.light(); void weight.reload?.(); };

  // La acción vive dentro de la tarjeta (o del estado vacío), no en un pie fijo: así no reserva espacio en blanco.
  const action = canRecord ? (
    <IonButton expand="block" className="hm2-page-primary hm2-wt-cta"
      data-vita-read={!admin && weight.canRecordToday ? "weight-draft" : undefined} onClick={onRecord}>
      <IonIcon slot="start" icon={scaleOutline} aria-hidden="true" />
      {t(admin ? "Registrar peso" : "Registrar peso de hoy")}
    </IonButton>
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
    <HomeActionPage kind="weight" title={t("Salud")} icon={bodyOutline}
      subtitle={latest && latest.source !== "plan" ? t("Tu cuerpo hoy · último dato el {date}", { date: formatDay(latest.date) }) : t("Tu cuerpo hoy")}>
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
              {action}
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
                <div className="hm2-wt-hero-heading">
                  <h2 id="hm2-wt-hero-label" className="hm2-wt-label">{latest.source === "plan" ? t("Peso inicial") : t("Último registro")}</h2>
                  {recordedToday && (
                    <span className="hm2-wt-today">
                      <IonIcon icon={checkmarkCircle} aria-hidden="true" />
                      {t("Registrado hoy")}
                    </span>
                  )}
                </div>
                <WeightArt name="scale" size="xl" />
              </div>
              <WeightFigure kg={toWeightUnit(latest.kg, unit)} locale={locale} unit={unit === "lb" ? t("lb") : t("kg")} />
              <p className="hm2-wt-when">
                {when} · {latest.source === "plan" ? t("Inicio del plan") : latest.source === "clinical" ? t("Registrado por tu equipo de salud") : t("Cierre del día")}
              </p>
              <div className="hm2-wt-pills">
                {previous && latest.source !== "plan" && (
                  <p className="hm2-wt-delta">
                    <IonIcon icon={delta < 0 ? arrowDownOutline : delta > 0 ? arrowUpOutline : removeOutline} aria-hidden="true" />
                    {delta === 0 ? <span>{t("Sin cambios desde el {date}", { date: formatDay(previous.date) })}</span>
                      : <>
                          <span aria-hidden="true">{u(t("{delta} kg desde el {date}", { delta: weightText(Math.abs(delta)), date: formatDay(previous.date) }))}</span>
                          <span className="hm2-wt-sr">{u(t("{delta} kg desde el {date}", { delta: signed.format(toWeightUnit(delta, unit)), date: formatDay(previous.date) }))}</span>
                        </>}
                  </p>
                )}
                {bmi !== null && (
                  <p className="hm2-wt-pill" data-category={who ?? undefined}>
                    <WeightArt name="vitals" size="sm" />
                    <span>{who
                      ? t("IMC {value} · {category}", { value: bmiNumber.format(bmi), category: t(WHO_BMI_CATEGORIES.find(({ id }) => id === who)!.label) })
                      : t("IMC {value}", { value: bmiNumber.format(bmi) })}</span>
                  </p>
                )}
              </div>
              {roadStart !== null && roadTarget !== null && (
                <WeightRoad start={roadStart} current={latest.kg} target={roadTarget} fmt={fmt} />
              )}
              {action}
            </section>

            {startOnly && roadStart !== null && roadTarget !== null && <WeightStartRoute start={roadStart} target={roadTarget} fmt={fmt} />}
            {startOnly && startProgress && <WeightPlanExpects plan={startProgress.plan} start={startProgress.startWeightKg} target={startProgress.targetWeightKg} today={startProgress.today} fmt={fmt} />}
            {startOnly && <WeightUnlocks />}
            {data && <WeightNudge days={data.daysSinceWeighIn} fmt={fmt} />}
            {data && <WeightStats progress={data} fmt={fmt} />}
            {data ? <WeightJourney progress={data} fmt={fmt} />
              : <WeightTrend trend={trend} target={edge} format={weightText} formatDay={formatDay} u={u} />}

            <HealthBmiCard bmi={bmi} category={who} minor={minor} onOpen={() => { haptics.light(); setBmiOpen(true); }}>
              {startBmi && startBmi.value !== bmi && (
                <p className="hm2-wt-fine">{t("Al comenzar tu plan era {value}.", { value: bmiNumber.format(startBmi.value) })}</p>
              )}
              {heightM !== null && (
                <p className="hm2-wt-fine">
                  <span className="hm2-wt-height-fixed">
                    <IonIcon icon={lockClosedOutline} aria-hidden="true" />
                    {t("Talla {value} m", { value: height.format(heightM) })}
                    <span className="hm2-wt-sr">{t("No se puede cambiar.")}</span>
                  </span>
                </p>
              )}
            </HealthBmiCard>
            {bmi !== null && heightM !== null && (
              <HealthBmiSheet open={bmiOpen} onClose={() => setBmiOpen(false)} bmi={bmi} category={who} minor={minor}
                weightKg={latest.kg} heightM={heightM} targetKg={roadTarget} unit={unit}
                onChangeGoal={() => { setBmiOpen(false); health?.onChangeGoal(); }} />
            )}
            {health && <HealthMeasures {...health.measures} />}
            {health && <HealthLinks {...health.links} />}

            {/* Con el motor y una meta exacta, «Tu meta» ya dice lo mismo. Un rango («Rango objetivo») sigue con su tarjeta. */}
            {target && !(startOnly && roadTarget !== null) && !(data && data.targetWeightKg !== null && target.lo !== null && target.lo === target.hi) && <WeightGoal latest={latest} start={weight.start ?? latest} target={target} format={weightText} formatDay={formatDay} u={u} />}
            {data && <WeightGoalCard progress={data} fmt={fmt} />}
            {data && <WeightWeeks progress={data} fmt={fmt} />}

            {data && <WeightHistory entries={data.entries} fmt={fmt} />}
            {/* Opciones al final, como en Apple Salud: no compiten con los datos. */}
            {units && <HealthUnits value={units.value} onChange={units.onChange} error={units.error} />}
          </>
        ) : online && loadFailed ? (
          <section className="hm2-wt-empty" aria-labelledby="hm2-wt-empty-title" role="alert">
            <span className="hm2-wt-empty-art" aria-hidden="true"><IonIcon icon={alertCircleOutline} /></span>
            <h2 id="hm2-wt-empty-title">{t("No pudimos cargar tus registros de peso")}</h2>
            <p>{t("Revisa tu conexión e inténtalo de nuevo. Puedes registrar el peso de hoy igual.")}</p>
            {retryButton}
            {action}
          </section>
        ) : (
          <section className="hm2-wt-empty" aria-labelledby="hm2-wt-empty-title" role={online ? undefined : "status"}>
            <span className="hm2-wt-empty-art" aria-hidden="true"><IonIcon icon={online ? scaleOutline : cloudOfflineOutline} /></span>
            <h2 id="hm2-wt-empty-title">{online ? t("Aún no hay registros de peso.") : t("Sin conexión")}</h2>
            <p>{online
              ? t("Cuando registres tu peso, aquí verás tu último dato y cómo cambia con el tiempo.")
              : t("Cuando vuelvas a estar en línea verás tus registros.")}</p>
            {action}
          </section>
        )}
      </div>
    </HomeActionPage>
  );
}
