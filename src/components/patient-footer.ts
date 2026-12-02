import { createContext } from "react";

// undefined indica una pantalla fuera del área de navegación del paciente.
export const PatientFooter = createContext<HTMLElement | null | undefined>(undefined);
