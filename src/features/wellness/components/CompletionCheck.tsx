import "./wellness-motion.css";

export function CompletionCheck({ animate = false }: { animate?: boolean }) {
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" className={`wm-check${animate ? " wm-check-draw" : ""}`}>
    <path d="m4 12 5 5L20 6" pathLength="1" />
  </svg>;
}
