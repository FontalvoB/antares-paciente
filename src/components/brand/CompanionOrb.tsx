import { useEffect, useRef, useState, type RefObject } from "react";
import { motion, useSpring } from "framer-motion";
import { useMotionPrefs } from "../../hooks/useMotionPrefs";
import { readVitaCallLevel, useVitaCallPresence } from "../../features/wellness/vita/call-presence";
import { VitaPearl, type VitaPearlHandle } from "./vita-pearl/VitaPearl";
import { voicePhaseExpression } from "./vita-pearl/voice-expression";
import pearlSrc from "../../assets/home-v2/pearl-home.webp";
import "./companion-orb.css";

const spring = { stiffness: 240, damping: 23 };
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
  const gaze = useRef<{ x: number; y: number } | undefined>(undefined);
  const dock = !inline && size === "dock";
  const root = useRef<HTMLSpanElement>(null);
  const { reducedMotion } = useMotionPrefs();
  const presence = useVitaCallPresence();
  const call = inline ? null : presence;
  const [visible, setVisible] = useState(false);
  const [celebration, celebrate] = useState<string>();
  const active = visible && !paused && !reducedMotion;
  const x = useSpring(0, spring);
  const y = useSpring(0, spring);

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
    let reset = 0;
    let finish = 0;
    const positions = new WeakMap<Element, number>();
    const look = (dx: number, dy: number, scrolling = false) => {
      x.set(dx * 2);
      y.set(dy * (inline && scrolling ? -2 : 3));
      gaze.current = { x: dx * 0.55, y: dy * 0.48 };
      window.clearTimeout(reset);
      reset = window.setTimeout(() => {
        x.set(0);
        y.set(0);
        gaze.current = undefined;
      }, 850);
    };
    const follow = (event: Event) => {
      if (!(event.target instanceof Element)) return;
      const center = (node: Element) => {
        const box = node.getBoundingClientRect();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      };
      const point = event instanceof PointerEvent ? event : center(event.target);
      const origin = center(element);
      const dx = point.x - origin.x;
      const dy = point.y - origin.y;
      const distance = Math.max(1, Math.hypot(dx, dy));
      look(dx / distance, dy / distance);
    };
    const scroll = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element) || (inline && !target.contains(element))) return;
      const top = target.scrollTop;
      const delta = top - (positions.get(target) ?? 0);
      positions.set(target, top);
      if (delta) look(0, -Math.sign(delta), true);
    };
    const react = (event: Event) => {
      pearl.current?.celebrate();
      celebrate((event as CustomEvent<string>).detail);
      window.clearTimeout(finish);
      finish = window.setTimeout(() => celebrate(undefined), 400);
    };
    layout.addEventListener("pointerdown", follow, true);
    layout.addEventListener("focusin", follow, true);
    layout.addEventListener("scroll", scroll, true);
    if (dock) layout.addEventListener(VITA_PROGRESS, react);
    return () => {
      layout.removeEventListener("pointerdown", follow, true);
      layout.removeEventListener("focusin", follow, true);
      layout.removeEventListener("scroll", scroll, true);
      layout.removeEventListener(VITA_PROGRESS, react);
      window.clearTimeout(reset);
      window.clearTimeout(finish);
      gaze.current = undefined;
      x.jump(0);
      y.jump(0);
      celebrate(undefined);
    };
  }, [active, inline, dock, pearl, x, y]);

  const expression = state ? (state === "idle" ? "rest" : state)
    : call ? voicePhaseExpression(call.phase, call.muted) : "rest";
  const breathing = active && expression === "rest";
  const level = call ? readVitaCallLevel : undefined;
  return (
    <motion.span ref={root} className="vita-companion-orb" aria-hidden="true"
      data-inline={inline || undefined} data-active={active || undefined}
      data-celebrate={celebration} style={{ x, y }}>
      <motion.span className="vita-breath"
        animate={breathing ? { x: [0, 1.25, 0, -1.25, 0], y: [0, -2, 0] } : { x: 0, y: 0 }}
        transition={breathing ? { duration: 4, repeat: Infinity, ease: "easeInOut" } : { duration: 0 }}>
        <VitaPearl ref={pearl} variant="home" size={inline ? "inline" : size}
          expression={expression} ambient reducedMotion={reducedMotion} paused={paused || !visible}
          gaze={() => gaze.current}
          readInputLevel={expression === "listening" ? level : undefined}
          readOutputLevel={expression === "speaking" ? level : undefined}
          fallback={<img src={pearlSrc} alt="" draggable={false} />} />
      </motion.span>
      {active && celebration && [-1, 0, 1].map(i => (
        <motion.i key={i} initial={{ opacity: 1 }} animate={{ x: i * 21, y: i ? -22 : -32, opacity: 0 }}
          transition={{ duration: .38 }} />
      ))}
    </motion.span>
  );
}
