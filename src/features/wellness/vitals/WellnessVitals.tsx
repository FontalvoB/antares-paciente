import { IonButton } from "@ionic/react";
import { animate, useMotionValue } from "framer-motion";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Screen, Scroll } from "../../../components/Screen";
import { VitalsOverview } from "../../../components/VitalsOverview";
import { useApp } from "../../../context/AppContext";
import { springs } from "../../../design/motion";
import { useMotionPrefs } from "../../../hooks/useMotionPrefs";
import { useI18n } from "../../../i18n/I18nContext";
import { haptics } from "../../../services/haptics";
import { toLocalISODate } from "../../../utils/dates";
import { motorPlanUserId } from "../calendar/motor-plan-api";
import { checkinOwner } from "../checkin/checkin-store";
import { VitaEntry } from "../vita";
import { WellnessGuidance } from "../WellnessGuidance";
import { loadUnitPrefs } from "./unit-prefs";
import type { CaptureScope } from "./useVitalCapture";
import { VitalPanel } from "./VitalPanel";
import { fetchVitals, importLocalVitals, vitalsApiEnabled, VITALS_CHANGED_EVENT } from "./vitals-api";
import { useVitalsFormat } from "./vitals-format";
import { VITAL_TAB_IDS } from "./vital-metrics-ui";
import { loadVitals, VITAL_METRICS } from "./vitals-store";
import type { VitalMetric, Vitals } from "./vitals-store";
import { VitalsPager } from "./VitalsPager";
import { VitalsTabs } from "./VitalsTabs";
import type { VitalWindow } from "./vitals-trend";
import "../protocol/wellness-protocol.css";
import "../wellness-plan-surface.css";
import "./wellness-vitals.css";

export function WellnessVitals() {
  const { user, realMode } = useApp();
  const owner = checkinOwner(user);
  const server = Boolean(realMode && user?.id && vitalsApiEnabled);
  return (
    <Screen>
      <div className="shell-note wv-notice">
        {/* Volver: lo pinta la barra común con el historial (aw-ux-base). */}
        <WellnessGuidance kind="vitals" />
      </div>
      <Scroll className="wp-scroll wv-scroll">
        <VitalsContent key={owner + ":" + server} owner={owner} server={server} />
      </Scroll>
      <VitaEntry module="vitals" />
    </Screen>
  );
}

