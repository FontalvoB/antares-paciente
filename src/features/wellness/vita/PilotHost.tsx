import { IonButton, IonIcon, IonInput } from "@ionic/react";
import { closeOutline } from "ionicons/icons";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PerlaOrb } from "../../../components/brand/PerlaOrb";
import { VitaCapture } from "../../../components/chat/VitaCapture";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import type { CaptureAction } from "../../../services/chat/vita-capture";
import type { Screen } from "../../../types";
import { ApiError, apiPost } from "../../../utils/apiClient";
import { getAccessToken } from "../../../utils/authApi";
import { sessionUserId } from "../../../utils/sessionIdentity";
import { mounted, parseFrame, safeToMove, visit } from "./pilot";
import "./pilot-host.css";

export interface PilotSession {
  id: string;
  owner: string;
  signal: AbortSignal;
  stop: () => void;
  checkReceipt: () => void;
}

const destinations: Record<CaptureAction["kind"], Screen> = {
  record_meal: "wellness-diet", record_water: "wellness-diet", record_checkin: "wellness-checkin",
  close_day: "wellness-checkin", complete_exercise: "wellness-exercise",
  complete_protocol_step: "protocol", record_measurement: "wellness-vitals",
  record_medication_dose: "medications", record_prn_dose: "medications",
  snooze_dose: "medications", record_symptom: "wellness-symptoms",
};

function eventFrame(body: unknown): unknown {
  if (typeof body !== "string") throw Error("PILOT_TRANSPORT");
  if (body.trim() === ": keepalive") return undefined;
  if (!body.startsWith("data: ")) throw Error("PILOT_EVENT");
  return JSON.parse(body.slice(6));
}

