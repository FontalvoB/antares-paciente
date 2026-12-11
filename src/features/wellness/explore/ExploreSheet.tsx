import { useMemo, useState, type ReactNode } from "react";
import {
  IonButton,
  IonContent,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonPopover,
  IonSearchbar,
  createAnimation,
  type Animation,
} from "@ionic/react";
import { motion, type MotionProps } from "framer-motion";
import {
  chevronForward,
  close,
  languageOutline,
  mailOutline,
  medkit,
  notificationsOutline,
  sparkles,
} from "ionicons/icons";
import { LanguageToggle } from "../../../components/LanguageToggle";
import { durations, seconds } from "../../../design/motion";
import { useMotionPrefs } from "../../../hooks/useMotionPrefs";
import { useI18n } from "../../../i18n/I18nContext";
import { light } from "../../../services/haptics";
import {
  matchCapabilities,
  pickFeature,
  sortForGrid,
  type Capability,
  type CapabilityId,
} from "./capabilities";
import { NotifyButton } from "./NotifyButton";
import { useLongPress } from "./useLongPress";
import "./explore.css";

/** Cascada de entrada de los tiles: 30 ms entre tiles, tope 240 ms (spec AWA-206). */
export const TILE_STAGGER_S = 0.03;
export const TILE_STAGGER_MAX_S = 0.24;

/** Fundido de 150 ms para abrir y cerrar con reduced motion (sin desplazamiento). */
function fade(entering: boolean) {
  return (baseEl: HTMLElement): Animation => {
    const root = baseEl.shadowRoot ?? baseEl;
    const parts = [root.querySelector(".modal-wrapper, .popover-wrapper"), root.querySelector("ion-backdrop")]
      .filter((el): el is Element => Boolean(el));
    // La hoja de iOS parte de translateY(100%) por CSS; sin desplazamiento hay
    // que dejarla en su sitio antes del fundido.
    return createAnimation()
      .addElement(baseEl)
      .duration(durations.fast)
      .easing("linear")
      .addAnimation(parts.map((el) => createAnimation().addElement(el)
        .beforeStyles({ transform: "none" })
        .fromTo("opacity", entering ? 0 : 1, entering ? 1 : 0)));
  };
}
const fadeIn = fade(true);
const fadeOut = fade(false);

/** Objeto 3D, foto o icono de una capacidad sobre su círculo de color. */
export function CapabilityArtwork({ capability, size }: { capability: Capability; size: number }) {
  const { art } = capability;
  return (
    <span className={`xp-art is-${art.kind}`} style={{ background: art.tint, width: size, height: size }} aria-hidden="true">
      {art.kind === "icon"
        ? <IonIcon icon={art.icon} />
        : <img src={art.src} alt="" width={size} height={size} decoding="async" draggable={false} />}
    </span>
  );
}

/** Tile de la rejilla "Disponible": objeto + nombre corto; mantener = peek. */
function CapabilityTile({ capability, onOpen, onPeek, motionProps }: {
  capability: Capability;
  onOpen: (capability: Capability) => void;
  onPeek: (capability: Capability, target: HTMLElement) => void;
  motionProps: MotionProps;
}) {
  const { t } = useI18n();
  const press = useLongPress((target) => onPeek(capability, target));
  const detail = capability.detail ? t(capability.detail.text, capability.detail.params) : t(capability.description);
  return (
    <motion.li className="xp-tile-cell" {...motionProps} {...press}>
      <IonButton
        fill="clear"
        className={`xp-tile${capability.id === "sos" ? " is-sos" : ""}`}
        aria-label={`${t(capability.label)}. ${detail}`}
        onClick={() => onOpen(capability)}
      >
        <span className="xp-tile-inner">
          <CapabilityArtwork capability={capability} size={52} />
          <span className="xp-tile-label">{t(capability.label)}</span>
        </span>
      </IonButton>
    </motion.li>
  );
}

/** Tarjeta de "Próximamente": degradado suave, borde punteado, foto y Avisar. */
function UpcomingCard({ capability, notified, onToggleNotify, onPeek, motionProps }: {
  capability: Capability;
  notified: boolean;
  onToggleNotify: (id: CapabilityId) => void;
  onPeek: (capability: Capability, target: HTMLElement) => void;
  motionProps: MotionProps;
}) {
  const { t } = useI18n();
  const press = useLongPress((target) => onPeek(capability, target));
  return (
    <motion.li className="xp-soon-cell" {...motionProps}>
      <article className="xp-soon-card" aria-label={`${t(capability.title)}, ${t("Próximamente")}`} {...press}>
        <CapabilityArtwork capability={capability} size={48} />
        <div className="xp-soon-copy">
          <h3>{t(capability.label)}</h3>
          <p>{t(capability.description)}</p>
        </div>
        <NotifyButton capability={capability} notified={notified} onToggle={onToggleNotify} className="xp-notify" compact />
      </article>
    </motion.li>
  );
}

