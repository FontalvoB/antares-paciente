import { IonIcon } from "@ionic/react";
import { restaurantOutline } from "ionicons/icons";
import { foodArt } from "../food-art";
import { foodCodeByName } from "../food-match";

interface FoodIconProps {
  /** Código del catálogo (egg, rice…), cuando se conoce. */
  code?: string;
  /** Nombre libre (IA, plan del equipo) para buscar el código por palabra clave. */
  name?: string;
  className?: string;
}

/** Ícono 3D del alimento (src/assets/foods); sin coincidencia, un ícono neutro. */
export function FoodIcon({
  code,
  name,
  className = "wl-diet-item-icon",
}: FoodIconProps) {
  const resolved = code ?? (name ? foodCodeByName(name) : undefined);
  const art = resolved ? foodArt(resolved) : undefined;
  return art ? (
    <img
      key={art}
      width="40"
      height="40"
      loading="lazy"
      onLoad={(event) => {
        event.currentTarget.dataset.loaded = "true";
      }}
      className={className}
      src={art}
      alt=""
      aria-hidden="true"
      decoding="async"
      draggable={false}
    />
  ) : (
    <span className={`${className} is-generic`} aria-hidden="true">
      <IonIcon icon={restaurantOutline} />
    </span>
  );
}
