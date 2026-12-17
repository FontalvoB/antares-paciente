import { useSessionActivity } from "../../live-activity/useSessionActivity";
import { currentVitaWorkout, setVitaWorkout, subscribeVitaWorkout, workoutFingerprint } from "../../../services/chat/vita-workout";
import { WellnessGuidance } from "../WellnessGuidance";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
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
import { ExerciseCheck } from "./ExerciseCheck";
import { ExerciseRoadmap } from "./ExerciseRoadmap";
import { ExerciseHint } from "./ExerciseHint";
import { exerciseCheckinKey, hasExerciseConcern } from "./exercise-checkin";
import { GuidedSession, SessionDone, type SaveState } from "./GuidedSession";
import { haptics } from "../../../services/haptics";
import { submitProtocolStep } from "../protocol/protocol-rewards-api";
import { motorExercisePlan } from "./motor-exercise-plan";
import "../wellness.css";
import "./exercise-screen.css";
import { VitaEntry } from "../vita";
import { checkinHistory, checkinOwner } from "../checkin/checkin-store";
import { dailyEffects, EFFECT_COPY } from "../checkin/close-day";

const EXERCISE_MESSAGES = new Set<string>([
  EFFECT_COPY.gentleSleep, EFFECT_COPY.gentleFatigue, EFFECT_COPY.lowImpact,
  EFFECT_COPY.pausePain, EFFECT_COPY.continuingPause, EFFECT_COPY.dizziness,
  EFFECT_COPY.progressOne, EFFECT_COPY.progressTwo, EFFECT_COPY.brokenStreak,
]);

const SESSION_KEY = "wellness.exercise.session.v1";
// Las marcas v1 no tienen dueño y no son evidencia para ninguna cuenta.
const PENDING_KEY = "wellness.exercise.pending.v2";

interface StoredCheckin extends ExerciseCheckin {
  date: string;
  day?: number;
}

