import { useEffect, useMemo, useRef, useState } from "react";
import { animate, motion, useReducedMotion } from "framer-motion";
import {
  IonButton, IonIcon, IonItem, IonLabel, IonList, IonNote, IonProgressBar, IonSegment, IonSegmentButton,
} from "@ionic/react";
import {
  bedOutline, calendarOutline, checkmarkCircle, flameOutline, giftOutline, heartOutline, listOutline,
  moonOutline, ribbonOutline, restaurantOutline, starOutline, timeOutline, trendingUpOutline, waterOutline,
} from "ionicons/icons";
import { ScreenState } from "../../../components/shell/ScreenState";
import { useApp } from "../../../context/AppContext";
import { springs, reducedFadeTransition } from "../../../design/motion";
import { useI18n } from "../../../i18n/I18nContext";
import type { Screen as ScreenId } from "../../../types";
import { useMotorDay } from "../calendar/useMotorDay";
import { HomeActionPage } from "../home/HomeActionPage";
import type { ProtocolRewards } from "../protocol/protocol-rewards-api";
import { STEP_META } from "../protocol/step-meta";
import { useProtocolRewards } from "../protocol/useProtocolRewards";
import { parseLocalDate } from "../state/wellness-home-store";
import {
  lastEarned, lastWeek, LEVELS, levelProgress, mergePointsDays, paceToNext, ROW_LABEL, shiftDate,
  type EarnAction, type PointsDay, type PointsRowKind,
} from "./points-model";
import { useLegacyHistory, type LegacyHistoryState } from "./useLegacyHistory";
import "./points.css";

type PointsTab = "history" | "earn" | "levels";
const TABS = [
  { value: "history", label: "Historial", icon: timeOutline },
  { value: "earn", label: "Cómo ganar", icon: trendingUpOutline },
  { value: "levels", label: "Niveles", icon: ribbonOutline },
] as const satisfies readonly { value: PointsTab; label: string; icon: string }[];

const ROW_ICON: Record<PointsRowKind, string> = {
  exercise: STEP_META.exercise.icon,
  diet: STEP_META.diet.icon,
  vitals: STEP_META.vitals.icon,
  emotional: STEP_META.emotional.icon,
  chest: STEP_META.chest.icon,
  close: moonOutline,
  meal: restaurantOutline,
  hydration: waterOutline,
  streak: flameOutline,
  legacy: listOutline,
};

const EARN: readonly { action: EarnAction; label: string; icon: string; target: ScreenId }[] = [
  { action: "steps", label: "Completa los 4 pasos de tu protocolo", icon: listOutline, target: "protocol" },
  { action: "chest", label: "Abre el cofre del día", icon: giftOutline, target: "protocol" },
  { action: "close", label: "Cierra tu día", icon: moonOutline, target: "wellness-checkin" },
  { action: "meal", label: "Registra una comida", icon: restaurantOutline, target: "wellness-diet" },
  { action: "hydration", label: "Registra tu hidratación", icon: waterOutline, target: "wellness-diet" },
];

const PROMISES = [
  { icon: trendingUpOutline, text: "Tus puntos no bajan nunca." },
  { icon: bedOutline, text: "Descansar no te quita nada." },
  { icon: heartOutline, text: "Los puntos no cambian tu plan ni tu atención; sirven para ver tu constancia." },
] as const;

function useNumber() {
  const { lang } = useI18n();
  return useMemo(() => new Intl.NumberFormat(lang === "en" ? "en-US" : "es-CO", { maximumFractionDigits: 0 }), [lang]);
}

/** Cuenta hasta el saldo al entrar (≤ 400 ms). Con Reducir movimiento, la cifra final directa. */
function useCountUp(target: number) {
  const reduce = useReducedMotion();
  const [value, setValue] = useState(reduce ? target : 0);
  const shown = useRef(value);
  useEffect(() => {
    if (reduce) { shown.current = target; setValue(target); return; }
    const controls = animate(shown.current, target, {
      duration: 0.4, ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => { shown.current = latest; setValue(Math.round(latest)); },
    });
    return () => controls.stop();
  }, [reduce, target]);
  return value;
}

