import { VITA_SOS_REVIEW } from "./chat/useVitaSos";
import { Browser } from "@capacitor/browser";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useReducedMotion,
} from "framer-motion";
import {
  IonActionSheet,
  IonBadge,
  IonButton,
  IonCard,
  IonCardContent,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  IonSegment,
  IonSegmentButton,
} from "@ionic/react";
import {
  call,
  chatbubbles,
  checkmarkCircle,
  close,
  heart,
  location,
  mailOutline,
  medkit,
  medkitOutline,
  flameOutline,
  people,
  personOutline,
  peopleOutline,
  pulse,
  shieldCheckmarkOutline,
  informationCircleOutline,
  hourglass,
} from "ionicons/icons";
import { useEffect, useMemo, useRef, useState } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useApp } from "../context/AppContext";
import { useWearable } from "../context/WearableContext";
import type { HealthSample, MetricKind } from "../devices/types";
import { useI18n } from "../i18n/I18nContext";
import { localizedError } from "../utils/localizedError";
import {
  SosServiceError,
  activateSosAlert,
  cancelSosAlert,
  fetchActiveSosAlert,
  getCoordinatesBestEffort,
  getEmergencyLocation,
  type SosVitalsDto,
  type SosAlertDto,
} from "../services/sos/sos-service";
import { normalizeEmergencyPhone } from "../utils/emergencyPhone";
import { openNativeDialer } from "../utils/nativeDialer";
import { emergencyNumberForCountry } from "../utils/emergencyNumbers";
import type { EmergencyCountry } from "../utils/emergencyNumbers";
import { loadEmergencyCityDirectory, resolveEmergencyCityRouting } from "../utils/emergencyCityRouting";
import type { EmergencyCityDirectory, EmergencyService } from "../utils/emergencyCityRouting";
import type { SosCoordinates } from "../services/sos/sos-service";
import {
  SOS_COUNTDOWN_SECONDS,
  SOS_EVENT,
  isSosAvailable,
  recordSosAudit,
  recordSosContactNotice,
  type SosAuditResult,
} from "../features/wellness/sos/sos-store";

import { BrandWordmark } from "./BrandWordmark";
import "../features/wellness/sos/wellness-sos.css";
import { recordPilotEvent } from "../features/wellness/analytics/pilot-analytics";

type SosView = "protocol" | "confirm";
type HelpView = "medical" | "services";
/** Número usado si aún no se detectó el país (regla KAN-137: llamada al 911). */
const FALLBACK_EMERGENCY_NUMBER = "911";
/** Botones de llamada manual: emergencias del país (911/123) o el contacto
 * de emergencia (tel: nativo). */
type DialTarget = "callEmergency" | "callFamily";

const RING = 2 * Math.PI * 78;
/** Sondeo ligero del estado real de la alerta (REQ-SOS-07). */
const ACTIVE_POLL_MS = 15_000;
/** Últimas tomas reales de hasta 24 horas, con su fecha; nunca lecturas de diagnóstico. */
const SOS_VITAL_MAX_AGE_MS = 24 * 60 * 60_000;
const COUNTRY_REFRESH_MS = 60_000;

function recentVitals(samples: Partial<Record<MetricKind, HealthSample>>, now: number): SosVitalsDto | null {
  const fresh = (sample: HealthSample | undefined): sample is HealthSample => !!sample && sample.source !== "history" &&
    sample.deviceId !== "debug" && Number.isFinite(sample.ts) &&
    now - sample.ts >= 0 && now - sample.ts <= SOS_VITAL_MAX_AGE_MS && Number.isFinite(sample.value);
  const vitals: SosVitalsDto = {};
  const hr = samples.heart_rate;
  const oxygen = samples.spo2;
  const pressure = samples.blood_pressure;
  if (fresh(hr) && hr.value >= 20 && hr.value <= 300) { vitals.heartRate = Math.round(hr.value); vitals.heartRateObservedAt = new Date(hr.ts).toISOString(); }
  if (fresh(oxygen) && oxygen.value >= 50 && oxygen.value <= 100) { vitals.spo2 = Math.round(oxygen.value); vitals.spo2ObservedAt = new Date(oxygen.ts).toISOString(); }
  if (fresh(pressure) && pressure.value > 0 && pressure.value2 !== undefined && Number.isFinite(pressure.value2) && pressure.value2 > 0) {
    const bloodPressure = `${Math.round(pressure.value)}/${Math.round(pressure.value2)}`;
    if (bloodPressure.length <= 20) { vitals.bloodPressure = bloodPressure; vitals.bloodPressureObservedAt = new Date(pressure.ts).toISOString(); }
  }
  return Object.keys(vitals).length ? vitals : null;
}

const EMERGENCY_SERVICES = [
  { key: "ambulance", label: "Ambulancia", description: "Atención médica", icon: medkitOutline },
  { key: "police", label: "Policía", description: "Seguridad y protección", icon: shieldCheckmarkOutline },
  { key: "fire", label: "Bomberos", description: "Incendios y rescate", icon: flameOutline },
] as const;