interface StoredSession {
  date: string;
  day?: number;
  fingerprint?: string;
  startIndex?: number;
  completed?: boolean[];
  activeSeconds?: number;
  duration?: number;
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

function remove(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* El almacenamiento puede no estar disponible. */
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
  const { navigate } = useApp();
  if (motor.kind === "legacy") return <ExerciseScreen key="legacy" />;
  const account = motorPlanUserId();
  if (motor.kind === "ready" && motor.day.status.state !== "paused" && motor.day.exercise && account &&
    !motor.day.unavailableContent?.includes("exercise-catalog")) {
    const { today, todayLocalDate, exercise, why } = motor.day;
    // No reanudar por índice si una actualización cambia la receta del día.
    const fingerprint = workoutFingerprint(exercise);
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
          <ExerciseState kind={kind} onHome={() => navigate("home")} />
        )}
      </Scroll>
      {kind !== "loading" && kind !== "error" && <ExerciseHint state="unavailable" />}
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
  const { user, navigate, showToast } = useApp();
  const { t, lang } = useI18n();
  const today = new Date();
  const date = server?.date ?? localISODate(today);
  const checkinKey = exerciseCheckinKey(server?.account);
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
  const [finished, setFinished] = useState<{ count: number; seconds: number }>();
  const [save, setSave] = useState<SaveState>("saving");
  const [points, setPoints] = useState<number>();
  // La sesión guardada no se abre sola: el héroe ofrece retomarla.
  const [active, setActive] = useState(false);
  const sessionScroll = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (sessionScroll.current) sessionScroll.current.scrollTop = 0;
  }, [active, session?.index]);
  const rewards = useProtocolRewards();
  // Sesión terminada hoy cuyo paso no llegó al servidor: se reintenta una vez
  // al volver a la pantalla, con las recompensas ya cargadas.
  const account = server?.account;
  const pendingKey = account ? `${PENDING_KEY}.${account}.${date}` : undefined;
  const pending = pendingKey && read<boolean>(pendingKey, false) === true;
  const retryStarted = useRef(false);
  const todayRewards = rewards.snapshot?.today;
  const sameDay = todayRewards?.localDate === date;
  const stepSaved = Boolean(sameDay && todayRewards?.steps && "exercise" in todayRewards.steps);
  useEffect(() => {
    if (!account || !pendingKey || !pending || !sameDay || finished) return;
    if (stepSaved) {
      remove(pendingKey);
      return;
    }
    if (retryStarted.current || motorPlanUserId() !== account) return;
    retryStarted.current = true;
    void submitProtocolStep(account, date, "exercise").then(
      () => remove(pendingKey),
      () => undefined,
    );
  }, [account, date, finished, pending, pendingKey, sameDay, stepSaved]);

  const updateCheckin = (patch: Partial<ExerciseCheckin>) => {
    setCheckin((prev) => {
      const next = { ...prev, ...patch, date, day: server?.day };
      write(checkinKey, next);
      return next;
    });
  };

  // El índice de progreso siempre cuenta desde cero, incluso al empezar
  // desde la última tarjeta. Retomar conserva la vuelta completa al plan.
  const startIndex = session?.startIndex ?? 0;
  const sequence = startIndex
    ? [...plan.exercises.slice(startIndex), ...plan.exercises.slice(0, startIndex)]
    : plan.exercises;
  const currentExercise = session ? sequence[session.index] : undefined;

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
      if (left === 0) {
        window.clearInterval(timer);
        if (document.visibilityState === "visible") haptics.light();
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [session]);

  const startSession = useCallback((first = 0, paused = false) => {
    if (!plan.exercises[first]) return;
    const duration = durationFor(plan.exercises[first]);
    const initial: StoredSession = {
      date,
      day: server?.day,
      fingerprint: server?.fingerprint,
      startIndex: first,
      index: 0,
      duration,
      remaining: duration,
      endAt: paused ? null : Date.now() + duration * 1000,
      paused,
      running: true,
    };
    setSession(initial);
    setRemaining(initial.remaining);
    write(sessionKey, initial);
    setActive(true);
  }, [date, plan.exercises, server?.day, server?.fingerprint, sessionKey]);

  const resumeSession = () => {
    if (session && currentExercise) setActive(true);
    else startSession();
  };

  const requested = useSyncExternalStore(subscribeVitaWorkout, currentVitaWorkout);
  useEffect(() => {
    if (!requested || requested !== currentVitaWorkout()) return;
    if (!server || server.account !== requested.owner || server.date !== requested.date ||
        server.day !== requested.day || server.fingerprint !== requested.fingerprint || server.stale) {
      setVitaWorkout(null);
      showToast(t("La sesión cambió. Revisa el plan de hoy antes de empezar."), "warn");
      return;
    }
    if (!sameDay && !rewards.unavailable) return;
    setVitaWorkout(null);
    if (active || finished || stepSaved || pending || plan.adaptation === "rest") return;
    if (!sameDay || !plan.exercises.length) {
      showToast(t("No pude verificar esta sesión. Vuelve a intentarlo o pide la rutina de hoy a Vita."), "warn");
      return;
    }
    if (session && currentExercise) setActive(true);
    else startSession(0, true);
  }, [requested, server, showToast, t, sameDay, rewards.unavailable, active, finished, stepSaved, pending, plan, session, currentExercise, startSession]);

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
    if (!session || !currentExercise) return;
    // El tiempo activo excluye las pausas y la espera con el reloj en cero.
    // Solo confirmar después de llegar a cero acredita el movimiento.
    const left = sessionRemaining(session);
    const elapsed = Math.max(0, (session.duration ?? durationFor(currentExercise)) - left);
    const activeSeconds = (session.activeSeconds ?? 0) + elapsed;
    const completed = [...(session.completed ?? [])];
    completed[session.index] = left === 0;
    const nextIndex = session.index + 1;
    if (nextIndex >= plan.exercises.length) {
      finishSession(completed.filter(Boolean).length, activeSeconds);
      return;
    }
    const duration = durationFor(sequence[nextIndex]);
    const next = {
      ...session,
      index: nextIndex,
      duration,
      completed,
      activeSeconds,
      remaining: duration,
      endAt: Date.now() + duration * 1000,
      paused: false,
    };
    setSession(next);
    setRemaining(duration);
    write(sessionKey, next);
  };

  const submitStep = () => {
    if (!server || !pendingKey || motorPlanUserId() !== server.account) return;
    setSave("saving");
    void submitProtocolStep(server.account, server.date, "exercise").then(
      (result) => {
        remove(pendingKey);
        setSave("saved");
        if (result.receipt?.created && result.receipt.step === "exercise") setPoints(result.receipt.amount);
      },
      () => setSave("failed"),
    );
  };

  const finishSession = (count: number, seconds: number) => {
    remove(sessionKey);
    setSession(null);
    setActive(false);
    setFinished({ count, seconds });
    if (count === 0) return;
    const result = server ? null : completeProtocolStep("exercise", parseLocalDate(date) ?? today);
    if (pendingKey) write(pendingKey, true);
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

  const following = session && sequence[session.index + 1];
  useSessionActivity(active && session && currentExercise && !finished ? {
    language: lang,
    dose: false,
    title: currentExercise.name[lang],
    next: following ? t("Siguiente") + " · " + following.name[lang] : t("Último ejercicio de hoy"),
    deadline: session.endAt ?? undefined,
    pausedSeconds: session.paused ? session.remaining : undefined,
  } : undefined, event => {
    if (!session || !active) return;
    if (event.finish) return closeSession();
    const next = { ...session, paused: event.paused, endAt: event.paused ? null : event.deadline,
      remaining: event.paused ? event.remaining : Math.max(0, Math.ceil((event.deadline - Date.now()) / 1000)) };
    setSession(next);
    setRemaining(next.remaining);
    write(sessionKey, next);
  });

  if (finished) {
    return (
      <Screen>
        <Scroll className="ex-screen">
          <SessionDone
            kind={sessionKind(letter)}
            seconds={finished.seconds}
            count={finished.count}
            total={plan.exercises.length}
            onRestart={() => setFinished(undefined)}
            save={save}
            points={points}
            onRetry={submitStep}
            onProtocol={() => navigate("protocol")}
            onHome={() => navigate("home")}
          />
        </Scroll>
        <VitaEntry module="exercise" companion={{ completed: finished.count > 0 }} composer={false} summary={{ sessionActive: false }} />
      </Screen>
    );
  }

  if (active && session && currentExercise) {
    return (
      <Screen>
        <Scroll ref={sessionScroll} className="ex-screen">
          <GuidedSession
            key={session.index}
            exercises={sequence}
            index={session.index}
            remaining={remaining}
            duration={session.duration ?? durationFor(currentExercise)}
            completed={session.completed}
            weights={sequence.map(durationFor)}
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
  const doneToday = server ? Boolean(stepSaved || pending) : doneDates.has(date);
  if (doneToday) doneDates.add(date);
  const week = buildExerciseWeek({
    todayIso: date,
    todayPlanDay: plan.day,
    todayLetter: letter,
    goalHint: home.plan.goal,
    doneDates,
  });
  const lowImpactNote = "Hoy solo movimientos de bajo impacto. Si el dolor aumenta, detente.";
  // Con dolor 4–6 y algún ejercicio de impacto en la receta del servidor no
  // se inicia un subconjunto: se explica por qué hoy toca descansar.
  const restNote = plan.adaptation !== "rest" ? undefined
    : plan.adaptationNote === lowImpactNote
      ? t("Tu sesión de hoy tiene ejercicios de impacto. Con esta molestia, mejor descansa o camina suave, y detente si el dolor aumenta.")
      : plan.adaptationNote ? t(plan.adaptationNote) : undefined;
  const legacyNote = !server ? effects.messages.find((message) => EXERCISE_MESSAGES.has(message)) : undefined;
  const adjustNote = plan.adaptation === "gentle" || plan.adaptation === "low-impact"
    ? t(plan.adaptationNote || lowImpactNote)
    : legacyNote ? t(legacyNote) : undefined;
  const checkEffect = restNote ?? (plan.adaptation === "gentle" ? t(plan.adaptationNote)
    : plan.adaptation === "low-impact" ? t("Tu sesión ya es de bajo impacto. Si la molestia aumenta, detente.")
      : hasExerciseConcern(checkin) ? t("Tu sesión de hoy sigue igual.")
        : t("Si nada te molesta, tu sesión sigue igual."));
  const heroState: HeroState = plan.adaptation === "rest" ? "rest"
    : doneToday ? "done"
      : session && currentExercise ? "resume"
        : "pending";

  return (
    <Screen>
      <Scroll className="ex-screen ex-day">
        {server?.stale && <OfflineNotice />}
        <ExerciseHero
          state={heroState}
          kind={sessionKind(letter)}
          name={plan.typeName[lang]}
          minutes={totalMinutes || plan.minutes}
          count={plan.exercises.length || (server?.exercise.items.length ?? 0)}
          weights={sequence.map(durationFor)}
          completed={session?.completed}
          progress={session && currentExercise
            ? 1 - remaining / Math.max(1, session.duration ?? durationFor(currentExercise)) : undefined}
          deload={plan.deload}
          resumeIndex={session?.index}
          restNote={restNote}
          adjustNote={adjustNote}
          onStart={resumeSession}
        >
          {heroState !== "done" && (
            <ExerciseCheck
              check={checkin}
              effect={checkEffect}
              resting={heroState === "rest"}
              onChange={updateCheckin}
            />
          )}
        </ExerciseHero>

        <div className="ex-sheet">
          <ExerciseWeek days={week} resting={heroState === "rest"} />

          {plan.exercises.length > 0 && (
            <ExerciseList
              onStart={heroState === "pending" ? startSession : heroState === "resume" ? resumeSession : undefined}
              resumeIndex={heroState === "resume" ? session?.index : undefined}
              exercises={plan.exercises}
              fallback={sessionKind(letter)}
            />
          )}

          <ExerciseRoadmap week={plan.week} phaseLevel={plan.phaseIndex} unlocks={plan.nextUnlocks} />

          <WellnessGuidance kind="exercise" className="ex-guidance" />
        </div>
      </Scroll>
      {!server?.stale && (
        <ExerciseHint
          state={heroState}
          gentle={Boolean(adjustNote || letter === "R")}
          reason={server?.why?.[0]?.[lang]?.trim() || adjustNote ||
            (plan.deload ? t("Semana de descarga. Hoy toca bajar el ritmo.")
              : letter === "M" ? t("Hoy toca un día suave de movilidad: también suma a tu progreso.")
                : server && letter !== "R" ? t("Fase del plan: {phase}", { phase: plan.phaseName[lang] }) : undefined)}
        />
      )}
      <VitaEntry
        module="exercise"
        companion={{
          minutes: heroState === "pending" ? totalMinutes || plan.minutes : undefined,
          reason: heroState === "rest" ? restNote : server?.why?.[0]?.[lang],
          completed: heroState === "done",
          unavailable: server?.stale,
        }}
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