function PointsHero({ snapshot, streak, week }: {
  snapshot: ProtocolRewards; streak: number | null; week: { points: number; days: number } | null;
}) {
  const { t } = useI18n();
  const number = useNumber();
  const reduce = useReducedMotion();
  const counted = useCountUp(snapshot.balance);
  const progress = levelProgress(snapshot.balance, snapshot.level, snapshot.nextLevelAt);
  const pace = week && !progress.max ? paceToNext(progress.remaining, week.points) : null;
  const next = String(snapshot.level + 1);
  return (
    <motion.section className="pt-hero" aria-labelledby="pt-balance"
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      transition={reduce ? reducedFadeTransition : springs.default}>
      <div className="pt-hero-top">
        <p className="pt-balance" id="pt-balance">
          <span className="pt-balance-value" aria-hidden="true">{number.format(counted)}</span>
          <span className="pt-balance-unit" aria-hidden="true">{t("puntos")}</span>
          <span className="wl-sr-only">{t("{count} puntos", { count: number.format(snapshot.balance) })}</span>
        </p>
        {streak !== null && streak > 0 && (
          <p className="pt-streak">
            <IonIcon icon={flameOutline} aria-hidden="true" />
            <span>{streak === 1 ? t("1 día de constancia") : t("{days} días de constancia", { days: String(streak) })}</span>
          </p>
        )}
      </div>
      <p className="pt-level">
        <IonIcon icon={ribbonOutline} aria-hidden="true" />
        <span>{t("Nivel {level} · {name}", { level: String(snapshot.level), name: t(snapshot.levelName) })}</span>
      </p>
      <IonProgressBar className="pt-level-bar" value={progress.ratio}
        aria-label={progress.max ? t("Nivel más alto") : t("Progreso hacia el nivel {level}", { level: next })} />
      <p className="pt-next">
        {progress.max
          ? t("Llegaste al nivel más alto. Tus puntos siguen sumando.")
          : t("Te faltan {points} puntos para el nivel {level}.", { points: number.format(progress.remaining), level: next })}
        {pace && " "}
        {pace && (pace.unit === "days"
          ? pace.value === 1
            ? t("Al ritmo de los últimos 7 días, en 1 día.")
            : t("Al ritmo de los últimos 7 días, en unos {count} días.", { count: String(pace.value) })
          : pace.value === 1
            ? t("Al ritmo de los últimos 7 días, en 1 semana.")
            : t("Al ritmo de los últimos 7 días, en unas {count} semanas.", { count: String(pace.value) }))}
      </p>
    </motion.section>
  );
}

function PointsTabs({ tab, onChange }: { tab: PointsTab; onChange: (tab: PointsTab) => void }) {
  const { t } = useI18n();
  return (
    <IonSegment className="pt-tabs" value={tab} scrollable aria-label={t("Secciones de tus puntos")}
      onIonChange={(event) => {
        const next = TABS.find((item) => item.value === event.detail.value);
        if (next) onChange(next.value);
      }}>
      {TABS.map((item) => (
        <IonSegmentButton key={item.value} value={item.value} layout="icon-start">
          <IonIcon icon={item.icon} aria-hidden="true" />
          <IonLabel>{t(item.label)}</IonLabel>
        </IonSegmentButton>
      ))}
    </IonSegment>
  );
}

function dayLabel(date: string, today: string, lang: string, t: (key: string) => string) {
  if (date === today) return t("Hoy");
  if (date === shiftDate(today, 1)) return t("Ayer");
  const parsed = parseLocalDate(date);
  if (!parsed) return date;
  return new Intl.DateTimeFormat(lang === "en" ? "en-US" : "es-CO", { weekday: "long", day: "numeric", month: "long" })
    .format(parsed).replace(/^\p{Ll}/u, (letter) => letter.toUpperCase());
}

function HistoryPanel({ days, today, legacy, onRetryLegacy, onStart }: {
  days: PointsDay[]; today: string; legacy: LegacyHistoryState; onRetryLegacy: () => void; onStart: () => void;
}) {
  const { t, lang } = useI18n();
  const number = useNumber();
  const reduce = useReducedMotion();
  if (legacy.status === "loading") return <ScreenState kind="loading" rows={3} label="Cargando tu historial…" />;
  const week = lastWeek(days, today);
  return (
    <>
      {legacy.status === "failed" && (
        <div className="pt-partial" role="status">
          <p>{t("No pudimos cargar tus comidas e hidratación. Lo demás está al día.")}</p>
          <IonButton fill="clear" size="small" onClick={onRetryLegacy}>{t("Reintentar")}</IonButton>
        </div>
      )}
      {days.length === 0 ? (
        <ScreenState kind="empty" icon={starOutline} title="Aún no sumas puntos en estos 30 días"
          message="Cada paso de tu protocolo suma." action={{ label: "Empieza tu protocolo de hoy", onClick: onStart }} />
      ) : (
        <>
          <p className="pt-week">
            <IonIcon icon={calendarOutline} aria-hidden="true" />
            <span>{week.days === 1
              ? t("Últimos 7 días: {points} puntos en 1 día", { points: number.format(week.points) })
              : t("Últimos 7 días: {points} puntos en {days} días", { points: number.format(week.points), days: String(week.days) })}</span>
          </p>
          <ol className="pt-days">
            {days.map((day, index) => {
              const label = dayLabel(day.date, today, lang, t);
              return (
                <motion.li key={day.date} className="pt-day"
                  initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ ...springs.default, delay: Math.min(index, 6) * 0.04 }}>
                  <h3 className="pt-day-head">
                    <span>{label}</span>
                    <span className="pt-amount" aria-label={t("{points} puntos", { points: number.format(day.total) })}>
                      +{number.format(day.total)}
                    </span>
                  </h3>
                  <IonList className="pt-rows" lines="none">
                    {day.rows.map((row) => (
                      <IonItem key={row.kind} className="pt-row">
                        <IonIcon slot="start" icon={ROW_ICON[row.kind]} aria-hidden="true" className={`pt-row-ico is-${row.kind}`} />
                        <IonLabel>
                          {t(ROW_LABEL[row.kind])}
                          {row.count > 1 && <span className="pt-row-count">{` ×${row.count}`}</span>}
                        </IonLabel>
                        <IonNote slot="end" className="pt-amount">+{number.format(row.amount)}</IonNote>
                      </IonItem>
                    ))}
                  </IonList>
                </motion.li>
              );
            })}
          </ol>
        </>
      )}
    </>
  );
}

