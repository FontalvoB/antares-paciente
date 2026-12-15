import { inboxEntry } from "./inbox-action";
import contract from "./pilot-catalog.json";
import type { PilotSession } from "./PilotHost";
import type { Gesture } from "./visible";
import { voiceEvent, type VoiceStages } from "../../../services/chat/vita-voice-events";

const gestures = new Set(["tap","type","clear","select","toggle","scroll","back","open","close","swipe"]);
type Snapshot = ReturnType<NonNullable<PilotSession["observe"]>>;
const signature = (view: Snapshot) => JSON.stringify(view, (field, value) => field === "ref" ? undefined : value);

/** El modelo elige el siguiente paso. El dispositivo custodia turno, referencias y decisiones. */
export function voiceLoop(session: PilotSession, prepare: (destination?: string) => Promise<void>) {
  let remaining = 0;
  let busy = false;
  let turn = "";
  let observed: Snapshot | undefined;
  let expires = 0;
  let offset = 0;
  const valid = () => session.observe && session.interact && !session.signal.aborted &&
    !document.hidden && remaining > 0 && performance.now() < expires;
  const loop = {
    begin(id: string) {
      if (id && id !== turn && !busy) {
        turn = id;
        expires = performance.now() + 90000;
        remaining = 15;
        observed = undefined;
      }
    },
    async invoke(input: Record<string,unknown>) {
      if (busy || !valid()) return {status:"inactive"};
      busy = true;
      try {
        if (input.action === "observe") {
          if (input.offset !== undefined && (!Number.isSafeInteger(input.offset) || Number(input.offset)<0)) return { status:"invalid" };
          offset = Number(input.offset ?? 0);
          const route = input.value;
          if (route !== undefined && (typeof route !== "string" || route.length > 1024 || offset))
            return {status:"invalid"};
          const destination = typeof route === "string" ? route.split("|",1)[0] : "";
          if (destination && !contract.catalog.navigate.includes(destination)) return {status:"invalid"};
          await prepare(destination || undefined);
          if (!valid()) return {status:"inactive"};
          observed = session.observe!(offset);
          if (destination && observed.screen !== destination) {
            observed = undefined;
            remaining = 0;
            return {status:"unverified"};
          }
          return {status:"observed",dataOnly:true,remaining,view:observed};
        }
        const {ref,action,value} = input;
        if (!observed || typeof ref !== "string" || typeof action !== "string" || !gestures.has(action) ||
            (value !== undefined && typeof value !== "string") ||
            Object.keys(input).some(k => !["ref","action","value"].includes(k))) return {status:"invalid"};
        const target = observed.nodes.find(n => n.ref === ref);
        if (!target) return {status:"stale"};
        remaining--;
        const awaitScroll = ["wellness-vitals", "protocol", "prof"].includes(observed.screen) && action === "scroll" &&
          target.role === "scroll" && target.position !== undefined;
        const observedInbox = observed.screen === "wellness-notifications" &&
          action === "tap" && target[inboxEntry] === true && target.risk === "free";
        const before = signature(observed);
        observed = undefined;
        const result = await session.interact!({ref,action:action as Gesture,value});
        if (result !== "dispatched") {
          remaining = 0;
          return {status:result};
        }
        // Un cambio visual no constituye recibo. No repetir una escritura sin resultado.
        // Durante el desplazamiento las referencias todavía cambian bajo la Perla.
        let previous: number | undefined;
        for(let i=0; i<10; i++) {
          await new Promise(resolve=>setTimeout(resolve,100));
          if (!session.observe || session.signal.aborted || document.hidden) return {status:"interrupted"};
          const next = session.observe(offset);
          if (awaitScroll) {
            const panels = next.nodes.filter(node => node.role === "scroll" && node.zone === target.zone);
            const position = panels.length === 1 ? panels[0].position : undefined;
            const settled = position !== undefined && position !== target.position && position === previous;
            previous = position;
            if (!settled) continue;
          }
          if (observedInbox) {
            const inbox = document.querySelector(".notifications-modal .nt-sheet[data-vita-unread]");
            if (!inbox || (inbox.getAttribute("data-vita-unread") === "1" &&
                !next.nodes.some(n => n.name === "Guardar leído" && n.risk === "confirm"))) continue;
          }
          if (signature(next) !== before) {
            observed = next;
            if (target.risk !== "free") remaining = 0;
            return { status:"changed",dataOnly:true,remaining,view:next };
          }
        }
        remaining = 0;
        return {status:"unverified"};
      } catch {
        remaining = 0;
        return {status:"interrupted"};
      } finally { busy = false; }
    },
  };
  return {
    begin: loop.begin,
    async invoke(input: Record<string,unknown>) {
      const since = performance.now();
      const screen = observed?.screen;
      const result = await loop.invoke(input);
      voiceEvent("gesture", result.status as VoiceStages["gesture"], {
        since, screen: "view" in result ? result.view?.screen : screen,
        tool: typeof input.action === "string" ? input.action : undefined,
      });
      return result;
    },
  };
}
