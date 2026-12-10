import { useEffect, useState } from "react";
import { useClient } from "urql";
import {
  HOME_COMMUNITY_HIGHLIGHT_QUERY,
  type HomeCommunityHighlight,
  type HomeCommunityHighlightResult,
} from "../../../graphql/community";
import { isCommunityPostId } from "../../../utils/community-home-hint";
import { communityMediaUrl } from "../../../utils/community-media";
import { getGatewayBaseUrl } from "../../../utils/apiBaseUrl";

/** Tope defensivo del extracto: el servidor ya lo recorta, la tarjeta solo lo respeta. */
const MAX_EXCERPT = 280;

/** Acepta solo una publicación completa y válida; cualquier otra forma se omite. */
export function parseHomeCommunityHighlight(raw: unknown): HomeCommunityHighlight | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const { id, excerpt, authorName, publishedAt, pinned, imageUrl } = item;
  if (!isCommunityPostId(id)) return null;
  if (typeof excerpt !== "string" || !excerpt.trim()) return null;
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

/**
 * Publicación de Comunidad más relevante para Inicio, con el cliente
 * autenticado de Comunidad. Devuelve `null` sin sesión, mientras carga, si el
 * servicio falla o no hay publicación elegible. El resultado queda atado a la
 * cuenta y al cliente que lo pidieron: tras un cambio de sesión no se muestra
 * nada de la cuenta anterior. `refreshKey` vuelve a consultar (pull-to-refresh).
 */
export function useHomeCommunityHighlight(owner: string | null, refreshKey = 0): HomeCommunityHighlight | null {
  const client = useClient();
  const [state, setState] = useState<{
    owner: string;
    client: unknown;
    value: HomeCommunityHighlight | null;
  } | null>(null);

  useEffect(() => {
    if (!owner) return;
    let live = true;
    const settle = (value: HomeCommunityHighlight | null) => {
      if (live) setState({ owner, client, value });
    };
    client
      .query<HomeCommunityHighlightResult>(HOME_COMMUNITY_HIGHLIGHT_QUERY, {}, { requestPolicy: "network-only" })
      .toPromise()
      .then((result) => settle(result.error ? null : parseHomeCommunityHighlight(result.data?.homeCommunityHighlight)))
      .catch(() => settle(null));
    return () => {
      live = false;
    };
  }, [client, owner, refreshKey]);

  return owner && state && state.owner === owner && state.client === client ? state.value : null;
}
