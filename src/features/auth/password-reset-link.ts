import { App } from "@capacitor/app";
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { isAgenticUniversalLinkOrigin } from "../../utils/agenticUniversalLink";

export type PasswordResetArrival = {
  id: number;
  credentials: { userId: string; token: string } | null;
  language: "es" | "en" | null;
};

const userIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const tokenPattern = /^[A-Za-z0-9_-]{16,4096}$/;

/** Only the existing public recovery routes on the two associated hosts. */
export function parsePasswordResetLink(raw: string): Omit<PasswordResetArrival, "id"> | null {
  if (raw.length > 8192) return null;
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  if (!isAgenticUniversalLinkOrigin(url.origin) || url.username || url.password) return null;
  if (url.pathname !== "/recuperar-cuenta" && url.pathname !== "/recover-account") return null;

  // Auth issues credentials in the URL fragment, never the query or app route state.
  const values = new URLSearchParams(url.hash.slice(1));
  const userIds = values.getAll("userId");
  const tokens = values.getAll("token");
  const languages = values.getAll("lang");
  const fallback = url.pathname === "/recover-account" ? "en" : null;
  const language = languages.length === 1 && (languages[0] === "en" || languages[0] === "es")
    ? languages[0] : fallback;
  const valid = !url.search && Array.from(values.keys()).every((key) => ["userId", "token", "lang"].includes(key))
    && languages.length <= 1 && (languages.length === 0 || languages[0] === "en" || languages[0] === "es")
    && userIds.length === 1 && userIdPattern.test(userIds[0])
    && userIds[0] !== "00000000-0000-0000-0000-000000000000"
    && tokens.length === 1 && tokenPattern.test(tokens[0]);
  return { language, credentials: valid ? { userId: userIds[0], token: tokens[0] } : null };
}

export function usePasswordResetLink() {
  const [arrival, setArrival] = useState<PasswordResetArrival | null>(null);
  const sequence = useRef(0);
  const dismiss = useCallback((id: number) => {
    setArrival((current) => current?.id === id ? null : current);
  }, []);
  const discardCredentials = useCallback((id: number) => {
    setArrival((current) => current?.id === id && current.credentials
      ? { ...current, credentials: null } : current);
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "ios") return;
    let mounted = true;
    let receivedLiveReset = false;
    let listener: PluginListenerHandle | undefined;
    const accept = (raw: string) => {
      if (!mounted) return false;
      const next = parsePasswordResetLink(raw);
      if (!next) return false;
      const entry = { ...next, id: ++sequence.current };
      setArrival((current) => current && current.language === entry.language
        && current.credentials?.userId === entry.credentials?.userId
        && current.credentials?.token === entry.credentials?.token ? current : entry);
      return true;
    };

    async function observe() {
      try {
        const handle = await App.addListener("appUrlOpen", ({ url }) => {
          if (accept(url)) receivedLiveReset = true;
        });
        if (!mounted) {
          await handle.remove();
          return;
        }
        listener = handle;
        const launch = await App.getLaunchUrl();
        if (launch?.url && !receivedLiveReset) accept(launch.url);
      } catch {
        // Keep normal sign-in usable even if the native bridge is unavailable.
      }
    }
    void observe();
    return () => {
      mounted = false;
      void listener?.remove().catch(() => {});
    };
  }, []);

  return { arrival, dismiss, discardCredentials };
}
