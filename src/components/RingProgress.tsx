import { type ReactNode, useEffect, useId } from 'react'
import { animate, motion, useMotionValue, type Transition } from 'framer-motion'
import { useMotionPrefs } from '../hooks/useMotionPrefs'

/** Trazo histórico de este anillo cuando el llamador no pasa uno. */
const DEFAULT_TRANSITION: Transition = { duration: 0.95, ease: [0.22, 1, 0.36, 1] }

/**
 * Primitive: anillo SVG de progreso.
 * Ionic 8 solo ofrece IonProgressBar lineal — no hay equivalente circular.
 *
 * Con reduced motion pinta el valor real desde el primer frame, sin trazo, y
 * atiende el cambio de la preferencia en vivo: si el sistema la activa a mitad
 * de un trazo, el anillo salta al valor final. Sin reduced motion el trazo
 * continúa desde el valor en pantalla cuando cambia el progreso.
 */
export function RingProgress({
  value,
  size = 72,
  stroke = 8,
  trackColor = 'rgba(255,255,255,0.14)',
  color = 'var(--cyan)',
  gradient,
  children,
  glow = false,
  transition,
}: {
  value: number
  size?: number
  stroke?: number
  trackColor?: string
  color?: string
  gradient?: [string, string]
  children?: ReactNode
  glow?: boolean
  /** Transición del trazo; por defecto la histórica de este anillo. */
  transition?: Transition
}) {
  const { reducedMotion } = useMotionPrefs()
  const gid = useId().replace(/:/g, '')
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0
  const target = c * (1 - pct)
  const strokePaint = gradient ? `url(#${gid})` : color
  // Con reduced motion el primer frame ya muestra el valor; si no, se traza desde vacío.
  const dashOffset = useMotionValue(reducedMotion ? target : c)

  useEffect(() => {
    if (reducedMotion) {
      // `jump` detiene cualquier trazo en curso y fija el valor sin velocidad.
      dashOffset.jump(target)
      return
    }
    const controls = animate(dashOffset, target, transition ?? DEFAULT_TRANSITION)
    return () => controls.stop()
  }, [dashOffset, target, reducedMotion, transition])

  return (
    <div
      className={`pg-ring${glow ? ' glow' : ''}`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        {gradient && (
          <defs>
            <linearGradient id={gid} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={gradient[0]} />
              <stop offset="100%" stopColor={gradient[1]} />
            </linearGradient>
          </defs>
        )}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={trackColor}
          strokeWidth={stroke}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={strokePaint}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          style={{ strokeDashoffset: dashOffset }}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="pg-ring-center">{children}</div>
    </div>
  )
}
