import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import "../features/wellness/sos/wellness-sos.css";

/**
 * Capa global del SOS (KAN-137): portal directo a `<body>` con z-index por
 * encima de los overlays Ionic. Solo la emergencia activa tiene prioridad.
 * SosQuickAccess conserva el acceso ordinario bajo las hojas de Ionic.
 */
export function SosLayer({ children }: { children: ReactNode }) {
  return createPortal(<div className="sos-layer">{children}</div>, document.body);
}
