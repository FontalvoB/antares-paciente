import { motion, type MotionProps } from "framer-motion";
import { IonButton, IonChip, IonIcon } from "@ionic/react";
import { arrowForward, pin, peopleOutline } from "ionicons/icons";
import type { HomeCommunityHighlight } from "../../../graphql/community";
import { useI18n } from "../../../i18n/I18nContext";
import { formatDateForDisplay, toLocalISODate } from "../../../utils/dates";

/**
 * Publicación relevante de Comunidad en Inicio. Solo muestra lo que entrega el
 * servidor (autor, fecha, extracto y si está fijada); un único botón abre la
 * conversación original en Comunidad.
 */
export function HomeCommunityCard({ post, onOpen, motionProps }: {
  post: HomeCommunityHighlight;
  onOpen: (postId: string) => void;
  motionProps?: MotionProps;
}) {
  const { t } = useI18n();
  const date = toLocalISODate(new Date(post.publishedAt));
  return (
    <motion.section className="hm2-community" aria-labelledby="hm2-community-title" {...motionProps}>
      <div className="hm2-community-head">
        <span className="hm2-community-icon" aria-hidden="true"><IonIcon icon={peopleOutline} /></span>
        <h2 id="hm2-community-title">{t("Comunidad")}</h2>
        {post.pinned && (
          <IonChip className="hm2-community-pin">
            <IonIcon icon={pin} aria-hidden="true" />
            {t("Fijado")}
          </IonChip>
        )}
      </div>
      <p className="hm2-community-meta">
        <span className="hm2-community-author">{post.authorName}</span>
        <span aria-hidden="true"> · </span>
        <time dateTime={post.publishedAt}>{formatDateForDisplay(date)}</time>
      </p>
      <p className="hm2-community-excerpt">{post.excerpt}</p>
      <IonButton
        fill="clear"
        className="hm2-community-cta"
        aria-label={t("Ver conversación de {name} en Comunidad", { name: post.authorName })}
        onClick={() => onOpen(post.id)}
      >
        {t("Ver conversación")}
        <IonIcon slot="end" icon={arrowForward} aria-hidden="true" />
      </IonButton>
    </motion.section>
  );
}
