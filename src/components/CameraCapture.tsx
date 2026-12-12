import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { foodScene, FOOD_SPRING } from "./nutrition/foodMotion";
import { Capacitor } from "@capacitor/core";
import { Camera, CameraResultType, CameraSource } from "@capacitor/camera";
import { IonButton, IonIcon, IonSpinner } from "@ionic/react";
import {
  cameraOutline,
  scanOutline,
  trashOutline,
  closeOutline,
  createOutline,
  shieldCheckmarkOutline,
  imageOutline,
  refreshOutline,
} from "ionicons/icons";
import { FoodPhotoStage } from "./nutrition/FoodPhotoStage";
import { useT } from "../i18n/I18nContext";
import { dataUrlToBlob } from "../services/media/camera-service";

/**
 * Captura de comida en tres modos según plataforma:
 * - Nativa (Capacitor iOS/Android): plugin @capacitor/camera (la cámara del
 *   SO). getUserMedia NO se usa aquí: WKWebView no entrega frames de cámara
 *   y el video quedaba en negro.
 * - Web con contexto seguro (https/localhost): vista previa en vivo con
 *   getUserMedia + captura por canvas.
 * - Web sin contexto seguro (http por IP LAN): sin vista previa; inputs de
 *   archivo (el de cámara lleva capture="environment" y abre la cámara del SO).
 */
interface Props {
  onManual?: () => void;
  active?: boolean;
  onCapture: (blob: Blob, fileName: string) => void;
  onCancel: () => void;
  /**
   * Apertura directa de una fuente al montar (flujo por comida: el usuario
   * ya eligió cámara/galería). Nativo → plugin directo; web → input
   * correspondiente. Sin autoSource se muestra el selector (comportamiento
   * actual).
   */
  autoSource?: "camera" | "gallery";
}

type CamState = "starting" | "ready" | "error" | "busy";

const MAX_WIDTH = 1280;

function canPreview(): boolean {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext &&
    !!navigator.mediaDevices?.getUserMedia
  );
}

