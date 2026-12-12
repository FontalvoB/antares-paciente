import "../components/wellness-motion.css";
import { WellnessGuidance } from "../WellnessGuidance";
import { useEffect, useMemo, useState } from "react";
import { IonIcon, IonRange, IonToggle } from "@ionic/react";
import { informationCircleOutline } from "ionicons/icons";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import { Screen, Scroll } from "../../../components/Screen";
import {
  completeProtocolStep,
  getWellnessHomeData,
  loadProtocolHistory,
  localISODate,
  parseLocalDate,
} from "../state/wellness-home-store";
import {
  buildExerciseDay,
  type ExerciseCheckin,
  type PlannedExercise,
} from "./exercise-plan";
import { motorPlanUserId, type MotorExerciseSession } from "../calendar/motor-plan-api";
import { useMotorDay } from "../calendar/useMotorDay";
import { useProtocolRewards } from "../protocol/useProtocolRewards";
import { ExerciseHero, type HeroState } from "./ExerciseHero";
import { ExerciseSkeleton, ExerciseState, OfflineNotice, type ExerciseUnavailable } from "./ExerciseStates";
import { patternLetter, sessionKind } from "./exercise-media";
import { buildExerciseWeek } from "./exercise-week";
import { ExerciseWeek } from "./ExerciseWeek";
import { ExerciseList } from "./ExerciseList";
import { GuidedSession, SessionDone, type SaveState } from "./GuidedSession";
import { haptics } from "../../../services/haptics";
import { submitProtocolStep } from "../protocol/protocol-rewards-api";
import { motorExercisePlan } from "./motor-exercise-plan";
import "../wellness.css";
import "./wellness-exercise.css";
import "./exercise-screen.css";
import { VitaEntry, useVitaPanel } from "../vita";
import { checkinHistory, checkinOwner } from "../checkin/checkin-store";
import { dailyEffects, EFFECT_COPY } from "../checkin/close-day";

const EXERCISE_MESSAGES = new Set<string>([
  EFFECT_COPY.gentleSleep, EFFECT_COPY.gentleFatigue, EFFECT_COPY.lowImpact,
  EFFECT_COPY.pausePain, EFFECT_COPY.continuingPause, EFFECT_COPY.dizziness,
  EFFECT_COPY.progressOne, EFFECT_COPY.progressTwo, EFFECT_COPY.brokenStreak,
]);

const CHECKIN_KEY = "wellness.exercise.checkin.v1";
const SESSION_KEY = "wellness.exercise.session.v1";
const PENDING_KEY = "wellness.exercise.pending.v1";

interface StoredCheckin extends ExerciseCheckin {
  date: string;
  day?: number;
}

interface StoredSession {
  date: string;
  day?: number;
  fingerprint?: string;
  index: number;
  remaining: number;
  endAt: number | null;
  paused: boolean;
  running: boolean;
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* almacenamiento no disponible */
  }
}

function durationFor(exercise: PlannedExercise): number {
  if (exercise.allottedMinutes !== undefined) return exercise.allottedMinutes * 60;
  const { sets, reps, restSec, minutes } = exercise.dose;
  if (minutes) return Math.max(60, Math.round(minutes * 60));
  return Math.max(
    60,
    Math.round((sets ?? 2) * ((reps ?? 10) * 3 + (restSec ?? 45))),
  );
}


function sessionRemaining(session: StoredSession): number {
  return session.paused || session.endAt === null
    ? session.remaining
    : Math.max(0, Math.ceil((session.endAt - Date.now()) / 1000));
}

