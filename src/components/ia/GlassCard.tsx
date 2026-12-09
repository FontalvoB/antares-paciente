import type { HTMLAttributes, ReactNode } from "react";
import { useReducedTransparency } from "../../hooks/useMotionPrefs";
import "./ia-native.css";

/**
 * Tarjeta de vidrio del Pase 2 IA-native (AWA-204): relleno blanco translúcido
 * con desenfoque, borde blanco de 1 pt y radio 24 pt.
 *
 * Con `prefers-reduced-transparency: reduce` se pinta opaca (sin desenfoque).
 * Ionic no tiene una superficie equivalente: `IonCard` añade márgenes, sombra
 * y tipografía propias que habría que anular por completo.
 */
export interface GlassCardProps extends HTMLAttributes<HTMLElement> {
  as?: "div" | "section" | "article" | "aside";
  /** Sin relleno interior, para contenidos que gestionan su propio padding. */
  flush?: boolean;
  children?: ReactNode;
}

export function GlassCard({ as: Tag = "div", flush = false, className, children, ...rest }: GlassCardProps) {
  const opaque = useReducedTransparency();
  const classes = ["ia-glass", flush && "ia-glass-flush", className].filter(Boolean).join(" ");
  return (
    <Tag {...rest} className={classes} data-opaque={opaque || undefined}>
      {children}
    </Tag>
  );
}
