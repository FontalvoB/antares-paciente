import { useRef, useState } from "react";
import { useI18n } from "../../../i18n/I18nContext";
import { haptics } from "../../../services/haptics";
import { parseNumberInput } from "../domain/draft";
import { creditVitals } from "../protocol/credit-vitals";
import { captureVital, putVital, recordPilotVital } from "./vitals-api";
import type { VitalCapture } from "./vitals-api";
import { saveVital, validVitalValue } from "./vitals-store";
import type { VitalMetric, Vitals, VitalSource } from "./vitals-store";

export interface CaptureScope {
  owner: string;
  account: string | undefined;
  server: boolean;
  realMode: boolean;
  /** Sin historial legible no se guarda: podría pisar lo que no se ve. */
  blocked: boolean;
  signal: () => AbortSignal | undefined;
  /** Con cuenta se vuelve a leer del servidor; sin ella llega el registro local. */
  onSaved: (measuredAt: Date, local?: Vitals) => void;
}

/** Borrador, validación y guardado de una medición. Lo comparten la hoja y el formulario. */
export function useVitalCapture(metric: VitalMetric, scope: CaptureScope) {
  const { t } = useI18n();
  const [raw, setRaw] = useState("");
  const [secondRaw, setSecondRaw] = useState("");
  const [source, setSource] = useState<VitalSource>("manual");
  const [device, setDevice] = useState("");
  const [note, setNote] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const [credit, setCredit] = useState<number | Date>(0);
  // Un reintento conserva la identidad y la hora: no duplica la medición.
  const retryCapture = useRef<VitalCapture | null>(null);
  const busy = useRef(false);

  const pressure = metric === "bloodPressure";
  const value = parseNumberInput(raw.trim());
  const second = parseNumberInput(secondRaw.trim());
  const reading = pressure
    ? value !== null && second !== null ? { systolic: value, diastolic: second } : null
    : value;
  const primaryInvalid = invalid && (pressure ? value === null || value <= 0 : true);
  const secondaryInvalid = invalid && pressure && !primaryInvalid &&
    (second === null || second <= 0 || (value !== null && value <= second));

  function clearFeedback() {
    setCredit(0);
    setInvalid(false);
    setFailure(undefined);
    setSaved(false);
  }

  function edit(change: () => void) {
    change();
    retryCapture.current = null;
    clearFeedback();
  }

  async function syncStep(measuredAt: Date) {
    try {
      const points = await creditVitals(scope.account, scope.realMode, measuredAt);
      setCredit(points);
      if (points > 0) haptics.success();
    } catch {
      setCredit(measuredAt);
    }
  }

  async function retryStep() {
    if (!(credit instanceof Date) || busy.current) return;
    busy.current = true;
    setPending(true);
    await syncStep(credit);
    busy.current = false;
    setPending(false);
  }

  /** `true` en cuanto la medición queda guardada; el paso del protocolo sigue aparte. */
  async function save(): Promise<boolean> {
    if (busy.current || scope.blocked) return false;
    if (reading === null || !validVitalValue(metric, reading)) {
      setSaved(false);
      setFailure(undefined);
      setInvalid(true);
      haptics.warning();
      return false;
    }
    busy.current = true;
    setPending(true);
    clearFeedback();
    const finish = () => {
      busy.current = false;
      setPending(false);
    };
    try {
      const measuredAt = retryCapture.current ? new Date(retryCapture.current.observedAt) : new Date();
      if (scope.server) {
        const capture = retryCapture.current ?? captureVital(metric, reading, source, measuredAt.toISOString(), undefined,
          { device: device.trim() || undefined, note: note.trim() || undefined });
        retryCapture.current = capture;
        await putVital(scope.owner, capture, scope.signal());
        recordPilotVital(capture.metric, "manual", capture.id);
        retryCapture.current = null;
        scope.onSaved(measuredAt);
      } else {
        const vitals = await saveVital(scope.owner, metric, reading, source, measuredAt);
        recordPilotVital(metric, "manual", `local:${metric}:${measuredAt.toISOString()}`);
        scope.onSaved(measuredAt, vitals);
      }
      setRaw("");
      setSecondRaw("");
      setDevice("");
      setNote("");
      setSaved(true);
      haptics.success();
      void syncStep(measuredAt).then(finish);
      return true;
    } catch {
      setFailure(t("No se pudo guardar la medición. Inténtalo de nuevo."));
      haptics.warning();
      finish();
      return false;
    }
  }

  return {
    pressure, raw, secondRaw, source, device, note, value,
    pending, saved, credit, failure, invalid, primaryInvalid, secondaryInvalid,
    validation: t(pressure
      ? "Ingresa dos valores positivos. La sistólica debe ser mayor que la diastólica."
      : "Revisa el valor y la unidad de la medición."),
    setRaw: (next: string) => edit(() => setRaw(next)),
    setSecondRaw: (next: string) => edit(() => setSecondRaw(next)),
    setDevice: (next: string) => edit(() => setDevice(next)),
    setNote: (next: string) => edit(() => setNote(next)),
    setSource: (next: VitalSource) => edit(() => {
      setSource(next);
      if (next === "manual") setDevice("");
    }),
    isBusy: () => busy.current,
    save, retryStep,
  };
}

export type VitalCaptureState = ReturnType<typeof useVitalCapture>;
