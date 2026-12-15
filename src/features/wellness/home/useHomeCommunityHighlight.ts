import { useEffect, useState } from "react";
import { useClient } from "urql";
import {
  HOME_COMMUNITY_HIGHLIGHT_QUERY,
  HOME_COMMUNITY_IMAGE_POSTS_QUERY,
  type HomeCommunityHighlight,
  type HomeCommunityHighlightResult,
  type HomeCommunityImagePostsResult,
} from "../../../graphql/community";
import { isCommunityPostId } from "../../../utils/community-home-hint";
import { communityMediaUrl } from "../../../utils/community-media";
import { getGatewayBaseUrl } from "../../../utils/apiBaseUrl";

/** Tope defensivo del extracto: el servidor ya lo recorta, la tarjeta solo lo respeta. */
const MAX_EXCERPT = 280;
/** Publicaciones recientes entre las que se elige la de Inicio. */
const FEED_TAKE = 30;
const LAST_SHOWN_KEY = "home.community-post.last.v1.";

/**
 * Acepta solo una publicación completa y válida; cualquier otra forma se omite.
 * Con `captionOptional`, una foto sin texto también vale (publicaciones del feed).
 */
export function parseHomeCommunityHighlight(raw: unknown, { captionOptional = false } = {}): HomeCommunityHighlight | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const { id, excerpt, authorName, publishedAt, pinned, imageUrl } = item;
  if (!isCommunityPostId(id)) return null;
  if (typeof excerpt !== "string" || (!captionOptional && !excerpt.trim())) return null;
  if (typeof authorName !== "string" || !authorName.trim()) return null;
  if (typeof publishedAt !== "string" || Number.isNaN(Date.parse(publishedAt))) return null;
  if (typeof pinned !== "boolean") return null;
  if (typeof imageUrl !== "string") return null;
  const image = imageUrl.trim();
  const gateway = getGatewayBaseUrl();
  const path = gateway && image.startsWith(`${gateway}/`) ? image.slice(gateway.length) : image;
  if (!/^https:\/\//i.test(image) && !/^\/(?:storage|api\/v1\/community\/storage)\/community\/posts\//.test(path)) return null;
  const text = excerpt.trim();
  return {
    id,
    excerpt: text.length > MAX_EXCERPT ? `${text.slice(0, MAX_EXCERPT - 1).trimEnd()}…` : text,
    authorName: authorName.trim(),
    publishedAt,
    pinned,
    imageUrl: communityMediaUrl(image),
  };
}

/** Publicación del feed con foto (no video ni encuesta sin imagen) en la forma de la tarjeta de Inicio. */
export function parseHomeCommunityImagePost(raw: unknown): HomeCommunityHighlight | null {
  if (!raw || typeof raw !== "object") return null;
  const post = raw as Record<string, unknown>;
  if (post.mediaType !== "IMAGE") return null;
  const profile = post.profile as Record<string, unknown> | null | undefined;
  return parseHomeCommunityHighlight({
    id: post.id,
    excerpt: typeof post.body === "string" ? post.body : "",
    authorName: profile?.displayName,
    publishedAt: post.createdAt,
    pinned: post.pinned,
    imageUrl: post.imageUrl,
  }, { captionOptional: true });
}

/** Elige una al azar, sin repetir la última que vio esta cuenta si hay otra. */
export function pickHomeCommunityPost(
  posts: HomeCommunityHighlight[],
  lastShownId: string | null,
  random: () => number = Math.random,
): HomeCommunityHighlight | null {
  const pool = posts.length > 1 ? posts.filter((post) => post.id !== lastShownId) : posts;
  if (!pool.length) return null;
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
}

/** Tiempo máximo que se espera la foto antes de mostrar la tarjeta igual. */
const PRELOAD_TIMEOUT_MS = 4000;

/**
 * Descarga y decodifica la foto antes de mostrar la tarjeta, para que al llegar
 * con el scroll ya esté lista (sin recuadro vacío ni aparición tardía). Nunca
 * rechaza: si falla o tarda, la tarjeta sigue su curso (la propia tarjeta
 * oculta la publicación si la foto no carga).
 */
export function preloadCommunityImage(url: string, timeoutMs = PRELOAD_TIMEOUT_MS): Promise<void> {
  if (typeof Image === "undefined") return Promise.resolve();
  return new Promise((resolve) => {
    const img = new Image();
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, timeoutMs);
    img.decoding = "async";
    img.onload = () => { (img.decode ? img.decode() : Promise.resolve()).then(finish, finish); };
    img.onerror = finish;
    img.src = url;
  });
}

function readLastShown(owner: string): string | null {
  try { return localStorage.getItem(LAST_SHOWN_KEY + owner); } catch { return null; }
}
function rememberShown(owner: string, id: string) {
  try { localStorage.setItem(LAST_SHOWN_KEY + owner, id); } catch { /* sin almacenamiento: solo se pierde el no repetir */ }
}

/** Cuenta cada regreso de la app a primer plano (abrir de nuevo tras salir). */
function useForegroundVisits() {
  const [visits, setVisits] = useState(0);
  useEffect(() => {
    let wasHidden = document.visibilityState === "hidden";
    const onVisibility = () => {
      if (document.visibilityState === "hidden") wasHidden = true;
      else if (wasHidden) { wasHidden = false; setVisits((count) => count + 1); }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);
  return visits;
}

/**
 * Publicación de Comunidad para Inicio: una con foto, elegida al azar entre las
 * recientes del feed cada vez que se abre la app (al iniciar, al volver a primer
 * plano o al refrescar), sin repetir la anterior. Si el feed no trae fotos, usa
 * la destacada del servidor. Devuelve `null` sin sesión, mientras carga o si no
 * hay publicación elegible. El resultado queda atado a la cuenta y al cliente que
 * lo pidieron. `refreshKey` vuelve a consultar (pull-to-refresh).
 */
export function useHomeCommunityHighlight(owner: string | null, refreshKey = 0): HomeCommunityHighlight | null {
  const client = useClient();
  const visits = useForegroundVisits();
  const [state, setState] = useState<{
    owner: string;
    client: unknown;
    value: HomeCommunityHighlight | null;
  } | null>(null);

  useEffect(() => {
    if (!owner) return;
    let live = true;
    const settle = async (value: HomeCommunityHighlight | null) => {
      if (value) await preloadCommunityImage(value.imageUrl);
      if (!live) return;
      if (value) rememberShown(owner, value.id);
      setState({ owner, client, value });
    };
    const highlight = () => client
      .query<HomeCommunityHighlightResult>(HOME_COMMUNITY_HIGHLIGHT_QUERY, {}, { requestPolicy: "network-only" })
      .toPromise()
      .then((result) => (result.error ? null : parseHomeCommunityHighlight(result.data?.homeCommunityHighlight)));
    client
      .query<HomeCommunityImagePostsResult>(HOME_COMMUNITY_IMAGE_POSTS_QUERY, { take: FEED_TAKE, skip: 0 }, { requestPolicy: "network-only" })
      .toPromise()
      .then(async (result) => {
        const posts = result.error ? [] : (result.data?.feed ?? []).flatMap((raw) => parseHomeCommunityImagePost(raw) ?? []);
        return pickHomeCommunityPost(posts, readLastShown(owner)) ?? await highlight();
      })
      .catch(() => highlight().catch(() => null))
      .then(settle);
    return () => {
      live = false;
    };
  }, [client, owner, refreshKey, visits]);

  return owner && state && state.owner === owner && state.client === client ? state.value : null;
}
