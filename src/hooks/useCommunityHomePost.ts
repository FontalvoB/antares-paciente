import { useEffect, useRef } from "react";
import { useClient } from "urql";
import { HOME_COMMUNITY_POST_QUERY, type PostResult, type Post } from "../graphql/community";
import { motorPlanUserId } from "../features/wellness/calendar/motor-plan-api";
import { takeCommunityPostHint } from "../utils/community-home-hint";

export type HomePostFailure = "unavailable" | "error";

/**
 * Comunidad recoge la pista de Inicio (solo un id, de una lectura y de esta
 * cuenta) y trae la publicación con `homeCommunityPost`, que revalida su
 * visibilidad. Con el detalle llama a `onPost`; si ya no existe o no se puede
 * ver, a `onFailure` para volver al feed con un aviso honesto.
 */
export function useCommunityHomePost(handlers: {
  onPost: (post: Post) => void;
  onFailure: (reason: HomePostFailure) => void;
}) {
  const client = useClient();
  const latest = useRef(handlers);
  latest.current = handlers;
  const consumed = useRef(false);
  const alive = useRef(false);

  useEffect(() => {
    alive.current = true;
    if (!consumed.current) {
      consumed.current = true;
      const owner = motorPlanUserId();
      const id = takeCommunityPostHint(owner);
      if (id && owner) {
        const settle = (action: () => void) => {
          // Si la pantalla se cerró o la sesión cambió, el resultado ya no es de esta cuenta.
          if (alive.current && motorPlanUserId() === owner) action();
        };
        client
          .query<PostResult>(HOME_COMMUNITY_POST_QUERY, { id }, { requestPolicy: "network-only" })
          .toPromise()
          .then((result) => {
            const post = result.data?.post;
            if (result.error && !post) settle(() => latest.current.onFailure("error"));
            else if (post && post.id === id) settle(() => latest.current.onPost(post));
            else settle(() => latest.current.onFailure("unavailable"));
          })
          .catch(() => settle(() => latest.current.onFailure("error")));
      }
    }
    return () => {
      alive.current = false;
    };
  }, [client]);
}