function EarnPanel({ days, onGo }: { days: PointsDay[]; onGo: (target: ScreenId) => void }) {
  const { t } = useI18n();
  const number = useNumber();
  return (
    <>
      <IonList className="pt-earn" lines="full">
        {EARN.map((item) => {
          const last = lastEarned(days, item.action);
          return (
            <IonItem key={item.action} button detail onClick={() => onGo(item.target)} className="pt-earn-row">
              <IonIcon slot="start" icon={item.icon} aria-hidden="true" className="pt-row-ico" />
              <IonLabel className="ion-text-wrap">
                <h3>{t(item.label)}</h3>
                {last !== null && <p>{t("La última vez sumó +{points}", { points: number.format(last) })}</p>}
              </IonLabel>
            </IonItem>
          );
        })}
      </IonList>
      <ul className="pt-promises">
        {PROMISES.map((item) => (
          <li key={item.text}>
            <IonIcon icon={item.icon} aria-hidden="true" />
            <span>{t(item.text)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function LevelsPanel({ snapshot }: { snapshot: ProtocolRewards }) {
  const { t } = useI18n();
  const number = useNumber();
  return (
    <ol className="pt-levels">
      {LEVELS.map((item) => {
        const state = item.level < snapshot.level ? "done" : item.level === snapshot.level ? "current" : "next";
        const name = item.level === snapshot.level && snapshot.levelName ? snapshot.levelName : item.name;
        return (
          <li key={item.level} className={`pt-level-row is-${state}`} aria-current={state === "current" ? "step" : undefined}>
            <span className="pt-level-num" aria-hidden="true">
              {state === "done" ? <IonIcon icon={checkmarkCircle} /> : item.level}
            </span>
            <span className="pt-level-text">
              <strong>{t("Nivel {level} · {name}", { level: String(item.level), name: t(name) })}</strong>
              <span>{item.from === 0 ? t("Desde el primer día") : t("Desde {points} puntos", { points: number.format(item.from) })}</span>
            </span>
            {state === "current" && <span className="pt-level-tag">{t("Tu nivel")}</span>}
            {state === "done" && <span className="wl-sr-only">{t("Alcanzado")}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * AWA-218 «Tus puntos»: saldo, nivel y racha arriba; Historial, Cómo ganar y
 * Niveles en pestañas. Se abre desde la estrella de Inicio y desde «Tu
 * constancia» de Protocolo; volver usa la pila y regresa a donde estaba.
 */
export function WellnessPointsPage() {
  const { t } = useI18n();
  const { navigate } = useApp();
  const { account, snapshot, unavailable, refresh } = useProtocolRewards();
  const motor = useMotorDay();
  const streak = motor.kind === "ready" ? motor.day.streak : null;
  const today = snapshot?.today.localDate;
  const legacy = useLegacyHistory(account, today);
  const [tab, setTab] = useState<PointsTab>("history");
  const days = useMemo(() => {
    if (!snapshot || !today) return [];
    const entries = legacy.state.status === "ready" ? legacy.state.entries : [];
    return mergePointsDays([snapshot.today, ...snapshot.history], entries, today);
  }, [legacy.state, snapshot, today]);
  const week = legacy.state.status === "loading" || !today ? null : lastWeek(days, today);

  let body;
  if (!account) {
    body = <ScreenState kind="empty" icon={starOutline} title="Tus puntos aparecen cuando tu plan esté activo" />;
  } else if (!snapshot && unavailable) {
    body = <ScreenState kind="error" title="No pudimos cargar tus puntos" message="Revisa tu conexión e inténtalo de nuevo." retry={refresh} />;
  } else if (!snapshot || !today) {
    body = <ScreenState kind="loading" rows={4} label="Cargando tus puntos…" />;
  } else {
    body = (
      <>
        <PointsHero snapshot={snapshot} streak={streak} week={week} />
        <div className="pt-tabs-bar"><PointsTabs tab={tab} onChange={setTab} /></div>
        <div className="pt-panel" key={tab}>
          {tab === "history" && (
            <HistoryPanel days={days} today={today} legacy={legacy.state} onRetryLegacy={legacy.retry}
              onStart={() => navigate("protocol")} />
          )}
          {tab === "earn" && <EarnPanel days={days} onGo={navigate} />}
          {tab === "levels" && <LevelsPanel snapshot={snapshot} />}
        </div>
      </>
    );
  }
  return (
    <HomeActionPage kind="points" title={t("Tus puntos")}>
      {body}
    </HomeActionPage>
  );
}
