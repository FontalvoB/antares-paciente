import { useEffect, useState, type RefObject } from "react";

/**
 * `true` mientras `target` quedó por encima del borde superior del scroll de
 * `IonContent` (menos `offset`, el alto de lo que se fije arriba). Observa el
 * contenedor real de Ionic; lo que se muestre al fijar debe vivir fuera del
 * flujo (slot fijo) para no mover `target` y no realimentar el umbral. Sin
 * `IntersectionObserver` nunca fija.
 */
export function usePinnedAbove(
  contentRef: RefObject<HTMLIonContentElement | null>,
  targetRef: RefObject<Element | null>,
  offset: number,
): boolean {
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    const target = targetRef.current;
    if (!target || typeof IntersectionObserver === "undefined") return;
    let cancelled = false;
    let observer: IntersectionObserver | undefined;
    const start = (root: Element | null) => {
      if (cancelled) return;
      observer = new IntersectionObserver(([entry]) => {
        // Por debajo del pliegue también "no intersecta": solo fija si salió por arriba.
        const top = entry.rootBounds?.top ?? offset;
        setPinned(!entry.isIntersecting && entry.boundingClientRect.bottom <= top);
      }, { root, rootMargin: `-${offset}px 0px 0px 0px` });
      observer.observe(target);
    };
    const content = contentRef.current;
    if (content && typeof content.getScrollElement === "function")
      content.getScrollElement().then(start, () => start(null));
    else start(null);
    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [contentRef, targetRef, offset]);
  return pinned;
}