/** El piloto solo escucha la sesión autenticada actual. La tarjeta conserva la escritura. */
export function PilotHost({ session }: { session: PilotSession }) {
  const app = useApp();
  const { t } = useI18n();
  const latest = useRef(app);
  latest.current = app;
  const orb = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const [draft, setDraft] = useState<CaptureAction>();
  const [filled, setFilled] = useState(false);
  const [ready, setReady] = useState(false);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState("");
  const saved = useRef<() => void>(() => {});
  const correct = useRef<() => void>(() => {});
  const [editing, setEditing] = useState(false);
  const move = useRef<() => void>(() => {});
  useEffect(() => { move.current(); }, [app.screen]);
  useEffect(() => {
    if (!draft || !sheet.current) return;
    const root = document.getElementById("root");
    const previous = document.activeElement;
    const inert = root?.inert;
    sheet.current.focus({ preventScroll: true });
    if (root) root.inert = true;
    return () => {
      if (root) root.inert = inert ?? false;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [draft]);

  useEffect(() => {
    const lifetime = new AbortController();
    const signal = lifetime.signal;
    const path = "/api/v1/vita/me/pilot";
    const opts = { expectedUserId: session.owner, signal };
    let revision = 0;
    let active = false;
    let planned: Screen | undefined;
    let reading: AbortController | undefined;
    let pending: CaptureAction | undefined;
    let decision: (() => void) | undefined;
    const owner = () => sessionUserId(getAccessToken()) === session.owner;
    function guard() {
      signal.throwIfAborted();
      if (!owner() || document.hidden) throw Error("PILOT_STALE");
    }
    const body = (operation: string) => ({
      operation, sessionId: session.id, screen: latest.current.screen, revision,
    });
    const send = async (operation: string) => {
      guard();
      const raw = await apiPost<unknown>(path, body(operation), opts);
      guard();
      const frame = parseFrame(raw);
      if (frame.revision <= revision) throw Error("PILOT_STALE");
      revision = frame.revision;
      return frame;
    };
    const stop = () => {
      if (signal.aborted) return;
      lifetime.abort();
      reading?.abort();
      if (orb.current) orb.current.hidden = true;
      setDraft(undefined);
      setRunning(false);
      if (owner() && revision) {
        void apiPost(path, body("cancel"), { expectedUserId: session.owner }).catch(() =>
          setNotice("No se pudo sincronizar la pausa. El piloto se detuvo."));
      }
    };
    session.stop = stop;
    const fail = () => {
      if (signal.aborted) return;
      if (active) setNotice("Se detuvo el recorrido. Revisa el último paso antes de continuar.");
      stop();
    };
    session.signal.addEventListener("abort", stop, { once: true });
    const interrupt = (event: Event) => {
      if (active && !(event.target instanceof Element && event.target.closest(".vita-pilot-sheet"))) stop();
    };
    document.addEventListener("pointerdown", interrupt, { capture: true, signal });
    document.addEventListener("wheel", interrupt, { capture: true, signal });
    document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); }, { signal });
    window.addEventListener("keydown", event => { if (event.key === "Escape") stop(); }, { signal });
    move.current = () => {
      if (signal.aborted || !revision) return;
      if (active) {
        if (planned !== latest.current.screen) stop();
      } else {
        reading?.abort();
        void send("screen").then(listen).catch(fail);
      }
    };

    const goto = async (destination: Screen) => {
      guard();
      if (!safeToMove()) throw Error("PILOT_DIRTY");
      planned = destination;
      if (latest.current.screen !== destination) latest.current.navigate(destination);
      await mounted(() => latest.current.screen === destination ? true : undefined, signal);
      await visit("screen.heading", destination, orb.current!, signal);
      if (!safeToMove()) throw Error("PILOT_BLOCKED");
    };
    const confirm = async (action: CaptureAction) => {
      await goto(destinations[action.kind]);
      setEditing(false);
      setReady(false);
      setFilled(false);
      setDraft(action);
      await visit("draft.field", undefined, orb.current!, signal);
      // set_field solo copia la carga protegida. Ni la IA ni el DOM pueden editar el token.
      setFilled(true);
      await visit("draft.summary", undefined, orb.current!, signal);
      guard();
      await send("ready");
      pending = action;
      setReady(true);
      if (orb.current) orb.current.hidden = true;
      const accepted = await new Promise<boolean>((resolve, reject) => {
        const expiry = setTimeout(() => reject(Error("PILOT_EXPIRED")),
          Math.max(0, Date.parse(action.expiresAt) - Date.now()));
        const cancel = () => { clearTimeout(expiry); reject(Error("PILOT_STOP")); };
        signal.addEventListener("abort", cancel, { once: true });
        decision = () => {
          clearTimeout(expiry);
          signal.removeEventListener("abort", cancel);
          resolve(true);
        };
        correct.current = () => {
          clearTimeout(expiry);
          signal.removeEventListener("abort", cancel);
          resolve(false);
        };
      });
      pending = undefined;
      decision = undefined;
      guard();
      if (!accepted) {
        await send("cancel");
        setEditing(true);
        return false;
      }
      setDraft(undefined);
      return true;
    };
    saved.current = () => decision?.();
    session.checkReceipt = () => {
      const capture = pending;
      if (!capture || signal.aborted) return;
      void apiPost<{receiptId?: string} | undefined>("/api/v1/vita/me/capture/receipt",
        { proposalId: capture.proposalId }, opts).then(receipt => {
        if (capture === pending && receipt?.receiptId && owner()) decision?.();
      }).catch(fail);
    };
    async function listen() {
      while (!signal.aborted && !active) {
        guard();
        const controller = new AbortController();
        reading = controller;
        const options = { ...opts, signal: controller.signal, timeoutMs: 25000 };
        let raw: unknown;
        try {
          raw = eventFrame(await apiPost(path + "/events", body("events"), options));
        } catch (error) {
          if (controller.signal.aborted) return;
          if (error instanceof ApiError && [401, 403, 409].includes(error.status ?? 0)) throw error;
          await new Promise(resolve => setTimeout(resolve, 950));
          guard();
          if (controller.signal.aborted) return;
          raw = await apiPost(path, body("read"), options);
        }
        guard();
        if (controller.signal.aborted) return;
        if (!raw) continue;
        const frame = parseFrame(raw);
        if (frame.revision <= revision || frame.index !== 0 || frame.screen !== latest.current.screen)
          throw Error("PILOT_STALE");
        revision = frame.revision;
        if (!frame.steps.length) continue;
        setDraft(undefined);
        setEditing(false);
        active = true;
        setRunning(true);
        latest.current.minimizeVoice();
        await mounted(() => document.querySelector(".voice-modal.show-modal") ? undefined : true, signal);
        for (const step of frame.steps) {
          guard();
          if (!safeToMove()) throw Error("PILOT_DIRTY");
          planned = latest.current.screen;
          if (step.type === "navigate") await goto(step.destination);
          else if (step.type === "capture_proposal") {
            if (!await confirm(step)) break;
          }
          else await visit(step.target, planned, orb.current!, signal,
            !["scroll_to", "highlight"].includes(step.type));
          await send("mounted");
        }
        active = false;
        setRunning(false);
        if (orb.current) orb.current.hidden = true;
      }
    }
    if (!session.signal.aborted) void send("start").then(listen).catch(fail);
    return () => {
      session.signal.removeEventListener("abort", stop);
      stop();
    };
  }, [session]);

  return createPortal(<>
    <div hidden ref={orb} className="vita-pilot-orb" aria-hidden="true"><PerlaOrb size="sm" /></div>
    {running && !draft && <IonButton className="vita-pilot-stop" onClick={session.stop}>
      {t("Detener")}
    </IonButton>}
    {draft && <div className="vita-pilot-backdrop" aria-hidden="true" />}
    {draft && <section ref={sheet} role="dialog" aria-modal="true" tabIndex={-1} className="vita-pilot-sheet" aria-label={t("Borrador de Vita")}>
      <header><strong>{t("Borrador de Vita")}</strong>
        <IonButton fill="clear" aria-label={t("Cerrar")} onClick={session.stop}>
          <IonIcon icon={closeOutline} slot="icon-only" />
        </IonButton>
      </header>
      <IonInput data-vita-target="draft.field" readonly label={t("Registro")} labelPlacement="stacked"
        value={filled ? draft.resumen : ""} />
      {filled && <div data-vita-target="draft.summary" className="vita-pilot-card" inert={!ready}>
        <VitaCapture action={draft} channel="voice" onEdit={() => correct.current()}
          onDecision={status => status === "saved" ? saved.current() : session.stop()} />
        {ready && !editing && <p role="status">{t("Di «sí» o toca Confirmar.")}</p>}
      </div>}
    </section>}
    {notice && <div className="vita-pilot-note" role="status">{t(notice)}
      <IonButton fill="clear" onClick={() => setNotice("")}>{t("Cerrar")}</IonButton>
    </div>}
  </>, document.body);
}
