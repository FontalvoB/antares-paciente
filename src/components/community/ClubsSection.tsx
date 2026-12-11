import { useEffect, useMemo, useRef, useState } from "react";
import { useSubscription } from "urql";
import { IonActionSheet, IonButton, IonIcon, IonSearchbar } from "@ionic/react";
import {
  albumsOutline,
  arrowBack,
  calendarOutline,
  chevronForward,
  peopleOutline,
  qrCodeOutline,
  radioOutline,
  sendOutline,
  thumbsUpOutline,
} from "ionicons/icons";
import type {
  Profile,
  Post,
  Comment,
  PostAuthor,
} from "../../graphql/community";
import type { FeedPostView } from "../../hooks/useCommunity";
import { useI18n } from "../../i18n/I18nContext";
import type { ToastKind } from "../../types";
import type {
  Club,
  ClubEvent,
  ClubPost,
  LiveSession,
} from "../../graphql/clubs";
import {
  fetchClubs,
  fetchMyClubs,
  fetchClub,
  fetchClubFeed,
  fetchClubEvents,
  fetchClubLiveSessions,
  joinClubDirect,
  joinWithInvitation,
  requestMembership,
  leaveClub,
  confirmAttendance,
  joinWaitlist,
  checkIn,
  sendLiveChatMessage,
  toggleClubPostLike,
  addClubComment,
  voteClubPoll,
} from "../../services/clubs-api";
import { LIVE_CHAT_MESSAGE_ADDED } from "../../graphql/clubs-operations";
import {
  CLUB_CATEGORIES,
  coverGradient,
  formatDateTime,
  initials,
} from "../../utils/clubs-helpers";
import { recommendClubForCondition } from "../../utils/club-recommendations";
import { getMyNutritionPlan } from "../../services/nutrition/my-nutrition-plan-service";
import { EmptyState } from "./community";
import { PostCard } from "./PostCard";

interface ClubsSectionProps {
  me: Profile | null;
  onToast: (message: string, kind?: ToastKind) => void;
  /** Club cuyo detalle debe abrirse en Eventos (pista de Inicio, AWA-219). */
  openEventsFor?: string | null;
  /** Se llama al terminar de abrirlo (o al fallar) para no repetirlo. */
  onOpenEventsDone?: () => void;
}

type InnerTab = "info" | "feed" | "eventos" | "lives";

/** Sección "Clubes" integrada en la Comunidad: lista de clubes + detalle
 *  con feed (PostCard), eventos y lives. Datos mock (contrato congelado). */