export function PanicOverlay() {
  const { panicOpen, panicEntry, sosActive, closePanic, activateSos, openPanic, openPanicReview, user, showToast, flow, screen } =
    useApp();
  const { t, lang } = useI18n();
  const wearable = useWearable();
  const wearableRef = useRef(wearable);
  wearableRef.current = wearable;
  const reduce = useReducedMotion();
  const overlayRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<SosView>("protocol");
  const [helpView, setHelpView] = useState<HelpView>("medical");
  // SOS real (change sos-panic-real): flujo exclusivamente real, sin
  // simulación local. La activación SIEMPRE exige doble confirmación
  // deliberada (REQ-SOS-07: nunca auto-activación por inactividad — el
  // temporizador de 5 s se elimina).
  const [alertId, setAlertId] = useState<string | null>(null);
  /** Alerta real (POST /api/v1/sos/alerts o GET /alerts/active): fuente del
   * copy honesto — estado del canal SMS y ubicación efectiva (BUG-01). */
  const [realAlert, setRealAlert] = useState<SosAlertDto | null>(null);
  // Las acciones del contexto cambian de identidad al renderizar. Mantenerlas
  // fuera de las dependencias evita cancelar cada sondeo antes de su respuesta.
  const alertActions = useRef({ closePanic, showToast });
  alertActions.current = { closePanic, showToast };
  const [activating, setActivating] = useState(false);
  /** Cuenta regresiva 429 (segundos de Retry-After) que bloquea el orbe. */
  const [rateLimitSecs, setRateLimitSecs] = useState(0);
  /** Sondeo rápido (3 s) durante el primer minuto tras activar. */
  const [fastPoll, setFastPoll] = useState(false);
  const [detectedCountry, setDetectedCountry] = useState<EmergencyCountry | null>(null);
  const [locationAttempt, setLocationAttempt] = useState(0);
  const [locationStatus, setLocationStatus] = useState<"locating" | "located" | "unavailable" | "unsupported">("locating");
  const sharedVitals = !!realAlert?.vitals && (realAlert.vitals.heartRate != null || realAlert.vitals.spo2 != null || !!realAlert.vitals.bloodPressure);
  const [emergencyCoordinates, setEmergencyCoordinates] = useState<SosCoordinates | null>(null);
  const [emergencyDirectory, setEmergencyDirectory] = useState<EmergencyCityDirectory | null>(null);
  const [routingNow, setRoutingNow] = useState(Date.now);
  // KAN-137: cuenta regresiva de 5 s al abrir. Termina en llamada a
  // emergencias + aviso local a contactos, llamada al contacto o cancelación.
  const [countdownDone, setCountdownDone] = useState(false);
  const [remaining, setRemaining] = useState(SOS_COUNTDOWN_SECONDS);
  const countdownResolved = useRef(false);
  const inCountdown = panicOpen && panicEntry === "countdown" && !countdownDone && !sosActive;

  useEffect(() => {
    if (!panicOpen) return;
    const controller = new AbortController();
    setEmergencyDirectory(null);
    void loadEmergencyCityDirectory(controller.signal).then(directory => {
      if (!controller.signal.aborted) { setEmergencyDirectory(directory); if (directory) setRoutingNow(Date.now()); }
    });
    return () => controller.abort();
  }, [panicOpen]);

  // Overlay de emergencia custom: conserva el foco al cerrar. Los controles
  // siguen siendo componentes Ionic.
  useEffect(() => {
    if (!panicOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    return () => previous?.focus();
  }, [panicOpen]);

  useEffect(() => {
    if (!panicOpen) return;
    const frame = requestAnimationFrame(() => overlayRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [panicOpen, view]);

  const [choosingContact, setChoosingContact] = useState(false);
  const manualContacts = [
    { name: user.fam1Nombre || t("Contacto principal"), phone: normalizeEmergencyPhone(user.fam1Cel), label: t("Principal") },
    { name: user.fam2Nombre || t("Contacto opcional"), phone: normalizeEmergencyPhone(user.fam2Cel), label: t("Opcional") },
  ].filter((contact, index, all) => contact.phone && all.findIndex(other => other.phone === contact.phone) === index);
  const family = user.fam1Nombre || t("Contacto principal");
  const familyRole = user.fam1Parentesco;
  const emergencyCountry = detectedCountry;
  const emergencyNumber = emergencyCountry ? emergencyNumberForCountry(emergencyCountry) : null;
  const countryLabel = emergencyCountry === "CO" ? t("Colombia") : t("Estados Unidos");
  const emergencyRouting = useMemo(() => resolveEmergencyCityRouting(emergencyCountry, emergencyCoordinates,
    emergencyDirectory, routingNow), [emergencyCountry, emergencyCoordinates, emergencyDirectory, routingNow]);
  const hasLocalEmergencyContact = Object.values(emergencyRouting.services).some(route => route.source === "local");

  useEffect(() => {
    if (!panicOpen) return;
    const deadlines = Object.values(emergencyRouting.services).flatMap(route => route.validUntil === undefined ? [] : [route.validUntil]);
    if (!deadlines.length) return;
    const timeout = window.setTimeout(() => setRoutingNow(Date.now()), Math.max(1, Math.min(...deadlines) - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [panicOpen, emergencyRouting]);

  // El destino se elige desde el GPS, sin selector de país ni inferencias
  // por idioma/perfil. Se renueva al volver a la app y cada minuto.
  useEffect(() => {
    if (!panicOpen) return;
    let cancelled = false;
    let pending = false;
    let nativeActive = true;
    let lastAttempt = 0;
    let expiry: number | undefined;
    setDetectedCountry(null);
    setEmergencyCoordinates(null);
    const detect = (allowPrompt = false) => {
      if (cancelled || pending || !nativeActive || document.visibilityState === "hidden") return;
      pending = true;
      lastAttempt = Date.now();
      setDetectedCountry(null);
      setEmergencyCoordinates(null);
      setLocationStatus("locating");
      void getEmergencyLocation(allowPrompt).then((result) => {
        if (cancelled) return;
        setDetectedCountry(result.country);
        setEmergencyCoordinates(result.coordinates);
        setRoutingNow(Date.now());
        setLocationStatus(result.status);
      }).catch(() => {
        if (!cancelled) setLocationStatus("unavailable");
      }).finally(() => {
        pending = false;
        if (!cancelled) expiry = window.setTimeout(detect, COUNTRY_REFRESH_MS);
      });
    };
    const resume = () => {
      if (!nativeActive || document.visibilityState === "hidden" || Date.now() - lastAttempt < 5_000) return;
      window.clearTimeout(expiry);
      detect();
    };
    detect(locationAttempt > 0);
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pageshow", resume);
    const handle = Capacitor.isNativePlatform()
      ? App.addListener("appStateChange", ({ isActive }) => { nativeActive = isActive; if (isActive) resume(); }).catch(() => null) : null;
    return () => {
      cancelled = true;
      window.clearTimeout(expiry);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pageshow", resume);
      void handle?.then((listener) => listener?.remove());
    };
  }, [panicOpen, locationAttempt]);

  useEffect(() => {
    if (!panicOpen) {
      setLocationAttempt(0);
      setView("protocol");
      setHelpView("medical");
      setAlertId(null);
      setRealAlert(null);
      setActivating(false);
      setRateLimitSecs(0);
      setFastPoll(false);
      setChoosingContact(false);
      setCountdownDone(false);
      setRemaining(SOS_COUNTDOWN_SECONDS);
      countdownResolved.current = false;
    }
  }, [panicOpen]);

  // Evento global `wellness:sos` (voz, chat, IA): abre el SOS sin depender de
  // la pantalla actual. Respeta la regla de disponibilidad del botón.
  const sosTrigger = useRef({ open: openPanic, available: false, opened: panicOpen });
  sosTrigger.current = { open: openPanic, available: isSosAvailable({ flow: flow ?? "app", user }), opened: panicOpen };
  useEffect(() => {
    const onSos = () => {
      const current = sosTrigger.current;
      if (current.available && !current.opened) current.open();
    };
    window.addEventListener(SOS_EVENT, onSos);
    return () => window.removeEventListener(SOS_EVENT, onSos);
  }, []);

  // Vita solo solicita la revisión. No redirigir este evento a wellness:sos.
  useEffect(() => {
    const review = (event: Event) => {
      if (!sosTrigger.current.available || !openPanicReview) return;
      event.preventDefault();
      if (panicOpen || sosActive) return;
      setView("confirm");
      openPanicReview();
    };
    window.addEventListener(VITA_SOS_REVIEW, review);
    return () => window.removeEventListener(VITA_SOS_REVIEW, review);
  }, [openPanicReview, panicOpen, sosActive]);
  const reviewing = panicEntry === "protocol" && view === "confirm" && !sosActive;

  // Nada puede tapar el SOS: sale de la pantalla completa de un video, cierra
  // el teclado y desactiva la trampa de foco de los overlays Ionic de debajo.
  useEffect(() => {
    if (!panicOpen) return;
    if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
    let active = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    if (active instanceof HTMLElement && active.matches("input, textarea, [contenteditable='true']")) active.blur();
    const overlays = Array.from(document.querySelectorAll<HTMLElement>(
      "ion-modal, ion-popover, ion-alert, ion-action-sheet, ion-loading",
    )).filter(overlay => !overlay.classList.contains("ion-disable-focus-trap") && !overlay.classList.contains("sos-contact-sheet"));
    overlays.forEach(overlay => overlay.classList.add("ion-disable-focus-trap"));
    return () => overlays.forEach(overlay => overlay.classList.remove("ion-disable-focus-trap"));
  }, [panicOpen]);

  // REQ-SOS-07 (eliminado): ya NO existe el temporizador que activaba SOS a
  // los 5 s de inactividad. La alerta solo nace de la doble confirmación
  // (toque del orbe → pantalla de confirmación → botón afirmativo). El copy
  // de "progreso" (lit) también salió: se refleja el estado real de la
  // alerta (BUG-01), no una secuencia animada fabricada.

  // SOS real activo: sondeo ligero (15 s) para reflejar Atendida/Cancelada
  // (REQ-SOS-07) y el estado vivo de los canales (BUG-01). Una alerta que ya
  // no está activa saca al paciente de la vista de emergencia automáticamente.
  useEffect(() => {
    if (!sosActive || !panicOpen) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const alert = await fetchActiveSosAlert();
        if (cancelled) return;
        if (!alert || alert.status !== "Activa") {
          alertActions.current.closePanic();
          alertActions.current.showToast(t("Tu alerta SOS ya fue atendida."), "ok");
        } else {
          setAlertId(alert.id);
          setRealAlert(alert);
        }
      } catch {
        /* sondeo best-effort: el próximo tick reintenta */
      }
    };
    const id = window.setInterval(
      () => void poll(),
      fastPoll ? 3_000 : ACTIVE_POLL_MS,
    );
    void poll();
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [sosActive, panicOpen, t, fastPoll]);

  // Refresco rápido (3 s) durante el primer minuto tras activar: el estado
  // real de entrega (SMS/llamada) suele resolverse en segundos.
  useEffect(() => {
    if (!fastPoll) return;
    const id = window.setTimeout(() => setFastPoll(false), 60_000);
    return () => window.clearTimeout(id);
  }, [fastPoll]);

  // Cuenta regresiva del 429 (Retry-After): bloquea el orbe hasta expirar.
  useEffect(() => {
    if (rateLimitSecs <= 0) return;
    const id = window.setInterval(() => {
      setRateLimitSecs((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [rateLimitSecs]);

  /**
   * Llamada nativa (tel:): abre el marcador del teléfono con el número de
   * emergencias del país (123 en Colombia, 911 en EE. UU.) o con el número
   * del contacto de emergencia. REQ-SOS-07: abrir una llamada ya NO activa
   * SOS implícitamente. Sin número configurado se avisa y no se navega.
   */
  const startCall = (target: DialTarget, service?: EmergencyService) => {
    if (target === "callEmergency") {
      // Revalida también en el toque: una entrada caducada nunca se marca.
      const now = Date.now();
      const current = resolveEmergencyCityRouting(emergencyCountry, emergencyCoordinates, emergencyDirectory, now);
      const number = service ? current.services[service].phone : emergencyNumber;
      if (service && number !== emergencyRouting.services[service].phone) setRoutingNow(now);
      if (number) openNativeDialer(number);
      return;
    }

    if (manualContacts.length > 1) { setChoosingContact(true); return; }
    if (!openNativeDialer(manualContacts[0]?.phone)) {
      showToast(
        t("No hay un contacto de emergencia con teléfono configurado."),
        "err",
      );
    }
  };

  const auditScreen = flow && flow !== "app" ? flow : screen || "unknown";
  const dialNumber = emergencyNumber ?? FALLBACK_EMERGENCY_NUMBER;

  /**
   * Cierre de la cuenta regresiva (una sola vez por activación). Cancelar no
   * envía nada; llamar a emergencias abre `tel:` y registra el aviso local a
   * los contactos (mock, sin backend); llamar al contacto abre su marcador.
   */
  const resolveCountdown = (result: SosAuditResult) => {
    if (countdownResolved.current) return;
    countdownResolved.current = true;
    recordSosAudit(result, auditScreen);
    if (result === "cancelled") {
      closePanic();
      showToast(t("SOS cancelado. No se envió ningún aviso."), "ok");
      return;
    }
    setCountdownDone(true);
    setHelpView("medical");
    if (result === "called_contact") {
      startCall("callFamily");
      return;
    }
    let opened = false;
    try {
      opened = openNativeDialer(dialNumber);
    } catch {
      // El sistema puede rechazar el enlace tel:.
    }
    recordSosContactNotice(manualContacts.length);
    if (!opened) {
      showToast(t("No se pudo abrir el marcador. Marca el {number} desde tu teléfono.", { number: dialNumber }), "err");
    } else {
      showToast(t("No se envió ninguna alerta a tus contactos."), "info");
    }
  };
  const resolveCountdownRef = useRef(resolveCountdown);
  resolveCountdownRef.current = resolveCountdown;

  // Plazo absoluto (no una cadena de timeouts): no se retrasa si el hilo se
  // ocupa o la app pasa un instante a segundo plano.
  useEffect(() => {
    if (!inCountdown) return;
    const deadline = Date.now() + SOS_COUNTDOWN_SECONDS * 1000;
    const id = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(left);
      if (left > 0) return;
      window.clearInterval(id);
      resolveCountdownRef.current("called_911");
    }, 200);
    return () => window.clearInterval(id);
  }, [inCountdown]);

  /**
   * Confirmación deliberada (segundo paso de la doble confirmación):
   * GPS best-effort → activación real en el backend → estado visual
   * "SOS ACTIVO". Los errores del backend se presentan sin bloquear el
   * protocolo visual.
   */
  const confirmActivation = async () => {
    setView("protocol");
    if (activating || sosActive || rateLimitSecs > 0) return;
    setActivating(true);
    try {
      const coords = await getCoordinatesBestEffort({ allowPrompt: false });
      const current = wearableRef.current;
      const vitals = current.info.wearing !== false
        ? recentVitals(current.samples, Date.now()) : null;
      const alert: SosAlertDto = await activateSosAlert(coords, vitals);
      // AWA-170: solo el recuento; ninguna ubicación, contacto ni lectura viaja a la analítica.
      recordPilotEvent({ name: "sos_activado" }, `sos:${alert.id}`);
      setAlertId(alert.id);
      // La respuesta real del backend alimenta el copy (BUG-01):
      // smsChannelStatus + location deciden qué se puede afirmar.
      setRealAlert(alert);
      setFastPoll(true);
      activateSos();
    } catch (err) {
      if (err instanceof SosServiceError) {
        if (err.status === 429) {
          const secs = err.retryAfterSeconds ?? 60;
          setRateLimitSecs(secs);
          showToast(
            t("Límite de alertas alcanzado. Espera {seconds} s.", {
              seconds: String(secs),
            }),
            "err",
          );
        } else if (err.status === 409) {
          // Ya existe una alerta activa: adoptarla en vez de fallar. El aviso
          // (llamada/SMS) ya se disparó al crearla; para re-notificar hay que
          // cancelarla con "Estoy bien" y activar de nuevo.
          const active = await fetchActiveSosAlert();
          if (active) {
            setAlertId(active.id);
            setRealAlert(active);
            setFastPoll(true);
            activateSos();
            showToast(
              t(
                "Ya tenías una alerta SOS activa. Mostrándola; pulsa Estoy bien para cancelarla.",
              ),
              "ok",
            );
          } else {
            showToast(localizedError(err, { t, lang }, "No se pudo enviar la alerta. Intenta de nuevo."), "err");
          }
        } else {
          showToast(localizedError(err, { t, lang }, "No se pudo enviar la alerta. Intenta de nuevo."), "err");
        }
      } else {
        showToast(t("No se pudo enviar la alerta. Intenta de nuevo."), "err");
      }
    } finally {
      setActivating(false);
    }
  };

  /** "Estoy bien": cancela la alerta real si existe (best-effort) y cierra. */
  const imOk = () => {
    if (alertId) {
      void cancelSosAlert(alertId).catch(() => {
        /* la alerta real se atiende igual; el cierre local no depende de esto */
      });
    }
    closePanic();
    showToast(t("Alerta cancelada. Quédate en observación."), "ok");
  };

  const ringPct = sosActive ? 1 : 0;

  // ── Copy honesto según el estado REAL de la alerta (BUG-01) ────────────────
  // Fuente: respuesta de POST /api/v1/sos/alerts y sondeo de GET /alerts/active.
  const smsStatus = realAlert?.smsChannelStatus ?? null;
  const smsSent = smsStatus === "Enviado";
  // Degradación: canal reportado distinto de Enviado/Pendiente (Fallido,
  // Timeout, NoConfigurado). Sin afirmar entrega ni GPS.
  const smsDegraded =
    !!smsStatus && smsStatus !== "Enviado" && smsStatus !== "Pendiente";
  const voiceStatus = realAlert?.voiceChannelStatus ?? null;
  const voiceSent = voiceStatus === "Enviado";
  // Mismo criterio para el canal de voz: distinto de Enviado/Pendiente.
  const voiceDegraded =
    !!voiceStatus &&
    voiceStatus !== "Enviado" &&
    voiceStatus !== "Pendiente";
  /** Correo al contacto: canal opcional. SinDestino = no hay correo (no se envía). */
  const emailStatus = realAlert?.emailChannelStatus ?? null;
  /** Al menos un canal de contacto (voz o SMS) confirmó entrega. */
  const contactSent = voiceSent || smsSent;
  /** Algún canal de contacto degradó y ninguno confirmó entrega. */
  const contactDegraded = voiceDegraded || smsDegraded;
  const locationShared = realAlert?.location != null;

  const hasRecipientDetails = Boolean(realAlert?.recipients?.length);
  const activeCopy = hasRecipientDetails
    ? t("Tu SOS está activo. Aquí puedes seguir los avisos a tus contactos.")
    : voiceSent && smsSent
    ? t("Llamada y SMS enviados a tu contacto de emergencia.")
    : voiceSent
      ? t("Llamada realizada a tu contacto de emergencia.")
      : smsSent
        ? t("SMS enviado a tu contacto de emergencia.")
        : contactDegraded
          ? t(
              "Alerta registrada para tu equipo de bienestar. Canal de contacto no disponible en este momento.",
            )
          : t("Alerta registrada para tu equipo de bienestar.");
  const locationCopy = locationShared
    ? t("Tu ubicación fue compartida con tu equipo.")
    : t("Sin ubicación en esta alerta.");

  /** Duración de llamada en formato m:ss (65 → "1:05"). */
  const formatDuration = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = Math.max(0, Math.floor(seconds % 60));
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  /** Estado de entrega por canal: refleja lo reportado por el backend. */
  const deliveryLabel = (
    status: string | null,
    okLabel: string,
    deliveryStatus?: string | null,
    answeredBy?: string | null,
    durationSeconds?: number | null,
  ) => {
    // Entrega real reportada por Twilio (statusCallback), tiene prioridad
    // sobre el estado de aceptación del envío.
    if (deliveryStatus === "delivered") return t("Entregado");
    if (deliveryStatus === "undelivered") return t("No entregado");
    if (deliveryStatus === "completed") {
      if (answeredBy === "machine_start") return t("Buzón de voz");
      const label = t("Contestada");
      return durationSeconds && durationSeconds > 0
        ? `${label} · ${formatDuration(durationSeconds)}`
        : label;
    }
    if (deliveryStatus === "no-answer") return t("No contestada");
    if (deliveryStatus === "busy") return t("Ocupado");
    if (deliveryStatus === "canceled") return t("Cancelada");
    if (deliveryStatus === "failed") return t("Falló");
    if (status === "Enviado") return okLabel;
    if (status === "SinDatos") return t("Sin datos");
    if (!status) return t("Pendiente");
    if (status === "Pendiente") return t("Enviando…");
    if (status === "SinDestino") return t("Sin correo registrado");
    if (status === "NoConfigurado") return t("No disponible");
    if (status === "Timeout") return t("Sin respuesta");
    return t("Falló");
  };
  const deliveryRows = [
    {
      key: "voice",
      ico: call,
      title: t("Llamada al contacto"),
      status: voiceStatus,
      okLabel: t("Realizada"),
      deliveryStatus: realAlert?.voiceCallStatus ?? null,
      answeredBy: realAlert?.voiceAnsweredBy ?? null,
      durationSeconds: realAlert?.voiceDurationSeconds ?? null,
    },
    {
      key: "sms",
      ico: chatbubbles,
      title: t("SMS al contacto"),
      status: smsStatus,
      okLabel: t("Enviado"),
      deliveryStatus: realAlert?.smsDeliveryStatus ?? null,
      answeredBy: null,
      durationSeconds: null,
    },
    {
      key: "email",
      ico: mailOutline,
      title: t("Correo al contacto"),
      // Backend viejo (sin emailChannelStatus en el DTO): "Sin datos" en vez
      // de un falso "Pendiente" — el correo pudo haberse enviado igual.
      status: emailStatus ?? "SinDatos",
      okLabel: t("Enviado"),
      deliveryStatus: null,
      answeredBy: null,
      durationSeconds: null,
    },
    {
      key: "push",
      ico: people,
      title: t("Equipo de bienestar"),
      status: realAlert?.pushChannelStatus ?? null,
      deliveryStatus: null,
      answeredBy: null,
      durationSeconds: null,
      okLabel: t("Notificado"),
    },
  ];

  const rows: {
    key: string;
    ico: string;
    title: string;
    sub: string;
    tone: string;
    /** El check solo se muestra cuando el estado REAL lo respalda. */
    on: boolean;
  }[] = [
    {
      key: "fam",
      ico: people,
      title: family,
      sub: voiceSent && smsSent
        ? t("Llamada y SMS enviados")
        : voiceSent
          ? t("Llamada realizada")
          : smsSent
            ? t("SMS enviado")
            : sosActive && contactDegraded
              ? t("Canal de contacto no disponible en este momento")
              : manualContacts.length ? familyRole || t("Tu contacto de confianza") : t("Añade un contacto en tu perfil"),
      tone: "ice",
      on: contactSent,
    },
    {
      key: "doc",
      ico: pulse,
      title: t("Equipo de bienestar"),
      sub:
        sosActive
          ? hasRecipientDetails
            ? deliveryLabel(realAlert?.pushChannelStatus ?? "SinDatos", t("Notificado"))
            : t("Alerta registrada para tu equipo de bienestar")
          : t("Médico de cabecera"),
      tone: "blue",
      on: realAlert?.pushChannelStatus === "Enviado",
    },
    {
      key: "gps",
      ico: location,
      title: t("Ubicación GPS"),
      sub: sosActive ? locationCopy : t("Se comparte al activar"),
      tone: "teal",
      on: locationShared,
    },
    {
      key: "vit",
      ico: heart,
      title: t("Datos de emergencia"),
      sub: sosActive && sharedVitals
        ? t("Últimas lecturas registradas compartidas")
        : t("Sin lecturas disponibles para esta alerta"),
      tone: "org",
      on: sosActive && sharedVitals,
    },
  ];

  const networkRows = [
    rows[1],
    rows[0],
    ...(user.fam2Nombre?.trim() || user.fam2Cel?.trim() ? [{
      key: "secondary",
      ico: people,
      title: user.fam2Nombre?.trim() || t("Contacto opcional"),
      sub: sosActive
        ? t("Sin confirmación de envío")
        : [t("Contacto opcional"), user.fam2Parentesco].filter(Boolean).join(" · "),
      tone: "ice",
      // Los estados de entrega confirmados vienen de recipients, no del perfil.
      on: false,
    }] : []),
  ];

  return (
    <MotionConfig reducedMotion="user">
      <IonActionSheet cssClass="sos-contact-sheet" isOpen={panicOpen && choosingContact} header={t("¿A quién quieres llamar?")} onDidDismiss={() => setChoosingContact(false)} buttons={[
        ...manualContacts.map(contact => ({ text: `${contact.name} · ${contact.label}`, icon: call, handler: () => { openNativeDialer(contact.phone); } })),
        { text: t("Cancelar"), role: "cancel" },
      ]} />
      <AnimatePresence>
        {panicOpen && (
          <motion.div
            ref={overlayRef}
            role="dialog"
            aria-modal="true"
            aria-label={t("Asistencia de emergencia SOS")}
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key !== "Tab") return;
              const buttons = Array.from(
                overlayRef.current?.querySelectorAll("ion-button") ?? [],
              ).filter(
                (button) =>
                  !button.disabled && button.getClientRects().length > 0,
              );
              const first = buttons[0];
              const last = buttons[buttons.length - 1];
              const active = document.activeElement;
              if (
                event.shiftKey &&
                (active === first || active === overlayRef.current)
              ) {
                event.preventDefault();
                last?.shadowRoot?.querySelector("button")?.focus();
              } else if (!event.shiftKey && active === last) {
                event.preventDefault();
                first?.shadowRoot?.querySelector("button")?.focus();
              }
            }}
            className={`overlay overlay-panic sos-screen sos-modern sos-reference ${view === "protocol" ? "is-protocol" : ""} ${inCountdown ? "is-countdown" : ""} ${sosActive ? "is-hot" : ""}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28 }}
          >
            <header className="sos-topbar">
              {inCountdown ? (
                <strong className="sos-countdown-title"><IonIcon icon={medkit} aria-hidden="true" />SOS</strong>
              ) : <>
              <BrandWordmark className="sos-brand" calm />
              <div className="sos-greeting"><h1>{t('Hola, {nombre}', { nombre: user.nombre || t('Persona') })}</h1><p>{t('Tu salud es nuestra prioridad')}</p></div>
              </>}
              <IonButton
                fill="clear"
                className="sos-top-close"
                onClick={inCountdown ? () => resolveCountdown("cancelled") : reviewing ? closePanic : imOk}
                aria-label={
                  inCountdown ? t("Cancelar SOS") : sosActive ? t("Estoy bien") : t("Cancelar activación")
                }
              >
                <IonIcon icon={close} slot="start" />
                {sosActive ? t("Cerrar") : t("Cancelar")}
              </IonButton>
            </header>
            {view === "protocol" && !inCountdown && (
              <div className="sos-help-switch">
                <IonSegment
                  value={helpView}
                  aria-label={t("Tipo de ayuda")}
                  onIonChange={(event) => {
                    const next = event.detail.value;
                    if (next !== "medical" && next !== "services") return;
                    setHelpView(next);
                    if (scrollRef.current) scrollRef.current.scrollTop = 0;
                  }}
                >
                  <IonSegmentButton id="sos-medical-tab" value="medical" aria-controls="sos-medical-panel">
                    <IonLabel>{t("Mi equipo")}</IonLabel>
                  </IonSegmentButton>
                  <IonSegmentButton id="sos-services-tab" value="services" aria-controls="sos-services-panel">
                    <IonLabel>{t("Emergencias")}</IonLabel>
                  </IonSegmentButton>
                </IonSegment>
              </div>
            )}
            {view !== "protocol" && !inCountdown && (            <div className="sos-demo-note">
              <IonIcon icon={informationCircleOutline} aria-hidden="true" />
              <span>
                {t(
                  "La entrega de avisos depende de cada canal.",
                )}
              </span>
            </div>)}

            <AnimatePresence initial={false}>
              {inCountdown ? (
                <motion.div
                  key="countdown"
                  className="sos-protocol sos-countdown"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                >
                  <div className="sos-scroll-body">
                    <section className="sos-alert-card">
                      <header className="sos-head">
                        <IonBadge className="sos-live on">{t("CUENTA ATRÁS")}</IonBadge>
                        <p>{t("Marcador de emergencias")}</p>
                      </header>
                      <div className="sos-orb-wrap">
                        <span className="sos-ripple r1" aria-hidden="true" />
                        <span className="sos-ripple r2" aria-hidden="true" />
                        <svg className="sos-count-ring" viewBox="0 0 180 180" aria-hidden="true">
                          <circle cx="90" cy="90" r="78" className="sos-count-track" />
                          <circle
                            cx="90"
                            cy="90"
                            r="78"
                            className="sos-count-fill"
                            strokeDasharray={RING}
                            strokeDashoffset={RING * (1 - remaining / SOS_COUNTDOWN_SECONDS)}
                            transform="rotate(-90 90 90)"
                          />
                        </svg>
                        <span className="sos-orb sos-countdown-orb" aria-hidden="true">
                          <span className="sos-orb-content">
                            <b data-testid="sos-countdown-seconds">{remaining}</b>
                            <small>{t("segundos")}</small>
                          </span>
                        </span>
                      </div>
                      <div className="sos-copy" role="alert" aria-live="assertive" aria-atomic="true">
                        <h1>{t("Se abrirá el marcador del {number} en {seconds}", { number: dialNumber, seconds: `${remaining} s` })}</h1>
                        <p>
                          {t("Esta llamada no envía alertas a tus contactos.")}
                        </p>
                      </div>
                    </section>
                    <dl className="sos-context">
                      <div>
                        <dt><IonIcon icon={people} aria-hidden="true" />{t("Contacto de emergencia")}</dt>
                        <dd>{manualContacts.length
                          ? manualContacts.map(contact => contact.name).join(", ")
                          : t("No hay contactos de emergencia para avisar.")}</dd>
                      </div>
                      <div>
                        <dt><IonIcon icon={location} aria-hidden="true" />{t("Ubicación GPS")}</dt>
                        <dd>{detectedCountry
                          ? [emergencyRouting.city?.name, countryLabel].filter(Boolean).join(", ")
                          : locationStatus === "locating" ? t("Buscando servicios según tu ubicación…") : t("Sin ubicación")}</dd>
                      </div>
                    </dl>
                  </div>
                  <footer className="sos-action-dock">
                    <div className="sos-actions">
                      <IonButton
                        className="bt sos-act-911"
                        aria-label={t("Llamar a emergencias ({number})", { number: dialNumber })}
                        data-vita-sos="call"
                        onClick={() => resolveCountdown("called_911")}
                      >
                        <IonIcon icon={call} slot="start" />
                        {t("Llamar a emergencias ({number})", { number: dialNumber })}
                      </IonButton>
                      <IonButton
                        className="bt sos-act-fam"
                        aria-label={t("Llamar a mi contacto")}
                        data-vita-sos="call"
                        disabled={!manualContacts.length}
                        onClick={() => resolveCountdown("called_contact")}
                      >
                        <IonIcon icon={people} slot="start" />
                        {t("Llamar a mi contacto")}
                      </IonButton>
                    </div>
                    <IonButton
                      expand="block"
                      className="bt sos-act-ok"
                      aria-label={t("Cancelar SOS")}
                      onClick={() => resolveCountdown("cancelled")}
                    >
                      <IonIcon icon={close} slot="start" />
                      {t("Cancelar")}
                    </IonButton>
                  </footer>
                </motion.div>
              ) : view !== "confirm" ? (
                <motion.div
                  key="protocol"
                  className="sos-protocol"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                >
                  <div className="sos-scroll-body" ref={scrollRef}>
                    <div id="sos-medical-panel" className="sos-help-panel" role="tabpanel" aria-labelledby="sos-medical-tab" hidden={helpView !== "medical"}>
                    <section className="sos-alert-card">
                      <header className="sos-head">
                        <IonBadge
                          className={`sos-live ${sosActive ? "on" : ""}`}
                        >
                          {sosActive ? t("SOS ACTIVO") : t("PROTOCOLO ARMADO")}
                        </IonBadge>
                        <p>
                          {sosActive
                            ? t("Protocolo de emergencia")
                            : t("Toca el botón para activar, luego confirma")}
                        </p>
                      </header>

                      <div className="sos-orb-wrap">
                        <span className="sos-ripple r1" aria-hidden="true" />
                        <span className="sos-ripple r2" aria-hidden="true" />
                        <svg
                          className="sos-count-ring"
                          viewBox="0 0 180 180"
                          aria-hidden="true"
                        >
                          <circle
                            cx="90"
                            cy="90"
                            r="78"
                            className="sos-count-track"
                          />
                          <motion.circle
                            cx="90"
                            cy="90"
                            r="78"
                            className="sos-count-fill"
                            strokeDasharray={RING}
                            animate={{ strokeDashoffset: RING * (1 - ringPct) }}
                            transition={{
                              duration: reduce ? 0 : sosActive ? 0.4 : 0.95,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                            transform="rotate(-90 90 90)"
                          />
                        </svg>
                        <IonButton
                          type="button"
                          className={`sos-orb ${sosActive ? "hot" : ""}`}
                          onClick={() => !sosActive && setView("confirm")}
                          disabled={
                            sosActive || activating || rateLimitSecs > 0
                          }
                          aria-label={
                            sosActive
                              ? t("SOS activado")
                              : rateLimitSecs > 0
                                ? t("Espera {seconds} segundos para activar", {
                                    seconds: String(rateLimitSecs),
                                  })
                                : t("Activar SOS ahora")
                          }
                        >
                          <span className="sos-orb-content">
                            {sosActive ? (
                              <IonIcon icon={medkit} aria-hidden="true" />
                            ) : rateLimitSecs > 0 ? (
                              <IonIcon icon={hourglass} aria-hidden="true" />
                            ) : (
                              <><IonIcon icon={medkit} aria-hidden="true" /><b>SOS</b></>
                            )}
                            <small>
                              {sosActive
                                ? "SOS"
                                : rateLimitSecs > 0
                                  ? `${rateLimitSecs}s`
                                  : t("Activar ahora")}
                            </small>
                          </span>
                        </IonButton>
                      </div>

                      <div className="sos-copy">
                        <h1 aria-live="polite">
                          {sosActive
                            ? t("Protocolo activado")
                            : t("Estamos para ayudarte")}
                        </h1>
                        <p>
                          {sosActive
                            ? `${activeCopy} ${locationCopy}`
                            : t(
                                "Toca SOS y confirma para solicitar ayuda a tus contactos registrados y a tu equipo de bienestar.",
                              )}
                        </p>
                      </div>
                    {countdownDone && !sosActive && (
                      <div className="sos-demo-note" role="status">
                        <IonIcon icon={informationCircleOutline} aria-hidden="true" />
                        <span>{t("No se envió ninguna alerta a tus contactos.")}</span>
                      </div>
                    )}
                    {sosActive && (
                      <div className="sos-delivery">
                        <div className="sos-delivery-head">
                          <small>{t("ESTADO DE LA ENTREGA")}</small>
                          <h2>{t(hasRecipientDetails ? "Contactos y equipo de bienestar" : "Confirmación de canales")}</h2>
                        </div>
                        {hasRecipientDetails && <p className="sos-delivery-contact-count"><strong>{t(realAlert!.recipients!.length === 1 ? "{count} contacto incluido" : "{count} contactos incluidos", { count: String(realAlert!.recipients!.length) })}</strong><span>{t("Consulta abajo el estado de cada contacto.")}</span></p>}
                        <ul className="sos-delivery-list">
                          {deliveryRows.filter(row => !hasRecipientDetails || row.key === "push").map((d) => {
                            const label = deliveryLabel(
                              d.status,
                              d.okLabel,
                              d.deliveryStatus,
                              d.answeredBy,
                              d.durationSeconds,
                            );
                            const isVoicemail =
                              d.deliveryStatus === "completed" &&
                              d.answeredBy === "machine_start";
                            // Sin estados "esperando": si el canal ya se
                            // despachó, se muestra como realizado aunque el
                            // callback tarde (esto es una emergencia).
                            const finalNegative =
                              d.deliveryStatus === "no-answer" ||
                              d.deliveryStatus === "busy" ||
                              d.deliveryStatus === "canceled" ||
                              d.deliveryStatus === "failed" ||
                              d.deliveryStatus === "undelivered";
                            const okDelivery =
                              !isVoicemail &&
                              !finalNegative &&
                              (d.deliveryStatus === "delivered" ||
                                d.deliveryStatus === "completed" ||
                                d.status === "Enviado");
                            const pendingDelivery =
                              isVoicemail ||
                              !d.status ||
                              d.status === "Pendiente" ||
                              // Sin correo registrado no es fallo: neutro.
                              d.status === "SinDestino" ||
                              // Backend sin el campo de correo: tampoco es fallo.
                              d.status === "SinDatos";
                            const tone = hasRecipientDetails && d.status === "NoConfigurado"
                              ? "unavailable"
                              : okDelivery
                              ? "ok"
                              : pendingDelivery
                                ? "pending"
                                : "bad";
                            return (
                              <li
                                key={d.key}
                                className={`sos-delivery-row ${tone}`}
                              >
                                <IonIcon icon={d.ico} aria-hidden="true" />
                                <span>{d.title}</span>
                                <b>{label}</b>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                    </section>

                    <section className="sos-network">
                      <div className="sos-section-heading">
                        <div>
                          <h2>{t("Tus contactos de emergencia")}</h2>
                        </div>
                        <IonIcon icon={people} aria-hidden="true" />
                      </div>
                      <IonList className="sos-feed" lines="none">
                        {(realAlert?.recipients?.length ? networkRows.filter(row => row.key === "doc") : networkRows).map((r) => {
                          // BUG-01: el check refleja el estado REAL del canal,
                          // no una secuencia animada (r.on lo decide).
                          const on = r.on;
                          return (
                            <IonItem
                              key={r.key}
                              className={`sos-feed-row tone-${r.tone} ${on ? "on" : ""}`}
                            >
                              <span slot="start" className="sos-feed-ico">
                                <IonIcon icon={r.ico} aria-hidden="true" />
                              </span>
                              <IonLabel>
                                <strong>{r.title}</strong>
                                <small>{r.sub}</small>
                              </IonLabel>
                              <IonIcon
                                className="sos-row-status"
                                slot="end"
                                icon={
                                  on ? checkmarkCircle : shieldCheckmarkOutline
                                }
                                aria-label={
                                  on ? t("Notificado") : t("En espera")
                                }
                              />
                            </IonItem>
                          );
                        })}
                      </IonList>
                      {hasRecipientDetails && <div className="sos-contact-deliveries">
                        {realAlert!.recipients!.map(recipient => {
                          const primary = recipient.contactOrder === 0;
                          const channels = [
                            { key: "voice", icon: call, title: t("Llamada"), status: recipient.voiceChannelStatus, delivery: recipient.voiceCallStatus, accepted: t("Llamada solicitada") },
                            { key: "sms", icon: chatbubbles, title: "SMS", status: recipient.smsChannelStatus, delivery: recipient.smsDeliveryStatus, accepted: t("Aceptado por el proveedor") },
                            { key: "email", icon: mailOutline, title: t("Correo"), status: recipient.emailChannelStatus ?? "SinDatos", delivery: null, accepted: t("Enviado") },
                          ];
                          return <IonCard key={recipient.id} className={`emergency-contact-card sos-contact-delivery ${primary ? "emergency-contact-card-primary" : "emergency-contact-card-optional"}`}>
                            <IonCardContent>
                              <div className="emergency-contact-card-heading">
                                <span className="emergency-contact-card-icon"><IonIcon icon={primary ? personOutline : peopleOutline} aria-hidden="true" /></span>
                                <div className="emergency-contact-card-title"><h3>{t(primary ? "Contacto principal" : "Contacto opcional")}</h3></div>
                                <IonBadge className={primary ? "emergency-contact-required" : "emergency-contact-optional-badge"}>{t(primary ? "Obligatorio" : "Opcional")}</IonBadge>
                              </div>
                              <dl className="sos-contact-channel-list">
                                {channels.map(channel => {
                                  const failed = ["no-answer", "busy", "canceled", "failed", "undelivered"].includes(channel.delivery ?? "") || ["Fallido", "Timeout"].includes(channel.status);
                                  const unavailable = ["SinDestino", "SinDatos", "NoConfigurado"].includes(channel.status);
                                  const confirmed = ["delivered", "completed"].includes(channel.delivery ?? "") || (channel.key === "email" && channel.status === "Enviado");
                                  const tone = failed ? "bad" : unavailable ? "unavailable" : confirmed ? "ok" : "pending";
                                  const label = channel.delivery === "completed" ? t("Finalizada") : deliveryLabel(channel.status, channel.accepted, channel.delivery);
                                  return <div key={channel.key} className={`sos-contact-channel ${tone}`}><dt><IonIcon icon={channel.icon} aria-hidden="true" />{channel.title}</dt><dd>{label}</dd></div>;
                                })}
                              </dl>
                            </IonCardContent>
                          </IonCard>;
                        })}
                      </div>}

                      <div className="sos-actions sos-contact-actions">
                      <IonButton
                        className="bt sos-act-fam"
                        aria-label={t("Llamar familiar")}
                        onClick={() => startCall("callFamily")}
                      >
                        <IonIcon icon={people} slot="start" />
                        {t("Llamar familiar")}
                      </IonButton>
                    </div>
                    </section>

                    <section className="sos-shared">
                      <div className="sos-section-heading">
                        <div>
                          <small>{t("CONTEXTO DE LA ALERTA")}</small>
                          <h2>{t("Información compartida")}</h2>
                        </div>
                        <IonIcon
                          icon={shieldCheckmarkOutline}
                          aria-hidden="true"
                        />
                      </div>
                      <div className="sos-data-grid">
                        {rows.slice(2).map((row) => (
                          <article
                            key={row.key}
                            // BUG-01: encendido solo con respaldo real (GPS).
                            className={`sos-data-card ${row.on ? "on" : ""}`}
                          >
                            <IonIcon icon={row.ico} aria-hidden="true" />
                            <h3>{row.title}</h3>
                            <p>{row.sub}</p>
                          </article>
                        ))}
                      </div>
                    </section>
                    </div>
                    <section id="sos-services-panel" className="sos-services sos-help-panel" role="tabpanel" aria-labelledby="sos-services-tab" hidden={helpView !== "services"}>
                      <div className="sos-section-heading">
                        <div>
                          <small>{t("LLAMAR A EMERGENCIAS")}</small>
                          <h2 id="sos-services-title">{t("¿Qué ayuda necesitas?")}</h2>
                        </div>
                        <IonIcon icon={call} aria-hidden="true" />
                      </div>
                      <p className="sos-country-status" role="status" aria-live="polite">
                        <IonIcon icon={location} aria-hidden="true" />
                        {detectedCountry
                          ? emergencyRouting.city
                            ? t("Ubicación del dispositivo: {ciudad}, {pais}", { ciudad: emergencyRouting.city.name, pais: countryLabel })
                            : t("Ubicación del dispositivo: {pais}", { pais: countryLabel })
                          : locationStatus === "locating"
                            ? t("Buscando servicios según tu ubicación…")
                            : locationStatus === "unsupported"
                              ? t("No hay una línea disponible para esta ubicación. Puedes llamar a tus contactos.")
                              : t("Activa la ubicación para elegir la línea de emergencia de tu zona.")}
                      </p>
                      {!detectedCountry && locationStatus !== "locating" && (
                        <IonButton fill="clear" className="sos-location-retry" onClick={() => setLocationAttempt(attempt => attempt + 1)}>
                          {t("Reintentar ubicación")}
                        </IonButton>
                      )}
                      <div className="sos-service-actions" role="group" aria-label={t("Servicios de emergencia")}>
                        {EMERGENCY_SERVICES.map((service) => {
                          const route = emergencyRouting.services[service.key];
                          return (
                          <IonButton
                            key={service.key}
                            fill="solid"
                            className={`sos-service-action service-${service.key}`}
                            data-emergency-service={service.key}
                            data-vita-sos="call"
                            data-route-source={route.source}
                            disabled={!route.phone}
                            aria-label={t("Llamar: {servicio}", { servicio: t(service.label) })}
                            onClick={() => startCall("callEmergency", service.key)}
                          >
                            <span className="sos-service-content">
                              <span className="sos-service-symbol"><IonIcon icon={service.icon} aria-hidden="true" /></span>
                              <span className="sos-service-copy"><strong>{t(service.label)}</strong><span>{t(service.description)}</span></span>
                              <span className="sos-service-dial"><IonIcon icon={call} aria-hidden="true" /><b>{t("Llamar")}</b></span>
                            </span>
                          </IonButton>
                        )})}
                      </div>
                      <p className="sos-services-note sos-city-routing-note">
                        {hasLocalEmergencyContact && emergencyRouting.city
                          ? t("Elegimos la línea de tu zona. Si te atiende una central, indica qué ayuda necesitas.")
                          : t("La central de emergencias te orientará. Indica si necesitas ambulancia, policía o bomberos.")}
                      </p>
                      {hasLocalEmergencyContact && emergencyNumber && (
                        <IonButton fill="outline" expand="block" className="sos-national-fallback" aria-label={t("Llamar a la central de emergencias")} onClick={() => startCall("callEmergency")}>
                          <IonIcon slot="start" icon={call} />{t("Si no responde, llamar a la central")}
                        </IonButton>
                      )}
                      <p className="sos-services-separate">{t("Estas llamadas son independientes de la alerta a tu contacto y equipo de bienestar.")}</p>
                    </section>
                  </div>

                  <footer className="sos-action-dock">
                    <IonButton
                      expand="block"
                      className="bt sos-act-ok"
                      onClick={imOk}
                      aria-label={
                        sosActive ? t("Estoy bien") : t("Cancelar activación")
                      }
                    >
                      <IonIcon
                        icon={sosActive ? checkmarkCircle : close}
                        slot="start"
                      />
                      {sosActive ? t("Estoy bien") : t("Cancelar activación")}
                    </IonButton>
                  </footer>
                </motion.div>
              ) : (
                <motion.div
                  key="confirm"
                  className="sos-protocol"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                >
                  <div className="sos-scroll-body">
                    <section className="sos-alert-card">
                      <header className="sos-head">
                        <IonBadge className="sos-live on">
                          {t("CONFIRMACIÓN")}
                        </IonBadge>
                        <p>{t("Paso 2 de 2")}</p>
                      </header>
                      <div className="sos-copy">
                        <h1 aria-live="polite">
                          {t("¿Activar tu alerta SOS real?")}
                        </h1>
                        <p>
                          {t(
                            "Se enviará una alerta a tus contactos registrados y a tu equipo médico, con tu ubicación si la compartes.",
                          )}
                        </p>
                      </div>
                    </section>
                    <IonNote className="sos-location-disclosure">
                      <p>{t("Si compartes tu ubicación, enviaremos el punto GPS a Amazon Location para obtener una dirección aproximada y avisar a tus contactos. Si no se puede obtener la dirección, se compartirá el mapa.")}</p>
                      <IonButton
                        fill="outline"
                        disabled={locationStatus === "locating"}
                        onClick={() => setLocationAttempt(attempt => attempt + 1)}
                      >
                        {t("Usar ubicación en esta alerta")}
                      </IonButton>
                      <IonButton
                        fill="clear"
                        className="sos-location-sources"
                        onClick={() => {
                          void Browser.open({ url: "https://docs.aws.amazon.com/location/latest/developerguide/data-attribution.html" })
                            .catch(() => showToast(t("No pudimos abrir las fuentes de ubicación. Intenta de nuevo."), "err"));
                        }}
                      >
                        {t("Fuentes de ubicación")}
                      </IonButton>
                    </IonNote>
                  </div>
                  <footer className="sos-action-dock">
                    <div className="sos-actions">
                      <IonButton
                        className="bt sos-act-911"
                        aria-label={t("Sí, activar mi SOS")}
                        data-vita-sos="alert"
                        onClick={() => void confirmActivation()}
                        disabled={activating}
                      >
                        <IonIcon icon={checkmarkCircle} slot="start" />
                        {activating ? t("Enviando…") : t("Sí, activar mi SOS")}
                      </IonButton>
                      <IonButton
                        className="bt sos-act-fam"
                        aria-label={t("No, volver")}
                        onClick={reviewing ? closePanic : () => setView("protocol")}
                        disabled={activating}
                      >
                        <IonIcon icon={close} slot="start" />
                        {t("No, volver")}
                      </IonButton>
                    </div>
                  </footer>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
