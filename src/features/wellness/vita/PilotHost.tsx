import { IonButton, IonIcon, IonInput } from "@ionic/react";
import { checkmarkCircle, checkmarkOutline, closeOutline, happyOutline, heartOutline, scaleOutline } from "ionicons/icons";
import { waterGlass } from "../../../components/icons/water-glass";
import { light } from "../../../services/haptics";
import breakfast from "../../../assets/modules/meal-breakfast.webp";
import lunch from "../../../assets/modules/meal-lunch.webp";
import dinner from "../../../assets/modules/meal-dinner.webp";
import snack from "../../../assets/modules/meal-snack.webp";
import medicine from "../../../assets/modules/medicamentos.webp";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { dockPearl } from "../../../components/brand/DockVitaOrb";
import { VitaCapture } from "../../../components/chat/VitaCapture";
import { useApp } from "../../../context/AppContext";
import { useVitaSos } from "../../../components/chat/useVitaSos";
import { useI18n } from "../../../i18n/I18nContext";
import { confirmCapture, type CaptureAction } from "../../../services/chat/vita-capture";
import { captureRows } from "../../../components/chat/captureFields";
import type { Screen } from "../../../types";
import { ApiError, apiPost } from "../../../utils/apiClient";
import { getAccessToken } from "../../../utils/authApi";
import { sessionUserId } from "../../../utils/sessionIdentity";
import { consentGate, fromWire, mounted, parseFrame, safeToMove, sessionLifetime, sessionLost, toWire, visit, visitElement } from "./pilot";
import { VisibleControls, type Instruction } from "./visible";
import { vitaScreens } from "../../../utils/vitaActions";
import { spokenDecision } from "./spokenDecision";
import { voiceLoop } from "./voiceLoop";
import "./pilot-host.css";

export interface PilotSession {
  id: string;
  owner: string;
  signal: AbortSignal;
  stop: () => void;
  checkReceipt: () => void;
  observe?: (offset?: number) => ReturnType<VisibleControls["observe"]>;
  interact?: (step: Instruction) => Promise<string>;
  answer?: (approved: boolean) => void;
  heard?: (id: string, phrase: string) => void;
  lastUtterance?: string;
  /** Hay una tarjeta esperando respuesta. Hablar encima de Vita no la cancela. */
  reviewing?: boolean;
  requestedSos?: "call" | "alert";
  loop?: ReturnType<typeof voiceLoop>;
}

const destinations: Record<CaptureAction["kind"], Screen> = {
  record_meal: "wellness-diet", record_water: "wellness-diet", record_checkin: "wellness-checkin",
  close_day: "wellness-checkin", complete_exercise: "wellness-exercise",
  complete_protocol_step: "protocol", record_measurement: "wellness-vitals",
  record_medication_dose: "medications", record_prn_dose: "medications",
  snooze_dose: "medications", record_symptom: "wellness-symptoms",
};

const meals: Record<string, string> = { des: breakfast, alm: lunch, cen: dinner, mer: snack };

function ItemIcon({item}: {item: CaptureAction}) {
  const image = item.kind === "record_meal" ? meals[item.campos.mealCode]
    : item.kind.endsWith("_dose") ? medicine : undefined;
  const icon = item.kind === "record_water" ? waterGlass : item.kind === "record_checkin"
    ? happyOutline : item.campos.metricCode === "weight" ? scaleOutline : heartOutline;
  return image ? <img src={image} alt="" /> : <IonIcon icon={icon} aria-hidden="true" />;
}

function eventFrame(body: unknown): unknown {
  if (typeof body !== "string") throw Error("PILOT_TRANSPORT");
  if (body.trim() === ": keepalive") return undefined;
  if (!body.startsWith("data: ")) throw Error("PILOT_EVENT");
  return JSON.parse(body.slice(6));
}

