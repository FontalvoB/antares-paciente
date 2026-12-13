import { useEffect, useState } from "react";
import type { Screen } from "../../../types";
import type { verifiedVitaPush } from "../../../services/chat/vita-proactive";
import { readWellnessConsent } from "../privacy/privacy-consent-store";
import { vitaSource } from "./open-vita";
import { vitaBubble } from "./vita-bubble";

type Push = NonNullable<Awaited<ReturnType<typeof verifiedVitaPush>>>;

export function useVitaPush(actor: string, screen: Screen, navigate: (to: Screen) => void) {
  const [pending, setPending] = useState<Push & { actor: string }>();
  useEffect(() => {
    if (!actor) return;
    const open = (event: Event) => {
      if (!readWellnessConsent("notifications", actor)) return;
      const push = (event as CustomEvent<Push>).detail;
      setPending({ ...push, actor });
      navigate(push.screen);
    };
    window.addEventListener("vita:push-open", open);
    return () => window.removeEventListener("vita:push-open", open);
  }, [actor, navigate]);

  useEffect(() => {
    if (!pending) return;
    if (actor !== pending.actor) return setPending(undefined);
    if (screen !== pending.screen) {
      const timeout = window.setTimeout(() => setPending(undefined), 3000);
      return () => window.clearTimeout(timeout);
    }
    vitaBubble.say({ source: vitaSource(screen), id: "push." + pending.id, text: pending.text });
    setPending(undefined);
  }, [actor, pending, screen]);
}
