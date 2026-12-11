import { localizedError } from "../../utils/localizedError";
import { OwnPostDeleteButton } from "./OwnPostDeleteButton";
import { shareCommunityContent } from "../../utils/community-sharing";
import { countCommunityComments } from "../../utils/community-comments"
import { CommunityVideo } from "./CommunityVideo";
import { IonAlert, IonIcon, IonModal } from '@ionic/react'
import {
  chatbubbleEllipsesOutline,
  flagOutline,
  heart,
  heartOutline,
  pin,
  repeat,
  repeatOutline,
  shareSocialOutline,
} from 'ionicons/icons'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Post, RepostRef } from '../../graphql/community'
import type { FeedPostView } from '../../hooks/useCommunity'
import { useI18n } from '../../i18n/I18nContext'
import { Avatar, timeAgo } from './community'
import { PollBlock } from './PollBlock'

/** Direcciones del estallido de partículas al dar like (cono hacia arriba). */
const BURST: Array<[number, number]> = [
  [0, -30],
  [-16, -24],
  [16, -24],
  [-26, -10],
  [26, -10],
]

/** Razones de reporte disponibles. */
const REPORT_REASONS = [
  'Spam',
  'Contenido inapropiado',
  'Información falsa',
  'Acoso o bullying',
  'Otro',
]

/** Tarjeta de publicación estilo X/Instagram: media protagonista (si hay),
 *  texto, fila de iconos limpios (like, comentario, compartir, repost, reportar)
 *  y hilo de comentarios al fondo para que el feed nunca se vea vacío. */
