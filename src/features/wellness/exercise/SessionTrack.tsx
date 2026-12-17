import type { CSSProperties } from "react";

/**
 * La sesión dibujada: un tramo por ejercicio con el ancho de su duración. Es la
 * misma barra antes de empezar, a medias y dentro de la sesión guiada, donde el
 * tramo actual se llena con el tiempo real. Decorativa: el texto ya lo dice.
 */
export function SessionTrack({ weights, completed, index, progress = 0 }: {
  /** Duración de cada ejercicio, en el orden de la sesión. */
  weights: number[];
  completed?: boolean[];
  /** Ejercicio actual; sin él, la sesión no ha empezado. */
  index?: number;
  /** Avance del ejercicio actual (0–1). */
  progress?: number;
}) {
  return (
    <span className="ex-track" aria-hidden="true">
      {weights.map((weight, position) => (
        <i
          key={position}
          className={position === index ? "is-current" : undefined}
          style={{
            flexGrow: Math.max(1, weight),
            "--fill": completed?.[position] ? 1 : position === index ? Math.min(1, Math.max(0, progress)) : 0,
          } as CSSProperties}
        />
      ))}
    </span>
  );
}
