import type { NavigationTarget } from "../types";
import { App } from "@capacitor/app";
import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { measurementsKeys, programKeys } from "../hooks/queryKeys";
import {
  getHealthPermission, HealthError, healthDeviceMetrics, healthSource,
  isHealthAvailable, openHealthSettings, persistHealthDay, readHealthData,
  recentHealthStart, requestHealthPermissions, summarizeHealthData,
} from "../services/health/health-service";
import type { HealthAvailability, HealthDay, HealthErrorCode, HealthPermission } from "../services/health/health-service";
import type { DeviceMetricsInput } from "../services/program/metrics-history-service";
import { useApp } from "./AppContext";
import { getAccessToken, onSessionInvalid } from "../utils/authApi";
import { sessionUserId } from "../utils/sessionIdentity";
import { HEALTH_ENABLED } from "../utils/features";
import { readWellnessConsent, requireWellnessConsent } from "../features/wellness/privacy/privacy-consent-store";
import { VITALS_CHANGED_EVENT } from "../features/wellness/vitals/vitals-api";

import { canSyncDeviceVitals } from "../features/wellness/vitals/vitals-devices";
import { resetAppleAnchors, runAppleVitalsSync } from "../services/health/apple-vitals-runner";
import { recordPilotEvent } from "../features/wellness/analytics/pilot-analytics";
import { toLocalISODate } from "../utils/dates";

const RESUME_THROTTLE_MS = 2_000;
const saveErrorCodes = ["save-failed", "save-unavailable", "save-rejected"] as const;
type SaveError = (typeof saveErrorCodes)[number];
type DayDelivery = { program: { fingerprint: string; input: DeviceMetricsInput; saved: boolean } };

function dayDelivery(input: DeviceMetricsInput, previous?: DayDelivery): DayDelivery {
  const { recordedAt: _recordedAt, ...totals } = input;
  const fingerprint = JSON.stringify(totals);
  const program = previous?.program.fingerprint === fingerprint ? previous.program : { fingerprint, input, saved: false };
  return { program };
}

function permissionRequestsFor(key: string | null) {
  try { return key ? Math.max(0, Number(localStorage.getItem(key)) || 0) : 0; }
  catch { return 0; }
}

