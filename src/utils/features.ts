/**
 * Posicionamiento 1.0: programa de apoyo para bajar de peso y hábitos saludables.
 *
 * El anillo/banda es un accesorio de bienestar de consumo, no un dispositivo
 * médico. Se mantiene la conexión BLE solo en primer plano: sin
 * `UIBackgroundModes` no se promete captura en segundo plano y se evita el
 * requisito de video del modo background de App Review 2.1.
 *
 * `VITE_WEARABLE_ENABLED=false` sigue disponible para producir un build sin
 * wearable si Apple vuelve a rechazar por 1.4.1.
 */
export const WEARABLE_ENABLED =
  import.meta.env.VITE_WEARABLE_ENABLED !== "false";

/**
 * Rieles "Próximamente" de Inicio y Explorar. Apagados en 1.0 para App Review
 * (2.1: nada que parezca incompleto). Los módulos siguen definidos; basta con
 * `VITE_UPCOMING_MODULES_ENABLED=true` para volver a mostrarlos.
 */
export const UPCOMING_MODULES_ENABLED =
  import.meta.env.VITE_UPCOMING_MODULES_ENABLED === "true";

export const HEALTH_ENABLED = import.meta.env.VITE_HEALTH_ENABLED === "true";

/** La app no captura BLE en segundo plano en el build sin wearable. */
export const BLE_BACKGROUND_ENABLED = false;
