import type { InAppNotification } from "../../services/notifications/types";
import { requiresAction } from "./notification-presentation";

export const BANNER_COOLDOWN_MS = 90_000;
const STORAGE_PREFIX = "aw.notification-banners.v1.";
const MAX_TIES = 100;

interface Cursor {
  sent: number;
  ids: string[];
}

export interface BannerHistory {
  cursor: Cursor;
  shownAt: number;
}

export type NotificationBanner =
  | { kind: "notice"; item: InAppNotification }
  | { kind: "summary"; count: number };

/** Solo se guarda el límite de lo visto, nunca los textos de salud. */
export function readBannerHistory(account: string): BannerHistory | null {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + account);
    if (!raw) return null;
    const value = JSON.parse(raw);
    const cursor = value?.cursor;
    if (
      !Number.isFinite(cursor?.sent) || cursor.sent < 0 ||
      !Array.isArray(cursor.ids) || cursor.ids.length > MAX_TIES ||
      !cursor.ids.every((id: unknown) => typeof id === "string") ||
      !Number.isFinite(value.shownAt)
    ) return null;
    return value;
  } catch {
    return null;
  }
}

export function saveBannerHistory(account: string, value: BannerHistory): void {
  try {
    localStorage.setItem(STORAGE_PREFIX + account, JSON.stringify(value));
  } catch {
    // Si el dispositivo bloquea storage, la sesión conserva su límite en memoria.
  }
}

export function selectBanner(
  items: InAppNotification[],
  previous: BannerHistory | null,
  catchUp: boolean,
  now: number,
): { history: BannerHistory; banner: NotificationBanner | null; retryAfter: number } {
  const cursor: Cursor = previous
    ? { sent: previous.cursor.sent, ids: [...previous.cursor.ids] }
    : { sent: 0, ids: [] };
  const shownAt = previous?.shownAt ?? 0;
  const newUnread = new Map<string, InAppNotification>();
  for (const item of items) {
    if (item.channel === "local" || item.id.startsWith("local-achievement:")) continue;
    const sent = Date.parse(item.sentAt);
    if (!Number.isFinite(sent) || sent <= 0) continue;
    if (previous && item.readAt === null && (
      sent > previous.cursor.sent ||
      (sent === previous.cursor.sent && !previous.cursor.ids.includes(item.id))
    )) newUnread.set(item.id, item);
    if (sent > cursor.sent) {
      cursor.sent = sent;
      cursor.ids = [item.id];
    } else if (sent === cursor.sent && !cursor.ids.includes(item.id) && cursor.ids.length < MAX_TIES) {
      cursor.ids.push(item.id);
    }
  }

  const [only] = newUnread.values();
  const count = newUnread.size;
  const banner: NotificationBanner | null = count > 1
    ? { kind: "summary", count }
    : only && requiresAction(only)
      ? { kind: "notice", item: only }
      : only && catchUp
        ? { kind: "summary", count: 1 }
        : null;
  const elapsed = now - shownAt;
  if (previous && banner && shownAt > 0 && elapsed >= 0 && elapsed < BANNER_COOLDOWN_MS) {
    return { history: previous, banner: null, retryAfter: BANNER_COOLDOWN_MS - elapsed };
  }
  return { history: { cursor, shownAt: banner ? now : shownAt }, banner, retryAfter: 0 };
}