export function WellnessExercise() {
  const motor = useMotorDay();
  const vita = useVitaPanel();
  const { openVoice } = useApp();
  if (motor.kind === "legacy") return <ExerciseScreen key="legacy" />;
  const account = motorPlanUserId();
  if (motor.kind === "ready" && motor.day.status.state !== "paused" && motor.day.exercise && account &&
    !motor.day.unavailableContent?.includes("exercise-catalog")) {
    const { today, todayLocalDate, exercise, why } = motor.day;
    // No reanudar por índice si una actualización cambia la receta del día.
    const fingerprint = JSON.stringify(exercise.items.map(({ id, minutes, strength }) => [id, minutes, strength]));
    return <ExerciseScreen key={JSON.stringify([account, today, todayLocalDate, fingerprint])}
      server={{ account, day: today, date: todayLocalDate, exercise, fingerprint, why, stale: Boolean(motor.stale) }} />;
  }
  const kind: ExerciseUnavailable | "loading" =
    motor.kind === "loading" ? "loading"
      : motor.kind === "error" ? "error"
        : motor.kind === "unlinked" ? "unlinked"
          : motor.kind === "locked" ? (motor.contentReview ? "review" : "locked")
            : motor.kind !== "ready" ? "empty"
            : motor.day.unavailableContent?.includes("exercise-catalog") ? "review"
              : motor.day.status.state === "paused" ? "paused"
                : "empty";
  return (
    <Screen>
      <Scroll className="ex-screen">
        {kind === "loading" ? <ExerciseSkeleton /> : (
          <ExerciseState kind={kind} onAsk={() => { if (!vita.open()) openVoice(); }} />
        )}
      </Scroll>
      <VitaEntry module="exercise" composer={false} summary={{ sessionActive: false,
        ...(motor.kind === "ready" ? { day: motor.day.today } : {}) }} />
    </Screen>
  );
}

interface ServerExercise {
  account: string;
  day: number;
  date: string;
  exercise: MotorExerciseSession;
  fingerprint: string;
  why?: { es: string; en: string }[];
  stale: boolean;
}

