import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { IonButton, IonContent, IonIcon, IonModal, createGesture } from "@ionic/react";
import type { GestureDetail } from "@ionic/react";
import { motion, useTransform } from "framer-motion";
import { close } from "ionicons/icons";
import { useMotionPrefs } from "../../hooks/useMotionPrefs";
import { light } from "../../services/haptics";
import { useT } from "../../i18n/I18nContext";
import { sheetEnterAnimation, sheetLeaveAnimation } from "./sheet-animations";
import { createSheetMotion, detentOffset, footerLift, sheetProgress } from "./sheet-motion";
import type { SheetDetent } from "./sheet-motion";
import "./ia-native.css";

/**
 * Sheet IA-native (AWA-204, "Sheets: resultado, detalle, cambio").
 *
 * Es un `IonModal` real (foco atrapado, fondo que cierra, Escape y botón atrás
 * de Ionic), pero sin `breakpoints`: el sheet nativo de Ionic 8 elige el
 * detent sin mirar la velocidad, asienta con 500 ms fijos y no deja
 * interrumpir. Aquí la superficie la mueve `SheetMotion` con el spring `sheet`
 * (0.9 · 0.35), heredando la velocidad al soltar e interrumpible desde el
 * valor en pantalla; el arrastre es un gesto de Ionic (`createGesture`) sobre
 * la superficie, con asa accesible que alterna medium ↔ large. Haptic `light`
 * al soltar. Con reduced motion: fundido de 200 ms al abrir y cerrar y, al
 * soltar, el sheet queda en el detent sin recorrido animado.
 *
 * Altura completa (large): en el viewport de referencia (375 × 812) el borde
 * superior queda en y = 150, como el frame del suplemento. En otros tamaños
 * guarda la misma proporción y nunca invade el área segura superior.
 */
export type { SheetDetent };

const BOTH_DETENTS: readonly SheetDetent[] = ["medium", "large"];

