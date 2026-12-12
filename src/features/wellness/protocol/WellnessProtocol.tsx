import { CompletionCheck } from "../components/CompletionCheck";
import { useMemo, useState } from "react";
import { IonAlert, IonButton, IonIcon } from "@ionic/react";
import {
  barbellOutline,
  bulbOutline,
  checkmarkCircle,
  chevronForward,
  flameOutline,
  giftOutline,
  happyOutline,
  lockClosedOutline,
  nutritionOutline,
  pulseOutline,
  starOutline,
} from "ionicons/icons";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import { Screen, Scroll } from "../../../components/Screen";
import { useMotorDay } from "../calendar/useMotorDay";
import { useWellnessOverview } from "../home/useWellnessOverview";
import { closeProtocolDay, submitProtocolStep } from "./protocol-rewards-api";
import { PROTOCOL_STEP_CONTENT } from "./protocol-content";
import {
  checkinKey,
  checkinOwner,
  loadCheckins,
} from "../checkin/checkin-store";
import {
  completeProtocolStep,
  localISODate,
  type ProtocolStepId,
} from "../state/wellness-home-store";
import "../wellness.css";
import "./wellness-protocol.css";
import "../wellness-plan-surface.css";
import { VitaEntry } from "../vita";
import { ProgressRing } from "../../../components/ia/ProgressRing";

const STEP_META: Record<
  ProtocolStepId,
  {
    icon: string;
    description: string;
    module?: "wellness-diet" | "wellness-exercise" | "wellness-vitals";
  }
> = {
  exercise: {
    icon: barbellOutline,
    description:
      "Muévete con la sesión de hoy. Si hoy toca una versión suave, también cuenta.",
    module: "wellness-exercise",
  },
  diet: {
    icon: nutritionOutline,
    description: "Sigue tu plan de comidas y registra el agua del día.",
    module: "wellness-diet",
  },
  vitals: {
    icon: pulseOutline,
    description: "Registra tus signos vitales de hoy, si te los tomaste.",
    module: "wellness-vitals",
  },
  emotional: {
    icon: happyOutline,
    description: "Un chequeo corto de cómo te sientes. Sin juicios.",
  },
  chest: {
    icon: giftOutline,
    description: "Se abre cuando completas los otros cuatro pasos del día.",
  },
};

const MOODS = [
  { id: "good", label: "Bien" },
  { id: "ok", label: "Normal" },
  { id: "low", label: "Bajo" },
] as const;