function useHealthSession(userId: string | null, active: boolean) {
  const queryClient = useQueryClient();
  const { navigate } = useApp();
  const source = healthSource();
  const key = userId && source ? `copp.health-read-v1.${source}.${userId}` : null;
  const [permissionRequests, setPermissionRequests] = useState(() => permissionRequestsFor(key));
  const requests = useRef(permissionRequests);
  const [availability, setAvailability] = useState<HealthAvailability | null>(null);
  const [permission, setPermission] = useState<HealthPermission>("not-requested");
  const [summary, setSummary] = useState<HealthDay[]>([]);
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<HealthErrorCode | null>(null);
  const pending = useRef(false);
  const lastAttempt = useRef(-Infinity);
  const controller = useRef<AbortController | null>(null);
  const deliveries = useRef(new Map<string, DayDelivery>());
  const saveErrors = useRef(new Map<string, SaveError>());
  const resumeVitals = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    // DISENO §1: al cerrar sesión se olvidan las anclas de Apple Salud de esta cuenta.
    const forgetAnchors = () => {
      if (source !== "apple-health" || !userId) return;
      try { void resetAppleAnchors(userId).catch(() => {}); } catch { /* Sin plugin no hay anclas. */ }
    };
    const endSession = () => {
      controller.current?.abort();
      deliveries.current.clear();
      saveErrors.current.clear();
      setSummary([]);
      setLastSync(null);
      setSyncing(false);
      forgetAnchors();
    };
    const stop = onSessionInvalid(endSession);
    return () => {
      stop();
      controller.current?.abort();
      // «Cerrar sesión» borra el token antes de desmontar esta sesión; sin token, la sesión terminó.
      if (!getAccessToken()) forgetAnchors();
    };
  }, [source, userId]);

  const sync = useCallback(async (mode: "request" | "manual" | "open" | "resume" | "retry" = "manual") => {
    const now = new Date();
    if (pending.current || (mode === "resume" && now.getTime() - lastAttempt.current < RESUME_THROTTLE_MS)) return;
    const hasConsent = () => source !== "apple-health" || Boolean(readWellnessConsent("apple-health", userId ?? ""));
    if (source === "apple-health" && mode === "request" && !requireWellnessConsent(
      "apple-health",
      userId ?? "",
      () => navigate("wellness-privacy"),
    )) return;
    const abort = new AbortController();
    controller.current = abort;
    const current = () => !abort.signal.aborted;
    pending.current = true;
    lastAttempt.current = now.getTime();
    setSyncing(true);
    setError(null);
    let updated = false;
    let reached = false;
    try {
      let status = await isHealthAvailable();
      if (!current()) return;
      setAvailability(status.availability);
      if (status.availability !== "available") throw new HealthError(status.availability);
      if (!hasConsent()) {
        setPermission("not-requested");
        setSummary([]);
        setLastSync(null);
        return;
      }
      if (mode === "request") {
        try {
          await requestHealthPermissions();
        } catch {
          throw new HealthError(source === "apple-health" ? "permission-unknown" : "read-failed");
        }
        if (!current()) return;
        const count = ++requests.current;
        setPermissionRequests(count);
        // Solo recordamos las solicitudes de esta cuenta en este dispositivo.
        try { if (key) localStorage.setItem(key, String(count)); } catch { /* La sesión sigue funcionando. */ }
        status = await isHealthAvailable();
        if (!current()) return;
      }
      setAvailability(status.availability);
      if (status.availability !== "available") throw new HealthError(status.availability);
      const access = getHealthPermission(status, requests.current > 0);
      setPermission(access);
      if (access === "not-requested") return;
      if (access === "denied") throw new HealthError("permission-denied");
      // La autorización nativa es asíncrona y no sustituye al consentimiento en la app.
      if (!hasConsent()) return;
      const from = recentHealthStart(now);
      // AWA-170: desde aquí el intento cuenta como sincronización (lectura y guardado).
      reached = true;
      const samples = await readHealthData(from, now, status);
      if (!current() || !hasConsent()) return;
      const days = summarizeHealthData(samples, from, now);
      if (!days.length) throw new HealthError("no-data");
      setSummary(days);

      if (!userId || sessionUserId(getAccessToken()) !== userId) throw new HealthError("save-rejected");
      const dates = new Set(days.map(day => day.date));
      for (const date of saveErrors.current.keys()) if (!dates.has(date)) saveErrors.current.delete(date);
      for (const date of deliveries.current.keys()) if (!dates.has(date)) deliveries.current.delete(date);
      for (const day of days) {
        if (!current() || !hasConsent()) return;
        if (mode === "retry" && saveErrors.current.get(day.date) !== "save-failed") continue;
        const input = healthDeviceMetrics(day);
        if (!input) {
          saveErrors.current.delete(day.date);
          continue;
        }
        const delivery = dayDelivery(input, deliveries.current.get(day.date));
        deliveries.current.set(day.date, delivery);
        // AWA-153: Vitales ya no se llena desde este resumen de 7 días; lo hace la lectura por anclas.
        if (!current() || !hasConsent()) return;
        try {
          if (!delivery.program.saved) {
            const persisted = await persistHealthDay(delivery.program.input, userId, abort.signal);
            if (!current()) return;
            if (persisted.date !== day.date) throw new HealthError("save-rejected");
            delivery.program.saved = true;
            updated = true;
          }
          saveErrors.current.delete(day.date);
        } catch (cause) {
          if (!current()) return;
          const code = cause instanceof HealthError
            ? saveErrorCodes.find(code => code === cause.code)
            : undefined;
          saveErrors.current.set(day.date, code ?? "save-failed");
        }
      }
      const remaining = new Set(saveErrors.current.values());
      const saveError = saveErrorCodes.find(code => remaining.has(code));
      if (saveError) throw new HealthError(saveError);
      if (current()) {
        setLastSync(now);
        if (source === "apple-health")
          recordPilotEvent({ name: "sync_apple_ok" }, `sync_apple_ok:${toLocalISODate(now)}`, userId);
      }
    } catch (cause) {
      if (!current()) return;
      const code = cause instanceof HealthError ? cause.code : "read-failed";
      // AWA-170: solo el resultado, una vez al día, y solo si la sincronización llegó a leer o guardar.
      // «no-data» no cuenta: en iOS no distingue la ausencia de datos de un permiso de lectura denegado.
      if (source === "apple-health" && reached && code !== "no-data")
        recordPilotEvent({ name: "sync_apple_error" }, `sync_apple_error:${toLocalISODate(now)}`, userId);
      if (!saveErrorCodes.some(saveCode => saveCode === code) && code !== "settings-failed") {
        setSummary([]);
        if (code === "permission-denied") setPermission("denied");
        if (code === "permission-unknown") setPermission("unknown");
      }
      setError(code);
    } finally {
      pending.current = false;
      if (current()) {
        if (updated) {
          void queryClient.invalidateQueries({ queryKey: programKeys.all });
          void queryClient.invalidateQueries({ queryKey: measurementsKeys.myMeasurements });
          void queryClient.invalidateQueries({ queryKey: measurementsKeys.myMetricsHistory });
        }
        setSyncing(false);
      }
    }
  }, [queryClient, key, source, userId, navigate]);

  useEffect(() => {
    if (active) void sync("open");
  }, [active, sync]);

  useEffect(() => {
    if (!source) return;
    let stopped = false;
    const listener = App.addListener("appStateChange", ({ isActive }) => {
      // La pantalla de accesorio quedó retirada (KAN-146): el resumen de Inicio solo se lee con ella abierta.
      if (!stopped && isActive && active) void sync("resume");
      if (!stopped && isActive) void resumeVitals.current?.();
    });
    return () => {
      stopped = true;
      void listener.then(handle => handle.remove()).catch(() => {});
    };
  }, [active, source, sync]);

  const openSettings = async () => {
    if (source === "apple-health" && !requireWellnessConsent(
      "apple-health",
      userId ?? "",
      () => navigate("wellness-privacy"),
    )) return;
    try { await openHealthSettings(); }
    catch { setError("settings-failed"); }
  };

  // AWA-153: Apple Salud → Vitales por anclas, en primer plano (al abrir, al volver y al conectar).
  const vitalsKey = userId && source === "apple-health" ? `copp.health-vitals-v1.${userId}` : null;
  const [vitalsSyncedAt, setVitalsSyncedAt] = useState<number | null>(() => {
    try { return Number(vitalsKey && localStorage.getItem(vitalsKey)) || null; } catch { return null; }
  });
  const [vitalsSyncing, setVitalsSyncing] = useState(false);
  const [vitalsError, setVitalsError] = useState<"failed" | "permission" | null>(null);
  const vitalsAbort = useRef<AbortController | null>(null);
  const vitalsRunning = useRef(false);
  const connected = source === "apple-health" && permissionRequests > 0
    && Boolean(userId && readWellnessConsent("apple-health", userId));

  const syncVitals = useCallback(async () => {
    if (source !== "apple-health" || !userId || vitalsRunning.current) return;
    const allowed = () => requests.current > 0 && sessionUserId(getAccessToken()) === userId
      && Boolean(readWellnessConsent("apple-health", userId)) && canSyncDeviceVitals(userId);
    if (!allowed()) return;
    const abort = new AbortController();
    vitalsAbort.current = abort;
    vitalsRunning.current = true;
    setVitalsSyncing(true);
    try {
      const result = await runAppleVitalsSync(userId, abort.signal, allowed);
      if (result.sent || result.conflicts) window.dispatchEvent(new Event(VITALS_CHANGED_EVENT));
      if (abort.signal.aborted || result.stopped) return;
      if (result.failed.length) { setVitalsError("failed"); return; }
      const at = Date.now();
      setVitalsSyncedAt(at);
      setVitalsError(null);
      try { if (vitalsKey) localStorage.setItem(vitalsKey, String(at)); } catch { /* Solo es la hora mostrada. */ }
    } catch {
      if (!abort.signal.aborted) setVitalsError("failed");
    } finally {
      vitalsRunning.current = false;
      if (vitalsAbort.current === abort) setVitalsSyncing(false);
    }
  }, [source, userId, vitalsKey]);

  resumeVitals.current = syncVitals;
  useEffect(() => {
    void syncVitals();
    return () => vitalsAbort.current?.abort();
  }, [syncVitals]);

  /** Hoja «Apple Salud» › Conectar: consentimientos de la app, diálogo de iOS y primera lectura. */
  const connect = async (): Promise<"connected" | "consent" | "permission"> => {
    if (source !== "apple-health" || !userId) return "permission";
    const openPrivacy = () => navigate("wellness-privacy");
    if (!requireWellnessConsent("sensitive-data", userId, openPrivacy)
      || !requireWellnessConsent("apple-health", userId, openPrivacy)) return "consent";
    try {
      await requestHealthPermissions();
    } catch {
      setVitalsError("permission");
      return "permission";
    }
    const count = ++requests.current;
    setPermissionRequests(count);
    setPermission("unknown");
    try { if (key) localStorage.setItem(key, String(count)); } catch { /* La sesión sigue funcionando. */ }
    setVitalsError(null);
    void syncVitals();
    return "connected";
  };

  /** Deja de leer y borra las anclas. Lo ya guardado se queda; el permiso de iOS se quita en Ajustes. */
  const disconnect = async () => {
    vitalsAbort.current?.abort();
    requests.current = 0;
    setPermissionRequests(0);
    setPermission("not-requested");
    setVitalsSyncedAt(null);
    setVitalsError(null);
    try {
      if (key) localStorage.removeItem(key);
      if (vitalsKey) localStorage.removeItem(vitalsKey);
    } catch { /* Sin almacenamiento no hay nada que borrar. */ }
    if (userId) await resetAppleAnchors(userId).catch(() => {});
  };

  return {
    source, availability, permission, permissionRequests, summary, lastSync, syncing, error, sync, openSettings,
    connected, vitalsSyncedAt, vitalsSyncing, vitalsError, syncVitals, connect, disconnect,
  };
}

const HealthContext = createContext<ReturnType<typeof useHealthSession> | null>(null);

function HealthSession({ userId, active, children }: { userId: string | null; active: boolean; children: ReactNode }) {
  const value = useHealthSession(userId, active);
  return <HealthContext.Provider value={value}>{children}</HealthContext.Provider>;
}

export function HealthProvider({ children }: { children: ReactNode }) {
  const { flow, screen, user } = useApp();
  if (!HEALTH_ENABLED || flow !== "app") return children;
  const userId = sessionUserId(getAccessToken());
  // TODO KAN-146: conservar la vista de accesorio para sus tests legados.
  const activeScreen: NavigationTarget = screen as NavigationTarget;
  return (
    <HealthSession key={userId ?? user.id ?? "anonymous"} userId={userId} active={activeScreen === "health-accessory"}>
      {children}
    </HealthSession>
  );
}

export function useHealth() {
  return useContext(HealthContext);
}
