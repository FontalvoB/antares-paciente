import { hasSessionActivity, useSessionActivity } from "../features/live-activity/useSessionActivity";
import { ModuleHeading } from "../components/shell/ModuleHeading";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  IonActionSheet, IonAlert, IonBadge, IonButton, IonIcon, IonModal, IonSegment, IonSegmentButton,
  IonSkeletonText, IonSpinner, IonContent,
} from "@ionic/react";
import {
  addOutline, calendarOutline, cameraOutline, clipboardOutline, cubeOutline, warningOutline, sunnyOutline, partlySunnyOutline, moonOutline, checkmarkCircleOutline, closeOutline, flaskOutline,
  createOutline, leafOutline, medicalOutline, pauseOutline, playOutline,
  alarmOutline, listOutline, pulseOutline, refreshOutline, timeOutline,
} from "ionicons/icons";
import { Capacitor } from "@capacitor/core";
import medicationArtwork from "../assets/quick-access/medications.png";
import { captureMedicationLabel, matchesMedicationLabel } from "../services/media/medication-label";
import { FoodPhotoStage } from "../components/nutrition/FoodPhotoStage";
import { Screen, Scroll } from "../components/Screen";
import {PatientMedicationInventory} from "../components/medications/PatientMedicationInventory";
import { PrnSection } from "../components/medications/PrnSection";
import { MedicationForm } from "../components/medications/MedicationForm";
import { MedicationReminderSettings } from "../components/medications/MedicationReminderSettings";
import { PatientMedicationHistory } from "../components/medications/PatientMedicationHistory";
import {PatientMedicationEffects} from "../components/medications/PatientMedicationEffects";
import { useApp } from "../context/AppContext";
import { useMotionPrefs } from "../hooks/useMotionPrefs";
import { useI18n } from "../i18n/I18nContext";
import { fetchMyInventory, isLowMedicationStock } from "../utils/medicationMonitoringApi";
import { useMedicationLiveRefresh } from "../hooks/useDailyMedications";
import { useMedicationCapabilities } from "../hooks/useMedicationCapabilities";
import { ApiError } from "../utils/apiClient";
import { getAccessToken } from "../utils/authApi";
import { sessionUserId } from "../utils/sessionIdentity";
import { formatDateForDisplay, toLocalISODate } from "../utils/dates";
import {
  createMedicationRequestId, fetchMyMedications, isMedicationPhotoError, isRequiredMedication, recordMyMedicationDose, setMyMedicationStatus, snoozeMyMedicationDose,
} from "../utils/medicationsApi";
import type {
  MedicationDose, MedicationStatus,
  MedicationTreatment, RecordMedicationDoseRequest,
} from "../utils/medicationsApi";
import "./medications-plan.css";

const treatmentLabels = { active: "Activo", paused: "Pausado", completed: "Finalizado" } as const;
const doseLabels = { pending: "Pendiente", taken: "Tomado", omitted: "Omitido", cancelled: "Cancelado" } as const;
const agendaPeriods = [
  { start: 0, end: 12, label: "Mañana", icon: sunnyOutline },
  { start: 12, end: 18, label: "Tarde", icon: partlySunnyOutline },
  { start: 18, end: 24, label: "Noche", icon: moonOutline },
] as const;

/** Tres pestañas (AWA-240): Inventario vive en Mi lista e Historial en Reportes. */
type MedicationTab = "today" | "list" | "reports";
const medicationTabs = [
  { value: "today", label: "Hoy", icon: calendarOutline },
  { value: "list", label: "Mi lista", icon: listOutline },
  { value: "reports", label: "Reportes", icon: pulseOutline },
] as const satisfies readonly { value: MedicationTab; label: string; icon: string }[];

function currentTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

export function MedicationsPage() {
  const capabilities = useMedicationCapabilities();
  // Al cambiar de cuenta se desmontan también borradores y claves de operación.
  return <MedicationContent key={capabilities.owner ?? "no-session"} capabilities={capabilities} />;
}

