import { useEffect, useLayoutEffect, useRef, useState, type Ref } from "react";
import { IonButton, useIonAlert } from "@ionic/react";
import { AnimatePresence, motion, type MotionProps } from "framer-motion";
import foodArt from "../../../assets/home-v2/food.webp";
import exerciseArt from "../../../assets/home-v2/exercise.webp";
import sleepArt from "../../../assets/home-v2/sleep.webp";
import waterArt from "../../../assets/explore/water.webp";
import { useI18n } from "../../../i18n/I18nContext";
import { CAPABILITIES, type Capability, type CapabilityId } from "../explore/capabilities";
import { CapabilityArtwork } from "../explore/ExploreSheet";
import "./home-compact-carousel.css";

type ForTodayTile = { id: CapabilityId; label: string; art: string; tint: string };

/** Tarjetas de "Para ahora": arte propio de Inicio y destino del registro. */
const TILES: readonly ForTodayTile[] = [
  { id: "nutrition", label: "Registrar comida", art: foodArt, tint: "food" },
  { id: "exercise", label: "Sesión de hoy", art: exerciseArt, tint: "exercise" },
  { id: "protocol", label: "Hidratación", art: waterArt, tint: "water" },
  { id: "sleep", label: "Dormir mejor", art: sleepArt, tint: "sleep" },
];

const capabilityOf = (tile: ForTodayTile) => CAPABILITIES.find((item) => item.id === tile.id)!;

export type ForTodayHandlers = {
  onOpen: (capability: Capability) => void;
  onHydration: () => void;
};

/** Destino de una tarjeta disponible (Hidratación abre la pestaña de hoy de Nutrición). */
function openTile(tile: ForTodayTile, { onOpen, onHydration }: ForTodayHandlers) {
  if (tile.id === "protocol") onHydration();
  else onOpen(capabilityOf(tile));
}

/**
 * Rail de accesos inmediatos. Mantiene los destinos existentes y no muestra
 * tiempos estimados para sesiones que el paciente aún no tiene. `ref` expone
 * la fila para que Inicio sepa cuándo salió por arriba (tira compacta).
 */