export function ClubsSection({ me, onToast, openEventsFor = null, onOpenEventsDone }: ClubsSectionProps) {
  const { t, lang } = useI18n();
  const [clubs, setClubs] = useState<Club[]>([]);
  const [myClubs, setMyClubs] = useState<Club[]>([]);
  const [loading, setLoading] = useState(true);
  /* Condición objetivo del plan clínico (Fase 10, Task 2.3): alimenta el
     recomendador de clubes. null = sin plan o fallo → sin insignia. */
  const [condition, setCondition] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [categorySlots, setCategorySlots] = useState(2);
  const categoryBar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = categoryBar.current; if (!el) return;
    const observer = new ResizeObserver(([entry]) => setCategorySlots(Math.max(1, Math.min(CLUB_CATEGORIES.length, Math.floor((entry.contentRect.width - 145) / 105)))));
    observer.observe(el); return () => observer.disconnect();
  }, []);
  const [category, setCategory] = useState<string>("all");
  const [onlyMine, setOnlyMine] = useState(false);
  const [selected, setSelected] = useState<Club | null>(null);
  const [innerTab, setInnerTab] = useState<InnerTab>("info");
  const [posts, setPosts] = useState<ClubPost[]>([]);
  const [events, setEvents] = useState<ClubEvent[]>([]);
  const [lives, setLives] = useState<LiveSession[]>([]);
  const [requested, setRequested] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [inviteToken, setInviteToken] = useState("");
  const [liveChat, setLiveChat] = useState<LiveSession | null>(null);
  const [draft, setDraft] = useState("");
  const [commentDraft, setCommentDraft] = useState<Record<string, string>>({});

  /* Chat del live en vivo: cuando el modal está abierto, suscribimos mensajes
     nuevos y los anexamos al chat local sin refetch. */
  const liveChatRef = useRef(liveChat);
  liveChatRef.current = liveChat;
  const [liveSub] = useSubscription<{
    liveChatMessageAdded: {
      id: string;
      senderProfileId: string;
      body: string;
      sentAt: string;
    };
  }>({
    query: LIVE_CHAT_MESSAGE_ADDED,
    variables: { liveId: liveChat?.id ?? "" },
    pause: !liveChat,
  });
  useEffect(() => {
    const msg = liveSub.data?.liveChatMessageAdded;
    if (!msg || !liveChatRef.current) return;
    setLiveChat((prev) => {
      if (!prev || prev.chat.some((m) => m.id === msg.id)) return prev;
      return {
        ...prev,
        chat: [
          ...prev.chat,
          {
            id: msg.id,
            sender: { id: msg.senderProfileId, displayName: "Miembro" },
            body: msg.body,
            sentAt: msg.sentAt,
          },
        ],
      };
    });
  }, [liveSub.data]);

  const reloadClubs = async () => {
    const [all, mine] = await Promise.all([fetchClubs({}), fetchMyClubs()]);
    setClubs(all);
    setMyClubs(mine);
    setLoading(false);
    // Plan clínico para la recomendación: 404 sin plan → null (el servicio
    // lo absorbe); cualquier otro fallo degrada a sin insignia, nunca rompe.
    try {
      const plan = await getMyNutritionPlan();
      setCondition(plan?.targetCondition ?? null);
    } catch {
      setCondition(null);
    }
  };

  useEffect(() => {
    void reloadClubs();
  }, []);

  const loadClub = async (clubId: string) => {
    const [c, p, e, l] = await Promise.all([
      fetchClub(clubId),
      fetchClubFeed(clubId),
      fetchClubEvents(clubId),
      fetchClubLiveSessions(clubId),
    ]);
    setSelected(c);
    setPosts(
      c.myMembership ? p : p.filter((post) => post.visibility === "PUBLICO"),
    );
    setEvents(e);
    setLives(l);
    setRequested(false);
  };

  const openClub = async (clubId: string) => {
    setSelected(null);
    setInnerTab("info");
    await loadClub(clubId);
  };

  // Desde Inicio: abre el club directamente en Eventos. La visibilidad la decide
  // el servidor; si el club ya no se puede ver, vuelve a la lista con un aviso.
  const eventsDone = useRef(onOpenEventsDone);
  eventsDone.current = onOpenEventsDone;
  useEffect(() => {
    if (!openEventsFor) return;
    let active = true;
    setSelected(null);
    setInnerTab("info");
    loadClub(openEventsFor)
      .then(() => {
        if (active) setInnerTab("eventos");
      })
      .catch(() => {
        if (!active) return;
        setSelected(null);
        onToast(t("No pudimos abrir los eventos de ese club."), "warn");
      })
      .finally(() => {
        if (active) eventsDone.current?.();
      });
    return () => {
      active = false;
    };
    // Solo reacciona a una nueva pista; `loadClub`, `onToast` y `t` no la cambian.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openEventsFor]);

  const backToList = () => {
    setSelected(null);
    void reloadClubs();
  };

  const visibleClubs = useMemo(() => {
    const query = q.trim().toLowerCase();
    return clubs.filter((c) => {
      if (onlyMine && c.myMembership === null) return false;
      if (category !== "all" && c.category !== category) return false;
      if (
        query &&
        !`${c.name} ${c.description} ${c.tags.join(" ")}`
          .toLowerCase()
          .includes(query)
      ) {
        return false;
      }
      return true;
    });
  }, [clubs, q, category, onlyMine]);

  const isMember = selected?.myMembership !== null;

  /* Club destacado por afinidad clínica (Fase 10, Task 2.3): solo resalta,
     la unión sigue siendo voluntaria. */
  const recommendedId = useMemo(
    () => recommendClubForCondition(clubs, condition)?.id ?? null,
    [clubs, condition],
  );

  const join = async () => {
    if (!selected) return;
    if (selected.visibility === "PUBLICO") {
      await joinClubDirect(selected.id);
      onToast(t("Te uniste al club"));
      await loadClub(selected.id);
    } else if (selected.visibility === "PRIVADO") {
      await requestMembership(selected.id);
      setRequested(true);
      onToast(t("Solicitud enviada"), "info");
    } else {
      setQrOpen(true);
    }
  };

  const joinWithInvite = async () => {
    if (!selected) return;
    const token = (inviteToken.trim() || inviteTokenFromUrl()) as string;
    if (!token) {
      onToast(t("Pega el código de invitación"), "info");
      return;
    }
    try {
      await joinWithInvitation(selected.id, token);
      setQrOpen(false);
      onToast(t("Te uniste al club"));
      await loadClub(selected.id);
    } catch {
      onToast(t("La invitación no es válida o ya expiró"), "err");
    }
  };

  const inviteTokenFromUrl = (): string | null => {
    if (typeof window === "undefined") return null;
    const params = new URLSearchParams(window.location.search);
    const t = params.get("club-token");
    return t && t.trim().length > 0 ? t.trim() : null;
  };

  const exit = async () => {
    if (!selected) return;
    await leaveClub(selected.id);
    onToast(t("Saliste del club"), "info");
    await loadClub(selected.id);
  };

  const attend = async (event: ClubEvent) => {
    if (event.status === "LLENO") {
      await joinWaitlist(event.id);
      onToast(t("Te agregamos a la lista de espera"), "info");
    } else {
      await confirmAttendance(event.id);
      onToast(t("Asistencia confirmada"));
    }
    await loadClub(event.clubId);
  };

  const doCheckIn = async (event: ClubEvent) => {
    await checkIn(event.id);
    onToast(t("Check-in registrado"));
    await loadClub(event.clubId);
  };

  const sendChat = async () => {
    if (!selected || !liveChat || !draft.trim()) return;
    await sendLiveChatMessage(liveChat.id, draft.trim());
    setDraft("");
  };

  const toggleLike = async (clubId: string, post: ClubPost) => {
    const updated = await toggleClubPostLike(clubId, post.id);
    setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  const submitComment = async (post: ClubPost) => {
    const body = (commentDraft[post.id] ?? "").trim();
    if (!body || !selected) return;
    const updated = await addClubComment(selected.id, post.id, body);
    setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setCommentDraft((prev) => ({ ...prev, [post.id]: "" }));
  };

  const votePoll = async (optionId: string) => {
    if (!selected) return;
    const updated = await voteClubPoll(selected.id, optionId);
    setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  const myId = me?.id ?? null;

  /* ── Detalle del club ─────────────────────────────────────────────── */

  if (selected) {
    const feedViews: FeedPostView[] = posts.map((p) => {
      const likedByMe = myId != null && p.likes.includes(myId);
      return {
        post: toFeedPost(p),
        likeCount: p.likes.length,
        likedByMe,
        repostCount: 0,
        repostedByMe: false,
      };
    });

    return (
      <>
        <div className="club-detail-backbar">
          <button type="button" className="club-detail-back" onClick={backToList}>
            <IonIcon aria-hidden="true" icon={arrowBack} /> {t("Volver a clubes")}
          </button>
        </div>
        <div
          style={{
            margin: "10px 14px 0",
            height: 170,
            borderRadius: 20,
            background: selected.coverUrl
              ? `url(${selected.coverUrl}) center/cover no-repeat`
              : coverGradient(selected.category),
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            position: "relative",
          }}
        >
          {!selected.coverUrl && (
            <span
              style={{
                fontSize: 52,
                fontWeight: 900,
                color: "rgba(255,255,255,0.9)",
                letterSpacing: 2,
              }}
            >
              {initials(selected.name)}
            </span>
          )}
          <span
            style={{
              position: "absolute",
              top: 12,
              left: 12,
              background: "rgba(255,255,255,0.22)",
              backdropFilter: "blur(6px)",
              color: "#fff",
              fontSize: 11,
              fontWeight: 800,
              padding: "4px 12px",
              borderRadius: 99,
            }}
          >
            {t(selected.category)}
          </span>
          <span
            style={{
              position: "absolute",
              bottom: 12,
              left: 12,
              background: "rgba(0,0,0,0.35)",
              color: "#fff",
              fontSize: 11,
              fontWeight: 800,
              padding: "4px 12px",
              borderRadius: 99,
            }}
          >
            {t(visibilityText(selected.visibility))}
          </span>
          {isMember && (
            <span
              style={{
                position: "absolute",
                bottom: 12,
                right: 12,
                background: "rgba(255,255,255,0.9)",
                color: "#111",
                fontSize: 11,
                fontWeight: 900,
                padding: "4px 12px",
                borderRadius: 99,
              }}
            >
              {t(roleText(selected.myMembership!))}
            </span>
          )}
        </div>
        <div
          style={{
            padding: "14px 16px 24px",
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <h1 style={{ fontSize: 21, fontWeight: 900, margin: 0 }}>
            {selected.name}
          </h1>
          <p
            style={{
              fontSize: 13.5,
              color: "var(--ion-color-medium)",
              margin: 0,
              lineHeight: 1.5,
            }}
          >
            {selected.description}
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <StatPill
              icon={peopleOutline}
              text={`${selected.memberCount} ${t("miembros")}`}
            />
            <StatPill
              icon={calendarOutline}
              text={`${events.length} ${t("eventos")}`}
            />
            <StatPill
              icon={radioOutline}
              text={`${lives.length} ${t("lives")}`}
            />
            {selected.maxMembers && (
              <StatPill
                icon={peopleOutline}
                text={`${t("Capacidad")} ${selected.maxMembers}`}
              />
            )}
          </div>

          {!isMember ? (
            <IonButton expand="block" onClick={join}>
              {selected.visibility === "PRIVADO"
                ? requested
                  ? t("Solicitud enviada")
                  : t("Solicitar ingreso")
                : selected.visibility === "INVITACION"
                  ? t("Tengo invitación")
                  : t("Unirme al club")}
            </IonButton>
          ) : (
            <IonButton expand="block" fill="outline" onClick={exit}>
              {t("Salir del club")}
            </IonButton>
          )}

          <div
            style={{
              display: "flex",
              gap: 6,
              overflowX: "auto",
              padding: "6px 0",
            }}
          >
            {(
              [
                ["info", albumsOutline, t("Información")],
                ["feed", albumsOutline, t("Feed")],
                ["eventos", calendarOutline, t("Eventos")],
                ["lives", radioOutline, t("Lives")],
              ] as const
            ).map(([id, icon, label]) => (
              <IonButton
                key={id}
                size="small"
                fill={innerTab === id ? "solid" : "outline"}
                shape="round"
                onClick={() => setInnerTab(id)}
              >
                <IonIcon aria-hidden="true" icon={icon} slot="start" />
                {label}
              </IonButton>
            ))}
          </div>

          {innerTab === "info" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <Block
                title={t("Reglas")}
                lines={selected.rules}
                empty={t("Sin reglas definidas")}
              />
              <Block
                title={t("Objetivos")}
                lines={selected.objectives}
                empty={t("Sin objetivos definidos")}
              />
              <div>
                <p style={{ fontSize: 13, fontWeight: 800, marginBottom: 6 }}>
                  {t("Etiquetas")}
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {selected.tags.map((tag) => (
                    <Pill key={tag} label={`#${tag}`} />
                  ))}
                </div>
              </div>
            </div>
          )}

          {innerTab === "feed" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {!isMember && (
                <p
                  style={{
                    fontSize: 12.5,
                    color: "var(--ion-color-medium)",
                    margin: 0,
                  }}
                >
                  {t("Únete al club para comentar y reaccionar")}
                </p>
              )}
              {feedViews.length === 0 ? (
                <EmptyState
                  icon={albumsOutline}
                  title={t("Aún no hay publicaciones")}
                  hint={t("Las publicaciones del club aparecerán aquí")}
                />
              ) : (
                feedViews.map((view, i) => (
                  <div key={view.post.id}>
                    <PostCard
                      view={view}
                      index={i}
                      onOpen={() => undefined}
                      onToggleLike={async () => {
                        await toggleLike(
                          selected.id,
                          posts.find((p) => p.id === view.post.id)!,
                        );
                      }}
                      onVotePoll={async (optionId) => {
                        await votePoll(optionId);
                        const post = posts.find((p) => p.id === view.post.id);
                        if (!post) return view.post;
                        return toFeedPost(
                          await fetchClubFeed(selected.id).then(
                            (fp) => fp.find((x) => x.id === post.id) ?? post,
                          ),
                        );
                      }}
                      myId={myId}
                      onToast={onToast}
                    />
                    {isMember && (
                      <div
                        style={{
                          display: "flex",
                          gap: 6,
                          padding: "0 12px 12px",
                        }}
                      >
                        <input
                          value={commentDraft[view.post.id] ?? ""}
                          onChange={(e) =>
                            setCommentDraft((prev) => ({
                              ...prev,
                              [view.post.id]: e.target.value,
                            }))
                          }
                          placeholder={t("Comentar…")}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              const post = posts.find(
                                (p) => p.id === view.post.id,
                              );
                              if (post) void submitComment(post);
                            }
                          }}
                          style={{
                            flex: 1,
                            borderRadius: 99,
                            border: "1px solid var(--ion-color-light-shade)",
                            padding: "8px 14px",
                            fontSize: 13,
                            background: "var(--ion-background-color)",
                          }}
                        />
                        <IonButton
                          size="small"
                          disabled={!(commentDraft[view.post.id] ?? "").trim()}
                          onClick={() => {
                            const post = posts.find(
                              (p) => p.id === view.post.id,
                            );
                            if (post) void submitComment(post);
                          }}
                        >
                          <IonIcon aria-hidden="true" icon={sendOutline} />
                        </IonButton>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {innerTab === "eventos" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {events.length === 0 ? (
                <EmptyState
                  icon={calendarOutline}
                  title={t("Este club aún no tiene eventos")}
                  hint={t("Próximamente habrá actividades del club")}
                />
              ) : (
                events.map((event, i) => (
                  <div
                    key={event.id}
                    className="club-event-card"
                    style={{
                      animationDelay: `${Math.min(i * 60, 240)}ms`,
                    }}
                  >
                    <DatePill iso={event.startsAt} type={event.type} />
                    <div className="club-event-main">
                      <p className="club-event-title">
                        <span className="club-event-name">{event.title}</span>
                        {event.status === "LLENO" && (
                          <span className="club-event-full">{t("Lleno")}</span>
                        )}
                      </p>
                      <p className="club-event-meta">
                        {event.type === "PRESENCIAL"
                          ? (event.location ?? t("Sin ubicación"))
                          : t("Virtual")}
                      </p>
                      <div
                        className="club-event-track"
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={event.maxAttendees ?? 100}
                        aria-valuenow={Math.min(
                          event.confirmedCount,
                          event.maxAttendees ?? event.confirmedCount,
                        )}
                      >
                        <div
                          className={
                            event.maxAttendees &&
                            event.confirmedCount >= event.maxAttendees
                              ? "club-event-fill full"
                              : "club-event-fill"
                          }
                          style={{
                            width: `${event.maxAttendees ? Math.min(100, Math.round((event.confirmedCount / event.maxAttendees) * 100)) : Math.min(100, event.confirmedCount * 4)}%`,
                          }}
                        />
                      </div>
                      <p className="club-event-counts">
                        {event.confirmedCount}
                        {event.maxAttendees
                          ? `/${event.maxAttendees}`
                          : ""}{" "}
                        {t("confirmados")}
                        {event.waitlistCount > 0 &&
                          ` · ${event.waitlistCount} ${t("en espera")}`}
                      </p>
                      {event.myAttendance === null && (
                        <IonButton
                          size="small"
                          className="club-event-btn"
                          onClick={() => void attend(event)}
                        >
                          {event.status === "LLENO"
                            ? t("Lista de espera")
                            : t("Confirmar asistencia")}
                        </IonButton>
                      )}
                      {event.myAttendance === "CONFIRMADO" && (
                        <IonButton
                          size="small"
                          fill="outline"
                          className="club-event-btn"
                          onClick={() => void doCheckIn(event)}
                        >
                          {t("Check-in")}
                        </IonButton>
                      )}
                      {event.myAttendance === "LISTA_ESPERA" && (
                        <span className="club-event-status warn">
                          {t("En lista de espera")}
                        </span>
                      )}
                      {event.myAttendance === "CHECKIN" && (
                        <span className="club-event-status ok">
                          {t("Check-in registrado")}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {innerTab === "lives" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {lives.length === 0 ? (
                <EmptyState
                  icon={radioOutline}
                  title={t("Este club aún no tiene lives")}
                  hint={t("Las transmisiones en vivo del club aparecerán aquí")}
                />
              ) : (
                lives.map((live) => (
                  <div key={live.id} className="club-live-card">
                    <div
                      className={
                        live.status === "ACTIVO"
                          ? "club-live-thumb live"
                          : "club-live-thumb"
                      }
                    >
                      {live.status === "ACTIVO" && (
                        <span className="live-pulse club-live-badge">
                          {t("EN VIVO")}
                        </span>
                      )}
                      <span className="club-live-ico" aria-hidden="true">
                        <IonIcon aria-hidden="true" icon={radioOutline} />
                      </span>
                      <span className="club-live-kicker">
                        {live.status === "ACTIVO"
                          ? t("EN VIVO")
                          : t("LIVE Agentic Wellness IA")}
                      </span>
                    </div>
                    <p className="club-live-title">{live.title}</p>
                    <p className="club-live-date">
                      {formatDateTime(live.scheduledStartAt, lang)}
                    </p>
                    {live.status === "ACTIVO" && (
                      <IonButton
                        size="small"
                        className="club-event-btn"
                        onClick={() => setLiveChat(live)}
                      >
                        {t("Entrar al live")}
                      </IonButton>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Modal invitación QR */}
        {qrOpen && (
          <ModalOverlay onClose={() => setQrOpen(false)}>
            <IonIcon aria-hidden="true"
              icon={qrCodeOutline}
              style={{ fontSize: 90, color: "var(--ion-color-dark)" }}
            />
            <p style={{ fontSize: 13, textAlign: "center", margin: 0 }}>
              {t(
                "Club solo por invitación: escanea el QR o usa el enlace del organizador",
              )}
            </p>
            <input
              value={inviteToken}
              onChange={(e) => setInviteToken(e.target.value)}
              placeholder={t("Código de invitación")}
              style={{
                width: "100%",
                borderRadius: 99,
                border: "1px solid var(--ion-color-light-shade)",
                padding: "9px 14px",
                fontSize: 13,
                textAlign: "center",
                background: "var(--ion-background-color)",
              }}
            />
            <IonButton expand="block" onClick={() => void joinWithInvite()}>
              {t("Unirme con invitación")}
            </IonButton>
          </ModalOverlay>
        )}

        {/* Modal live con chat */}
        {liveChat && (
          <ModalOverlay onClose={() => setLiveChat(null)}>
            <p style={{ fontSize: 15, fontWeight: 900, margin: 0 }}>
              {liveChat.title}
            </p>
            <div
              style={{
                height: 120,
                borderRadius: 10,
                background:
                  "linear-gradient(135deg, rgba(255,59,48,0.15), var(--ion-color-light))",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
              }}
            >
              <IonIcon aria-hidden="true"
                icon={radioOutline}
                style={{ fontSize: 22, color: "var(--ion-color-danger)" }}
              />
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 900,
                  letterSpacing: 1,
                  color: "var(--ion-color-danger)",
                }}
              >
                {t("EN VIVO")}
              </span>
            </div>
            <div
              style={{
                height: 150,
                overflowY: "auto",
                display: "flex",
                flexDirection: "column",
                gap: 6,
              }}
            >
              {liveChat.chat.length === 0 ? (
                <p style={{ fontSize: 12, color: "var(--ion-color-medium)" }}>
                  {t("Aún no hay mensajes")}
                </p>
              ) : (
                liveChat.chat.map((m) => (
                  <div
                    key={m.id}
                    style={{ display: "flex", gap: 6, fontSize: 12.5 }}
                  >
                    <span style={{ fontWeight: 800, flexShrink: 0 }}>
                      {m.sender.displayName}:
                    </span>
                    <span>{m.body}</span>
                  </div>
                ))
              )}
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={t("Escribe un mensaje…")}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void sendChat();
                }}
                style={{
                  flex: 1,
                  borderRadius: 99,
                  border: "1px solid var(--ion-color-light-shade)",
                  padding: "9px 14px",
                  fontSize: 13,
                  background: "var(--ion-background-color)",
                }}
              />
              <IonButton
                size="small"
                onClick={() => void sendChat()}
                disabled={!draft.trim()}
              >
                <IonIcon aria-hidden="true" icon={sendOutline} />
              </IonButton>
            </div>
          </ModalOverlay>
        )}
      </>
    );
  }

  /* ── Lista de clubes ──────────────────────────────────────────────── */

  return (
    <>
      <div className="com-discover-header com-clubs-header">
        <div className="com-banner-main">
          <div className="com-banner-title"><IonIcon aria-hidden="true" icon={peopleOutline} />{t("Clubes")}</div>
          <div className="com-banner-sub"><IonIcon aria-hidden="true" icon={albumsOutline} />{t("Conecta a través de tus intereses")}</div>
        </div>
        <IonButton
          size="small"
          fill={onlyMine ? "solid" : "outline"}
          shape="round"
          onClick={() => setOnlyMine((v) => !v)}
        >
          {t("Mis clubes")} ({myClubs.length})
        </IonButton>
      </div>
      <div className="com-search-wrap">
        <IonSearchbar
          mode="md"
          className="com-searchbar"
          value={q}
          onIonInput={(e) => setQ(e.target.value ?? "")}
          placeholder={t("Buscar clubes…")}
        />
      </div>
      <div ref={categoryBar} className="club-category-bar">
        <Chip active={category === "all"} label={t("Todos")} onClick={() => setCategory("all")} />
        {CLUB_CATEGORIES.slice(0, categorySlots).map(c => (
          <Chip key={c} active={category === c} label={t(c)} onClick={() => setCategory(c)} />
        ))}
        {categorySlots < CLUB_CATEGORIES.length && <Chip
          active={category !== "all" && !CLUB_CATEGORIES.slice(0, categorySlots).some(c => c === category)}
          label={category !== "all" && !CLUB_CATEGORIES.slice(0, categorySlots).some(c => c === category) ? `${t(category)} ▾` : `${t("Más")} ▾`}
          onClick={() => setCategoriesOpen(true)} />}
      </div>
      <IonActionSheet isOpen={categoriesOpen} onDidDismiss={() => setCategoriesOpen(false)} buttons={[
        ...CLUB_CATEGORIES.map(c => ({text: t(c), handler: () => {setCategory(c); setCategoriesOpen(false)}})),
        {text: t("Cancelar"), role: "cancel"},
      ]} />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 10,
          padding: "0 14px 24px",
        }}
      >
        {loading ? (
          <EmptyState
            icon={albumsOutline}
            title={t("Cargando clubes…")}
            hint=""
          />
        ) : visibleClubs.length === 0 ? (
          <EmptyState
            icon={albumsOutline}
            title={t("No se encontraron clubes")}
            hint={t("Prueba con otra búsqueda o categoría")}
          />
        ) : (
          visibleClubs.map((club) => (
            <button
              key={club.id}
              type="button"
              onClick={() => void openClub(club.id)}
              className="com-club-card"
              style={{
                display: "flex",
                flexDirection: "column",
                textAlign: "left",
                borderRadius: 20,
                overflow: "hidden",
                border: "1px solid var(--ion-color-light-shade)",
                background: "var(--ion-background-color)",
                boxShadow: "0 6px 18px rgba(0,0,0,0.05)",
              }}
            >
              <div
                style={{
                  height: 96,
                  background: club.coverUrl
                    ? `url(${club.coverUrl}) center/cover no-repeat`
                    : coverGradient(club.category),
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  position: "relative",
                }}
              >
                {!club.coverUrl && (
                  <span
                    style={{
                      fontSize: 30,
                      fontWeight: 900,
                      color: "rgba(255,255,255,0.9)",
                      letterSpacing: 1,
                    }}
                  >
                    {initials(club.name)}
                  </span>
                )}
                <span
                  style={{
                    position: "absolute",
                    top: 10,
                    right: 10,
                    background: "rgba(255,255,255,0.22)",
                    backdropFilter: "blur(6px)",
                    color: "#fff",
                    fontSize: 10.5,
                    fontWeight: 800,
                    padding: "4px 10px",
                    borderRadius: 99,
                  }}
                >
                  {t(club.category)}
                </span>
                {club.id === recommendedId && (
                  <span
                    style={{
                      position: "absolute",
                      top: 10,
                      left: 10,
                      display: "flex",
                      alignItems: "center",
                      gap: 4,
                      background: "linear-gradient(135deg, #7c3aed, #4f46e5)",
                      color: "#fff",
                      fontSize: 10.5,
                      fontWeight: 800,
                      padding: "4px 10px",
                      borderRadius: 99,
                    }}
                  >
                    <IonIcon aria-hidden="true" icon={thumbsUpOutline} style={{ fontSize: 12 }} />
                    {t("Recomendado para ti")}
                  </span>
                )}
                {club.myMembership && (
                  <span
                    style={{
                      position: "absolute",
                      bottom: 10,
                      right: 10,
                      background: "rgba(0,0,0,0.35)",
                      color: "#fff",
                      fontSize: 10,
                      fontWeight: 800,
                      padding: "3px 9px",
                      borderRadius: 99,
                    }}
                  >
                    {/* Sin «Miembro · Miembro»: el rol solo se añade si no es el de miembro. */}
                    {roleText(club.myMembership) === "Miembro"
                      ? t("Miembro")
                      : `${t("Miembro")} · ${t(roleText(club.myMembership))}`}
                  </span>
                )}
              </div>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                  padding: "12px 14px 14px",
                }}
              >
                <span style={{ fontWeight: 900, fontSize: 15 }}>
                  {club.name}
                </span>
                <span
                  style={{ fontSize: 12, color: "var(--ion-color-medium)" }}
                >
                  {visibilityText(club.visibility) && `${t(visibilityText(club.visibility))} · `}{club.memberCount}{" "}
                  {t("miembros")}
                </span>
                <span
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    marginTop: 2,
                    fontSize: 11.5,
                    color: "var(--ion-color-primary)",
                    fontWeight: 800,
                  }}
                >
                  {t("Ver el club")}
                  <IonIcon aria-hidden="true" icon={chevronForward} style={{ fontSize: 11 }} />
                </span>
              </div>
            </button>
          ))
        )}
      </div>
    </>
  );
}

/** Convierte un post de club al shape `Post` que consume PostCard. */
export function toFeedPost(p: ClubPost): Post {
  const author: PostAuthor = {
    id: p.author.id,
    displayName: p.author.displayName,
    avatarUrl: p.author.avatarUrl ?? null,
    isSystem: false,
  };
  return {
    id: p.id,
    body: p.body,
    pinned: p.pinned,
    imageUrl: null,
    mediaType: null,
    poll: p.poll
      ? {
          id: p.poll.id,
          options: p.poll.options.map((o) => ({
            id: o.id,
            text: o.text,
            votes: o.votes.map((v) => ({ id: v, profileId: v })),
          })),
        }
      : null,
    createdAt: p.createdAt,
    profile: author,
    likes: p.likes.map((l) => ({ id: l, profileId: l })),
    reposts: [],
    comments: p.comments.map((c): Comment => ({
      id: c.id,
      postId: p.id,
      parentCommentId: null,
      body: c.body,
      createdAt: c.createdAt,
      profile: {
        id: c.author.id,
        displayName: c.author.displayName,
        avatarUrl: c.author.avatarUrl ?? null,
      },
      likes: c.likes.map((l) => ({ id: l, profileId: l })),
      replies: [],
    })),
  };
}

/** Pill de estadística con icono (estilo IG). */
function StatPill({ icon, text }: { icon: string; text: string }) {
  return (
    <span
      style={{
        display: "flex",
        alignItems: "center",
        gap: 5,
        padding: "6px 12px",
        borderRadius: 99,
        background: "var(--ion-color-light)",
        fontSize: 12,
        fontWeight: 800,
        color: "var(--ion-color-dark)",
      }}
    >
      <IonIcon aria-hidden="true"
        icon={icon}
        style={{ fontSize: 13, color: "var(--ion-color-primary)" }}
      />
      {text}
    </span>
  );
}

/** Pill de fecha estilo IG: día grande + mes + icono de tipo. */
function DatePill({ iso, type }: { iso: string; type: ClubEvent["type"] }) {
  const { lang } = useI18n();
  const d = new Date(iso);
  return (
    <span
      className={
        type === "PRESENCIAL" ? "club-date-pill" : "club-date-pill virtual"
      }
      aria-hidden="true"
    >
      <span className="club-date-day">{d.getDate()}</span>
      <span className="club-date-month">
        {d.toLocaleDateString(lang === "en" ? "en-US" : "es-CO", { month: "short" }).replace(".", "")}
      </span>
      <IonIcon aria-hidden="true"
        icon={type === "PRESENCIAL" ? calendarOutline : radioOutline}
        className="club-date-ico"
      />
    </span>
  );
}

function Pill({ label }: { label: string }) {
  return (
    <span
      style={{
        padding: "4px 10px",
        borderRadius: 99,
        background: "var(--ion-color-light)",
        fontSize: 12,
        fontWeight: 700,
        color: "var(--ion-color-medium)",
      }}
    >
      {label}
    </span>
  );
}

function Chip({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <IonButton
      size="small"
      fill={active ? "solid" : "outline"}
      shape="round"
      onClick={onClick}
    >
      {label}
    </IonButton>
  );
}

function Block({
  title,
  lines,
  empty,
}: {
  title: string;
  lines: string[];
  empty: string;
}) {
  return (
    <div>
      <p style={{ fontSize: 13, fontWeight: 800, marginBottom: 6 }}>{title}</p>
      {lines.length === 0 ? (
        <p
          style={{
            fontSize: 12.5,
            color: "var(--ion-color-medium)",
            margin: 0,
          }}
        >
          {empty}
        </p>
      ) : (
        <ul
          style={{
            margin: 0,
            paddingLeft: 18,
            display: "flex",
            flexDirection: "column",
            gap: 3,
          }}
        >
          {lines.map((line, i) => (
            <li key={i} style={{ fontSize: 13, lineHeight: 1.45 }}>
              {line}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ModalOverlay({
  children,
  onClose,
}: {
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.55)",
        zIndex: 60,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--ion-background-color)",
          borderRadius: 20,
          padding: 22,
          width: "100%",
          maxWidth: 340,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 12,
        }}
      >
        {children}
      </div>
    </div>
  );
}

function visibilityText(visibility: Club["visibility"]): string {
  switch (visibility) {
    case "PUBLICO":
      return "Público";
    case "PRIVADO":
      return "Privado";
    case "INVITACION":
      return "Solo invitación";
    default:
      return "";
  }
}

function roleText(role: string): string {
  switch (role) {
    case "ADMIN":
      return "Administrador";
    case "MODERADOR":
      return "Moderador";
    default:
      return "Miembro";
  }
}