export function WellnessProtocol() {
  const { user, navigate, showToast } = useApp();
  const { t, lang } = useI18n();
  // Fila compacta desplegada (P2 · 08): el detalle de cada paso vive en la fila.
  const [openRow, setOpenRow] = useState<ProtocolStepId | null>(null);
  const [justCompleted, setJustCompleted] = useState<ProtocolStepId>();
  const [chestOpen, setChestOpen] = useState(false);
  const [chestXp, setChestXp] = useState(0);
  const [busy, setBusy] = useState(false);
  const [mood, setMood] = useState<string | null>(null);
  const data = useWellnessOverview(user?.nombre ?? "");
  const { account, snapshot, unavailable, refresh } = data.rewards;
  const ready = !account || Boolean(snapshot);
  const chestUnlocked = data.protocolDone >= 4;
  const motor = useMotorDay();
  const remote = motor.kind === "ready" ? motor.day : undefined;
  const day = remote?.today ?? (motor.kind === "legacy" ? data.day : null);
  const closed = account
    ? snapshot?.today.closed || remote?.logStatus === "recorded"
    : Boolean(
        loadCheckins(checkinOwner(user))[checkinKey(localISODate(new Date()))],
      );
  const chestDone =
    data.protocol.find((step) => step.id === "chest")?.done ?? false;
  const missing = useMemo(
    () =>
      data.protocol
        .filter((step) => step.id !== "chest" && !step.done)
        .map((step) => step.id),
    [data],
  );
  // Jerarquía: solo el siguiente paso pendiente lleva la acción principal
  // (CTA sólido); el resto queda en variante outline para no competir.
  const nextStepId =
    data.protocol.find((step) => step.id !== "chest" && !step.done)?.id ??
    (chestUnlocked && !chestDone ? "chest" : null);

  const complete = async (id: ProtocolStepId) => {
    if (account) {
      if (busy || closed || !snapshot || snapshot.today.steps[id] !== undefined)
        return;
      setBusy(true);
      try {
        const updated = await submitProtocolStep(
          account,
          snapshot.today.localDate,
          id,
        );
        if (!updated.receipt?.created) return;
        setJustCompleted(id);
        const points = updated.receipt.amount;
        if (id === "chest") {
          setChestXp(points);
          setChestOpen(true);
        } else if (points > 0) {
          showToast(t("+{points} puntos", { points: String(points) }), "ok");
        }
      } catch {
        refresh();
        showToast(t("No pudimos guardar el paso. Inténtalo de nuevo."), "warn");
      } finally {
        setBusy(false);
      }
      return;
    }
    const result = completeProtocolStep(id);
    if (!result.completed) {
      if (id === "chest" && !result.chestUnlocked) {
        showToast(t("Completa los otros pasos para abrir el cofre."), "warn");
      } else {
        showToast(t("Ese paso ya está completo hoy."), "info");
      }
      return;
    }
    setJustCompleted(id);
    if (id === "chest") {
      setChestXp(result.pointsEarned);
      setChestOpen(true);
    } else if (result.dayComplete) {
      showToast(t("Día completo. Ganaste el bonus de secuencia."), "ok");
    } else {
      showToast(t("+{points} puntos", { points: "10" }), "ok");
    }
  };

  const close = async () => {
    if (!account || motor.kind !== "unlinked") {
      navigate("wellness-checkin");
      return;
    }
    if (busy || closed || !snapshot) return;
    setBusy(true);
    try {
      await closeProtocolDay(account, snapshot.today.localDate);
    } catch {
      refresh();
      showToast(t("No se pudo guardar el cierre. Inténtalo de nuevo."), "warn");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Scroll className="wp-scroll wp-protocol-scroll">
        <header className="wp-hero wp-hero-p2">
          {/* Volver: lo pinta la barra común con el historial (aw-ux-base). */}
          <h1 className="wp-p2-title">{t("Protocolo diario")}</h1>
          <p className="wp-p2-date">{todayLabel(lang)}</p>
        </header>

        <section className="wp-summary" aria-labelledby="wp-summary-title">
          <ProgressRing
            value={data.protocolDone / data.protocol.length}
            size={92}
            stroke={10}
            label={t("Progreso del protocolo")}
            valueText={t("{done} de {total} pasos", {
              done: String(data.protocolDone),
              total: String(data.protocol.length),
            })}
            className="wp-summary-ring"
          >
            <strong>
              {data.protocolDone}/{data.protocol.length}
            </strong>
            <span>{t("pasos")}</span>
          </ProgressRing>
          <div className="wp-summary-body">
            <span className="wp-day-pill">
              {day === null
                ? t("Día del plan no disponible")
                : t("Día {day}", { day: String(day) })}
            </span>
            <h2 id="wp-summary-title" className="wp-title">
              {t("Tu día de bienestar")}
            </h2>
            <span className="wl-sr-only">
              {t("{done} de {total} pasos", {
                done: String(data.protocolDone),
                total: String(data.protocol.length),
              })}
            </span>
            <p className="wp-points">
              <IonIcon icon={starOutline} aria-hidden="true" />
              {ready
                ? t("{points} puntos", { points: String(data.points) })
                : "—"}
            </p>
            {data.streakDays > 0 && (
              <p className="wp-streak">
                <IonIcon icon={flameOutline} aria-hidden="true" />
                {t("Racha de {days} días", { days: String(data.streakDays) })}
              </p>
            )}
          </div>
        </section>

        {unavailable && (
          <section className="wp-card wp-status">
            <p role="status">
              {t("No pudimos cargar el protocolo. Inténtalo de nuevo.")}
            </p>
            <IonButton fill="clear" onClick={refresh}>
              {t("Actualizar")}
            </IonButton>
          </section>
        )}

        <ol className="wp-steps wp-steps-p2">
          {[...data.protocol]
            .sort(
              (a, b) =>
                Number(b.id === nextStepId) - Number(a.id === nextStepId),
            )
            .map((step) => {
              const meta = STEP_META[step.id];
              const isChest = step.id === "chest";
              const locked = isChest && !chestUnlocked && !step.done;
              const isNext = step.id === nextStepId;
              // El cofre es la meta del protocolo: su estado y su acción siempre
              // visibles, nunca plegados detrás de una fila.
              const expanded = isNext || isChest || openRow === step.id;
              const detailsId = `wp-step-${step.id}`;
              const status = step.done
                ? t("Hecho")
                : locked
                  ? t("Se abre con los 4 pasos")
                  : t(meta.description);
              const icon = (
                <span className="wp-step-ico" aria-hidden="true">
                  {step.done ? (
                    <CompletionCheck animate={justCompleted === step.id} />
                  ) : (
                    <IonIcon icon={meta.icon} />
                  )}
                </span>
              );
              return (
                <li
                  className={`wp-card${step.done ? " is-done" : ""}${isNext ? " is-next" : " is-row"}${locked ? " is-locked" : ""}`}
                  key={step.id}
                  aria-current={isNext ? "step" : undefined}
                >
                  {isNext ? (
                    <div className="wp-step-head">
                      {icon}
                      <div className="wp-step-body">
                        <p className="wp-next-eyebrow">{t("Siguiente paso")}</p>
                        <h2>{t(step.label)}</h2>
                        <p>{t(meta.description)}</p>
                      </div>
                    </div>
                  ) : isChest ? (
                    <div className="wp-row-toggle is-static">
                      {icon}
                      <span className="wp-step-body">
                        <span className="wp-row-title">{t(step.label)}</span>
                        <span className="wp-row-status">{status}</span>
                      </span>
                      <span className="wp-row-end" aria-hidden="true">
                        <IonIcon
                          icon={
                            step.done
                              ? checkmarkCircle
                              : locked
                                ? lockClosedOutline
                                : giftOutline
                          }
                        />
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="wp-row-toggle"
                      aria-expanded={expanded}
                      aria-controls={detailsId}
                      onClick={() => setOpenRow(expanded ? null : step.id)}
                    >
                      {icon}
                      <span className="wp-step-body">
                        {/* Sin <h2>: un encabezado no puede ir dentro de <button>. */}
                        <span className="wp-row-title">{t(step.label)}</span>
                        <span className="wp-row-status">{status}</span>
                      </span>
                      <span className="wp-row-end" aria-hidden="true">
                        <IonIcon
                          icon={
                            step.done
                              ? checkmarkCircle
                              : locked
                                ? lockClosedOutline
                                : chevronForward
                          }
                        />
                      </span>
                    </button>
                  )}

                  <div
                    className="wp-step-details"
                    id={detailsId}
                    hidden={!expanded}
                  >
                    {!isNext && !step.done && !locked && (
                      <p className="wp-row-desc">{t(meta.description)}</p>
                    )}
                    {!isNext && !step.done && <StepWhy id={step.id} />}

                    {isChest && locked && (
                      <p className="wp-note wp-note-warn" role="status">
                        <IonIcon icon={lockClosedOutline} aria-hidden="true" />
                        {t("Falta completar: {steps}", {
                          steps: missing
                            .map((id) => t(labelsFor(id)))
                            .join(", "),
                        })}
                      </p>
                    )}
                    {step.id === "emotional" && !step.done && (
                      <div
                        className="wp-moods"
                        role="group"
                        aria-labelledby="wp-moods-label"
                      >
                        <span className="wp-moods-label" id="wp-moods-label">
                          {t("¿Cómo te sientes hoy?")}
                        </span>
                        <div className="wp-mood-row">
                          {MOODS.map((option) => (
                            <button
                              key={option.id}
                              type="button"
                              className={`wp-mood${mood === option.id ? " is-selected" : ""}`}
                              aria-pressed={mood === option.id}
                              disabled={!ready || busy || closed}
                              onClick={() => {
                                setMood(option.id);
                                complete("emotional");
                              }}
                            >
                              {t(option.label)}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="wp-actions">
                      {!step.done && (
                        <IonButton
                          expand="block"
                          className="wp-primary"
                          fill={isNext ? undefined : "outline"}
                          disabled={locked || !ready || busy || closed}
                          aria-label={
                            isChest
                              ? undefined
                              : t("Marcar como hecho: {step}", {
                                  step: t(step.label),
                                })
                          }
                          onClick={() => complete(step.id)}
                        >
                          {isChest
                            ? locked
                              ? t("Cofre bloqueado")
                              : t("Abrir mi cofre")
                            : t("Marcar como hecho")}
                        </IonButton>
                      )}
                      {step.id === "exercise" && !step.done && (
                        <IonButton
                          fill="clear"
                          color="primary"
                          expand="block"
                          className="wp-secondary"
                          disabled={!ready || busy || closed}
                          onClick={() => void complete("exercise")}
                        >
                          {t("Hice la versión reducida")}
                        </IonButton>
                      )}
                      {meta.module &&
                        (!step.done ||
                          step.id === "diet" ||
                          step.id === "vitals") && (
                          <IonButton
                            fill="clear"
                            color="primary"
                            expand="block"
                            className="wp-secondary"
                            style={
                              step.id === "vitals"
                                ? { minHeight: 44 }
                                : undefined
                            }
                            onClick={() => navigate(meta.module!)}
                          >
                            {t(
                              step.id === "vitals"
                                ? "Abrir signos vitales"
                                : "Abrir módulo",
                            )}
                          </IonButton>
                        )}
                      {isChest && chestDone && (
                        <p className="wp-chest-done">
                          <IonIcon icon={giftOutline} aria-hidden="true" />
                          {t("Cofre abierto hoy. Vuelve mañana.")}
                        </p>
                      )}
                    </div>
                    {/* El CTA va primero; el porqué acompaña debajo sin empujarlo. */}
                    {isNext && <StepWhy id={step.id} />}
                  </div>
                </li>
              );
            })}
        </ol>

        {data.protocolDone >= data.protocol.length && (
          <section className="wp-day-complete" role="status">
            <IonIcon icon={checkmarkCircle} aria-hidden="true" />
            <div>
              <strong>{t("Día completo")}</strong>
              <p>
                {account && !closed
                  ? t("El bonus de secuencia se suma al cerrar el día.")
                  : t(
                      "Tu secuencia sigue viva. El bonus de cierre ya está sumado.",
                    )}
              </p>
            </div>
          </section>
        )}

        {(chestDone || closed) && (!account || remote || !closed) && (
          <IonButton
            expand="block"
            className="wp-primary"
            disabled={busy}
            onClick={() => void close()}
          >
            {closed ? t("Ver cierre del día") : t("Cerrar el día")}
          </IonButton>
        )}

        <p className="wp-legal">
          {t(
            "Información general de bienestar. Consulta a un profesional de la salud para recibir orientación personal.",
          )}
        </p>
      </Scroll>

      <IonAlert
        isOpen={chestOpen}
        onDidDismiss={() => setChestOpen(false)}
        header={t("¡Cofre abierto!")}
        message={t("+{points} puntos", { points: String(chestXp) })}
        buttons={[
          {
            text: t("Seguir"),
            handler: () => setChestOpen(false),
          },
        ]}
      />
      {/* Pantalla hija: sin dock de pestañas; Vita vuelve al compositor del pie. */}
      <VitaEntry
        module="protocol"
        summary={{
          day: data.day,
          protocolDone: data.protocolDone,
          protocolTotal: data.protocol.length,
          pendingSteps: missing.join(","),
          chestUnlocked,
          closedToday: Boolean(closed),
        }}
      />
    </Screen>
  );
}

/**
 * Por qué importa el paso y un consejo práctico (contenido estático local).
 * Un bloque sobrio bajo la descripción: el detalle explica, no decora.
 */
function StepWhy({ id }: { id: ProtocolStepId }) {
  const { t } = useI18n();
  const content = PROTOCOL_STEP_CONTENT[id];
  return (
    <div className="wp-why">
      <p className="wp-why-title">{t("Por qué importa")}</p>
      <p className="wp-why-text">{t(content.why)}</p>
      <p className="wp-why-tip">
        <IonIcon icon={bulbOutline} aria-hidden="true" />
        <span>{t(content.tip)}</span>
      </p>
    </div>
  );
}

/** Fecha de hoy como en P2 · 08: «Lunes 7 de diciembre». */
function todayLabel(lang: string): string {
  const text = new Intl.DateTimeFormat(lang, {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
  const clean = lang.startsWith("es") ? text.replace(",", "") : text;
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

/** Etiqueta del paso a partir de su id (para el aviso de cofre bloqueado). */
function labelsFor(id: ProtocolStepId): string {
  switch (id) {
    case "exercise":
      return "Ejercicio";
    case "diet":
      return "Dieta";
    case "vitals":
      return "Vitales";
    case "emotional":
      return "Emocional";
    default:
      return "Cofre";
  }
}