/** Destacado editorial con foto. Si falla, el resto de Explorar sigue visible. */
function FeatureCard({ capability, notified, onOpen, onToggleNotify }: {
  capability: Capability;
  notified: boolean;
  onOpen: (capability: Capability) => void;
  onToggleNotify: (id: CapabilityId) => void;
}) {
  const { t } = useI18n();
  const [broken, setBroken] = useState(false);
  if (broken || !capability.feature) return null;
  const upcoming = capability.status === "upcoming";
  return (
    <section className="xp-feature" aria-labelledby="xp-feature-title">
      <img className="xp-feature-photo" src={capability.feature.photo} alt="" decoding="async" draggable={false} onError={() => setBroken(true)} />
      <div className="xp-feature-copy">
        <span className="xp-feature-badge">{upcoming ? t("Próximamente") : t("Nuevo")}</span>
        <h2 id="xp-feature-title">{t(capability.description)}</h2>
        <p>{t(capability.title)}</p>
      </div>
      {upcoming ? (
        <NotifyButton capability={capability} notified={notified} onToggle={onToggleNotify} className="xp-feature-notify" />
      ) : (
        <IonButton fill="clear" className="xp-feature-hit" aria-label={`${t(capability.title)}. ${t(capability.description)}`} onClick={() => onOpen(capability)} />
      )}
    </section>
  );
}

/**
 * Explorar (AWA-206, Figma "P2 · 11 · Explorar"): todo lo que la app ofrece,
 * desde el único registro `capabilities.ts`. Buscador con Vita, destacado
 * editorial, rejilla "Disponible" (lo más usado primero, SOS al final), rail
 * "Próximamente" con Avisar y "Tu cuenta" (Bandeja, Notificaciones, idioma).
 *
 * Es un `IonModal` de pantalla completa (foco atrapado, Escape y botón atrás
 * de Ionic). Con reduced motion abre y cierra con un fundido de 150 ms y los
 * tiles no entran en cascada.
 */
