import { BRAND_NAME } from "../utils/brand";
import { PerlaOrb } from "./brand/PerlaOrb";
import type { PerlaSize } from "./brand/PerlaOrb";

/** Marca Agentic Wellness IA: orbe perla-iris + nombre. Sustituye al símbolo
 * histórico de CoppAddresd en acceso, splash y cabeceras. */
export function BrandWordmark({
  className,
  size = "sm",
}: {
  className: string;
  size?: PerlaSize;
}) {
  return (
    <div className={`brand-wordmark ${className}`}>
      <PerlaOrb size={size} />
      <strong>{BRAND_NAME}</strong>
    </div>
  );
}
