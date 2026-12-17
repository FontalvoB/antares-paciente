/** Módulos de la rejilla Explora de Inicio (HOME-EXPLORA). */
import { HOME_MODULES, HOME_MODULE_LABEL, type Capability, type HomeModuleId } from "../explore/capabilities";

/** Acceso que antes vivía en la fila de Para ahora: conserva su lógica, nombre accesible y estado. */
export type QuickAction = {
  id: "supplements" | "symptoms" | "pace" | "weight" | "meal";
  /** Ilustración recortada (webp con alfa). Nunca va sobre un disco. */
  art: string;
  label: string;
  ariaLabel?: string;
  statusText?: string;
  disabled?: boolean;
  /** Indica al lector que el acceso se está preparando. */
  loading?: boolean;
  onOpen: () => void;
};

/** Una casilla de la rejilla de Explora. */
export type HomeModule = {
  id: HomeModuleId;
  /** Acceso heredado de Para ahora (`data-quick`, lo usan las pruebas de extremo a extremo). */
  quick?: QuickAction["id"];
  art: string;
  /** Clave i18n del nombre corto visible. */
  label: string;
  /** Nombre accesible completo, ya traducido. */
  name: string;
  disabled?: boolean;
  loading?: boolean;
  onOpen: () => void;
};

/**
 * Los módulos de Explora, en el orden de HOME_MODULES. Los accesos que venían
 * de Para ahora llegan ya resueltos (permisos, estado de suplementos, comida);
 * el resto sale del registro de capacidades y solo entra si está disponible.
 */
export function homeModules(
  capabilities: readonly Capability[],
  quick: readonly QuickAction[],
  onOpenCapability: (capability: Capability) => void,
  t: (key: string, params?: Record<string, string>) => string,
): HomeModule[] {
  return HOME_MODULES.flatMap((id): HomeModule[] => {
    const action = quick.find((item) => item.id === id || (id === "supplements" && item.id === "meal"));
    if (action) {
      const name = t(action.ariaLabel ?? action.label);
      return [{
        id, quick: action.id, art: action.art, label: action.label,
        name: action.statusText ? `${name}. ${action.statusText}` : name,
        disabled: action.disabled, loading: action.loading, onOpen: action.onOpen,
      }];
    }
    const capability = capabilities.find((item) => item.id === id);
    // Un objeto 3D por módulo (#209): la casilla usa el mismo que Explorar.
    const art = capability?.art.kind === "object" ? capability.art.src : undefined;
    if (!capability || capability.status !== "available" || !art) return [];
    const label = HOME_MODULE_LABEL[capability.id] ?? capability.title;
    const detail = capability.detail ? t(capability.detail.text, capability.detail.params) : t(capability.description);
    return [{ id, art, label, name: `${t(label)}. ${detail}`, onOpen: () => onOpenCapability(capability) }];
  });
}
