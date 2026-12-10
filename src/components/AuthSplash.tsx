import { IonSpinner } from "@ionic/react";
import { AuthBurbujaBrand } from "./brand/AuthBurbujaBrand";

/**
 * Pantalla de carga del arranque y de la sesión (restaurar token, confirmar
 * membresía o enlace de bienvenida). Muestra la misma Burbuja sin rostro que el
 * acceso, sobre el lienzo Perla Viva, para que la carga y el login se vean como
 * una sola experiencia.
 */
export function AuthSplash() {
  return (
    <div className="screen auth auth-perla auth-splash">
      <AuthBurbujaBrand />
      <IonSpinner
        name="crescent"
        color="primary"
        style={{ width: 26, height: 26 }}
      />
    </div>
  );
}
