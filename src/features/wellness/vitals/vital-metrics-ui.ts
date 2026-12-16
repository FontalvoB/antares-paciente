import {
  eyedropOutline, footstepsOutline, heart, moonOutline, pulseOutline,
  scaleOutline, thermometerOutline, waterOutline,
} from "ionicons/icons";
import type { VitalMetric } from "./vitals-store";

/** Ícono y nombre corto de cada tab. El nombre completo vive en `VITAL_METRICS`. */
export const VITAL_TABS: Readonly<Record<VitalMetric, { icon: string; short: string }>> = {
  heartRate: { icon: heart, short: "Frecuencia" },
  bloodPressure: { icon: pulseOutline, short: "Presión" },
  oxygen: { icon: waterOutline, short: "Oxígeno" },
  steps: { icon: footstepsOutline, short: "Pasos" },
  sleep: { icon: moonOutline, short: "Sueño" },
  weight: { icon: scaleOutline, short: "Peso" },
  temperature: { icon: thermometerOutline, short: "Temperatura" },
  glucose: { icon: eyedropOutline, short: "Glucosa" },
};
