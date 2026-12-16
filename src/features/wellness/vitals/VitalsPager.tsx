import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import type { MotionValue } from "framer-motion";
import { useLayoutEffect, useRef, useState } from "react";
import type { PointerEvent, ReactNode } from "react";
import { springs } from "../../../design/motion";
import { useMotionPrefs } from "../../../hooks/useMotionPrefs";
import { haptics } from "../../../services/haptics";

const SLOP = 10;
/** Un poco más que la franja de `useEdgeSwipeBack`: cerca del borde manda volver. */
const EDGE = 24;
/** Proyección de inercia más corta que la del scroll: un tirón avanza un solo tab. */
const DECELERATION = .995;
/** Parte del ancho que basta para cambiar de tab aunque el dedo se detenga antes de soltar. */
const THRESHOLD = .4;

/**
 * Cambia de tab deslizando el contenido. El vecino viaja pegado al dedo, se puede
 * atrapar a mitad de la animación y cada tab entra desde su comienzo.
 * IonSegmentView no sirve aquí: exige un scroll vertical propio por tab.
 */
export function VitalsPager({ index, count, position, scroller, stickTop, onIndex, onGrab, children }: {
  index: number;
  count: number;
  /** Posición continua que comparte con el indicador de la barra. */
  position: MotionValue<number>;
  scroller: () => HTMLElement | null;
  /** Scroll vertical en el que la barra queda fija. */
  stickTop: () => number;
  onIndex: (index: number) => void;
  /** El dedo toma el control del indicador. */
  onGrab: () => void;
  children: (index: number) => ReactNode;
}) {
  const { reducedMotion } = useMotionPrefs();
  const at = useMotionValue(index);
  const [moving, setMoving] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const tops = useRef(new Map<number, number>());
  const pendingScroll = useRef<number | null>(null);
  const committed = useRef(index);
  const run = useRef<{ stop: () => void } | null>(null);
  const suppressClick = useRef(false);
  const drag = useRef<{
    id: number; x: number; y: number; from: number; locked: boolean;
    lastX: number; lastT: number; speed: number;
  } | null>(null);
  const [entering, setEntering] = useState<"next" | "previous">();

  const follow = (value: number) => {
    at.set(value);
    position.set(value);
  };

  // Un tab elegido fuera del gesto (barra, accesos) entra en su sitio.
  useLayoutEffect(() => {
    if (index === committed.current) return;
    setEntering(index > committed.current ? "next" : "previous");
    committed.current = index;
    run.current?.stop();
    drag.current = null;
    tops.current.clear();
    setMoving(false);
    at.set(index);
  }, [index, at]);

  const shown = moving ? [index - 1, index, index + 1].filter(i => i >= 0 && i < count) : [index];

  function begin() {
    const node = scroller();
    const offset = node ? Math.max(0, node.scrollTop - stickTop()) : 0;
    for (const i of [committed.current - 1, committed.current + 1]) {
      if (!tops.current.has(i)) tops.current.set(i, offset);
    }
    setEntering(undefined);
    setMoving(true);
  }

  function commit(next: number) {
    if (next === committed.current) return;
    // El tab entrante pasa al flujo en 0: se compensa el scroll para que nada salte.
    const shift = tops.current.get(next) ?? 0;
    tops.current = new Map([...tops.current].map(([i, top]) => [i, top - shift]));
    tops.current.set(committed.current, -shift);
    tops.current.delete(next);
    committed.current = next;
    const node = scroller();
    if (node && shift) pendingScroll.current = node.scrollTop - shift;
    haptics.selection();
    onIndex(next);
  }
  useLayoutEffect(() => {
    const node = scroller();
    if (node && pendingScroll.current !== null) node.scrollTop = pendingScroll.current;
    pendingScroll.current = null;
  });

  function settle(target: number, speed: number) {
    const done = () => {
      tops.current.clear();
      setMoving(false);
    };
    if (reducedMotion) {
      follow(target);
      done();
      return;
    }
    run.current = animate(at.get(), target, {
      ...springs.default, velocity: speed, onUpdate: follow, onComplete: done,
    });
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    suppressClick.current = false;
    if (event.button !== 0 || !event.isPrimary || event.clientX - (root.current?.getBoundingClientRect().left ?? 0) < EDGE) return;
    if (event.target instanceof Element && event.target.closest("[data-no-pager]")) return;
    run.current?.stop();
    run.current = null;
    drag.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY, from: at.get(), locked: false,
      lastX: event.clientX, lastT: event.timeStamp, speed: 0,
    };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (!gesture.locked) {
      if (Math.hypot(dx, dy) < SLOP) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.2) {
        cancel();
        return;
      }
      gesture.locked = true;
      // Solo se descuenta el umbral: si los eventos llegan espaciados, lo recorrido cuenta.
      gesture.x += Math.sign(dx) * SLOP;
      suppressClick.current = true;
      event.currentTarget.setPointerCapture?.(event.pointerId);
      onGrab();
      begin();
    }
    const elapsed = Math.max(1, event.timeStamp - gesture.lastT);
    gesture.speed = gesture.speed * .3 + (event.clientX - gesture.lastX) / elapsed * .7;
    gesture.lastX = event.clientX;
    gesture.lastT = event.timeStamp;
    if (reducedMotion) return;
    const width = root.current?.clientWidth || 1;
    const raw = gesture.from - dx / width;
    // Un tirón mueve como mucho un tab: más allá resiste, igual que en los extremos.
    const low = Math.max(0, committed.current - 1);
    const high = Math.min(count - 1, committed.current + 1);
    const over = raw < low ? raw - low : raw > high ? raw - high : 0;
    follow(over ? (over < 0 ? low : high) + over * .55 / (1 + .55 * Math.abs(over) * 2) : raw);
  }

  function cancel() {
    const gesture = drag.current;
    drag.current = null;
    if (at.get() !== committed.current) settle(committed.current, 0);
    else if (gesture?.locked) setMoving(false);
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    if (!gesture.locked) {
      cancel();
      return;
    }
    drag.current = null;
    const width = root.current?.clientWidth || 1;
    const speed = event.timeStamp - gesture.lastT > 80 ? 0 : gesture.speed;
    const now = reducedMotion ? gesture.from - (event.clientX - gesture.x) / width : at.get();
    const projected = now - speed * DECELERATION / (1 - DECELERATION) / width;
    const moved = projected - committed.current;
    const target = Math.max(0, Math.min(count - 1,
      committed.current + (Math.abs(moved) > THRESHOLD ? Math.sign(moved) : 0)));
    commit(target);
    settle(target, -speed * 1000 / width);
  }

  return (
    <div className="wv-pager" ref={root} onPointerDown={onPointerDown} onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={event => { if (drag.current?.id === event.pointerId) cancel(); }}
      onClickCapture={event => {
        if (!suppressClick.current) return;
        suppressClick.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}>
      {shown.map(i => (
        <Page key={i} index={i} at={at} moving={moving} current={i === index} top={tops.current.get(i) ?? 0}
          entering={i === index ? entering : undefined}>
          {children(i)}
        </Page>
      ))}
    </div>
  );
}

function Page({ index, at, moving, current, top, entering, children }: {
  index: number;
  at: MotionValue<number>;
  moving: boolean;
  current: boolean;
  top: number;
  entering?: "next" | "previous";
  children: ReactNode;
}) {
  const x = useTransform(at, value => value === index ? "0%" : `${(index - value) * 100}%`);
  return (
    // En reposo no hay desplazamiento: ver el panel no depende de ninguna animación.
    <motion.div className="wv-page" style={!moving ? undefined : current ? { x } : { x, position: "absolute", top, insetInline: 0 }}
      inert={!current} aria-hidden={current ? undefined : true}>
      <div className="wv-page-in" data-enter={entering}>{children}</div>
    </motion.div>
  );
}
