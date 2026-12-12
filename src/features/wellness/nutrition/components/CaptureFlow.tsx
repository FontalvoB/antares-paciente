import { useEffect, useRef, useState } from "react";
import { IonButton, IonIcon, IonModal } from "@ionic/react";
import {
  addOutline,
  closeOutline,
  removeOutline,
  restaurantOutline,
  trashOutline,
} from "ionicons/icons";
import { CameraCapture } from "../../../../components/CameraCapture";
import { analyzeFoodImage } from "../../../../utils/foodAiApi";
import type { FoodAnalysisResult } from "../../../../utils/foodAiApi";
import type { PhotoDraft, PhotoEstimate } from "../diet-store";
import { hapticError } from "../nutrition-feedback";
import type { NutritionFormat } from "../nutrition-format";
import {
  analysisConfidence,
  canScalePortions,
  confidenceLevel,
  draftFromFoods,
  PORTION_STEP_G,
  SCAN_PHASES,
  scanFoods,
  scanPhaseAt,
} from "../scan-result";
import type { ConfidenceLevel, ScanFood } from "../scan-result";
import { MacroFields } from "./MacroFields";
import { draftFromAnalysis, EMPTY_PHOTO, parsePhoto } from "../photo-draft";
import { ManualEntry } from "./ManualEntry";
import { foodArt } from "../food-art";
import { foodCodeByName } from "../food-match";

/** Ícono 3D del alimento detectado por nombre (la IA no trae código); sin coincidencia, ícono neutro. */
function DetectedFoodIcon({ name }: { name: string }) {
  const code = foodCodeByName(name);
  const art = code ? foodArt(code) : undefined;
  return art ? (
    <img
      className="wl-diet-item-icon"
      src={art}
      alt=""
      aria-hidden="true"
      decoding="async"
      draggable={false}
    />
  ) : (
    <span className="wl-diet-item-icon is-generic" aria-hidden="true">
      <IonIcon icon={restaurantOutline} />
    </span>
  );
}

export type CapturePhase = "capture" | "loading" | "review" | "manual";

/** FoodAiError trae un mensaje orientado al usuario (sin importar la clase: pruebas la mockean). */
function isFoodAiError(error: unknown): error is Error {
  return error instanceof Error && error.name === "FoodAiError";
}

const NO_ESTIMATE = "La foto no dio una estimación. Puedes ingresar los datos.";


interface CaptureFlowProps {
  open: boolean;
  mealLabel: string;
  initialPhase: CapturePhase;
  /** Borrador persistido de la comida (fuente única: diet-store). */
  draft?: PhotoDraft;
  online: boolean;
  saveError: boolean;
  /** Guarda (o descarta con `undefined`) el borrador; `false` si falló. */
  onDraftChange: (draft?: PhotoDraft) => boolean;
  /** Registra los valores confirmados; `false` si falló. */
  onConfirm: (values: PhotoEstimate) => boolean;
  onClose: () => void;
  fmt: NutritionFormat;
}

/**
 * Captura IA (AWA-197) y fallback manual (AWA-198) en un único modal.
 * Fases ESTIMADAS (el servicio es síncrono), cancelación real con AbortSignal,
 * resultado editable y nunca un registro sin confirmación.
 */
