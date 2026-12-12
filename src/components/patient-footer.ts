import { createContext } from "react";

// undefined indica una pantalla fuera del área de navegación del paciente.
export const PatientFooter = createContext<HTMLElement | null | undefined>(undefined);

// El acceso a SOS sigue la decisión legal de Shell, también en flujos guiados.
export const SosAccessEnabled = createContext(true);
