import { BRAND_NAME } from "../utils/brand";
import { PerlaOrb } from "./brand/PerlaOrb";
import type { PerlaSize } from "./brand/PerlaOrb";

/** Marca Agentic Wellness AI: orbe perla-iris + nombre. Sustituye al símbolo
 * histórico de CoppAddresd en acceso, splash y cabeceras. La orbe es Vita con
 * personalidad (salta, mira y guiña); `calm` la deja serena (p. ej. SOS). */
export function BrandWordmark({
  className,
  size = "sm",
  calm = false,
}: {
  className: string;
  size?: PerlaSize;
  calm?: boolean;
}) {
  return (
    <div className={`brand-wordmark ${className}`}>
      <PerlaOrb size={size} expressive={!calm} calm={calm} />
      <strong>{BRAND_NAME}</strong>
    </div>
  );
}