export function ExploreSheet({
  items,
  usage,
  isOpen,
  onDismiss,
  onDidDismiss,
  onInbox,
  onNotifications,
  notify,
  onOpen,
  onToggleNotify,
  onPanic,
  onAskVita,
}: {
  items: readonly Capability[];
  usage: Readonly<Record<string, number>>;
  isOpen: boolean;
  onDismiss: () => void;
  onDidDismiss?: () => void;
  /** Bandeja y avisos: antes en la cabecera de Inicio (AWA-210 deja solo SOS). */
  onInbox: () => void;
  onNotifications: () => void;
  notify: readonly CapabilityId[];
  onOpen: (capability: Capability) => void;
  onToggleNotify: (id: CapabilityId) => void;
  onPanic: () => void;
  onAskVita: () => void;
}) {
  const { t } = useI18n();
  const { reducedMotion, reducedTransparency, transition } = useMotionPrefs();
  const [query, setQuery] = useState("");
  const [peek, setPeek] = useState<{ capability: Capability; target: HTMLElement } | null>(null);

  const grid = useMemo(() => matchCapabilities(sortForGrid(items, usage), query, t), [items, usage, query, t]);
  const upcoming = useMemo(
    () => matchCapabilities(items.filter((item) => item.status === "upcoming"), query, t),
    [items, query, t],
  );
  const feature = query ? null : pickFeature(items);
  const empty = grid.length === 0 && upcoming.length === 0;
  const sosTile = grid.find((item) => item.id === "sos");
  const primary = query.trim() || grid.length <= 8
    ? grid
    : [...grid.filter((item) => item.id !== "sos").slice(0, sosTile ? 7 : 8), ...(sosTile ? [sosTile] : [])];
  const remaining = grid.filter((item) => !primary.includes(item));

  // Con reduced motion la hoja entera ya se funde en 150 ms: sin cascada.
  const enter = (index: number): MotionProps => reducedMotion
    ? { initial: false }
    : {
      initial: { opacity: 0, y: 10, scale: 0.96 },
      animate: { opacity: 1, y: 0, scale: 1 },
      transition: { ...transition("default"), delay: Math.min(index * TILE_STAGGER_S, TILE_STAGGER_MAX_S) },
    };

  const openPeek = (capability: Capability, target: HTMLElement) => {
    light();
    setPeek({ capability, target });
  };
  const open = (capability: Capability) => {
    setPeek(null);
    onOpen(capability);
  };

  const section = (id: string, title: string, children: ReactNode) => (
    <section className="xp-section" aria-labelledby={id}>
      <h2 id={id} className="xp-section-title">{title}</h2>
      {children}
    </section>
  );
  const tiles = (capabilities: readonly Capability[], offset = 0) => (
    <ul className="xp-grid">
      {capabilities.map((capability, index) => (
        <CapabilityTile key={capability.id} capability={capability} onOpen={open} onPeek={openPeek} motionProps={enter(offset + index)} />
      ))}
    </ul>
  );

  // Ionic actualiza atributos de overlays abiertos con valores de texto explícitos.
  return (
    <IonModal
      className="hm2-explore-sheet xp-modal"
      data-reduced-motion={String(reducedMotion)}
      data-reduced-transparency={String(reducedTransparency)}
      isOpen={isOpen}
      onDidDismiss={() => {
        setQuery("");
        setPeek(null);
        onDismiss();
        onDidDismiss?.();
      }}
      aria-labelledby="xp-title"
      enterAnimation={reducedMotion ? fadeIn : undefined}
      leaveAnimation={reducedMotion ? fadeOut : undefined}
    >
      <IonContent className="xp-content" fullscreen>
        <div className="xp-inner">
          <div className="xp-toolbar">
            <IonButton className="xp-close" onClick={onDismiss} aria-label={t("Cerrar")}>
              <IonIcon slot="icon-only" icon={close} aria-hidden="true" />
            </IonButton>
            <IonButton className="xp-sos" data-sos-access onClick={onPanic} aria-label={t("Abrir SOS de emergencia")}>
              <IonIcon slot="start" icon={medkit} aria-hidden="true" />
              SOS
            </IonButton>
          </div>

          <header className="xp-header">
            <h1 id="xp-title">{t("Explorar")}</h1>
            <p>{t("Todo lo que puedes hacer en Agentic Wellness")}</p>
          </header>

          <IonSearchbar
            className="xp-search"
            value={query}
            searchIcon={sparkles}
            placeholder={t("Busca o pregúntale a Vita")}
            aria-label={t("Busca o pregúntale a Vita")}
            showCancelButton="never"
            enterkeyhint="search"
            onIonInput={(event) => setQuery(event.detail.value ?? "")}
            onKeyDown={(event) => {
              if (event.key === "Enter" && empty && query.trim()) onAskVita();
            }}
          />

          {feature && (
            <FeatureCard
              key={feature.id}
              capability={feature}
              notified={notify.includes(feature.id)}
              onOpen={open}
              onToggleNotify={onToggleNotify}
            />
          )}

          {empty ? (
            <div className="xp-empty" role="status">
              <p>{t("No encontramos «{query}» en Explorar.", { query: query.trim() })}</p>
              <IonButton shape="round" className="xp-ask" onClick={onAskVita}>
                <IonIcon slot="start" icon={sparkles} aria-hidden="true" />
                {t("Pregúntale a Vita")}
              </IonButton>
            </div>
          ) : (
            <>
              {primary.length > 0 && section("xp-available", t("Disponible"), tiles(primary))}
              {upcoming.length > 0 && section("xp-upcoming", t("Próximamente"), (
                <ul className="xp-soon-rail">
                  {upcoming.map((capability, index) => (
                    <UpcomingCard
                      key={capability.id}
                      capability={capability}
                      notified={notify.includes(capability.id)}
                      onToggleNotify={onToggleNotify}
                      onPeek={openPeek}
                      motionProps={enter(primary.length + index)}
                    />
                  ))}
                </ul>
              ))}
              {remaining.length > 0 && section("xp-more", t("Más opciones"), tiles(remaining, primary.length + upcoming.length))}
            </>
          )}

          {section("xp-account", t("Tu cuenta"), (
            <IonList lines="none" className="xp-account">
              <IonItem button detail={false} onClick={onInbox}>
                <IonIcon slot="start" icon={mailOutline} aria-hidden="true" />
                <IonLabel>{t("Bandeja")}</IonLabel>
                <IonIcon slot="end" icon={chevronForward} className="xp-chevron" aria-hidden="true" />
              </IonItem>
              <IonItem button detail={false} onClick={onNotifications}>
                <IonIcon slot="start" icon={notificationsOutline} aria-hidden="true" />
                <IonLabel>{t("Notificaciones")}</IonLabel>
                <IonIcon slot="end" icon={chevronForward} className="xp-chevron" aria-hidden="true" />
              </IonItem>
              <IonItem>
                <IonIcon slot="start" icon={languageOutline} aria-hidden="true" />
                <IonLabel>{t("Idioma")}</IonLabel>
                <div slot="end"><LanguageToggle /></div>
              </IonItem>
            </IonList>
          ))}
        </div>

        <IonPopover
          className="xp-peek"
          data-reduced-transparency={String(reducedTransparency)}
          isOpen={Boolean(peek)}
          event={peek ? { target: peek.target } as unknown as Event : undefined}
          reference="trigger"
          side="top"
          alignment="center"
          onDidDismiss={() => setPeek(null)}
          enterAnimation={reducedMotion ? fadeIn : undefined}
          leaveAnimation={reducedMotion ? fadeOut : undefined}
        >
          {peek && (
            <motion.div
              className="xp-peek-body"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={reducedMotion ? { duration: seconds("fast") } : transition("playful")}
            >
              <CapabilityArtwork capability={peek.capability} size={88} />
              <h3>{t(peek.capability.title)}</h3>
              <p>
                {peek.capability.detail
                  ? t(peek.capability.detail.text, peek.capability.detail.params)
                  : t(peek.capability.description)}
              </p>
              {peek.capability.status === "available" ? (
                <IonButton shape="round" className="xp-peek-open" onClick={() => open(peek.capability)}>
                  {t("Abrir")}
                </IonButton>
              ) : (
                <NotifyButton capability={peek.capability} notified={notify.includes(peek.capability.id)} onToggle={onToggleNotify} />
              )}
            </motion.div>
          )}
        </IonPopover>
      </IonContent>
    </IonModal>
  );
}