/** El piloto solo escucha la sesión autenticada actual. La tarjeta conserva la escritura. */
export function PilotHost({ session }: { session: PilotSession }) {
  const app = useApp();
  const reviewSos = useVitaSos();
  const reviewAlert = useRef(reviewSos);
  reviewAlert.current = reviewSos;
  const { t, lang } = useI18n();
  const latest = useRef(app);
  latest.current = app;
  const portal = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const [draft, setDraft] = useState<CaptureAction>();
  const [batch, setBatch] = useState<CaptureAction[]>([]);
  const [received, setReceived] = useState(0);
  const editItem = useRef<((item: CaptureAction) => void) | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [filled, setFilled] = useState(false);
  const [ready, setReady] = useState(false);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState("");
  // Destino cuyo permiso falta en este dispositivo. El aviso lo abre, nunca lo acepta.
  const [consent, setConsent] = useState<Screen>();
  const [question, setQuestion] = useState("");
  const [repeat, setRepeat] = useState(false);
  const [special, setSpecial] = useState<"call" | "alert">();
  const saved = useRef<() => void>(() => {});
  const correct = useRef<() => void>(() => {});
  const [editing, setEditing] = useState(false);
  const move = useRef<() => void>(() => {});
  useEffect(() => { move.current(); }, [app.screen]);
  useEffect(() => {
    if (!consent) return;
    const settle = () => requestAnimationFrame(() => { if (!consentGate()) setConsent(undefined); });
    document.addEventListener("click", settle);
    return () => document.removeEventListener("click", settle);
  }, [consent]);
  const reviewConsent = async () => {
    if (!consent) return;
    if (app.screen !== consent) app.navigate(consent);
    setConsent(undefined);
    const gate = await mounted(() => consentGate() ?? undefined, session.signal).catch(() => undefined);
    if (!gate) return;
    gate.tabIndex = -1;
    gate.focus();
  };
  useLayoutEffect(() => {
    const header = sheet.current?.querySelector("header");
    const button = document.querySelector<HTMLElement>("[data-piloting]");
    if (!header || !button || !ready) return;
    const place = () => {
      if (!button.hasAttribute("data-piloting")) return;
      const bounds = header.getBoundingClientRect();
      button.style.transform = `translate3d(${bounds.right - 118}px,${bounds.top + 2}px,0)`;
    };
    const observer = new ResizeObserver(place);
    observer.observe(sheet.current!);
    place();
    return () => observer.disconnect();
  }, [ready, draft]);
  useLayoutEffect(() => {
    const host = portal.current;
    const dock = document.querySelector(".patient-footer > .app-dock");
    if (!host || !dock) return;
    // El dock crece a dos filas con texto grande o pantallas estrechas.
    const measure = () => host.style.setProperty("--pilot-dock",
      Math.ceil(innerHeight - dock.getBoundingClientRect().top + 4) + "px");
    const resize = new ResizeObserver(measure);
    resize.observe(dock);
    window.addEventListener("resize", measure);
    measure();
    return () => {
      resize.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [app.screen, running, draft]);
  // Restaurar inert en el mismo commit antes de revalidar la ref tras la voz.
  useLayoutEffect(() => {
    if ((!draft && !question) || !sheet.current) return;
    const root = document.getElementById("root");
    const previous = document.activeElement;
    // La única acción exterior disponible sigue siendo el SOS original del dock.
    const blocked: HTMLElement[] = [];
    const sos = root?.querySelector<HTMLElement>("[data-sos-access]");
    const pearl = root?.querySelector<HTMLElement>("[data-piloting]");
    const protect = (node: HTMLElement) => {
      if (node === sos || node === pearl || node.inert) return;
      if ((sos && node.contains(sos)) || (pearl && node.contains(pearl))) {
        for (const child of node.children) if (child instanceof HTMLElement) protect(child);
      } else {
        node.inert = true;
        blocked.push(node);
      }
    };
    sheet.current.focus({ preventScroll: true });
    if (root) protect(root);
    return () => {
      for (const node of blocked) node.inert = false;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [draft, question]);

  useEffect(() => {
    const lifetime = new AbortController();
    const signal = lifetime.signal;
    const path = "/api/v1/vita/me/pilot";
    const opts = { expectedUserId: session.owner, signal };
    let revision = 0;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    let active = false;
    let local = false;
    const controls = new VisibleControls(() => ({
      owner: owner() ? session.owner : "", screen: toWire(latest.current.screen),
    }));
    let planned: Screen | undefined;
    let reading: AbortController | undefined;
    let pending: CaptureAction | undefined;
    let orb: HTMLButtonElement;
    function land() {
      if (!orb?.hasAttribute("data-piloting")) return;
      const pearl = dockPearl(orb);
      pearl?.release(false);
      pearl?.working(false);
      if (orb.matches(":popover-open")) orb.hidePopover();
      orb.removeAttribute("popover");
      delete orb.dataset.piloting;
      orb.style.removeProperty("transform");
    }
    async function takeOff() {
      orb = await mounted(() => {
        const button = document.querySelector<HTMLButtonElement>(".hm2-dock-vita");
        return button && dockPearl(button) && button.offsetWidth ? button : undefined;
      }, signal);
      guard();
      if (!orb.showPopover || orb.dataset.dragging || orb.dataset.pressed) throw Error("PILOT_BUSY");
      const { left, top } = orb.getBoundingClientRect();
      orb.dataset.piloting = "true";
      orb.popover = "manual";
      orb.style.transform = `translate3d(${left}px,${top}px,0)`;
      // La capa superior evita que el pie recorte el canvas. El botón no cambia de padre.
      orb.showPopover();
      dockPearl(orb)?.working(true);
    }
    let decision: (() => void) | undefined;
    const owner = () => sessionUserId(getAccessToken()) === session.owner;
    function guard() {
      signal.throwIfAborted();
      if (!owner() || document.hidden) throw Error("PILOT_STALE");
    }
    const body = (operation: string) => ({
      operation, sessionId: session.id, screen: toWire(latest.current.screen), revision,
      ...(operation === "start" ? {supportsBatch:true} : {}),
    });
    const send = async (operation: string) => {
      guard();
      let raw: unknown;
      try {
        raw = await apiPost<unknown>(path, body(operation), opts);
      } catch (error) {
        // Informar la pantalla y abrir sesión dicen lo mismo: se repite una vez sin perder la orden.
        if (operation !== "screen" || !sessionLost(error)) throw error;
        guard();
        revision = 0;
        raw = await apiPost<unknown>(path, body("start"), opts);
      }
      guard();
      const frame = parseFrame(raw);
      if (frame.revision <= revision) throw Error("PILOT_STALE");
      advance(frame.revision);
      return frame;
    };
    const advance = (next: number) => {
      revision = next;
      clearTimeout(expiry);
      // Al cumplirse el plazo se vuelve a preguntar. Así la sesión nueva está lista antes de otra orden.
      expiry = setTimeout(() => {
        if (signal.aborted || active || sheet.current) return;
        reading?.abort();
        void listen().catch(fail);
      }, sessionLifetime + 250);
    };
    const reopen = async () => {
      revision = 0;
      const frame = await send("start");
      if (frame.screen !== latest.current.screen) await send("screen");
      await listen();
    };
    const stop = () => {
      if (signal.aborted) return;
      lifetime.abort();
      clearTimeout(expiry);
      controls.invalidate();
      delete session.observe;
      delete session.interact;
      delete session.loop;
      delete session.reviewing;
      setQuestion("");
      reading?.abort();
      land();
      setDraft(undefined);
      setBatch([]);
      setRunning(false);
      if (owner() && revision) {
        void apiPost(path, body("cancel"), { expectedUserId: session.owner }).catch(() =>
          setNotice("No se pudo sincronizar la pausa. El piloto se detuvo."));
      }
    };
    session.stop = stop;
    let reopenedAt = -Infinity;
    const fail = (error?: unknown) => {
      if (signal.aborted) return;
      // Un despliegue o la caducidad dejan la sesión ilegible. Sin nada en curso se abre otra.
      if (sessionLost(error) && !active && !sheet.current && performance.now() - reopenedAt > 5000) {
        reopenedAt = performance.now();
        reading?.abort();
        void reopen().catch(fail);
        return;
      }
      if (active) setNotice("Se detuvo el recorrido. Revisa el último paso antes de continuar.");
      stop();
    };
    session.signal.addEventListener("abort", stop, { once: true });
    const interrupt = (event: Event) => {
      if ((active || sheet.current) && !(event.target instanceof Element && event.target.closest(".vita-pilot-sheet"))) stop();
    };
    document.addEventListener("pointerdown", interrupt, { capture: true, signal });
    document.addEventListener("click", event => {
      if (event.target instanceof Element && event.target.closest("[data-sos-access]")) stop();
    }, { capture: true, signal });
    document.addEventListener("wheel", interrupt, { capture: true, signal });
    document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); }, { signal });
    window.addEventListener("keydown", event => { if (event.key === "Escape") stop(); }, { signal });
    move.current = () => {
      controls.invalidate();
      if (local) return;
      if (signal.aborted || !revision) return;
      if (active) {
        if (planned !== latest.current.screen) stop();
      } else {
        reading?.abort();
        void send("screen").then(listen).catch(fail);
      }
    };

    const clear = () => {
      if (consentGate()) throw Error("PILOT_CONSENT");
      if (!safeToMove()) throw Error("PILOT_DIRTY");
    };
    const missingConsent = (error: unknown) => {
      const missing = error instanceof Error && error.message === "PILOT_CONSENT" && !signal.aborted;
      if (missing) setConsent(latest.current.screen);
      return missing;
    };
    const goto = async (destination: Screen) => {
      guard();
      clear();
      planned = destination;
      if (latest.current.screen !== destination) latest.current.navigate(destination);
      await mounted(() => latest.current.screen === destination ? true : undefined, signal);
      await visit("screen.heading", destination, orb, signal);
      if (!safeToMove()) throw Error("PILOT_BLOCKED");
    };
    const confirm = async (action: CaptureAction) => {
      await goto(destinations[action.kind]);
      setEditing(false);
      setReady(false);
      setFilled(false);
      setDraft(action);
      session.reviewing = true;
      await visit("draft.field", undefined, orb, signal);
      // set_field solo copia la carga protegida. Ni la IA ni el DOM pueden editar el token.
      setFilled(true);
      await visit("draft.summary", undefined, orb, signal);
      guard();
      await send("ready");
      pending = action;
      setReady(true);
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
      delete session.reviewing;
      guard();
      if (!accepted) {
        await send("cancel");
        setEditing(true);
        return false;
      }
      dockPearl(orb)?.celebrate();
      setDraft(undefined);
      return true;
    };
    saved.current = () => decision?.();
    async function confirmBatch(group: CaptureAction[]) {
      await goto(destinations[group[0].kind]);
      setReady(false);
      setSaving(false);
      setBatch(group);
      setReceived(0);
      setDraft(group[0]);
      await visit("draft.summary", undefined, orb, signal);
      guard();
      await send("ready");
      const until = Math.min(...group.map(item => Date.parse(item.expiresAt)));
      setReady(true);
      const approved = await new Promise<boolean | CaptureAction>(resolve => {
        const close = () => complete(false);
        function complete(result:boolean | CaptureAction) {
          editItem.current = undefined;
          clearTimeout(timer);
          signal.removeEventListener("abort",close);
          delete session.answer;
          delete session.heard;
          resolve(result);
        }
        const timer = setTimeout(close, Math.max(0,until-Date.now()));
        const assess = spokenDecision(undefined,session.lastUtterance);
        signal.addEventListener("abort",close,{once:true});
        session.answer = complete;
        editItem.current = complete;
        session.heard = (id,phrase) => {
          const verdict = assess(id,phrase);
          if (verdict !== "ignored") complete(verdict === "confirmed");
        };
      });
      guard();
      if (!approved || until <= Date.now()) { stop(); return; }
      if (typeof approved !== "boolean") {
        setReady(false);
        await send("cancel");
        setBatch([]);
        setDraft(approved);
        setFilled(true);
        setEditing(true);
        correct.current = () => setEditing(true);
        saved.current = stop;
        setReady(true);
        return;
      }
      setSaving(true);
      // El mismo camino de captura verifica el recibo tanto por voz como por toque.
      for (const action of group) {
        guard();
        const status = await confirmCapture(action,false,{
          owner:session.owner,signal,language:lang,
        },"voice");
        if (status !== "saved") throw Error("PILOT_RECEIPT_MISSING");
        guard();
        setReceived(n => n + 1);
        light();
        await send("mounted");
      }
      dockPearl(orb)?.celebrate();
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
        await new Promise(resolve => setTimeout(resolve, 420));
        guard();
      }
      setBatch([]);
      setDraft(undefined);
      setSaving(false);
      return true;
    }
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
        advance(frame.revision);
        if (!frame.steps.length) continue;
        setDraft(undefined);
        setEditing(false);
        setConsent(undefined);
        active = true;
        setRunning(true);
        latest.current.minimizeVoice();
        await mounted(() => document.querySelector(".voice-modal.show-modal") ? undefined : true, signal);
        await takeOff();
        const group = frame.steps.filter((s): s is CaptureAction => s.type === "capture_proposal");
        try {
        if (group.length > 1 && !await confirmBatch(group)) {
          active = false;
          setRunning(false);
          land();
          continue;
        }
        for (const step of frame.steps.slice(group.length > 1 ? group.length : 0)) {
          guard();
          clear();
          planned = latest.current.screen;
          if (step.type === "navigate") await goto(step.destination);
          else if (step.type === "capture_proposal") {
            if (!await confirm(step)) break;
          }
          else await visit(step.target, planned, orb, signal,
            !["scroll_to", "highlight"].includes(step.type));
          await send("mounted");
        }
        } catch (error) {
          // Sin permiso no hay tarjeta: se descarta el plan y la llamada sigue atendiendo.
          if (!missingConsent(error)) throw error;
          await send("cancel");
        }
        active = false;
        setRunning(false);
        land();
      }
    }
    session.observe = offset => {
      guard();
      if (!revision || active || sheet.current) throw Error("PILOT_BUSY");
      return controls.observe(offset);
    };
    session.interact = async step => {
      guard();
      if (!revision || active || sheet.current || !safeToMove(controls.weightDraftSheet(step), controls.unreadCard(step))) return "busy";
      const before = latest.current.screen;
      reading?.abort();
      local = active = true;
      setRunning(true);
      try {
        return await controls.act(step, signal, async el => {
          await takeOff();
          await visitElement(el, orb, signal, () => el.isConnected);
          guard();
        }, async (name, _signal, operation) => {
          if (operation && operation !== session.requestedSos) return false;
          delete session.requestedSos;
          setSpecial(operation);
          setRepeat(false);
          const assess = spokenDecision(operation, session.lastUtterance);
          const result = await new Promise<boolean>(resolve => {
            const cancel = () => finish(false);
            function finish(approved: boolean) {
              clearTimeout(timer);
              signal.removeEventListener("abort", cancel);
              delete session.answer;
              delete session.heard;
              setQuestion("");
              resolve(approved);
            }
            const timer = setTimeout(cancel, 30000);
            signal.addEventListener("abort", cancel, { once:true });
            session.answer = approved => { if (!approved || !operation) finish(approved); };
            session.heard = (id,phrase) => {
              const verdict = assess(id,phrase);
              if (verdict === "repeat") setRepeat(true);
              if (verdict === "confirmed" || verdict === "cancelled") finish(verdict === "confirmed");
            };
            setQuestion(name);
          });
          await mounted(() => sheet.current ? undefined : true, signal);
          return result;
        }, () => {
          // La revisión del aviso no inicia una cuenta atrás ni efectúa una llamada.
          if (session.requestedSos === "alert") reviewAlert.current();
          else latest.current.openPanicReview();
        });
      } finally {
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        land();
        local = active = false;
        setRunning(false);
        if (!signal.aborted) {
          if (before !== latest.current.screen) void send("screen").then(listen).catch(fail);
          else void listen().catch(fail);
        }
      }
    };
    session.loop = voiceLoop(session, async requested => {
      guard();
      if (active || sheet.current) throw Error("PILOT_BUSY");
      latest.current.minimizeVoice();
      await mounted(() => revision && !document.querySelector(".voice-modal.show-modal") ? true : undefined,signal);
      if (!requested || requested === toWire(latest.current.screen)) return;
      guard();
      // El servidor nombra las pantallas con el catálogo compartido (ver fromWire).
      const destination = fromWire(requested);
      if (active || sheet.current || !destination || !safeToMove())
        throw Error("PILOT_BLOCKED");
      reading?.abort();
      local = active = true;
      setRunning(true);
      try {
        await takeOff();
        await goto(destination);
        await send("screen");
      } catch (error) {
        missingConsent(error);
        throw error;
      } finally {
        land();
        local = active = false;
        setRunning(false);
        if (!signal.aborted) void listen().catch(fail);
      }
    });
    if (!session.signal.aborted) void send("start").then(listen).catch(fail);
    return () => {
      session.signal.removeEventListener("abort", stop);
      stop();
    };
  }, [session,lang]);

  const footer = running && !draft && !question && document.querySelector(".patient-footer");
  const title = batch.length > 1
    ? `${t("Borrador de Vita")} · ${t("{count} registros", { count: String(batch.length) })}`
    : t("Borrador de Vita");
  return createPortal(<div ref={portal} className="vita-pilot-portal">
    {footer && createPortal(<IonButton className="vita-pilot-stop" onClick={session.stop}>
      {t("Detener")}
    </IonButton>, footer)}
    {(draft || question) && <div className="vita-pilot-backdrop" aria-hidden="true" />}
    {question && <section ref={sheet} role="dialog" tabIndex={-1} className="vita-pilot-sheet"
      aria-label={t("Revisa antes de guardar")}>
      <p>{t("Vita va a tocar «{action}» en {screen}. ¿Confirmas?", {action: question, screen: t(vitaScreens[app.screen])})}</p>
      {special ? <p role="status">
        {repeat ? t("Repítelo para confirmar.") : t("Se requieren dos confirmaciones por voz.")}
        {" "}{special === "call" ? t("Di «Confirmo la llamada de emergencia».") : t("Di «Confirmo el aviso SOS».")}
      </p> : <IonButton onClick={() => session.answer?.(true)}>{t("Confirmar")}</IonButton>}
      <IonButton fill="clear" onClick={() => session.answer?.(false)}>{t("Cancelar")}</IonButton>
    </section>}
    {draft && <section ref={sheet} role="dialog" tabIndex={-1} className="vita-pilot-sheet" aria-label={title}>
      <header data-vita-target={batch.length > 1 ? "draft.summary" : undefined}>
        <strong>{t("Borrador de Vita")}{batch.length > 1 &&
          <small>{t("{count} registros", {count:String(batch.length)})}</small>}</strong>
        <IonButton fill="clear" aria-label={t("Cerrar")} onClick={session.stop}>
          <IonIcon icon={closeOutline} slot="icon-only" />
        </IonButton>
      </header>
      {batch.length > 1 ? <div className="vita-pilot-batch">
        {batch.map((item,index) => {
          const rows = captureRows(item.campos,lang,t);
          const meal = item.kind === "record_meal";
          const water = item.kind === "record_water";
          const name = meal ? rows.find(row => row.label === t("Comida"))?.value
            : water ? t("Agua") : rows[0]?.label;
          const value = meal && typeof item.campos.calories === "number"
            ? new Intl.NumberFormat(lang).format(item.campos.calories) + " kcal"
            : water ? new Intl.NumberFormat(lang).format(Number(item.campos.amountMl)) + " ml"
            : meal ? "" : rows[0]?.value;
          return <section key={item.kind} data-kind={item.kind} style={{animationDelay: index * 30 + "ms"}}>
            <div className="vita-batch-item">
              <ItemIcon item={item}/>
              <details>
                <summary><span>{name || item.resumen}</span><span>{value}</span>
                  {meal && item.resumen !== name && <small>{item.resumen}</small>}
                </summary>
                {!meal && item.resumen !== name && <div>{item.resumen}</div>}
                <dl>{rows.map(({label,value}) => <div key={label}>
                  <dt>{label}</dt><dd>{value}</dd>
                </div>)}</dl>
              </details>
              {index < received ? <IonIcon className="vita-received" icon={checkmarkCircle} role="img" aria-label={t("Guardado")}/> :
              <IonButton fill="clear" disabled={!ready || saving} aria-label={t("Editar") + " " + item.resumen}
                onClick={() => editItem.current?.(item)}>{t("Editar")}</IonButton>}
            </div>
          </section>;
        })}
        <p role="status" aria-atomic="true">{received ? `${t("Guardado")} · ${batch[received-1].resumen} · ${received}/${batch.length}` :
          t(saving ? "Guardando…" : "Di «sí» o toca Confirmar.")}</p>
        <IonButton expand="block" disabled={!ready || saving} onClick={() => session.answer?.(true)}>
          <IonIcon icon={checkmarkOutline} slot="start" aria-hidden="true"/>{t("Confirmar")}</IonButton>
        <IonButton expand="block" fill="clear" onClick={session.stop}>{t("Cancelar")}</IonButton>
      </div> : <><IonInput data-vita-target="draft.field" readonly label={t("Registro")} labelPlacement="stacked"
        value={filled ? draft.resumen : ""} />
      {filled && <div data-vita-target="draft.summary" className="vita-pilot-card" inert={!ready}>
        <VitaCapture action={draft} channel="voice" onEdit={() => correct.current()}
          onDecision={status => status === "saved" ? saved.current() : session.stop()} />
        {ready && !editing && <p role="status">{t("Di «sí» o toca Confirmar.")}</p>}
      </div>}</>}
    </section>}
    {consent && <div className="vita-pilot-note vita-pilot-consent" role="status">
      <span>{t("Falta tu permiso de datos sensibles en este dispositivo. No se guardó nada.")}</span>
      <IonButton fill="clear" onClick={() => setConsent(undefined)}>{t("Cerrar")}</IonButton>
      <IonButton onClick={() => void reviewConsent()}>{t("Revisar permiso")}</IonButton>
    </div>}
    {notice && <div className="vita-pilot-note" role="status">{t(notice)}
      <IonButton fill="clear" onClick={() => setNotice("")}>{t("Cerrar")}</IonButton>
    </div>}
  </div>, document.body);
}
