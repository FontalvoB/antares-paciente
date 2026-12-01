import nutrition from "../../../assets/quick-access/nutrition.png";
import medications from "../../../assets/quick-access/medications.png";
import community from "../../../assets/modules/comunidad.webp";
import sos from "../../../assets/quick-access/sos.png";

const artwork = { nutrition, medications, community, sos };

export function WellnessModuleArt({ kind }: { kind: keyof typeof artwork }) {
  return <img className="wh-module-art" src={artwork[kind]} alt="" draggable={false} />;
}