export function HomeForToday({ ref, notify, exerciseMinutes, onOpen, onHydration, onToggleNotify, onSeeAll, cardMotion }: ForTodayHandlers & {
  ref?: Ref<HTMLUListElement>;
  notify: readonly CapabilityId[];
  /** Minutos de la sesión de hoy según el Motor. */
  exerciseMinutes: number | null;
  onToggleNotify: (id: CapabilityId) => void;
  onSeeAll: () => void;
  cardMotion?: (index: number) => MotionProps;
}) {
  const { t, lang } = useI18n();
  const minutes = new Intl.NumberFormat(lang === "en" ? "en-US" : "es-CO");
  const [present] = useIonAlert();

  const askNotify = (capability: Capability) => {
    const notified = notify.includes(capability.id);
    void present({
      header: t(capability.title),
      message: notified
        ? t("Te avisaremos aquí cuando {module} esté disponible.", { module: t(capability.title) })
        : t("{module} llegará pronto. ¿Quieres que te avisemos aquí cuando esté disponible?", { module: t(capability.title) }),
      buttons: notified
        ? [{ text: t("Dejar de avisarme"), handler: () => onToggleNotify(capability.id) }, { text: t("Entendido"), role: "cancel" }]
        : [{ text: t("Ahora no"), role: "cancel" }, { text: t("Avisarme"), handler: () => onToggleNotify(capability.id) }],
    });
  };

  return (
    <section className="hm2-section" aria-labelledby="hm2-today-for-title">
      <div className="hm2-section-head">
        <h2 id="hm2-today-for-title">{t("Para ahora")}</h2>
        <IonButton fill="clear" className="hm2-link-button" data-for-today-all onClick={onSeeAll} aria-haspopup="dialog">{t("Ver todo")}</IonButton>
      </div>
      <ul className="hm2-for-today" ref={ref}>
        {TILES.map((tile, index) => {
          const capability = capabilityOf(tile);
          const upcoming = capability.status === "upcoming";
          const duration = tile.id === "exercise" && exerciseMinutes
            ? t("{minutes} min", { minutes: minutes.format(exerciseMinutes) })
            : null;
          const label = t(tile.label);
          return (
            <motion.li key={tile.id} {...cardMotion?.(index)}>
              <IonButton
                fill="clear"
                className={`hm2-tile hm2-tile-${tile.tint}${upcoming ? " is-upcoming" : ""}`}
                data-for-today={tile.id}
                aria-haspopup={upcoming ? "dialog" : undefined}
                aria-label={upcoming ? `${label}. ${t("Próximamente")}` : duration ? `${label}. ${duration}` : label}
                onClick={() => {
                  if (upcoming) askNotify(capability);
                  else openTile(tile, { onOpen, onHydration });
                }}
              >
                <span className="hm2-tile-inner">
                  <span className="hm2-tile-copy">
                    <span className="hm2-tile-label">{label}</span>
                    {duration && <span className="hm2-tile-duration">{duration}</span>}
                    {upcoming && <span className="hm2-tile-duration">{t("Próximamente")}</span>}
                  </span>
                  <span className="hm2-tile-art" aria-hidden="true">
                    <img src={tile.art} alt="" width={112} height={92} decoding="async" draggable={false} />
                  </span>
                </span>
              </IonButton>
            </motion.li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Accesos del carrusel fijo (AWA-215): los módulos de "Disponible" en
 * Explorar, con su arte, nombre corto y destino reales. Comida y Ejercicio
 * (los de las tarjetas) van primero y SOS al final, como en la rejilla. Orden
 * fijo: reordenar bajo el dedo rompería el foco. "Agua" no entra porque lleva
 * al mismo sitio que Nutrición.
 */
const CAROUSEL: readonly CapabilityId[] = ["nutrition", "exercise", "goal", "medications", "plan", "protocol", "close-day", "sos"];
/** Accesos del carrusel con una tarjeta de "Para ahora" que lleva al mismo destino. */
const SAME_AS_CARD: ReadonlySet<CapabilityId> = new Set(["nutrition", "exercise"]);
const GLIDE_PX_PER_SECOND = 24;
const INTERACTION_HOLD_MS = 1200;
const NO_HOLD = { hover: false, focus: false, pointer: null as number | null, touchedAt: -Infinity };

const isAvailable = (item: Capability | undefined): item is Capability => item?.status === "available";
const CAROUSEL_ITEMS = CAROUSEL.map((id) => CAPABILITIES.find((item) => item.id === id)).filter(isAvailable);

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
/** Preferencia del sistema en vivo; sin `matchMedia` se asume movimiento normal. */
function usePrefersReducedMotion() {
  const query = () => typeof window.matchMedia === "function" ? window.matchMedia(REDUCED_MOTION) : null;
  const [reduced, setReduced] = useState(() => query()?.matches ?? false);
  useEffect(() => {
    const media = query();
    if (!media) return;
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

/** Ancho de un ciclo completo, incluido el hueco de la unión. */
function cycleWidth(track: HTMLElement) {
  const first = track.firstElementChild;
  const repeat = track.children[CAROUSEL_ITEMS.length];
  if (!first || !repeat) return 0;
  return repeat.getBoundingClientRect().left - first.getBoundingClientRect().left;
}

/**
 * "Para ahora" encogido como carrusel (AWA-215). Inicio lo monta en el slot
 * fijo de `IonContent` solo mientras las tarjetas quedaron por encima del
 * scroll, así aparecer o desaparecer nunca mueve el contenido.
 *
 * Ionic 8 no trae carrusel (IonSlides se retiró). Usamos el desplazamiento
 * nativo para que el arrastre siga funcionando y una secuencia repetida para
 * unir los extremos sin salto visual. Solo la secuencia original recibe
 * foco. Las copias decorativas conservan el destino al tocarlas.
 */
export function HomeForTodayCompact({ slot, pinned, onOpen }: ForTodayHandlers & { slot?: string; pinned: boolean }) {
  const { t } = useI18n();
  const reducedMotion = usePrefersReducedMotion();
  const [repeats, setRepeats] = useState(1);
  const navRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLUListElement>(null);
  const hold = useRef({ ...NO_HOLD });
  const distance = useRef(0);
  const automaticScroll = useRef<number | null>(null);

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!pinned || reducedMotion || !track) return;
    const measure = () => {
      const cycle = cycleWidth(track);
      if (cycle <= 0) return;
      distance.current = cycle;
      // También en escritorio se necesita una pista completa después de la unión.
      setRepeats(Math.max(1, Math.ceil((track.clientWidth + 1) / cycle)));
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(track);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      distance.current = 0;
    };
  }, [pinned, reducedMotion]);

  useEffect(() => {
    if (!pinned || reducedMotion) return;
    let frame = 0;
    let previous: number | null = null;
    let fraction = 0;
    const glide = (now: number) => {
      frame = window.requestAnimationFrame(glide);
      const track = trackRef.current;
      const cycle = distance.current;
      const elapsed = previous === null ? 0 : Math.min(48, now - previous);
      previous = now;
      const { hover, focus, pointer, touchedAt } = hold.current;
      if (!track || !cycle || hover || focus || pointer !== null || document.hidden ||
          now - touchedAt < INTERACTION_HOLD_MS || track.scrollWidth - track.clientWidth < cycle - 1) {
        fraction = 0;
        return;
      }
      // scrollLeft puede redondearse a píxeles. Conserva el resto para que el
      // avance sea uniforme aunque un frame no alcance a mover un píxel.
      fraction += elapsed * GLIDE_PX_PER_SECOND / 1000;
      const step = Math.floor(fraction);
      if (step === 0) return;
      fraction -= step;
      track.scrollLeft = (Math.max(0, track.scrollLeft) + step) % cycle;
      automaticScroll.current = track.scrollLeft;
    };
    frame = window.requestAnimationFrame(glide);
    return () => window.cancelAnimationFrame(frame);
  }, [pinned, reducedMotion]);

  useEffect(() => {
    if (!pinned) return;
    const release = (event: PointerEvent) => {
      if (hold.current.pointer !== event.pointerId) return;
      hold.current.pointer = null;
      hold.current.touchedAt = performance.now();
    };
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
  }, [pinned]);

  // Si la tira se va con el foco dentro, el foco pasa a la tarjeta con el mismo
  // destino o, si no la hay, a "Ver todo" (abre todos los accesos). En el cuerpo
  // del efecto (no en la limpieza): React restaura el foco previo al terminar
  // el commit. Durante la salida la tira sigue montada.
  useLayoutEffect(() => {
    // Cada vez que aparece o se va empieza sin retenciones: al quitarse, React
    // ya no entrega el pointerleave o el blur de la tira desmontada.
    hold.current = { ...NO_HOLD };
    automaticScroll.current = null;
    const active = document.activeElement;
    if (pinned || !(active instanceof HTMLElement) || !navRef.current?.contains(active)) return;
    const id = active.closest<HTMLElement>("[data-for-today-compact]")?.dataset.forTodayCompact as CapabilityId | undefined;
    const card = id && SAME_AS_CARD.has(id) ? document.querySelector<HTMLElement>(`[data-for-today="${id}"]`) : null;
    (card ?? document.querySelector<HTMLElement>("[data-for-today-all]"))?.focus();
  }, [pinned]);

  const inTrack = (node: EventTarget | null) => node instanceof Node && Boolean(trackRef.current?.contains(node));
  const renderTile = (capability: Capability, copy: boolean) => (
    <IonButton
      fill="clear"
      className={`hm2-carousel-tile${capability.id === "sos" ? " is-sos" : ""}`}
      inert={copy || undefined}
      data-for-today-compact={!copy ? capability.id : undefined}
      onClick={copy ? undefined : () => onOpen(capability)}
    >
      <span className="hm2-carousel-stack">
        <CapabilityArtwork capability={capability} size={30} />
        <span className="hm2-carousel-label">{t(capability.label)}</span>
      </span>
    </IonButton>
  );

  return (
    <AnimatePresence>
      {pinned && (
        <motion.nav
          key="compact"
          ref={navRef}
          slot={slot}
          className="hm2-for-today-compact"
          aria-label={t("Atajos directos")}
          initial={{ opacity: 0, y: reducedMotion ? 0 : -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: reducedMotion ? 0 : -8 }}
          transition={{ duration: reducedMotion ? 0 : 0.18, ease: "easeOut" }}
        >
          <div
            className="hm2-carousel"
            onPointerEnter={(event) => { if (event.pointerType !== "touch") hold.current.hover = true; }}
            onPointerLeave={() => { hold.current.hover = false; }}
          >
            <ul
              className="hm2-carousel-track"
              ref={trackRef}
              onPointerDown={(event) => { hold.current.pointer = event.pointerId; }}
              onWheel={() => { hold.current.touchedAt = performance.now(); }}
              onScroll={(event) => {
                if (event.currentTarget.scrollLeft !== automaticScroll.current) {
                  hold.current.touchedAt = performance.now();
                }
              }}
              onFocus={() => { hold.current.focus = true; }}
              onBlur={(event) => { if (!inTrack(event.relatedTarget)) hold.current.focus = false; }}
            >
              {CAROUSEL_ITEMS.map((capability) => (
                <li key={capability.id}>{renderTile(capability, false)}</li>
              ))}
              {!reducedMotion && Array.from({ length: repeats }, (_, repeat) =>
                CAROUSEL_ITEMS.map((capability) => (
                  <li
                    key={`${repeat}-${capability.id}`}
                    aria-hidden="true"
                    className="hm2-carousel-copy"
                    onClick={() => onOpen(capability)}
                  >
                    {renderTile(capability, true)}
                  </li>
                )),
              )}
            </ul>
          </div>
        </motion.nav>
      )}
    </AnimatePresence>
  );
}
