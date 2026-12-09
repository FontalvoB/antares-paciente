import { IonButton, useIonAlert } from "@ionic/react";
import { motion, type MotionProps } from "framer-motion";
import foodArt from "../../../assets/home-v2/food.webp";
import exerciseArt from "../../../assets/home-v2/exercise.webp";
import sleepArt from "../../../assets/home-v2/sleep.webp";
import { useI18n } from "../../../i18n/I18nContext";
import { CAPABILITIES, type Capability, type CapabilityId } from "../explore/capabilities";

const TILES: readonly { id: CapabilityId; label: string; art: string; tint: string }[] = [
  { id: "nutrition", label: "Comida", art: foodArt, tint: "food" },
  { id: "exercise", label: "Ejercicio", art: exerciseArt, tint: "exercise" },
  { id: "sleep", label: "Dormir mejor", art: sleepArt, tint: "sleep" },
];

/**
 * "Para hoy" (AWA-210): tres accesos con objeto 3D. Abren el módulo real del
 * plan; uno sin módulo todavía se marca Próximamente y ofrece Avisar.
 */
export function HomeForToday({ notify, exerciseMinutes, onOpen, onToggleNotify, cardMotion }: {
  notify: readonly CapabilityId[];
  /** Minutos de la sesión de hoy según el Motor; sin dato, solo "Ejercicio". */
  exerciseMinutes: number | null;
  onOpen: (capability: Capability) => void;
  onToggleNotify: (id: CapabilityId) => void;
  cardMotion?: (index: number) => MotionProps;
}) {
  const { t, lang } = useI18n();
  const minutes = new Intl.NumberFormat(lang === "en" ? "en-US" : "es-CO");
  const labelFor = (tile: (typeof TILES)[number]) =>
    tile.id === "exercise" && exerciseMinutes
      ? t("Ejercicio {minutes} min", { minutes: minutes.format(exerciseMinutes) })
      : t(tile.label);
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
        <h2 id="hm2-today-for-title">{t("Para hoy")}</h2>
      </div>
      <ul className="hm2-for-today">
        {TILES.map((tile, index) => {
          const capability = CAPABILITIES.find((item) => item.id === tile.id)!;
          const upcoming = capability.status === "upcoming";
          return (
            <motion.li key={tile.id} {...cardMotion?.(index)}>
              <IonButton
                fill="clear"
                className={`hm2-tile hm2-tile-${tile.tint}${upcoming ? " is-upcoming" : ""}`}
                aria-haspopup={upcoming ? "dialog" : undefined}
                aria-label={upcoming ? `${labelFor(tile)}. ${t("Próximamente")}` : labelFor(tile)}
                onClick={() => (upcoming ? askNotify(capability) : onOpen(capability))}
              >
                <span className="hm2-tile-inner">
                  <span className="hm2-tile-art" aria-hidden="true">
                    <img src={tile.art} alt="" width={34} height={34} draggable={false} />
                  </span>
                  {upcoming && <span className="hm2-tile-soon" aria-hidden="true">{t("Pronto")}</span>}
                  <span className="hm2-tile-label">{labelFor(tile)}</span>
                </span>
              </IonButton>
            </motion.li>
          );
        })}
      </ul>
    </section>
  );
}