export function CameraCapture({ onCapture, onCancel, autoSource, active = true, onManual }: Props) {
  const t = useT();
  const reduced = useReducedMotion();
  const [flash, setFlash] = useState(false);
  const isNative = Capacitor.isNativePlatform();
  const preview = !isNative && canPreview();
  const autoOpened = useRef(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<CamState>(preview ? "starting" : "ready");
  // El selector nativo de fotos también pasa por «busy»: el texto dice qué se abre.
  const [busySource, setBusySource] = useState<CameraSource>(CameraSource.Camera);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [selection, setSelection] = useState<{ blob: Blob; name: string; url: string } | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => () => { if (selection) URL.revokeObjectURL(selection.url); }, [selection]);
  // El video se monta después de conceder permiso; conectar también en ese momento.
  useEffect(() => {
    if (state === "ready" && !selection && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => {});
    }
  }, [state, selection]);
  function selectPhoto(blob: Blob, name: string) {
    if (!mounted.current) return;
    stopCamera();
    setSelection({ blob, name, url: URL.createObjectURL(blob) });
    setState("ready");
  }
  function discardPhoto() {
    setFlash(false);
    setSelection(null);
    setError(null);
    setState(preview ? "starting" : "ready");
    setAttempt(a => a + 1);
  }

  useEffect(() => {
    if (!active || !preview || selection) return;
    let cancelled = false;
    async function start() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1280 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setError(null);
        setState("ready");
      } catch (err) {
        if (cancelled) return;
        if (err instanceof DOMException && err.name === "NotAllowedError") {
          setError(
            t(
              "Permiso de cámara denegado. Actívalo en Ajustes o elige una foto de la galería.",
            ),
          );
        } else {
          setError(
            t(
              "Cámara no disponible en este dispositivo. Elige una foto de la galería.",
            ),
          );
        }
        setState("error");
      }
    }
    start();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    };
  }, [active, preview, attempt, t, selection]);

  function stopCamera() {
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
  }

  function retry() {
    setError(null);
    setState("starting");
    setAttempt((a) => a + 1);
  }

  function isCancel(err: unknown): boolean {
    const msg = err instanceof Error ? err.message : String(err);
    return /cancel/i.test(msg);
  }

  async function takeNative(source: CameraSource) {
    setBusySource(source);
    setState("busy");
    setError(null);
    try {
      const photo = await Camera.getPhoto({
        // DataUrl + quality 85: el plugin transcodea SIEMPRE a JPEG (también
        // picks HEIC de galería en iPhone). Con Uri se entregaba el archivo
        // ORIGINAL (HEIC) y el filename forzado `.jpg` causaba 400 del
        // backend (extensión no permitida / firma mágica).
        quality: 85,
        allowEditing: false,
        saveToGallery: false,
        resultType: CameraResultType.DataUrl,
        source,
      });
      if (!photo.dataUrl) throw new Error("empty");
      // Los bytes ya son JPEG (transcodeo del plugin); el Blob se declara
      // image/jpeg para que nombre, MIME y firma mágica coincidan.
      const blob = dataUrlToBlob(photo.dataUrl, "image/jpeg");
      stopCamera();
      selectPhoto(blob, `comida-${Date.now()}.jpg`);
    } catch (err) {
      if (isCancel(err)) {
        setState("ready");
        return;
      }
      setError(t("No se pudo leer la imagen. Intenta de nuevo."));
      setState("error");
    }
  }

  function capture() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) {
      cameraInputRef.current?.click();
      return;
    }
    setState("busy");
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, MAX_WIDTH / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setState("error");
      setError(t("No se pudo leer la imagen. Intenta de nuevo."));
      return;
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    stopCamera();
    canvas.toBlob(
      (blob) => {
        if (blob) {
          selectPhoto(blob, `comida-${Date.now()}.jpg`);
        } else {
          setError(t("No se pudo leer la imagen. Intenta de nuevo."));
          setState("error");
        }
      },
      "image/jpeg",
      0.9,
    );
  }

  function onTakePhoto() {
    setFlash(true);
    if (isNative) {
      void takeNative(CameraSource.Camera);
    } else if (preview && state === "ready") {
      capture();
    } else {
      cameraInputRef.current?.click();
    }
  }

  function onPickGallery() {
    setFlash(false);
    if (isNative) {
      void takeNative(CameraSource.Photos);
    } else {
      galleryInputRef.current?.click();
    }
  }

  function onFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCamera();
    e.target.value = "";
    selectPhoto(file, file.name);
  }

  // Apertura directa al montar (una sola vez): el flujo por comida ya sabe
  // qué fuente quiere el usuario.
  useEffect(() => {
    if (!active || !autoSource || autoOpened.current) return;
    autoOpened.current = true;
    if (isNative) {
      void takeNative(
        autoSource === "camera" ? CameraSource.Camera : CameraSource.Photos,
      );
    } else if (autoSource === "gallery") {
      galleryInputRef.current?.click();
    } else if (!preview) {
      cameraInputRef.current?.click();
    }
  }, [active, autoSource, isNative, preview]);

  return <div className="nut-cam-presentation">
    <AnimatePresence initial={false}>
    <motion.div key={selection ? "preview" : state === "busy" ? "busy" : "live"} className="nut-cam-scene" {...foodScene(reduced)}>
    {selection ? <div className="nut-camera-preview">
    {flash && !reduced && <motion.div className="nut-cam-flash" aria-hidden="true" initial={{ opacity: 0.45 }} animate={{ opacity: 0 }} transition={{ duration: 0.12 }} />}
    <FoodPhotoStage src={selection.url}>
      <div className="food-photo-actions">
        <IonButton className="food-photo-primary" expand="block" onClick={() => onCapture(selection.blob, selection.name)}>
          <IonIcon icon={scanOutline} slot="start" />{t("Usar foto y analizar")}
        </IonButton>
        <div className="food-photo-secondary">
          <IonButton fill="outline" onClick={() => { discardPhoto(); if (isNative) void takeNative(CameraSource.Camera); }}>
            <IonIcon icon={cameraOutline} slot="start" />{t("Volver a tomar foto")}
          </IonButton>
          <IonButton fill="clear" onClick={discardPhoto}>
            <IonIcon icon={trashOutline} slot="start" />{t("Descartar foto")}
          </IonButton>
        </div>
        <IonButton className="food-photo-cancel" expand="block" fill="clear" onClick={onCancel}>{t("Cancelar")}</IonButton>
      </div>
    </FoodPhotoStage>
    </div> : state === "busy" ? (
      <div className="nut-cam-busy" role="status">
        <IonSpinner name="crescent" />
        <div>{busySource === CameraSource.Photos ? t("Abriendo tus fotos…") : t("Abriendo cámara…")}</div>
      </div>
    ) : (
    <div className="nut-cam">
      {state === "starting" && (
        <div className="nut-cam-busy" role="status">
          <IonSpinner name="crescent" />
          <div>{t("Abriendo cámara…")}</div>
        </div>
      )}

      {state !== "starting" && (
        <>
          {preview && state === "ready" ? (
            <div className="nut-cam-view">
              <video ref={videoRef} playsInline muted />
              <div className="nut-cam-guide" aria-hidden="true">
                <span className="tl" />
                <span className="tr" />
                <span className="bl" />
                <span className="br" />
              </div>
            </div>
          ) : (
            <div className="nut-cam-idle">
              <IonIcon icon={cameraOutline} />
              <strong>{t("Encuadra tu plato en el marco")}</strong>
              <small>
                {t(
                  "Toca “Tomar foto” para usar la cámara o elige una imagen guardada.",
                )}
              </small>
            </div>
          )}

          {state === "error" && error && (
            <div className="nut-cam-error" role="alert">
              <span>{error}</span>
              {preview && (
                <IonButton size="small" fill="outline" onClick={retry}>
                  <IonIcon icon={refreshOutline} slot="start" />
                  {t("Reintentar")}
                </IonButton>
              )}
            </div>
          )}

          <div className="nut-cam-controls">
          <p className="nut-cam-privacy"><IonIcon icon={shieldCheckmarkOutline} aria-hidden="true" />{t("Tu foto se enviará solo cuando pulses analizar.")}</p>
          <motion.div whileTap={reduced ? undefined : { scale: 0.92 }} transition={FOOD_SPRING}>
          <IonButton
            className="nut-cam-main"
            expand="block"
            onClick={onTakePhoto}
            aria-label={t("Tomar fotografía")}
          >
            <IonIcon icon={cameraOutline} slot="start" />
            {t("Tomar foto")}
          </IonButton>
          </motion.div>
          <div className="nut-cam-actions">
            <IonButton
              className="nut-cam-gallery"
              style={{ flex: 1 }}
              fill="outline"
              onClick={onPickGallery}
            >
              <IonIcon icon={imageOutline} slot="start" />
              {t("Seleccionar imagen")}
            </IonButton>
            <IonButton
              className="nut-cam-close"
              fill="clear"
              onClick={onManual ?? onCancel}
              aria-label={t(onManual ? "Registro manual" : "Cancelar")}
            >
              <IonIcon icon={onManual ? createOutline : closeOutline} slot="start" />
              {onManual ? t("Registro manual") : t("Cancelar")}
            </IonButton>
          </div>
          </div>
        </>
      )}

      <input
        ref={galleryInputRef}
        data-gallery-input
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={onFileSelected}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: "none" }}
        onChange={onFileSelected}
      />
    </div>
    )}
    </motion.div>
    </AnimatePresence>
  </div>;
}
