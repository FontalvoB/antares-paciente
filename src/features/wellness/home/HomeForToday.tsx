import { IonButton, useIonAlert } from "@ionic/react";
import { motion, type MotionProps } from "framer-motion";
import foodArt from "../../../assets/home-v2/food.webp";
import exerciseArt from "../../../assets/home-v2/exercise.webp";
import sleepArt from "../../../assets/home-v2/sleep.webp";
import waterArt from "../../../assets/explore/water.webp";
import { useI18n } from "../../../i18n/I18nContext";
import { CAPABILITIES, type Capability, type CapabilityId } from "../explore/capabilities";

const TILES: readonly { id: CapabilityId; label: string; art: string; tint: string }[] = [
  { id: "nutrition", label: "Registrar comida", art: foodArt, tint: "food" },
  { id: "exercise", label: "Sesión de hoy", art: exerciseArt, tint: "exercise" },
  { id: "protocol", label: "Hidratación", art: waterArt, tint: "water" },
  { id: "sleep", label: "Dormir mejor", art: sleepArt, tint: "sleep" },
];

/**
 * Rail de accesos inmediatos. Mantiene los destinos existentes y no muestra
 * tiempos estimados para sesiones que el paciente aún no tiene.
 */
export function HomeForToday({ notify, exerciseMinutes, onOpen, onHydration, onToggleNotify, onSeeAll, cardMotion }: {
  notify: readonly CapabilityId[];
  /** Minutos de la sesión de hoy según el Motor. */
  exerciseMinutes: number | null;
  onOpen: (capability: Capability) => void;
  onHydration: () => void;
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
        <IonButton fill="clear" className="hm2-link-button" onClick={onSeeAll} aria-haspopup="dialog">{t("Ver todo")}</IonButton>
      </div>
      <ul className="hm2-for-today">
        {TILES.map((tile, index) => {
          const capability = CAPABILITIES.find((item) => item.id === tile.id)!;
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
                aria-haspopup={upcoming ? "dialog" : undefined}
                aria-label={upcoming ? `${label}. ${t("Próximamente")}` : duration ? `${label}. ${duration}` : label}
                onClick={() => {
                  if (upcoming) askNotify(capability);
                  else if (tile.id === "protocol") onHydration();
                  else onOpen(capability);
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
