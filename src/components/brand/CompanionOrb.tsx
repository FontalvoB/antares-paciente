import { useEffect, useRef, useState, type RefObject } from "react";
import { motion } from "framer-motion";
import { useMotionPrefs } from "../../hooks/useMotionPrefs";
import { readVitaCallLevel, useVitaCallPresence } from "../../features/wellness/vita/call-presence";
import { VitaPearl, type VitaPearlHandle } from "./vita-pearl/VitaPearl";
import { voicePhaseExpression } from "./vita-pearl/voice-expression";
import pearlSrc from "../../assets/home-v2/pearl-home.webp";
import "./companion-orb.css";

export const VITA_PROGRESS = "vita-progress";

export type VitaOrbState = "idle" | "listening" | "thinking" | "speaking";

/** Solo mueve el arte dentro del botón. El área táctil permanece fija. */
export function CompanionOrb({ paused = false, inline = false, size = "dock", state, ref }: {
  paused?: boolean;
  inline?: boolean;
  size?: "dock" | "profile";
  state?: VitaOrbState;
  ref?: RefObject<VitaPearlHandle | null>;
}) {
  const ownPearl = useRef<VitaPearlHandle>(null);
  const pearl = ref ?? ownPearl;
  const dock = !inline && size === "dock";
  const root = useRef<HTMLSpanElement>(null);
  const { reducedMotion } = useMotionPrefs();
  const presence = useVitaCallPresence();
  const call = inline ? null : presence;
  const [visible, setVisible] = useState(false);
  const [celebration, celebrate] = useState<string>();
  const active = visible && !paused && !reducedMotion;
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    if (typeof IntersectionObserver === "undefined") {
      const sync = () => setVisible(!document.hidden);
      sync();
      document.addEventListener("visibilitychange", sync);
      return () => document.removeEventListener("visibilitychange", sync);
    }
    let inView = false;
    const update = () => setVisible(inView && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      update();
    });
    observer.observe(element);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  useEffect(() => {
    const element = root.current;
    if (!active || !element) return;
    const layout = element.closest(".patient-layout");
    if (!layout || layout.hasAttribute("inert")) return;
    let finish = 0;
    let glance: Animation | undefined;
    const follow = (event: Event) => {
      if (!(event.target instanceof Element) || element.parentElement?.parentElement?.contains(event.target)) return;
      const point = event instanceof PointerEvent ? event.clientX : event.target.getBoundingClientRect().left;
      const direction = point < window.innerWidth / 2 ? -1 : 1;
      glance?.cancel();
      glance = element.animate?.([{ transform: "translateX(0)" }, { transform: `translateX(${direction * 3}%)` },
        { transform: "translateX(0)" }], { duration: 360, easing: "ease-out" });
    };
    const react = (event: Event) => {
      pearl.current?.celebrate();
      celebrate((event as CustomEvent<string>).detail);
      window.clearTimeout(finish);
      finish = window.setTimeout(() => celebrate(undefined), 400);
    };
    layout.addEventListener("pointerdown", follow, true);
    layout.addEventListener("focusin", follow, true);
    if (dock) layout.addEventListener(VITA_PROGRESS, react);
    return () => {
      layout.removeEventListener("pointerdown", follow, true);
      layout.removeEventListener("focusin", follow, true);
      layout.removeEventListener(VITA_PROGRESS, react);
      glance?.cancel();
      window.clearTimeout(finish);
      celebrate(undefined);
    };
  }, [active, inline, dock, pearl]);

  const expression = state ? (state === "idle" ? "rest" : state)
    : call ? voicePhaseExpression(call.phase, call.muted) : "rest";
  const level = call ? readVitaCallLevel : undefined;
  return (
    <span ref={root} className="vita-companion-orb" aria-hidden="true"
      data-inline={inline || undefined} data-active={active || undefined}
      data-celebrate={celebration}>
      <span className="vita-breath">
        <VitaPearl ref={pearl} variant="home" size={inline ? "inline" : size}
          expression={expression} ambient reducedMotion={reducedMotion} paused={paused || !visible}
          readInputLevel={expression === "listening" ? level : undefined}
          readOutputLevel={expression === "speaking" ? level : undefined}
          fallback={<img src={pearlSrc} alt="" draggable={false} />} />
      </span>
      {active && celebration && [-1, 0, 1].map(i => (
        <motion.i key={i} initial={{ opacity: 1 }} animate={{ x: i * 21, y: i ? -22 : -32, opacity: 0 }}
          transition={{ duration: .38 }} />
      ))}
    </span>
  );
}