function VitalsContent({ owner, server }: { owner: string; server: boolean }) {
  const { realMode, navigate } = useApp();
  const [account] = useState(() => realMode ? motorPlanUserId() ?? undefined : undefined);
  const { t } = useI18n();
  const { reducedMotion } = useMotionPrefs();
  const title = useRef<HTMLHeadingElement>(null);
  const recordsTitle = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus({ preventScroll: true }); }, []);
  const [ledger, setLedger] = useState<{ vitals: Vitals; error: boolean; today?: string }>(
    () => server ? { vitals: {}, error: false } : readLedger(owner),
  );
  const [loading, setLoading] = useState(server);
  const [reload, setReload] = useState(0);
  const [migrationError, setMigrationError] = useState(false);
  const request = useRef<AbortController | null>(null);
  const [prefs, setPrefs] = useState(() => loadUnitPrefs(owner));
  const [now, setNow] = useState(() => new Date());
  const format = useVitalsFormat(prefs);

  useEffect(() => {
    if (!server) return;
    const abort = new AbortController();
    request.current = abort;
    setLoading(true);
    void (async () => {
      try {
        try {
          await importLocalVitals(owner, abort.signal);
          if (!abort.signal.aborted) setMigrationError(false);
        } catch {
          if (abort.signal.aborted) return;
          setMigrationError(true);
        }
        const history = await fetchVitals(owner, abort.signal);
        if (!abort.signal.aborted) setLedger({ ...history, error: false });
      } catch {
        if (!abort.signal.aborted) setLedger(old => ({ ...old, error: true }));
      } finally {
        if (!abort.signal.aborted) setLoading(false);
      }
    })();
    return () => abort.abort();
  }, [owner, server, reload]);

  useEffect(() => {
    const refresh = () => {
      if (!server) setLedger(readLedger(owner));
      setNow(new Date());
    };
    const onVisibility = () => {
      refresh();
      if (server && document.visibilityState === "visible")
        setReload(x => x + 1);
    };
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = window.setTimeout(refresh, Math.max(1, midnight.getTime() - Date.now()));
    const onSynced = () => { if (server) setReload(x => x + 1); };
    window.addEventListener("storage", refresh);
    window.addEventListener(VITALS_CHANGED_EVENT, onSynced);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("storage", refresh);
      window.removeEventListener(VITALS_CHANGED_EVENT, onSynced);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [owner, now, server]);

  const [windows, setWindows] = useState<Partial<Record<VitalMetric, VitalWindow>>>({});
  const [index, setIndex] = useState(0);
  const position = useMotionValue(0);
  const ink = useRef<{ stop: () => void } | null>(null);
  const sheet = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const scroller = () => sheet.current?.closest<HTMLElement>(".screen-scroll") ?? null;
  const stickTop = () => {
    const node = scroller();
    if (!node || !sheet.current) return 0;
    return node.scrollTop + sheet.current.getBoundingClientRect().top - node.getBoundingClientRect().top;
  };

  // La portada y la hoja llenan una pantalla cada una: los tabs no asoman tras el
  // dock y siempre pueden quedar arriba.
  useLayoutEffect(() => {
    const node = scroller();
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([{ borderBoxSize }]) => {
      // Hacia arriba: con fracciones de píxel asomaba un hilo de los tabs.
      // El teclado encoge el scroll un momento: la página no debe moverse con él.
      if (document.documentElement.classList.contains("kb-open")) return;
      content.current?.style.setProperty("--wv-view", `${Math.ceil(borderBoxSize?.[0]?.blockSize ?? node.clientHeight)}px`);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  function select(next: number) {
    if (next === index) return;
    haptics.selection();
    setIndex(next);
    ink.current?.stop();
    if (reducedMotion) position.set(next);
    else ink.current = animate(position, next, springs.default);
    // Cada tab empieza por su última lectura.
    const node = scroller();
    if (node && node.scrollTop > stickTop()) node.scrollTop = stickTop();
  }

  function openTab(next: number) {
    select(next);
    scroller()?.scrollTo?.({ top: stickTop(), behavior: reducedMotion ? "auto" : "smooth" });
    recordsTitle.current?.focus({ preventScroll: true });
  }

  const today = ledger.today ?? toLocalISODate(now);
  const latest = (id: VitalMetric) => {
    const days = ledger.vitals[id] ?? {};
    return days[Object.keys(days).filter(date => date <= today).sort().at(-1) ?? ""];
  };
  const scope: CaptureScope = {
    owner, account, server, realMode: Boolean(realMode),
    blocked: ledger.error || loading && !Object.keys(ledger.vitals).length,
    signal: () => request.current?.signal,
    onSaved: (measuredAt, local) => {
      if (local) setLedger({ vitals: local, error: false });
      else setReload(x => x + 1);
      setNow(measuredAt);
    },
  };

  return (
    <div className="wv-content" ref={content}>
      <VitalsOverview title={t("Signos vitales")} titleRef={title} module="vitals"
        onOpenRecords={() => openTab(index)}
        onOpenMetric={id => openTab(VITAL_TAB_IDS.indexOf(id))}
        reading={id => {
          const entry = latest(id);
          return {
            unit: format.unit(id), name: t(VITAL_METRICS[id].label),
            ...entry && {
              value: format.value(id, entry.value), today: entry.date === today,
              when: format.agoShort(entry.date, today), whenLabel: format.ago(entry.date, today),
            },
          };
        }} />
      <section className="wv-sheet-surface" ref={sheet} aria-labelledby="wv-metrics">
        <h2 className="wl-sr-only" id="wv-metrics" ref={recordsTitle} tabIndex={-1}>{t("Mediciones")}</h2>
        <VitalsTabs active={index} position={position} onSelect={select} onOpenWeight={() => navigate("wellness-health")} />
        {migrationError && !ledger.error && (
          <div className="wv-alert" role="alert">
            <p>{t("Quedan mediciones de este dispositivo por sincronizar.")}</p>
            <IonButton fill="clear" disabled={loading} onClick={() => setReload(x => x + 1)}>{t("Reintentar")}</IonButton>
          </div>
        )}
        {ledger.error && (
          <div className="wv-alert" role="alert">
            <p>{t("No se pudo leer el historial de signos vitales.")}</p>
            {server && <IonButton fill="clear" disabled={loading} onClick={() => setReload(x => x + 1)}>{t("Reintentar")}</IonButton>}
          </div>
        )}
        <div id="wv-panel" role="tabpanel" aria-labelledby={`wv-tab-${VITAL_TAB_IDS[index]}`}>
          <VitalsPager index={index} count={VITAL_TAB_IDS.length} position={position}
            scroller={scroller} stickTop={stickTop} onIndex={setIndex} onGrab={() => ink.current?.stop()}>
            {i => {
              const metric = VITAL_TAB_IDS[i];
              return <VitalPanel metric={metric} vitals={ledger.vitals} today={today} loading={loading} unavailable={ledger.error}
                format={format} scope={scope} prefs={prefs} onPrefs={setPrefs}
                chosen={windows[metric]} onChoose={days => setWindows(old => ({ ...old, [metric]: days }))} />;
            }}
          </VitalsPager>
        </div>
      </section>
    </div>
  );
}

function readLedger(owner: string): { vitals: Vitals; error: boolean } {
  try {
    return { vitals: loadVitals(owner), error: false };
  } catch {
    return { vitals: {}, error: true };
  }
}