export function PostCard({
  view,
  index = 0,
  onOpen,
  onOpenImage,
  onOpenProfile,
  onToggleLike,
  onToggleRepost,
  onReportPost,
  onReportComment,
  onToggleCommentLike,
  onFetchPostReposts,
  onVotePoll,
  myId,
  onToast,
  onDeletePost,
}: {
  onDeletePost?: (id: string) => Promise<void>
  view: FeedPostView
  index?: number
  onOpen: (p: Post) => void
  onOpenImage?: (url: string, mediaType: 'IMAGE' | 'VIDEO' | null) => void
  /** Click en el avatar del autor → abre su perfil. */
  onOpenProfile?: (profileId: string) => void
  onToggleLike: (p: Post) => Promise<void>
  onToggleRepost?: (p: Post) => Promise<{ id: string; reposts: RepostRef[] } | null>
  onReportPost?: (postId: string, reason: string, details?: string) => Promise<{ id: string } | null | undefined>
  onReportComment?: (commentId: string, reason: string, details?: string) => Promise<{ id: string } | null | undefined>
  onToggleCommentLike?: (commentId: string, liked: boolean) => Promise<{ id: string; likes: { id: string; profileId: string }[] } | null>
  onFetchPostReposts?: (postId: string) => Promise<Pick<{ id: string; displayName: string; avatarUrl: string | null }, 'id' | 'displayName' | 'avatarUrl'>[]>
  /** Vota una opción de encuesta (devuelve el post con los resultados). */
  onVotePoll?: (optionId: string) => Promise<Post | undefined>
  /** Id del perfil actual (para marcar la opción votada). */
  myId?: string | null
  onToast: (msg: string, kind?: 'ok' | 'err' | 'info' | 'warn') => void
}) {
  const { likeCount: serverLikeCount, likedByMe: serverLikedByMe, repostCount, repostedByMe } = view
  const { post } = view
  const { t, lang } = useI18n()
  // Copia local del post: el voto actualiza los resultados al instante.
  const [viewPost, setViewPost] = useState(view.post)
  useEffect(() => setViewPost(view.post), [view.post])

  async function handleVote(optionId: string) {
    if (!onVotePoll) return
    const updated = await onVotePoll(optionId)
    if (updated?.poll) {
      setViewPost((prev) => ({ ...prev, poll: updated.poll }))
    }
  }
  const [liking, setLiking] = useState(false)
  const likePending = useRef(false)
  const [optimisticLike, setOptimisticLike] = useState<{liked:boolean;count:number}|null>(null)
  const likedByMe = optimisticLike?.liked ?? serverLikedByMe
  const likeCount = optimisticLike?.count ?? serverLikeCount
  useEffect(() => {
    if (!liking && optimisticLike?.liked === serverLikedByMe) setOptimisticLike(null)
  }, [liking, optimisticLike, serverLikedByMe, serverLikeCount])
  useEffect(() => { setOptimisticLike(null) }, [post.id])
  // Re-dispara el pop del corazón + shockwave + partículas en cada like.
  const heartKey = useRef(0)
  const [heartTick, setHeartTick] = useState(0)
  // Like por doble toque en la foto: corazón gigante + animación.
  const [dblTick, setDblTick] = useState(0)
  useEffect(() => {
    if (!dblTick) return
    // Clear even when motion is disabled or WebKit drops animationend.
    const timer = window.setTimeout(() => setDblTick(0), 1050)
    return () => window.clearTimeout(timer)
  }, [dblTick])
  const openTimerRef = useRef(0)
  const lastDoubleRef = useRef(0)
  useEffect(() => () => window.clearTimeout(openTimerRef.current), [])

  // --- Estado: reporte ---
  const [reportOpen, setReportOpen] = useState(false)
  const [reportTarget, setReportTarget] = useState<{ type: 'post' | 'comment'; id: string } | null>(null)

  // --- Estado: viewer de reposts ---
  const [repostViewerOpen, setRepostViewerOpen] = useState(false)
  const [repostProfiles, setRepostProfiles] = useState<Array<{ id: string; displayName: string; avatarUrl: string | null }>>([])
  const [repostLoading, setRepostLoading] = useState(false)

  async function handleLike() {
    if (likePending.current) return
    const wasLiked = likedByMe
    const previousCount = likeCount
    likePending.current = true
    setLiking(true)
    setOptimisticLike({liked: !wasLiked, count: Math.max(0, previousCount + (wasLiked ? -1 : 1))})
    if (!wasLiked) {
      heartKey.current += 1
      setHeartTick(heartKey.current)
      navigator.vibrate?.(12)
    }
    try {
      // Send the pre-tap state so the mutation chooses like/unlike correctly.
      const requestPost = myId ? {...post, likes: wasLiked
        ? (post.likes.some(l => l.profileId === myId) ? post.likes : [...post.likes, {id:`local-${myId}`, profileId:myId}])
        : post.likes.filter(l => l.profileId !== myId)} : post
      await onToggleLike(requestPost)
    } catch (e) {
      setOptimisticLike({liked: wasLiked, count: previousCount})
      onToast(localizedError(e, { t, lang }, 'No se pudo actualizar la reacción. Intenta de nuevo.'), 'err')
    } finally {
      likePending.current = false
      setLiking(false)
    }
  }

  async function handleRepost() {
    if (!onToggleRepost || post.clientStatus) return
    try {
      await onToggleRepost(viewPost)
      onToast(repostedByMe ? t('Repost eliminado') : t('Reposteado'), 'ok')
    } catch (e) {
      onToast(localizedError(e, { t, lang }, 'No se pudo actualizar el repost. Intenta de nuevo.'), 'err')
    }
  }

  function openReport(type: 'post' | 'comment', id: string) {
    setReportTarget({ type, id })
    setReportOpen(true)
  }

  async function submitReport(reason: string) {
    if (!reportTarget) return
    try {
      if (reportTarget.type === 'post') {
        await onReportPost?.(reportTarget.id, reason)
      } else {
        await onReportComment?.(reportTarget.id, reason)
      }
      onToast(t('Reporte enviado'), 'ok')
    } catch (e) {
      onToast(localizedError(e, { t, lang }, 'No se pudo enviar el reporte. Intenta de nuevo.'), 'err')
    }
    setReportTarget(null)
  }

  async function openRepostViewer() {
    if (!onFetchPostReposts || repostCount === 0) return
    setRepostLoading(true)
    setRepostViewerOpen(true)
    try {
      const profiles = await onFetchPostReposts(viewPost.id)
      setRepostProfiles(profiles)
    } catch {
      onToast(t('Error al cargar reposts'), 'err')
    } finally {
      setRepostLoading(false)
    }
  }

  async function handleCommentLike(commentId: string, liked: boolean) {
    if (!onToggleCommentLike) return
    try {
      const result = await onToggleCommentLike(commentId, liked)
      if (result) {
        setViewPost((prev) => ({
          ...prev,
          comments: prev.comments.map((c) => {
            if (c.id === commentId) return { ...c, likes: result.likes }
            return {
              ...c,
              replies: c.replies.map((r) =>
                r.id === commentId ? { ...r, likes: result.likes } : r,
              ),
            }
          }),
        }))
      }
    } catch (e) {
      onToast(localizedError(e, { t, lang }, 'No se pudo actualizar la reacción. Intenta de nuevo.'), 'err')
    }
  }

  function handleMediaClick() {
    if (openTimerRef.current) {
      handleMediaDouble()
      return
    }
    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = 0
      if (onOpenImage) onOpenImage(post.imageUrl!, post.mediaType)
      else onOpen(post)
    }, 300)
  }

  function handleMediaDouble() {
    window.clearTimeout(openTimerRef.current)
    openTimerRef.current = 0
    // Desktop dblclick follows the second click; animate/mutate only once.
    const now = Date.now()
    if (now - lastDoubleRef.current < 200) return
    lastDoubleRef.current = now
    heartKey.current += 1
    setDblTick(heartKey.current)
    if (!likedByMe && !post.clientStatus) void handleLike()
  }

  async function sharePost() {
    try {
      const result = await shareCommunityContent(t('Comunidad Agentic Wellness IA'), `${post.profile.displayName} · Agentic Wellness IA\n\n${post.body || t('Publicación con imagen')}`)
      if (result === 'copied') onToast(t('Contenido copiado para compartir'), 'ok')
    } catch { onToast(t('No se pudo compartir. Inténtalo de nuevo.'), 'err') }
  }

  const burstStyle: CSSProperties = {
    '--dx': '0px',
    '--dy': '0px',
  } as CSSProperties

  return (
    <div className="com-post" style={{ animationDelay: `${Math.min(index * 45, 270)}ms` }}>
      <div className="com-post-head">
        <Avatar
          name={post.profile.displayName}
          seedId={post.profile.id}
          size={44}
          src={post.profile.avatarUrl}
          style={{ boxShadow: '0 0 0 2px var(--wh), 0 2px 8px rgba(16,42,80,0.14)' }}
          onClick={() => onOpenProfile?.(post.profile.id)}
        />
        <div className="com-post-id">
          <div className="com-post-name">{post.profile.displayName}</div>
          <div className="com-post-time">{timeAgo(post.createdAt, t)}</div>
        </div>
        {post.pinned && (
          <span
            className="chip chip-gold"
            style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}
          >
            <IonIcon aria-hidden="true" icon={pin} style={{ fontSize: 12 }} /> {t('Fijado')}
          </span>
        )}
        {!post.clientStatus && <OwnPostDeleteButton postId={post.id} authorId={post.profile.id} myId={myId} onDelete={onDeletePost} onReport={() => openReport('post', post.id)} onToast={onToast} />}
      </div>

      {post.clientStatus && <div className={`com-post-delivery ${post.clientStatus}`} role={post.clientStatus === 'failed' ? 'alert' : 'status'}>{t(post.clientStatus === 'sending' ? 'Publicando…' : 'No pudimos confirmar la publicación. Revisa Comunidad antes de volver a publicar para evitar duplicados.')}</div>}
      {post.imageUrl && (
        <div className="com-post-media">
          {post.mediaType === 'VIDEO' ? (
            <CommunityVideo
              className="com-post-image"
              src={post.imageUrl}
              controls
              muted
              playsInline
              preload="metadata"
            />
          ) : (
            <img
              className="com-post-image"
              src={post.imageUrl}
              alt={t("Imagen de {name}", { name: post.profile.displayName })}
              loading="lazy"
              onClick={handleMediaClick}
              onDoubleClick={handleMediaDouble}
            />
          )}
          {dblTick > 0 && (
            <span key={dblTick} className="com-dbl-heart" aria-hidden>
              <IonIcon aria-hidden="true" icon={heart} />
            </span>
          )}
        </div>
      )}

      <div className="com-post-body">{viewPost.body}</div>

      {viewPost.poll && (
        <PollBlock poll={viewPost.poll} myId={myId ?? null} onVote={post.clientStatus ? async () => {} : handleVote} />
      )}

      <div className="com-post-actions">
        <button
          className={`com-act-btn like ${likedByMe ? 'on' : ''}`}
          disabled={liking || !!post.clientStatus}
          onClick={() => void handleLike()}
          aria-label={t(likedByMe ? "Quitar me gusta" : "Me gusta")}
          aria-pressed={likedByMe}
        >
          {likedByMe && heartTick > 0 && (
            <span key={`ring${heartTick}`} className="com-react-ring" aria-hidden />
          )}
          {heartTick > 0 && (
            <span key={`burst${heartTick}`} className="com-react-burst" aria-hidden>
              {BURST.map(([dx, dy], j) => (
                <i
                  key={j}
                  style={{ ...burstStyle, '--dx': `${dx}px`, '--dy': `${dy}px` } as CSSProperties}
                />
              ))}
            </span>
          )}
          <IonIcon aria-hidden="true"
            key={`${likedByMe}-${heartTick}`}
            className="com-react-ico"
            icon={likedByMe ? heart : heartOutline}
          />
          <span className="com-react-count">{likeCount}</span>
        </button>
        <button type="button" className="com-act-btn" onClick={() => {if(!post.clientStatus)onOpen(post)}} aria-label={t('Ver comentarios')}>
          <IonIcon aria-hidden="true" className="com-react-ico" icon={chatbubbleEllipsesOutline} />
          <span className="com-react-count">{countCommunityComments(post.comments)}</span>
        </button>
        {onToggleRepost && (
          <button
            type="button"
            className={`com-act-btn repost ${repostedByMe ? 'on' : ''}`}
            onClick={() => void handleRepost()}
            aria-label={t('Repostear')}
          >
            <IonIcon aria-hidden="true" className="com-react-ico" icon={repostedByMe ? repeat : repeatOutline} />
            {repostCount > 0 && (
              <span
                className="com-react-count com-react-count-link"
                onClick={(e) => { e.stopPropagation(); void openRepostViewer() }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter') void openRepostViewer() }}
              >
                {repostCount}
              </span>
            )}
          </button>
        )}
        <button type="button" className="com-act-btn" onClick={() => void sharePost()} aria-label={t('Compartir')}>
          <IonIcon aria-hidden="true" className="com-react-ico" icon={shareSocialOutline} />
        </button>
      </div>

      {countCommunityComments(post.comments) > 0 && (
        <div className="com-post-thread">
          {post.comments.slice(0, 2).map((c) => {
            const cLiked = myId != null && c.likes.some((l) => l.profileId === myId)
            return (
              <div className="com-thread-line" key={c.id}>
                <span className="com-thread-author">{c.profile.displayName}</span>
                <span className="com-thread-body">{c.body}</span>
                {onToggleCommentLike && (
                  <button
                    type="button"
                    className={`com-thread-like ${cLiked ? 'on' : ''}`}
                    onClick={() => void handleCommentLike(c.id, cLiked)}
                    aria-label={t('Me gusta del comentario')}
                  >
                    <IonIcon aria-hidden="true" icon={cLiked ? heart : heartOutline} style={{ fontSize: 12 }} />
                    {c.likes.length > 0 && <span>{c.likes.length}</span>}
                  </button>
                )}
                {onReportComment && (
                  <button
                    type="button"
                    className="com-thread-report"
                    onClick={() => openReport('comment', c.id)}
                    aria-label={t('Reportar comentario')}
                  >
                    <IonIcon aria-hidden="true" icon={flagOutline} style={{ fontSize: 11 }} />
                  </button>
                )}
              </div>
            )
          })}
          {countCommunityComments(post.comments) > 2 && (
            <button type="button" className="com-thread-more" onClick={() => {if(!post.clientStatus)onOpen(post)}}>
              {t('Ver los {count} comentarios', { count: String(countCommunityComments(post.comments)) })}
            </button>
          )}
        </div>
      )}

      {/* Diálogo de reporte */}
      <IonAlert
        isOpen={reportOpen}
        header={reportTarget?.type === 'post' ? t('Reportar publicación') : t('Reportar comentario')}
        subHeader={t('Selecciona un motivo')}
        inputs={REPORT_REASONS.map((r) => ({
          type: 'radio' as const,
          label: t(r),
          value: r,
        }))}
        buttons={[
          { text: t('Cancelar'), role: 'cancel' },
          {
            text: t('Enviar reporte'),
            handler: (data: string[]) => {
              if (data?.[0]) void submitReport(data[0])
            },
          },
        ]}
        onDidDismiss={() => setReportOpen(false)}
      />

      {/* Modal de reposts */}
      <IonModal isOpen={repostViewerOpen} onDidDismiss={() => setRepostViewerOpen(false)}>
        <div className="com-modal">
          <div className="com-modal-head">
            <h3>{t('Reposteado por')}</h3>
          </div>
          <div className="com-modal-body">
            {repostLoading ? (
              <div className="com-modal-loading">{t('Cargando…')}</div>
            ) : repostProfiles.length === 0 ? (
              <div className="com-modal-empty">{t('Sin reposts todavía')}</div>
            ) : (
              <div className="com-repost-list">
                {repostProfiles.map((p) => (
                  <div className="com-repost-item" key={p.id}>
                    <Avatar name={p.displayName} seedId={p.id} size={36} src={p.avatarUrl} />
                    <span className="com-repost-name">{p.displayName}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </IonModal>
    </div>
  )
}