function MedicationContent({ capabilities }: { capabilities: ReturnType<typeof useMedicationCapabilities> }) {
  const { navigate, showToast } = useApp();
  const { t, lang } = useI18n();
  const queryClient = useQueryClient();
  const owner = capabilities.owner;
  const { reducedMotion } = useMotionPrefs();
  const [tab, setTabState] = useState<MedicationTab>("today");
  // Un formulario (existencias, reporte) ocupa la pestaña solo, como antes ocupaba la suya.
  const [editingList, setEditingList] = useState(false);
  const [editingReport, setEditingReport] = useState(false);
  const [jumpTo, setJumpTo] = useState<"inventory" | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [inventoryHeading, setInventoryHeading] = useState<HTMLHeadingElement | null>(null);
  const setTab = (next: MedicationTab) => {
    setTabState(next);
    setActionError(null);
    // La barra fija abre el scroll: el contenido nuevo empieza bajo ella, no a media página.
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  };
  // Un formulario que ocupa la pestaña se lee desde su inicio.
  useEffect(() => {
    if ((editingList || editingReport) && scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [editingList, editingReport]);
  const openInventory = () => { setTab("list"); setJumpTo("inventory"); };
  useLayoutEffect(() => {
    if (tab !== "list" || jumpTo !== "inventory" || editingList) return;
    const heading = inventoryHeading;
    if (!heading) return;
    setJumpTo(null);
    heading.scrollIntoView?.({ block: "start", behavior: reducedMotion ? "auto" : "smooth" });
    heading.focus({ preventScroll: true });
  }, [tab, jumpTo, editingList, reducedMotion, inventoryHeading]);
  const [adding, setAdding] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 15_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedDose, setSelectedDose] = useState<MedicationDose | null>(null);
  const [captureState, setCaptureState] = useState<"ready" | "reading" | "no-match" | "unavailable" | "matched" | "manual">("ready");
  const [omittingDose, setOmittingDose] = useState<MedicationDose | null>(null);
  const [snoozingDose, setSnoozingDose] = useState<MedicationDose | null>(null);
  const [legacyReminders, setLegacyReminders] = useState<Record<string, number>>({});
  const occurrence = (dose: MedicationDose) => [owner, dose.id, dose.scheduledAt].join("|");
  const scanInProgress = useRef(false);
  const savingDose = useRef(false);
  const eventOperations = useRef(new Map<string, RecordMedicationDoseRequest>());
  const today = toLocalISODate(new Date(now));
  const date = selectedDate ?? today;
  const isToday = date === today;
  const timeZone = currentTimeZone();
  const locale = lang === "en" ? "en-US" : "es-ES";
  const query = useQuery({
    queryKey: ["medications", "workspace", owner, date, timeZone],
    queryFn: ({ signal }) => fetchMyMedications(owner!, date, timeZone, signal),
    enabled: Boolean(owner && capabilities.enabled),
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });
  useMedicationLiveRefresh(owner, capabilities.enabled ? query.data?.version : undefined);
  const inventory = useQuery({
    queryKey: ["medications", "inventory", owner, 1],
    queryFn: ({ signal }) => fetchMyInventory(owner!, 1, signal),
    enabled: Boolean(owner && capabilities.enabled && tab === "today"),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: "always",
  });
  const isCurrent = () => Boolean(owner && sessionUserId(getAccessToken()) === owner);
  const refresh = async () => {
    if (!isCurrent()) return;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["medications", "workspace", owner] }),
      queryClient.invalidateQueries({ queryKey: ["medications", "inventory", owner] }),
    ]);
  };
  const failure = (error: unknown) => {
    if (!isCurrent()) return;
    if (error instanceof ApiError && [401, 403, 404].includes(error.status)) {
      setActionError(t("No tienes acceso a este módulo."));
      void queryClient.invalidateQueries({ queryKey: ["medications", "capabilities", owner] });
    } else if (error instanceof ApiError && error.status === 409) {
      setActionError(t("El registro cambió. Actualiza e inténtalo de nuevo."));
      void refresh();
    } else if (isMedicationPhotoError(error)) {
      setActionError(t("No pudimos guardar la foto."));
    } else {
      setActionError(t("No pudimos guardar. Reintenta cuando tengas conexión."));
    }
  };
  const recordDose = async (dose: MedicationDose, status: RecordMedicationDoseRequest["status"], photo?: string | null) => {
    if (!owner || busy || savingDose.current || scanInProgress.current || !capabilities.canManage || !isCurrent() ||
        !query.data?.doses.some(current => current.id === dose.id && current.revision === dose.revision && current.status === (status === "pending" ? "taken" : "pending")) ||
        Date.parse(dose.scheduledAt) > Date.now()) return;
    const key = `${dose.id}:${dose.revision}:${status}`;
    const operation = eventOperations.current.get(key) ?? {
      clientRequestId: createMedicationRequestId(), status, occurredAt: new Date().toISOString(),
      reason: null, expectedRevision: dose.revision, scheduledAt: dose.scheduledAt,
    };
    eventOperations.current.set(key, operation);
    savingDose.current = true;
    setBusy(dose.id); setActionError(null);
    try {
      await recordMyMedicationDose(owner, dose.id, operation, photo);
      if (!isCurrent()) return;
      setSelectedDose(null);
      await refresh();
      showToast(t(status === "pending" ? "Toma deshecha" : "Toma guardada"), "ok");
    } catch (error) { failure(error); }
    finally {
      savingDose.current = false;
      if (isCurrent()) setBusy(null);
    }
  };
  const snoozeDose = async (dose: MedicationDose, minutes: 15 | 30) => {
    if (!owner || busy || savingDose.current || !capabilities.canSnooze || !isCurrent()) return;
    savingDose.current = true;
    setBusy(dose.id);
    setActionError(null);
    try {
      await snoozeMyMedicationDose(owner, dose, minutes);
      if (isCurrent()) {
        if (!quickDoseActions) {
          const until = Date.now() + minutes * 60_000;
          setLegacyReminders(previous => ({ ...previous, [occurrence(dose)]: until }));
        }
        await refresh();
        showToast(t("Recordatorio pospuesto"), "ok");
      }
    } catch (error) {
      failure(error);
    } finally {
      savingDose.current = false;
      if (isCurrent()) setBusy(null);
    }
  };
  const changeStatus = async (treatment: MedicationTreatment, status: MedicationStatus) => {
    if (!owner || busy || !capabilities.canManage || treatment.origin !== "patient_reported" || !isCurrent()) return;
    setBusy(treatment.id); setActionError(null);
    try {
      await setMyMedicationStatus(owner, treatment, status);
      if (!isCurrent()) return;
      await refresh(); showToast(t("Plan actualizado"), "ok");
    } catch (error) { failure(error); }
    finally { if (isCurrent()) setBusy(null); }
  };
  const workspace = query.data;
  const quickDoseActions = Boolean(workspace?.version);
  const canScan = Capacitor.isPluginAvailable("MedicationLabel");
  const doseStillPending = selectedDose && workspace?.doses.some(dose =>
    dose.id === selectedDose.id && dose.revision === selectedDose.revision && dose.status === "pending",
  );
  const scan = async () => {
    if (!selectedDose || !workspace || scanInProgress.current || savingDose.current || !isCurrent()) return;
    const selected = workspace.treatments.find(treatment => treatment.id === selectedDose.treatmentId);
    if (!selected) { setCaptureState("no-match"); return; }
    scanInProgress.current = true;
    setPhotoPreview(null);
    setCaptureState("reading");
    setActionError(null);
    try {
      const photo = await captureMedicationLabel();
      if (!isCurrent()) return;
      if (!photo) { setCaptureState("ready"); return; }
      setPhotoPreview(photo.dataUrl);
      // Deja pintar la foto y el barrido antes de invocar OCR nativo.
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const text = await photo.read();
      if (isCurrent()) setCaptureState(matchesMedicationLabel(text, selected, workspace.treatments) ? "matched" : "no-match");
    } catch {
      if (isCurrent()) setCaptureState("unavailable");
    } finally {
      scanInProgress.current = false;
    }
  };
  const useManualDose = () => {
    setPhotoPreview(null);
    setCaptureState("manual");
    setActionError(null);
  };
  const time = (value: string) => new Intl.DateTimeFormat(locale, {
    hour: "2-digit", minute: "2-digit", timeZone,
  }).format(new Date(value));

  const supplementIds = new Set(workspace?.treatments.filter(t => t.productType === "supplement").map(t => t.id));
  const assignedIds = new Set(workspace?.treatments.filter(isRequiredMedication).map(t => t.id));
  const mainDoses = (workspace?.doses.filter(d => assignedIds.has(d.treatmentId) && d.status !== "cancelled") ?? [])
    .sort((left, right) => Date.parse(left.scheduledAt) - Date.parse(right.scheduledAt));
  // El recordatorio cambia de grupo, la hora prescrita y el registro se conservan.
  const reminderUntil = (dose: MedicationDose) => dose.snoozedUntil
    ? Date.parse(dose.snoozedUntil)
    : legacyReminders[occurrence(dose)] ?? 0;
  const isSnoozed = (dose: MedicationDose) => dose.status === "pending" && reminderUntil(dose) > now;
  const nextExpiry = Math.min(...(workspace?.doses.filter(isSnoozed).map(reminderUntil) ?? []));
  useEffect(() => {
    if (!Number.isFinite(nextExpiry)) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, nextExpiry - Date.now()));
    return () => window.clearTimeout(timer);
  }, [nextExpiry]);
  const nextDose = mainDoses.find(dose => dose.status === "pending" && !isSnoozed(dose));
  const [visibleDose, showDose] = useState<string>();
  const showingDose = isToday && nextDose && nextDose.id === visibleDose;
  const followingDose = nextDose && mainDoses.find(d => d.status === "pending" && d.id !== nextDose.id);
  useSessionActivity(showingDose ? {
    language: lang,
    dose: true,
    title: t("Toma pendiente"),
    deadline: Date.parse(nextDose.scheduledAt),
    next: followingDose ? t("Próxima toma") + " · " + time(followingDose.scheduledAt) : t("Abre la app para verlo."),
  } : undefined, event => {
    if (event.finish) showDose(undefined);
  }, () => {
    showDose(undefined);
    setActionError(t("No se pudo activar el aviso. Intenta de nuevo."));
  });
  const reportedDoses = workspace?.doses.filter(d => !assignedIds.has(d.treatmentId) && !supplementIds.has(d.treatmentId)) ?? [];
  const adherence = workspace?.adherence;
  const deviating = Boolean(adherence && adherence.offPlanTakenDoses > 0 && adherence.dueDoses > adherence.takenDoses);
  const extraDoses = workspace?.doses.filter(d => supplementIds.has(d.treatmentId)) ?? [];
  const hasExtra = workspace?.treatments.some(t => t.productType === "supplement" && t.status === "active");
  const renderDose = (dose: MedicationDose) => {
    const scheduledAt = Date.parse(dose.scheduledAt);
    const future = scheduledAt > now;
    const pending = dose.status === "pending";
    const isNext = dose.id === nextDose?.id;
    const snoozed = isSnoozed(dose);
    const overdue = quickDoseActions && pending && !snoozed && scheduledAt + 60 * 60_000 < now;
    const canPostpone = pending && !future && !snoozed && capabilities.canSnooze && now - scheduledAt < 100 * 60_000;
    const showPhoto = () => {
      setActionError(null);
      setPhotoPreview(null);
      setCaptureState(canScan ? "ready" : "unavailable");
      setSelectedDose(dose);
    };
    const treatment = workspace?.treatments.find(treatment => treatment.id === dose.treatmentId);
    const kind = treatment?.productType ?? "medication";
    const instructions = dose.instructions ?? treatment?.instructions;
    return <article className={`medications-dose medications-dose-${dose.status}${isNext ? " medications-dose-next" : ""}`} key={dose.id}>
      {isNext && isToday && hasSessionActivity() && (
        <IonButton fill="clear" onClick={() => { setActionError(null); showDose(showingDose ? undefined : dose.id); }}>
          {showingDose ? t("Ocultar hora en la pantalla bloqueada") : t("Mostrar hora en la pantalla bloqueada")}
        </IonButton>
      )}
      {isNext && <span className="medications-next-label">{t(future ? "Próxima toma" : "Toma pendiente")}</span>}
      <div className="medications-dose-line"><span className="medications-time"><IonIcon icon={timeOutline} aria-hidden="true" />{time(dose.scheduledAt)}</span><IonBadge className={`medications-badge medications-badge-${overdue ? "overdue" : dose.status}`}>{t(overdue ? "Atrasada" : doseLabels[dose.status])}</IonBadge></div>
      <div className="medications-dose-product">
        <span className={`medications-product-icon medications-product-${kind}`}><IonIcon icon={kind === "vitamin" ? sunnyOutline : kind === "supplement" ? leafOutline : medicalOutline} aria-hidden="true" /></span>
        <div><h3 title={dose.name}>{dose.name}</h3>
          <span className="medications-dose-quantity">{new Intl.NumberFormat(locale, { maximumFractionDigits: 4 }).format(dose.dosage)} {dose.unit}</span>
        </div>
      </div>
      {instructions && <p>{instructions}</p>}
      {pending && capabilities.canManage ? <div className="medications-dose-actions">
        <IonButton fill="outline" disabled={Boolean(busy) || future} onClick={() => {
          if (quickDoseActions) void recordDose(dose, "omitted");
          else setOmittingDose(dose);
        }}>
          {t("Omitir")}
        </IonButton>
        <IonButton className={quickDoseActions ? undefined : "medications-photo-action"}
          disabled={Boolean(busy) || future} onClick={() => {
            if (quickDoseActions) void recordDose(dose, "taken");
            else showPhoto();
          }}>
          <IonIcon icon={quickDoseActions || !canScan ? checkmarkCircleOutline : cameraOutline} slot="start" />
          {t(quickDoseActions ? "Ya lo tomé" : "Registrar toma")}
        </IonButton>
        {quickDoseActions && canScan && <IonButton className="medications-photo-optional" fill="outline"
          disabled={Boolean(busy) || future} onClick={showPhoto}>
          <IonIcon icon={cameraOutline} slot="start" />
          {t("Registrar con foto")}
        </IonButton>}
      </div> : dose.occurredAt ? <span className="medications-recorded">
        <IonIcon icon={checkmarkCircleOutline} aria-hidden="true" />
        {t("Registrado a las {time}", { time: time(dose.occurredAt) })}
      </span> : null}
      {dose.status === "taken" && capabilities.canManage && dose.undoUntil && Date.parse(dose.undoUntil) > now && (
        <IonButton className="medications-undo" fill="clear" size="small" disabled={Boolean(busy)} onClick={() => void recordDose(dose, "pending")}>
          {t("Deshacer toma")}
        </IonButton>
      )}
      {snoozed && <p className="medications-reminder" role="status">
        {t("Recordatorio pospuesto hasta las {time}", { time: time(new Date(reminderUntil(dose)).toISOString()) })}
      </p>}
      {canPostpone && (
        <IonButton className="medications-snooze" fill="clear" size="small"
          disabled={Boolean(busy)} onClick={() => {
            if (quickDoseActions) void snoozeDose(dose, 15);
            else setSnoozingDose(dose);
          }}>
          {t(quickDoseActions ? "Posponer 15 min" : "Posponer recordatorio")}
        </IonButton>
      )}
      {canPostpone && quickDoseActions && (
        <IonButton className="medications-snooze" fill="clear" size="small"
          disabled={Boolean(busy)} onClick={() => void snoozeDose(dose, 30)}>
          {t("Posponer 30 min")}
        </IonButton>
      )}
    </article>;
  };

  const week = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(`${today}T12:00:00`);
    day.setDate(day.getDate() + index - 3);
    return { day, key: toLocalISODate(day) };
  });
  const visibleDoses = [...mainDoses, ...reportedDoses, ...extraDoses].filter(dose => dose.status !== "cancelled");
  const hasActiveMedication = workspace?.treatments.some((treatment) =>
    treatment.status === "active" && treatment.startDate <= date
      && (!treatment.endDate || treatment.endDate >= date),
  );
  const showEmptyToday = isToday && !hasActiveMedication && visibleDoses.length === 0;
  const taken = visibleDoses.filter(dose => dose.status === "taken").length;
  const due = visibleDoses.filter(dose => dose.status === "pending" && !isSnoozed(dose) && Date.parse(dose.scheduledAt) <= now).length;
  // QA 02-12: el anillo cuenta registradas/total; el titular explica las que
  // faltan partidas en "ya tocaba" y "más tarde" para que las cifras cuadren.
  const upcoming = visibleDoses.filter(dose => dose.status === "pending" && (isSnoozed(dose) || Date.parse(dose.scheduledAt) > now)).length;
  const overviewHeadline = visibleDoses.length > 0 && due === 0 && upcoming === 0
    ? t("Todo registrado")
    : due > 0
      ? t(isToday ? "{count} por registrar ahora" : "{count} sin registrar", { count: String(due) })
      : t(isToday ? "{count} más tarde" : "Programadas: {count}", { count: String(upcoming) });
  const progress = visibleDoses.length ? (taken / visibleDoses.length) * 100 : 0;
  const lowStock = (inventory.data?.items ?? []).filter(isLowMedicationStock);
  const firstLowStock = lowStock[0];
  const lowStockCount = inventory.data && inventory.data.total === inventory.data.items.length
    ? lowStock.length : "—";
  const hourFormat = new Intl.DateTimeFormat("en", { hour: "numeric", hourCycle: "h23", timeZone });
  const remainingDoses = mainDoses.filter(dose => dose.id !== nextDose?.id).map(dose => ({
    dose,
    hour: Number(hourFormat.format(new Date(dose.scheduledAt))),
  }));
  const unavailable = !capabilities.isLoading && !capabilities.enabled;
  const accessDenied = query.error instanceof ApiError && [403, 404].includes(query.error.status);
  const loading = capabilities.isLoading || (capabilities.enabled && query.isLoading);
  const ready = !loading && !unavailable && !query.isError && Boolean(workspace);
  return <Screen className="medications-page">
    <header className="shell-note medications-header">
      <div className="medications-heading-row">
        {/* Volver: lo pinta la barra común con el historial (aw-ux-base). */}
        <h1><ModuleHeading module="medications">{t("Control de medicamentos")}</ModuleHeading></h1>
      </div>
      {/* Idioma, avisos y "más" viven en la barra común (aw-ux-base); el módulo
          no repite acciones: recordatorios y actualizar van en el contenido. */}
      {/* Las pestañas son parte de la cabecera fija (AWA-240): el contenido se
          disuelve antes de llegar a ellas, como bajo el aviso de Signos vitales. */}
      {ready && <IonSegment className="medications-tabs" value={tab} scrollable
          onIonChange={event => { const next = medicationTabs.find(item => item.value === event.detail.value); if (next) setTab(next.value); }}
          aria-label={t("Secciones de medicamentos")}>
          {medicationTabs.map(item => <IonSegmentButton key={item.value} value={item.value} layout="icon-start">
            <IonIcon icon={item.icon} aria-hidden="true" /><span>{t(item.label)}</span>
          </IonSegmentButton>)}
        </IonSegment>}
    </header>
    <Scroll className="medications-scroll" ref={scrollRef}>
      {loading ? <section className="medications-loading" role="status" aria-label={t("Cargando medicamentos")}><IonSkeletonText animated style={{ width: "55%", height: 24 }} /><IonSkeletonText animated style={{ width: "100%", height: 122 }} /><IonSkeletonText animated style={{ width: "100%", height: 122 }} /></section> :
      unavailable ? <section className="medications-state"><img className="medications-state-art" src={medicationArtwork} alt="" /><h2>{t("Control de medicamentos no disponible")}</h2><IonButton onClick={() => navigate("prof")}>{t("Ir a mi perfil")}</IonButton></section> :
      query.isError || !workspace ? <section className="medications-state" role="alert"><IonIcon icon={refreshOutline} aria-hidden="true" /><h2>{t(accessDenied ? "No tienes acceso a este módulo." : "No pudimos cargar tus medicamentos")}</h2>{accessDenied ? <IonButton onClick={() => navigate("prof")}>{t("Ir a mi perfil")}</IonButton> : <IonButton onClick={() => { void query.refetch(); }}>{t("Reintentar")}</IonButton>}</section> :
      <>
        <div className="medications-secondary-actions">
          {quickDoseActions && capabilities.canManage && (
            <IonButton fill="clear" size="small" aria-label={t("Recordatorios de medicación")} onClick={() => setSettingsOpen(true)}>
              <IonIcon slot="start" icon={alarmOutline} aria-hidden="true" />{t("Recordatorios")}
            </IonButton>
          )}
          <IonButton fill="clear" size="small" aria-label={t("Actualizar medicamentos")} disabled={loading || query.isFetching} onClick={() => { void capabilities.refresh(); void refresh(); }}>
            <IonIcon slot="start" icon={refreshOutline} aria-hidden="true" />{t("Actualizar")}
          </IonButton>
        </div>
        {tab === "today" && <>
          <div className="medications-calendar">
            <p>{new Intl.DateTimeFormat(locale, { dateStyle: "full" }).format(new Date(`${date}T12:00:00`))}</p>
            <div className="medications-week">
              {week.map(({ day, key }) => <button key={key} type="button" aria-pressed={date === key}
                aria-label={new Intl.DateTimeFormat(locale, { dateStyle: "full" }).format(day)}
                className={date === key ? "medications-day is-selected" : "medications-day"}
                onClick={() => setSelectedDate(key)}>
                <span><small>{new Intl.DateTimeFormat(locale, { weekday: "narrow" }).format(day)}</small><strong>{day.getDate()}</strong></span>
              </button>)}
            </div>
          </div>
          {!showEmptyToday && <section className="medications-overview">
            <div className="medications-overview-main">
              <div className="medications-progress-ring" role="img" style={{ "--med-progress": `${progress}%` } as React.CSSProperties}
                aria-label={t("{taken} de {total} tomas", { taken: String(taken), total: String(visibleDoses.length) })}>
                <span>{taken}/{visibleDoses.length}</span>
              </div>
              <div><p>{t(isToday ? "Tomas de hoy" : "Tomas programadas")}</p>
                <strong>{overviewHeadline}</strong>
                {due > 0 && upcoming > 0 && <small>{t("y {count} más tarde", { count: String(upcoming) })}</small>}
              </div>
            </div>
            <div className="medications-metrics">
              <div><IonIcon icon={cubeOutline} aria-hidden="true" /><strong>{workspace.summary.activeTreatments}</strong><span>{t("Planes")}</span></div>
              <div><IonIcon icon={checkmarkCircleOutline} aria-hidden="true" /><strong>{adherence?.percent == null ? "—" : `${adherence.percent}%`}</strong><span>{t("Adherencia al plan")}</span></div>
              <div className="medications-metric-stock"><IonIcon icon={warningOutline} aria-hidden="true" /><strong>{lowStockCount}</strong><span>{t("Por agotarse")}</span></div>
            </div>
            {deviating && <p>{t("No estás siguiendo el plan asignado")}</p>}
          </section>}
        </>}
        {tab === "today" && isToday && owner && <PrnSection key={date}
          owner={owner} date={date} now={now} canManage={capabilities.canManage}
          isCurrent={isCurrent} onSaved={() => showToast(t("Toma registrada"), "ok")} />}
        {capabilities.canManage && tab !== "reports" && !(tab === "list" && editingList) && !(tab === "today" && showEmptyToday) && <IonButton className="medications-add" size="small" onClick={() => setAdding(true)}><IonIcon slot="start" icon={addOutline} />{t("Añadir medicamento")}</IonButton>}
        {actionError && !selectedDose && <p role="alert" className="medications-error">{actionError}</p>}
        {tab === "today" && <section className="medications-today" aria-label={t(isToday ? "Dosis de hoy" : "Tomas programadas")}>
          {firstLowStock && <div className="medications-low-stock">
            <span><IonIcon icon={cubeOutline} aria-hidden="true" /></span>
            <div><strong>{firstLowStock.name}</strong><small>{lowStock.length > 1
              ? t("{count} productos por agotarse", { count: String(lowStock.length) })
              : t("Por agotarse")}</small></div>
            <IonButton fill="clear" size="small" onClick={openInventory}>{t("Ver inventario")}</IonButton>
          </div>}
          {showEmptyToday ? (
            <section className="medications-state">
              <img className="medications-state-art" src={medicationArtwork} alt="" />
              <h2>{t("Sin medicamentos programados")}</h2>
              {capabilities.canManage && <IonButton onClick={() => setAdding(true)}>{t("Añadir medicamento")}</IonButton>}
            </section>
          ) : (
            <section aria-label={t("Plan asignado")}>
              <div className="medications-section-heading">
                <div><IonIcon icon={clipboardOutline} aria-hidden="true" /><h2>{t("Plan asignado")}</h2></div>
              </div>
              {nextDose && renderDose(nextDose)}
              {remainingDoses.length > 0 && (
                <div className="medications-dose-list medications-timeline" aria-label={t("Agenda del día")}>
                  {agendaPeriods.map(({ start, end, label, icon }) => {
                    const doses = remainingDoses.filter(({ hour }) => start <= hour && hour < end);
                    if (!doses.length) return null;
                    return (
                      <section className="medications-time-group" key={label}>
                        <h3><span><IonIcon icon={icon} aria-hidden="true" /></span>{t(label)}</h3>
                        {doses.map(({ dose }) => renderDose(dose))}
                      </section>
                    );
                  })}
                </div>
              )}
              {mainDoses.length === 0 && <p className="medications-empty-note">{t(isToday ? "Sin tomas asignadas para hoy" : "Sin tomas asignadas para esta fecha")}</p>}
            </section>
          )}
          {reportedDoses.length > 0 && <section className="medications-reported" aria-label={t("Fuera del plan")}>
            <div className="medications-section-heading">
              <div><IonIcon icon={medicalOutline} aria-hidden="true" /><h2>{t("Fuera del plan")}</h2></div>
              <IonBadge className="medications-badge">{t("Registrado por ti")}</IonBadge>
            </div>
            <p>{t("Estas tomas no sustituyen tu plan.")}</p>
            <div className="medications-extra-list">{reportedDoses.map(renderDose)}</div>
          </section>}
        {hasExtra && <section className="medications-extra" aria-label={t("Nutracéutico")}><div className="medications-section-heading"><div><IonIcon icon={leafOutline} aria-hidden="true" /><h2>{t("Nutracéutico")}</h2><span>{t("Adicional")}</span></div></div>{extraDoses.length ? <div className="medications-extra-list">{extraDoses.map(renderDose)}</div> : <p>{t(isToday ? "Sin tomas programadas para hoy" : "Sin tomas programadas para esta fecha")}</p>}</section>}
        </section>}
        {tab === "list" && !editingList && <section className="medications-treatment-list" aria-labelledby="medications-list-title">
          <div className="medications-section-heading">
            <div><IonIcon icon={listOutline} aria-hidden="true" /><h2 id="medications-list-title">{t("Mis medicamentos")}</h2></div>
          </div>
          {workspace.treatments.length ? workspace.treatments.map(treatment => <article className="medications-treatment" key={treatment.id}>
            <div className="medications-treatment-heading"><span className={`medications-product-icon medications-product-${treatment.productType}`}><IonIcon icon={treatment.productType === "medication" ? medicalOutline : treatment.productType === "vitamin" ? flaskOutline : leafOutline} aria-hidden="true" /></span><div><h3 title={treatment.name}>{treatment.name}</h3><span>{t(isRequiredMedication(treatment) ? "Plan asignado" : treatment.productType === "supplement" ? "Adicional" : "Fuera del plan")}</span></div><IonBadge className={`medications-badge medications-badge-${treatment.status}`}>{t(treatmentLabels[treatment.status])}</IonBadge></div>
            <p className="medications-treatment-dose">{new Intl.NumberFormat(locale, { maximumFractionDigits: 4 }).format(treatment.dosage)} {treatment.unit}{treatment.route ? ` · ${treatment.route}` : ""}</p>
            <div className="medications-times">
              <IonIcon icon={timeOutline} aria-hidden="true" />
              <span>
                {treatment.intervalHours
                  ? t("Cada {hours} horas desde las {time}", { hours: String(treatment.intervalHours), time: treatment.times[0] })
                  : treatment.times.join(" · ")}
                {!!treatment.weekdayMask && <span> · {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]
                  .filter((_, i) => Boolean(treatment.weekdayMask! & (1 << i))).map(label => t(label)).join(", ")}</span>}
              </span>
            </div>
            {treatment.instructions && <p className="medications-instructions">{treatment.instructions}</p>}
            <div className="medications-treatment-meta"><span>{formatDateForDisplay(treatment.startDate)}{treatment.endDate ? ` — ${formatDateForDisplay(treatment.endDate)}` : ""}</span><span>{t(treatment.origin === "patient_reported" ? "Registrado por ti" : treatment.origin === "staff_recorded" ? "Registrado por tu equipo" : "Registro anterior")}</span></div>
            {capabilities.canManage && treatment.origin === "patient_reported" && treatment.status !== "completed" && <div className="medications-treatment-actions"><IonButton fill="clear" disabled={Boolean(busy)} onClick={() => void changeStatus(treatment, treatment.status === "paused" ? "active" : "paused")}><IonIcon icon={treatment.status === "paused" ? playOutline : pauseOutline} slot="start" />{t(treatment.status === "paused" ? "Reanudar" : "Pausar")}</IonButton><IonButton fill="clear" disabled={Boolean(busy)} onClick={() => void changeStatus(treatment, "completed")}>{t("Finalizar")}</IonButton></div>}
          </article>) : <section className="medications-state"><img className="medications-state-art" src={medicationArtwork} alt="" /><h3>{t("Aún no tienes medicamentos registrados")}</h3>{capabilities.canManage && <IonButton onClick={() => setAdding(true)}>{t("Añadir medicamento")}</IonButton>}</section>}
        </section>}
        {tab === "list" && owner && <PatientMedicationInventory owner={owner} canManage={capabilities.canManage}
          headingRef={setInventoryHeading} onEditingChange={setEditingList}/>}
        {tab === "reports" && owner && <PatientMedicationEffects owner={owner} canManage={capabilities.canManage}
          treatments={workspace.treatments} onEditingChange={setEditingReport}/>}
        {tab === "reports" && owner && !editingReport && <section className="medications-history-group" aria-labelledby="medications-history-title">
          <div className="medications-section-heading">
            <div><IonIcon icon={timeOutline} aria-hidden="true" /><h2 id="medications-history-title">{t("Historial")}</h2></div>
          </div>
          <PatientMedicationHistory
            owner={owner} today={today} date={date} timeZone={timeZone} locale={locale} workspace={workspace}
          />
        </section>}
      </>}
    </Scroll>
    {adding && owner && capabilities.canManage && <MedicationForm
      owner={owner}
      timeZone={timeZone}
      onCancel={() => setAdding(false)}
      onSaved={async () => {
        if (!isCurrent()) return;
        await refresh();
        setAdding(false);
        setSelectedDate(null);
        setTab("today");
        showToast(t("Medicamento guardado"), "ok");
      }}
      onAccessError={() => { void capabilities.refresh(); }}
    />}
    {owner && settingsOpen && <MedicationReminderSettings owner={owner} onClose={() => setSettingsOpen(false)} />}
    <IonAlert
      isOpen={Boolean(omittingDose)}
      header={t("¿Seguro que quieres omitir esta toma?")}
      subHeader={omittingDose?.name}
      message={t("Se registrará como omitida en tu historial.")}
      buttons={[
        { text: t("Cancelar"), role: "cancel" },
        { text: t("Omitir toma"), role: "destructive" },
      ]}
      onDidDismiss={event => {
        setOmittingDose(null);
        if (event.detail.role === "destructive" && omittingDose) void recordDose(omittingDose, "omitted");
      }}
    />
    <IonActionSheet isOpen={Boolean(snoozingDose)} header={t("Posponer recordatorio")}
      onDidDismiss={() => setSnoozingDose(null)}
      buttons={[
        { text: t("15 minutos"), handler: () => { if (snoozingDose) void snoozeDose(snoozingDose, 15); } },
        { text: t("30 minutos"), handler: () => { if (snoozingDose) void snoozeDose(snoozingDose, 30); } },
        { text: t("Cancelar"), role: "cancel" },
      ]} />
    <IonModal isOpen={Boolean(selectedDose)} className={`medications-capture-modal${photoPreview && (captureState === "reading" || captureState === "matched") ? " is-processing" : ""}`}
      aria-label={t("Registrar toma")} backdropDismiss={false} canDismiss={async () => !scanInProgress.current}
      onDidDismiss={() => { setSelectedDose(null); setPhotoPreview(null); }}>
      {selectedDose && <IonContent>
        {photoPreview && captureState === "reading" ? <div className="medications-scan-stage">
          <FoodPhotoStage src={photoPreview} analyzing variant="medication" />
        </div> : <section className="medications-capture">
          <IonButton className="medications-capture-close" fill="clear" aria-label={t("Cerrar")}
            disabled={captureState === "reading" || Boolean(busy)} onClick={() => setSelectedDose(null)}>
            <IonIcon icon={closeOutline} slot="icon-only" />
          </IonButton>
          <span className="medications-capture-icon">
            <IonIcon icon={captureState === "manual" || !canScan ? createOutline : cameraOutline} aria-hidden="true" />
          </span>
          <h2>{t("Registrar toma")}</h2>
          <div className="medications-capture-dose">
            <strong>{selectedDose.name}</strong>
            <span>{new Intl.NumberFormat(locale, { maximumFractionDigits: 4 }).format(selectedDose.dosage)} {selectedDose.unit} · {time(selectedDose.scheduledAt)}</span>
          </div>
          {captureState === "matched" || captureState === "manual" ? <>
            {photoPreview && captureState === "matched" && <FoodPhotoStage src={photoPreview} variant="medication" />}
            <p role="status">{captureState === "matched"
              ? t("El nombre coincide con tu registro. Verifica el empaque y confirma solo si ya tomaste esta dosis.")
              : t("Confirma solo si ya tomaste la dosis indicada arriba.")}</p>
            <IonButton expand="block" disabled={Boolean(busy) || !capabilities.canManage || !doseStillPending}
              onClick={() => void recordDose(selectedDose, "taken", captureState === "matched" ? photoPreview : null)}>
              {busy ? t("Guardando…") : t("Confirmar toma")}
            </IonButton>
            {captureState === "matched" && <IonButton fill="clear" expand="block" disabled={Boolean(busy)} onClick={() => void scan()}>{t("Repetir foto")}</IonButton>}
            {captureState === "matched" && actionError && <IonButton fill="outline" expand="block" disabled={Boolean(busy)} onClick={useManualDose}>{t("Registrar manualmente")}</IonButton>}
          </> : <>
            <p role="status">{t(captureState === "reading" ? "Leyendo la etiqueta…"
              : captureState === "no-match" ? "No hubo una coincidencia clara. Repite la foto o registra la toma manualmente."
              : !canScan ? "Puedes registrar esta toma manualmente."
              : captureState === "unavailable" ? "No pudimos usar la cámara o leer la etiqueta."
              : "Fotografía el empaque con el nombre y la concentración visibles.")}</p>
            {canScan && <IonButton expand="block" disabled={captureState === "reading"} onClick={() => void scan()}>
              {captureState === "reading" ? <IonSpinner name="crescent" aria-hidden="true" /> : <IonIcon icon={cameraOutline} slot="start" />}
              {t(captureState === "reading" ? "Leyendo la etiqueta…" : captureState === "ready" ? "Tomar foto" : "Repetir foto")}
            </IonButton>}
            <IonButton className="medications-capture-manual" expand="block" fill={canScan ? "outline" : "solid"}
              disabled={captureState === "reading"} onClick={useManualDose}>
              <IonIcon icon={createOutline} slot="start" aria-hidden="true" />
              {t("Registrar manualmente")}
            </IonButton>
          </>}
          {(actionError || !doseStillPending) && <p role="alert" className="medications-error">
            {actionError ?? t("El registro cambió. Actualiza e inténtalo de nuevo.")}
          </p>}
        </section>}
      </IonContent>}
    </IonModal>
  </Screen>;
}
