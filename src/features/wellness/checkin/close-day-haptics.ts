import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";

/**
 * Háptica del cierre (MOTION.md §2): selección al cambiar un valor, impacto
 * ligero al pulsar, éxito al confirmar el guardado y error al fallar. Se dispara
 * en el mismo manejador que el cambio visual y nunca bloquea la interacción;
 * en web o sin soporte se ignora.
 */
const ignore = () => {
  /* web o dispositivo sin háptica */
};

export const closeDayHaptics = {
  selection() {
    void Haptics.selectionChanged().catch(ignore);
  },
  press() {
    void Haptics.impact({ style: ImpactStyle.Light }).catch(ignore);
  },
  success() {
    void Haptics.notification({ type: NotificationType.Success }).catch(ignore);
  },
  error() {
    void Haptics.notification({ type: NotificationType.Error }).catch(ignore);
  },
};
