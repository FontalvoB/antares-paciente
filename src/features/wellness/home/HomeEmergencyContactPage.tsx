import { useEffect, useRef, useState } from "react";
import { IonButton } from "@ionic/react";
import { EmergencyContactSection } from "../../../components/EmergencyContactSection";
import { useApp } from "../../../context/AppContext";
import { useI18n } from "../../../i18n/I18nContext";
import { contactFromProfile } from "../../../utils/emergencyContacts";
import { openNativeDialer } from "../../../utils/nativeDialer";
import { HomeActionPage } from "./HomeActionPage";
import {
  EmergencyContactSummary,
  EmergencyEmptyState,
  EmergencyOfflineNote,
} from "./HomeEmergencyContactViews";
import { isContactComplete } from "./home-emergency-contact";
import "./home-emergency-page.css";

function useOnline(): boolean {
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine !== false);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine !== false);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

/**
 * Vista de Inicio para el contacto de emergencia. Tres estados derivados del
 * perfil ya cargado: vacío (invita a registrar), resumen (tarjeta con llamar y
 * editar) y edición (el formulario compartido con Perfil, que guarda con el
 * mismo payload y muestra su propio toast). Un contacto incompleto (nombre sin
 * teléfono) abre directo la edición.
 */
export function HomeEmergencyContactPage() {
  const { t } = useI18n();
  const { user } = useApp();
  const online = useOnline();
  const [editing, setEditing] = useState(false);
  const primary = contactFromProfile(user, 1);
  const secondary = contactFromProfile(user, 2);
  const complete = isContactComplete(primary);
  const empty = !primary.name.trim() && !primary.phone.trim();
  const mode = editing || (!complete && !empty) ? "edit" : complete ? "summary" : "empty";

  // Al cambiar de vista el botón tocado desaparece: el foco va al primer campo
  // (edición) o al título (resumen) para que el lector de pantalla no se pierda.
  const focusTarget = useRef<"field" | "title" | null>(null);
  useEffect(() => {
    const target = focusTarget.current;
    if (!target) return;
    const frame = requestAnimationFrame(() => {
      focusTarget.current = null;
      if (target === "field") {
        const input = document.getElementById("hm2-emg-name") as HTMLIonInputElement | null;
        void input?.setFocus?.();
      } else {
        document.getElementById("hm2-emergency-title")?.focus();
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [mode]);
  const startEditing = () => { focusTarget.current = "field"; setEditing(true); };
  const stopEditing = () => { focusTarget.current = "title"; setEditing(false); };

  return (
    <HomeActionPage kind="emergency" title={t("Contacto de emergencia")} titleId="hm2-emergency-title"
      subtitle={mode === "edit"
        ? complete ? t("Revisa los datos y guarda los cambios.") : t("Completa el nombre y el celular para que reciba tu alerta SOS.")
        : t("Quién recibe tu alerta si activas SOS.")}>
      <div className="hm2-emg" data-mode={mode}>

        {mode === "empty" && <EmergencyEmptyState onAdd={startEditing} />}

        {mode === "summary" && (
          <EmergencyContactSummary primary={primary} secondary={secondary}
            onEdit={startEditing} onCall={phone => { openNativeDialer(phone); }} />
        )}

        {mode === "edit" && (
          <div className="hm2-emg-view hm2-emg-edit">
            {!online && <EmergencyOfflineNote />}
            <EmergencyContactSection prefix="hm2-emg" onSaved={stopEditing} />
            {editing && (
              <IonButton fill="clear" expand="block" className="hm2-emg-cancel" onClick={stopEditing}>
                {t("Cancelar")}
              </IonButton>
            )}
          </div>
        )}
      </div>
    </HomeActionPage>
  );
}
