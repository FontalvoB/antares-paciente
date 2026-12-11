import { useEffect, useState, type RefObject } from "react";

/** Observa el encabezado dentro del contenedor de scroll real de Ionic. */
export function useInScrollView(
  contentRef: RefObject<HTMLIonContentElement | null>,
  targetRef: RefObject<Element | null>,
) {
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const target = targetRef.current;
    if (!target || typeof IntersectionObserver === "undefined") return;
    let cancelled = false;
    let observer: IntersectionObserver | undefined;
    const start = (root: Element | null) => {
      if (cancelled) return;
      observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { root });
      observer.observe(target);
    };
    const content = contentRef.current;
    if (typeof content?.getScrollElement === "function")
      void content.getScrollElement().then(start, () => start(null));
    else start(null);
    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [contentRef, targetRef]);
  return inView;
}