export function CaptureFlow(props: CaptureFlowProps) {
  const {
    open,
    mealLabel,
    initialPhase,
    draft,
    online,
    saveError,
    onDraftChange,
    onConfirm,
    onClose,
    fmt,
  } = props;
  const { t, lang, format } = fmt;
  const [phase, setPhase] = useState<CapturePhase>(initialPhase);
  const [notice, setNotice] = useState<string | null>(null);
  const [foods, setFoods] = useState<ScanFood[]>([]);
  const [level, setLevel] = useState<ConfidenceLevel>("unknown");
  const [confidence, setConfidence] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  // AWA-199: si nunca se tomó foto (entrada manual) no hay nada que «repetir».
  const [photoTried, setPhotoTried] = useState(false);
  const [showAllErrors, setShowAllErrors] = useState(false);
  const request = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const values = draft ?? EMPTY_PHOTO;

  useEffect(
    () => () => {
      request.current++;
      controller.current?.abort();
    },
    [],
  );
  useEffect(
    () => () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    },
    [photoUrl],
  );
  useEffect(() => {
    if (phase !== "loading") return;
    const started = Date.now();
    setElapsed(0);
    const timer = window.setInterval(
      () => setElapsed(Date.now() - started),
      250,
    );
    return () => window.clearInterval(timer);
  }, [phase]);
  useEffect(() => {
    if (phase !== "capture") title.current?.focus();
  }, [phase]);

  const cancelAnalysis = () => {
    request.current++;
    controller.current?.abort();
    controller.current = null;
  };

  async function analyze(blob: Blob, name: string) {
    cancelAnalysis();
    const version = ++request.current;
    const abort = new AbortController();
    controller.current = abort;
    setPhotoTried(true);
    try {
      setPhotoUrl(URL.createObjectURL(blob));
    } catch {
      setPhotoUrl(null);
    }
    setNotice(null);
    setPhase("loading");
    let result: FoodAnalysisResult;
    try {
      result = await analyzeFoodImage(blob, name, lang, {
        signal: abort.signal,
      });
    } catch (error) {
      if (version !== request.current || abort.signal.aborted) return;
      setNotice(
        isFoodAiError(error)
          ? `${t(error.message)} ${t(NO_ESTIMATE)}`
          : t(NO_ESTIMATE),
      );
      setPhase("manual");
      return;
    }
    if (version !== request.current) return;
    const estimate = draftFromAnalysis(result);
    const score = analysisConfidence(result);
    const nextLevel = confidenceLevel(score);
    if (!estimate) {
      setNotice(t(NO_ESTIMATE));
      setPhase("manual");
      return;
    }
    if (nextLevel === "low") {
      setNotice(
        t("Confianza baja ({pct} %). Ingresa los datos o repite la foto.", {
          pct: format(Math.round((score ?? 0) * 100)),
        }),
      );
      setPhase("manual");
      return;
    }
    onDraftChange(estimate);
    setFoods(scanFoods(result, lang));
    setLevel(nextLevel);
    setConfidence(score);
    setPhase("review");
  }

  const changePortion = (index: number, direction: 1 | -1) => {
    const next = foods.map((food, position) =>
      position === index && food.grams !== null
        ? {
            ...food,
            grams: Math.max(
              PORTION_STEP_G,
              food.grams + direction * PORTION_STEP_G,
            ),
          }
        : food,
    );
    setFoods(next);
    onDraftChange(draftFromFoods(next, values.fiberG));
  };

  const confirm = () => {
    const parsed = parsePhoto(values);
    if (!parsed) {
      setShowAllErrors(true);
      hapticError();
      return;
    }
    if (onConfirm(parsed)) onClose();
  };

  const heading =
    phase === "review"
      ? t("Revisar registro")
      : phase === "manual"
        ? t("Registro manual")
        : t("Foto de comida");
  const dark = phase === "capture" || phase === "loading";
  const current = scanPhaseAt(elapsed);

  return (
    <IonModal
      className={`wl-diet-modal${dark ? " is-dark" : ""}`}
      isOpen={open}
      // AWA-199: hoja a la medida (revisión/manual); la cámara ocupa toda la
      // pantalla vía `.is-dark` (`--height: 100%`).
      breakpoints={[0, 1]}
      initialBreakpoint={1}
      handle={!dark}
      aria-labelledby="wl-diet-capture-title"
      onDidPresent={() => title.current?.focus()}
      onWillDismiss={cancelAnalysis}
      onDidDismiss={onClose}
    >
      <div className="wl-diet-dialog">
        <header className="wl-diet-dialog-head">
          <h2 id="wl-diet-capture-title" tabIndex={-1} ref={title}>
            {heading} · {mealLabel}
          </h2>
          <IonButton
            fill="clear"
            className="wl-diet-close"
            aria-label={t("Cerrar")}
            onClick={onClose}
          >
            <IonIcon icon={closeOutline} slot="icon-only" aria-hidden="true" />
          </IonButton>
        </header>

        {phase === "capture" &&
          (online ? (
            <CameraCapture
              onCapture={(blob, name) => void analyze(blob, name)}
              onManual={() => setPhase("manual")}
              onCancel={onClose}
            />
          ) : (
            <div className="wl-diet-capture-offline">
              <p role="status">
                {t("Sin conexión. Vuelve a intentarlo cuando tengas red.")}
              </p>
              <IonButton onClick={() => setPhase("manual")}>
                {t("Registrar a mano")}
              </IonButton>
            </div>
          ))}

        {phase === "loading" && (
          <div className="wl-diet-scan">
            <div className="wl-diet-scan-stage" aria-hidden="true">
              {photoUrl && <img src={photoUrl} alt="" />}
              <span className="wl-diet-scan-frame" />
              <span className="wl-diet-scan-sweep" />
            </div>
            <p className="wl-diet-scan-phase" role="status">
              {t("Paso estimado {step} de {total}: {label}", {
                step: format(current + 1),
                total: format(SCAN_PHASES.length),
                label: t(SCAN_PHASES[current].label),
              })}
            </p>
            <ol className="wl-diet-scan-steps" aria-hidden="true">
              {SCAN_PHASES.map((step, index) => (
                <li
                  key={step.label}
                  className={
                    index < current
                      ? "is-done"
                      : index === current
                        ? "is-active"
                        : ""
                  }
                />
              ))}
            </ol>
            <p className="wl-diet-scan-note">
              {t("Las fases son estimadas: el análisis llega en un solo paso.")}
            </p>
            <IonButton
              fill="outline"
              onClick={() => {
                cancelAnalysis();
                setPhase("capture");
              }}
            >
              {t("Cancelar análisis")}
            </IonButton>
          </div>
        )}

        {phase === "review" && (
          <div className="wl-diet-result">
            {level === "high" || level === "medium" ? (
              <p className={`wl-diet-badge is-${level}`}>
                {t(
                  level === "high"
                    ? "Confianza alta · {pct} %"
                    : "Confianza media · {pct} %",
                  { pct: format(Math.round((confidence ?? 0) * 100)) },
                )}
              </p>
            ) : (
              <p>{t("Sin dato de confianza: revisa los valores.")}</p>
            )}
            {foods.length > 0 && (
              <ul
                className="wl-diet-items"
                aria-label={t("Alimentos detectados")}
              >
                {foods.map((food, index) => (
                  <li key={`${food.name}-${index}`} className="wl-diet-item">
                    <DetectedFoodIcon name={food.name} />
                    <span className="wl-diet-item-name">
                      {food.name}{" "}
                      <small>
                        {t("{pct} %", {
                          pct: format(Math.round(food.confidence * 100)),
                        })}
                      </small>
                    </span>
                    {canScalePortions(foods) && food.grams !== null && (
                      <div
                        className="wl-stepper"
                        role="group"
                        aria-label={t("Porción de {food}", { food: food.name })}
                      >
                        <button
                          type="button"
                          aria-label={t("Menos {food}", { food: food.name })}
                          onClick={() => changePortion(index, -1)}
                        >
                          <IonIcon icon={removeOutline} aria-hidden="true" />
                        </button>
                        <output aria-live="polite" className="wl-num">
                          {t("{value} g", { value: format(food.grams) })}
                        </output>
                        <button
                          type="button"
                          aria-label={t("Más {food}", { food: food.name })}
                          onClick={() => changePortion(index, 1)}
                        >
                          <IonIcon icon={addOutline} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <p>
              {t(
                "Revisa y ajusta los valores antes de confirmar. El registro solo se aplica al confirmar.",
              )}
            </p>
            <p>{t("La porción y la fibra son opcionales.")}</p>
            <MacroFields
              draft={values}
              onChange={(next) => onDraftChange(next)}
              showAllErrors={showAllErrors}
            />
          </div>
        )}

        {phase === "manual" && (
          <>
            {notice && (
              <p role="alert" className="wl-diet-notice-alert">
                {notice}
              </p>
            )}
            <ManualEntry
              draft={values}
              onDraftChange={(next) => onDraftChange(next)}
              showAllErrors={showAllErrors}
              fmt={fmt}
            />
          </>
        )}

        {(phase === "review" || phase === "manual") && (
          <div className="wl-diet-dialog-actions">
            {online && (
              <IonButton fill="outline" onClick={() => setPhase("capture")}>
                {t(photoTried ? "Repetir foto" : "Tomar foto")}
              </IonButton>
            )}
            <IonButton onClick={confirm}>{t("Confirmar registro")}</IonButton>
            {draft && (
              <IonButton
                fill="clear"
                className="wl-diet-discard"
                onClick={() => {
                  if (onDraftChange(undefined)) onClose();
                }}
              >
                <IonIcon icon={trashOutline} slot="start" aria-hidden="true" />
                {t("Descartar borrador")}
              </IonButton>
            )}
          </div>
        )}
        {saveError && (
          <p role="alert">
            {t("No se pudo guardar el registro. Inténtalo de nuevo.")}
          </p>
        )}
      </div>
    </IonModal>
  );
}
