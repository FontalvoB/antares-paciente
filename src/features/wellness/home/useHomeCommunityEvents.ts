import { useEffect, useState } from "react";
import { useClient } from "urql";
import { isCommunityPostId } from "../../../utils/community-home-hint";

export type HomeCommunityEvent = {
  id: string;
  clubId: string;
  clubName: string;
  title: string;
  startsAt: string;
};

const HOME_COMMUNITY_EVENTS_QUERY = /* GraphQL */ `
  query HomeCommunityEvents {
    homeCommunityEvents {
      id
      clubId
      clubName
      title
      startsAt
    }
  }
`;

export function parseHomeCommunityEvents(raw: unknown): HomeCommunityEvent[] | null {
  if (!Array.isArray(raw)) return null;
  const events = new Map<string, HomeCommunityEvent>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const { id, clubId, clubName, title, startsAt } = item as Record<string, unknown>;
    if (
      !isCommunityPostId(id) || !isCommunityPostId(clubId) || events.has(id)
      || typeof clubName !== "string" || !clubName.trim()
      || typeof title !== "string" || !title.trim()
      || typeof startsAt !== "string" || Number.isNaN(Date.parse(startsAt))
    ) continue;
    events.set(id, { id, clubId, clubName: clubName.trim(), title: title.trim(), startsAt });
  }
  if (raw.length && !events.size) return null;
  return [...events.values()]
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.id.localeCompare(b.id))
    .slice(0, 3);
}

/** Aísla las filas por sesión y no confunde una falla con una agenda vacía. */
export function useHomeCommunityEvents(owner: string | null, refreshKey = 0): HomeCommunityEvent[] | null {
  const client = useClient();
  const [state, setState] = useState<{
    owner: string;
    client: typeof client;
    value: HomeCommunityEvent[] | null;
  } | null>(null);

  useEffect(() => {
    if (!owner) return;
    let active = true;
    const settle = (value: HomeCommunityEvent[] | null) => {
      if (active) setState({ owner, client, value });
    };
    client
      .query<{ homeCommunityEvents: unknown }>(HOME_COMMUNITY_EVENTS_QUERY, {}, { requestPolicy: "network-only" })
      .toPromise()
      .then((result) => settle(result.error ? null : parseHomeCommunityEvents(result.data?.homeCommunityEvents)))
      .catch(() => settle(null));
    return () => { active = false; };
  }, [client, owner, refreshKey]);

  return owner && state?.owner === owner && state.client === client ? state.value : null;
}