function ExerciseScreen({ server }: { server?: ServerExercise }) {
  const { user, navigate } = useApp();
  const { t, lang } = useI18n();
  const today = new Date();
  const date = server?.date ?? localISODate(today);
  const checkinKey = server ? CHECKIN_KEY + "." + server.account : CHECKIN_KEY;
  const sessionKey = server ? SESSION_KEY + "." + server.account : SESSION_KEY;
  const owner = checkinOwner(user);
  const home = getWellnessHomeData(user?.nombre ?? "", today);
  const effects = useMemo(
    () => dailyEffects(date, checkinHistory(owner), home.day),
    [date, owner, home.day],
  );
  const [checkin, setCheckin] = useState<StoredCheckin>(() => {
    const stored = read<StoredCheckin | null>(checkinKey, null);
    return stored && stored.date === date && stored.day === server?.day
      ? stored
      : {
          date,
          day: server?.day,
          pain: 0,
          fatigue: false,
          dizziness: false,
        };
  });
  const plan = useMemo(
    () =>
      server ? motorExercisePlan(server.day, server.exercise, checkin) : buildExerciseDay({
        goal: home.plan.goal,
        day: home.day,
        dailyEffects: effects,
        checkin: checkin.date === date ? {
          pain: checkin.pain,
          fatigue: checkin.fatigue,
          dizziness: checkin.dizziness,
        } : undefined,
      }),
    [server, home.plan.goal, home.day, checkin, effects, date],
  );
  const [session, setSession] = useState<StoredSession | null>(() => {
    const stored = read<StoredSession | null>(sessionKey, null);
    return stored && stored.date === date && stored.day === server?.day &&
      stored.fingerprint === server?.fingerprint ? stored : null;
  });
  const [remaining, setRemaining] = useState(() =>
    session ? sessionRemaining(session) : 0,
  );
  const [finished, setFinished] = useState(false);
  const [save, setSave] = useState<SaveState>("saving");
  const [points, setPoints] = useState<number>();
  // La sesión guardada no se abre sola: el héroe ofrece retomarla.
  const [active, setActive] = useState(false);
  const rewards = useProtocolRewards();
  // Sesión terminada hoy cuyo paso no llegó al servidor: se reintenta una vez
  // al volver a la pantalla, con las recompensas ya cargadas.
  const pendingDate = read<{ date?: string } | null>(PENDING_KEY, null)?.date;
  const stepSaved = Boolean(rewards.snapshot?.today.localDate === date && "exercise" in (rewards.snapshot?.today.steps ?? {}));
  const needsRetry = Boolean(server && rewards.snapshot && pendingDate === date && !stepSaved);
  useEffect(() => {
    if (needsRetry && server) void submitProtocolStep(server.account, server.date, "exercise").catch(() => undefined);
  }, [needsRetry, server]);
  const doneToday = Boolean(server && rewards.snapshot?.today.localDate === date &&
    rewards.snapshot.today.steps && "exercise" in rewards.snapshot.today.steps) ||
    read<{ date?: string } | null>(PENDING_KEY, null)?.date === date;

  const updateCheckin = (patch: Partial<ExerciseCheckin>) => {
    setCheckin((prev) => {
      const next = { ...prev, ...patch, date, day: server?.day };
      write(checkinKey, next);
      return next;
    });
  };

  const currentExercise = session ? plan.exercises[session.index] : undefined;

  // Cronómetro basado en `endAt`: sobrevive a bloquear la pantalla y a
  // reabrir la app, porque no depende de un contador en memoria.
  useEffect(() => {
    if (!session?.running || session.paused || session.endAt === null) return;
    const initial = sessionRemaining(session);
    setRemaining(initial);
    if (initial === 0) return;

    const timer = window.setInterval(() => {
      const left = sessionRemaining(session);
      setRemaining(left);
      if (left === 0) window.clearInterval(timer);
    }, 500);
    return () => window.clearInterval(timer);
  }, [session]);

  const startSession = () => {
    if (plan.exercises.length === 0) return;
    const duration = durationFor(plan.exercises[0]);
    const initial: StoredSession = {
      date,
      day: server?.day,
      fingerprint: server?.fingerprint,
      index: 0,
      remaining: duration,
      endAt: Date.now() + duration * 1000,
      paused: false,
      running: true,
    };
    setSession(initial);
    setRemaining(initial.remaining);
    write(sessionKey, initial);
    setActive(true);
  };

  const resumeSession = () => {
    if (session) setActive(true);
    else startSession();
  };

  const togglePause = () => {
    if (!session) return;
    if (session.paused) {
      const next = {
        ...session,
        paused: false,
        endAt: Date.now() + session.remaining * 1000,
      };
      setSession(next);
      write(sessionKey, next);
    } else {
      const left = sessionRemaining(session);
      const next = { ...session, paused: true, endAt: null, remaining: left };
      setSession(next);
      setRemaining(left);
      write(sessionKey, next);
    }
  };

  const nextExercise = () => {
    if (!session) return;
    const nextIndex = session.index + 1;
    if (nextIndex >= plan.exercises.length) {
      finishSession();
      return;
    }
    const duration = durationFor(plan.exercises[nextIndex]);
    const next = {
      ...session,
      index: nextIndex,
      remaining: duration,
      endAt: Date.now() + duration * 1000,
      paused: false,
    };
    setSession(next);
    setRemaining(duration);
    write(sessionKey, next);
  };

  const submitStep = () => {
    if (!server) return;
    setSave("saving");
    void submitProtocolStep(server.account, server.date, "exercise").then(
      (result) => {
        setSave("saved");
        if (result.receipt?.created && result.receipt.step === "exercise") setPoints(result.receipt.amount);
      },
      () => setSave("failed"),
    );
  };

  const finishSession = () => {
    const result = server ? null : completeProtocolStep("exercise", parseLocalDate(date) ?? today);
    write(PENDING_KEY, {
      date,
      completedAt: new Date().toISOString(),
    });
    window.localStorage.removeItem(sessionKey);
    setSession(null);
    setActive(false);
    setFinished(true);
    haptics.success();
    if (server) submitStep();
    else setSave(result?.completed === false ? "saved" : "local");
  };

  // Al salir, la sesión queda en pausa y guardada para retomarla.
  const closeSession = () => {
    if (session) {
      const left = sessionRemaining(session);
      const next = { ...session, paused: true, endAt: null, remaining: left };
      setSession(next);
      setRemaining(left);
      write(sessionKey, next);
    }
    setActive(false);
  };

  const totalMinutes = plan.exercises.reduce((sum, item) => sum + (item.allottedMinutes ?? item.dose.minutes ?? 0), 0);
  const letter = server ? patternLetter(server.exercise.type, server.exercise.name.es) : plan.typeCode;

  if (finished) {
    return (
      <Screen>
        <Scroll className="ex-screen">
          <SessionDone
            minutes={totalMinutes || plan.minutes}
            count={plan.exercises.length}
            save={save}
            points={points}
            onRetry={submitStep}
            onProtocol={() => navigate("protocol")}
            onHome={() => navigate("home")}
          />
        </Scroll>
        <VitaEntry module="exercise" composer={false} summary={{ sessionActive: false }} />
      </Screen>
    );
  }

  if (active && session && currentExercise) {
    return (
      <Screen>
        <Scroll className="ex-screen">
          <GuidedSession
            exercises={plan.exercises}
            index={session.index}
            remaining={remaining}
            duration={durationFor(currentExercise)}
            paused={session.paused}
            fallback={sessionKind(letter)}
            onTogglePause={togglePause}
            onNext={nextExercise}
            onExit={closeSession}
          />
          <WellnessGuidance kind="exercise" className="ex-guidance" />
        </Scroll>
        <VitaEntry module="exercise" composer={false} summary={{ sessionActive: true }} />
      </Screen>
    );
  }

  const doneDates = new Set<string>(server
    ? (rewards.snapshot?.history ?? []).filter((entry) => "exercise" in entry.steps).map((entry) => entry.localDate)
    : Object.entries(loadProtocolHistory()).filter(([, steps]) => steps.includes("exercise")).map(([iso]) => iso));
  if (doneToday) doneDates.add(date);
  const week = buildExerciseWeek({
    todayIso: date,
    todayPlanDay: plan.day,
    todayLetter: letter,
    goalHint: home.plan.goal,
    doneDates,
  });
  const heroState: HeroState = plan.adaptation === "rest" ? "rest"
    : doneToday ? "done"
      : session && currentExercise ? "resume"
        : "pending";

  return (
    <Screen>
      <Scroll className="wx-scroll wx-scroll-p2 ex-screen">
        {server?.stale && <OfflineNotice />}
        <ExerciseHero
          state={heroState}
          kind={sessionKind(letter)}
          name={plan.typeName[lang]}
          minutes={totalMinutes || plan.minutes}
          count={plan.exercises.length || (server?.exercise.items.length ?? 0)}
          phase={plan.phaseName[lang]}
          week={plan.week}
          deload={plan.deload}
          resumeIndex={session?.index}
          restNote={plan.adaptationNote ? t(plan.adaptationNote) : undefined}
          onStart={resumeSession}
        />

        <ExerciseWeek days={week} />

        {plan.exercises.length > 0 && (
          <ExerciseList
            exercises={plan.exercises}
            minutes={totalMinutes || plan.minutes}
            fallback={sessionKind(letter)}
          />
        )}

        <section className="wx-card" aria-labelledby="wx-checkin">
          <h2 id="wx-checkin">{t("Antes de empezar")}</h2>
          <p className="wx-body">
            {t("Ajustamos la sesión según cómo te sientes hoy.")}
          </p>
          <IonRange
            labelPlacement="stacked"
            min={0}
            max={10}
            step={1}
            value={checkin.pain}
            onIonChange={(event) => {
              const value = event.detail.value;
              updateCheckin({
                pain: typeof value === "number" ? value : value.lower,
              });
            }}
          >
            <span slot="label" className="wx-range-label">
              {t("Dolor de 0 a 10")}: <strong aria-hidden="true">{checkin.pain}</strong>
            </span>
          </IonRange>
          <div className="wx-toggles">
            <IonToggle
              checked={checkin.fatigue}
              onIonChange={(event) =>
                updateCheckin({ fatigue: event.detail.checked })
              }
            >
              {t("Fatiga")}
            </IonToggle>
            <IonToggle
              checked={checkin.dizziness}
              onIonChange={(event) =>
                updateCheckin({ dizziness: event.detail.checked })
              }
            >
              {t("Mareo")}
            </IonToggle>
          </div>
        </section>

        {!server && effects.messages.filter((message) => EXERCISE_MESSAGES.has(message)).map((message) => (
          <p className="wx-note" key={message}>{t(message)}</p>
        ))}
        {plan.adaptationNote && plan.adaptation !== "rest" && (
          <p
            className="wx-note"
            role="status"
          >
            <IonIcon icon={informationCircleOutline} aria-hidden="true" />
            {t(plan.adaptationNote)}
          </p>
        )}

        {plan.nextUnlocks.length > 0 && (
          <section className="wx-card" aria-labelledby="wx-unlocks">
            <h2 id="wx-unlocks">{t("Próximos desbloqueos")}</h2>
            <ul className="wx-unlocks">
              {plan.nextUnlocks.map((unlock) => (
                <li key={unlock.id}>
                  <span>{unlock.name[lang]}</span>
                  <span>
                    {t("Semana {week}", { week: String(unlock.week) })}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <WellnessGuidance kind="exercise" className="wx-guidance" />
        <p className="wx-legal">
          {t("Contenido orientativo de bienestar. Complementa las indicaciones de tu profesional de la salud.")}
        </p>
      </Scroll>
      <VitaEntry
        module="exercise"
        composer={false}
        summary={{
          day: plan.day,
          ...(!server ? { goal: home.plan.goal } : {}),
          exercisesTotal: plan.exercises.length,
          sessionActive: Boolean(session),
        }}
      />
    </Screen>
  );
}
