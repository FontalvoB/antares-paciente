import { HomeSectionTitle } from "./HomeSectionTitle";
import { useId, useState } from "react";
import { motion, type MotionProps } from "framer-motion";
import { IonButton, IonChip, IonIcon, IonItem, IonLabel, IonList } from "@ionic/react";
import { arrowForward, chevronForward, pin, peopleOutline } from "ionicons/icons";
import type { HomeCommunityHighlight } from "../../../graphql/community";
import { useI18n } from "../../../i18n/I18nContext";
import { formatDateForDisplay, toLocalISODate } from "../../../utils/dates";
import type { HomeCommunityEvent } from "./useHomeCommunityEvents";

/** Fecha `dd/mm/aaaa`, hora y piezas cortas (día, mes) del idioma activo de un instante ISO. */
function communityEventWhen(startsAt: string, locale: string) {
  const instant = new Date(startsAt);
  return {
    date: formatDateForDisplay(toLocalISODate(instant)),
    time: instant.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" }),
    day: instant.toLocaleDateString(locale, { day: "numeric" }),
    month: instant.toLocaleDateString(locale, { month: "short" }).replace(/\.$/, ""),
  };
}

/** Iniciales del autor (primera y última palabra); vacío si no tiene nombre. */
function authorMonogram(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const edges = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return edges.map((word) => Array.from(word)[0]).join("").toLocaleUpperCase();
}

/**
 * Comunidad en Inicio (AWA-214/219). Siempre ofrece la entrada real a
 * Comunidad; encima solo muestra lo que entrega el servidor: primero los
 * próximos eventos de clubes y después la publicación con foto. Cada tarjeta
 * es independiente. Si la imagen falta o no carga, se oculta la publicación
 * sin afectar a los eventos ni a la entrada a Comunidad.
 */
export function HomeCommunitySection({ post, events, onOpenPost, onOpenEvent, onOpenCommunity, motionProps }: {
  post: HomeCommunityHighlight | null;
  events: HomeCommunityEvent[] | null;
  onOpenPost: (postId: string) => void;
  onOpenEvent: (event: HomeCommunityEvent) => void;
  onOpenCommunity: () => void;
  motionProps?: MotionProps;
}) {
  const { t, lang } = useI18n();
  const locale = lang === "en" ? "en-US" : "es-CO";
  // La URL que falló: un cambio de publicación (otra URL) vuelve a intentar.
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const [loadedImage, setLoadedImage] = useState<string | null>(null);
  const imageUrl = post?.imageUrl?.trim() || null;
  const showPost = post !== null && imageUrl !== null && failedImage !== imageUrl;
  const ids = useId();
  const pinnedId = `${ids}-pinned`;
  const metaId = `${ids}-meta`;
  const excerptId = `${ids}-excerpt`;
  const monogram = post ? authorMonogram(post.authorName) : "";
  const postDate = post ? formatDateForDisplay(toLocalISODate(new Date(post.publishedAt))) : null;

  return (
    <motion.section className="hm2-community" aria-labelledby="hm2-community-title" {...motionProps}>
      <div className="hm2-community-head">
        <HomeSectionTitle id="hm2-community-title" icon={peopleOutline}>{t("Comunidad")}</HomeSectionTitle>
      </div>

      {events && events.length > 0 && (
        <section className="hm2-community-events" aria-labelledby="hm2-community-events-title">
          <h3 id="hm2-community-events-title">{t("Próximos eventos de clubes")}</h3>
          <IonList lines="none" className="hm2-community-event-list" aria-labelledby="hm2-community-events-title">
            {events.map((event) => {
              const when = communityEventWhen(event.startsAt, locale);
              return (
                <IonItem
                  key={event.id}
                  button
                  detail={false}
                  className="hm2-community-event"
                  aria-label={t("{title}, {club}, {date} a las {time}. Ver eventos del club", {
                    title: event.title, club: event.clubName, date: when.date, time: when.time,
                  })}
                  onClick={() => onOpenEvent(event)}
                >
                  <span slot="start" className="hm2-community-event-date" aria-hidden="true">
                    <span className="hm2-community-event-day">{when.day}</span>
                    <span className="hm2-community-event-month">{when.month}</span>
                  </span>
                  <IonLabel className="ion-text-wrap">
                    <h4>{event.title}</h4>
                    <p className="hm2-community-event-club">{event.clubName}</p>
                    <p>
                      <time dateTime={event.startsAt}>
                        {t("{date} · {time}", { date: when.date, time: when.time })}
                      </time>
                    </p>
                  </IonLabel>
                  <IonIcon slot="end" icon={chevronForward} aria-hidden="true" />
                </IonItem>
              );
            })}
          </IonList>
        </section>
      )}

      {showPost && (
        // Publicación de dominio estilo feed (cards de dominio: custom, ver
        // ionic-components): un único botón nativo con autor, pie de foto y la
        // foto real, para que un solo toque abra la publicación original.
        <button
          type="button"
          className="hm2-community-post"
          aria-label={t("Ver publicación de {name} en Comunidad", { name: post.authorName })}
          aria-describedby={[post.pinned ? pinnedId : null, metaId, post.excerpt ? excerptId : null].filter(Boolean).join(" ")}
          onClick={() => onOpenPost(post.id)}
        >
          <span className="hm2-community-post-head">
            {monogram && <span className="hm2-community-avatar" aria-hidden="true">{monogram}</span>}
            <span id={metaId} className="hm2-community-meta">
              <span className="hm2-community-author">{post.authorName}</span>
              <span aria-hidden="true"> · </span>
              <time dateTime={post.publishedAt}>{postDate}</time>
            </span>
            {post.pinned && (
              <IonChip id={pinnedId} className="hm2-community-pin">
                <IonIcon icon={pin} aria-hidden="true" />
                {t("Fijado")}
              </IonChip>
            )}
          </span>
          {post.excerpt && <span id={excerptId} className="hm2-community-excerpt">{post.excerpt}</span>}
          <span className="hm2-community-media" data-loaded={loadedImage === imageUrl ? "true" : undefined}>
            <img
              ref={(img) => { if (img?.complete && img.naturalWidth > 0) setLoadedImage(imageUrl); }}
              src={imageUrl}
              alt=""
              // Sin `loading="lazy"`: la foto ya se descargó al elegir la publicación
              // y diferirla aquí la hacía aparecer tarde al llegar con el scroll.
              decoding="async"
              onLoad={() => setLoadedImage(imageUrl)}
              onError={() => setFailedImage(imageUrl)}
            />
          </span>
          <span className="hm2-community-read" aria-hidden="true">
            {t("Ver publicación")}
            <IonIcon icon={arrowForward} />
          </span>
        </button>
      )}

      <IonButton fill="clear" className="hm2-community-cta hm2-community-entry" onClick={onOpenCommunity}>
        {t("Ir a Comunidad")}
        <IonIcon slot="end" icon={arrowForward} aria-hidden="true" />
      </IonButton>
    </motion.section>
  );
}