export interface BottomSheetProps {
  isOpen: boolean;
  /** Se llama cuando el sheet terminó de cerrarse (arrastre, fondo o botón). */
  onDismiss: () => void;
  title: string;
  /** Detents disponibles, de menor a mayor. */
  detents?: readonly SheetDetent[];
  /** Detent con el que abre. */
  initialDetent?: SheetDetent;
  /** Pie fijo (p. ej. el botón principal). */
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** ¿El toque nació dentro del contenido desplazable? */
function inside(node: Element | null, event: UIEvent): boolean {
  return Boolean(node && event.target instanceof Node && node.contains(event.target));
}

// En medium el contenido reserva el espacio oculto para que su último elemento
// quede por encima del pie. En large la reserva es cero.
function applyInset(content: HTMLIonContentElement | null, detent: SheetDetent, height: number) {
  content?.style.setProperty("--ia-sheet-hidden", `${detentOffset(detent, height)}px`);
}

export function BottomSheet({
  isOpen,
  onDismiss,
  title,
  detents = BOTH_DETENTS,
  initialDetent = detents[detents.length - 1],
  footer,
  children,
  className,
}: BottomSheetProps) {
  const t = useT();
  const titleId = useId();
  const modal = useRef<HTMLIonModalElement>(null);
  const content = useRef<HTMLIonContentElement>(null);
  const scrollTop = useRef(0);
  // El asa es un botón: soltar un arrastre encima no debe contar como pulsarla.
  const draggedSincePress = useRef(false);
  const [surface, setSurface] = useState<HTMLDivElement | null>(null);
  const { reducedMotion } = useMotionPrefs();
  const detentKey = detents.join();
  const live = useRef({ detents, reducedMotion });
  useLayoutEffect(() => {
    live.current = { detents, reducedMotion };
  });

  const sheet = useMemo(
    () =>
      createSheetMotion({
        detents: () => live.current.detents,
        reducedMotion: () => live.current.reducedMotion,
        // Sin rol "gesture": con ese rol Ionic omite `leaveAnimation` y quitaría
        // el sheet a mitad del spring (o sin el fundido de reduced motion).
        requestDismiss: () => void modal.current?.dismiss(),
        onRelease: () => light(),
        onDetentChange: (detent, height) => {
          // El contenido desplaza en todos los detents (en medium también, para
          // llegar a todo y al pie); el arrastre lo desactiva mientras dura.
          if (content.current) content.current.scrollY = true;
          applyInset(content.current, detent, height);
        },
      }),
    [],
  );

  const lift = useTransform(sheet.offset, (offset) => -footerLift(offset, sheet.height, live.current.detents));

  // Clave, no identidad: un array literal nuevo en cada render no recrea las animaciones.
  const enterAnimation = useMemo(
    () => sheetEnterAnimation(sheet, initialDetent, reducedMotion),
    [sheet, initialDetent, reducedMotion],
  );
  const leaveAnimation = useMemo(() => sheetLeaveAnimation(sheet, reducedMotion), [sheet, reducedMotion]);

  // El fondo sigue la posición: `--ia-sheet-progress` alimenta su opacidad.
  useEffect(() => {
    const paint = (offset: number) =>
      modal.current?.style.setProperty("--ia-sheet-progress", String(sheetProgress(offset, sheet.height)));
    paint(sheet.offset.get());
    return sheet.offset.on("change", paint);
  }, [sheet]);

  // Altura completa medida en vivo (rotación, teclado, cambio de viewport).
  useEffect(() => {
    if (!surface) return;
    const measure = () => {
      sheet.setHeight(surface.offsetHeight);
      applyInset(content.current, sheet.detent, sheet.height);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(surface);
    measure();
    return () => observer.disconnect();
  }, [sheet, surface]);

  // Gesto de arrastre propio sobre la superficie.
  useEffect(() => {
    if (!surface) return;
    const contentEl = () => content.current;
    const canStart = (detail: GestureDetail) => {
      if (!inside(contentEl(), detail.event)) return true;
      if (sheet.isSettling()) return true;
      // El contenido desplaza; solo arrastra hacia abajo desde arriba del todo.
      // Para pasar de medium a large: asa (botón o arrastre) o cabecera.
      return scrollTop.current <= 0 && detail.deltaY > 0;
    };
    const gesture = createGesture({
      el: surface,
      gestureName: "ia-bottom-sheet",
      gesturePriority: 40,
      direction: "y",
      threshold: 10,
      canStart,
      onStart: () => {
        draggedSincePress.current = true;
        if (contentEl()) contentEl()!.scrollY = false;
        sheet.startDrag();
      },
      onMove: (detail) => sheet.drag(detail.deltaY, detail.currentTime),
      onEnd: (detail) => {
        sheet.release(detail.currentTime, detail.deltaY);
        // El `click` sintético llega tras el `mouseup`/`touchend`, antes de
        // cualquier temporizador: después el asa vuelve a responder (teclado).
        setTimeout(() => {
          draggedSincePress.current = false;
        }, 0);
      },
    });
    gesture.enable(true);

    // Dedo abajo durante un asentamiento: se detiene en el valor en pantalla.
    // Si no llega a arrastrar, al levantar el dedo retoma el asentamiento.
    const interrupt = () => {
      draggedSincePress.current = false;
      sheet.interrupt();
    };
    const resume = () => sheet.resume();
    surface.addEventListener("pointerdown", interrupt, { capture: true });
    window.addEventListener("pointerup", resume);
    window.addEventListener("pointercancel", resume);
    return () => {
      gesture.destroy();
      surface.removeEventListener("pointerdown", interrupt, { capture: true });
      window.removeEventListener("pointerup", resume);
      window.removeEventListener("pointercancel", resume);
    };
  }, [sheet, surface]);

  const cycles = detentKey.includes(",");

  return (
    <IonModal
      ref={modal}
      className={["ia-sheet", className].filter(Boolean).join(" ")}
      isOpen={isOpen}
      enterAnimation={enterAnimation}
      leaveAnimation={leaveAnimation}
      aria-labelledby={titleId}
      onDidDismiss={onDismiss}
    >
      <motion.div ref={setSurface} className="ia-sheet-surface" style={{ y: sheet.offset }}>
        {cycles ? (
          <button
            type="button"
            className="ia-sheet-handle"
            aria-label={t("Ajustar el tamaño de la hoja")}
            onClick={() => {
              if (draggedSincePress.current) {
                draggedSincePress.current = false;
                return;
              }
              sheet.cycle();
            }}
          />
        ) : (
          <div className="ia-sheet-handle" aria-hidden="true" />
        )}
        <div className="ia-sheet-header">
          <h2 id={titleId} className="ia-sheet-title">{title}</h2>
          <IonButton fill="clear" className="ia-sheet-close" aria-label={t("Cerrar")} onClick={() => void modal.current?.dismiss()}>
            <IonIcon icon={close} aria-hidden="true" />
          </IonButton>
        </div>
        <IonContent
          ref={content}
          className="ia-sheet-content"
          scrollY
          scrollEvents
          onIonScroll={(event) => {
            scrollTop.current = event.detail.scrollTop;
          }}
        >
          {children}
        </IonContent>
        {footer && <motion.div className="ia-sheet-footer" style={{ y: lift }}>{footer}</motion.div>}
      </motion.div>
    </IonModal>
  );
}
