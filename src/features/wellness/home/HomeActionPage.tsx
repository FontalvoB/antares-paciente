import { useEffect, useRef, type ReactNode, type Ref } from "react";
import { IonIcon } from "@ionic/react";
import { Screen, Scroll } from "../../../components/Screen";
import "./home-action-page.css";

export type HomeActionPageKind = "supplements" | "supplement-register" | "symptoms" | "emergency" | "weight" | "pace";

/**
 * Vista completa de un acceso «Para ahora» de Inicio (Suplementos, Síntomas,
 * Contacto de emergencia, Peso e IMC, Acelerar). La barra común de `PatientLayout` pone
 * encima el volver a Inicio (flecha, «Volver a Inicio»), el SOS, el botón atrás
 * de Android y el gesto de borde; esta pieza solo da el título `h1`, el
 * desplazamiento y, si la vista lo pide, una acción fija al pie.
 */
export function HomeActionPage({ kind, title, icon, titleId, eyebrow, subtitle, toolbar, footer, scrollRef, children }: {
  kind: HomeActionPageKind;
  title: string;
  /** Marca del módulo junto al título (icono de Ionicons), como en el resto de módulos. */
  icon?: string;
  /** Id del `h1` (para `aria-labelledby` o para devolverle el foco). */
  titleId?: string;
  eyebrow?: ReactNode;
  subtitle?: ReactNode;
  /**
   * Barra fija bajo el título (p. ej. pestañas). Con ella, título y barra quedan
   * fuera del desplazamiento, como la cabecera de Medicamentos.
   */
  toolbar?: ReactNode;
  /** Acción principal fija al pie, fuera del desplazamiento. */
  footer?: ReactNode;
  /** El contenedor que se desplaza (p. ej. para volver arriba al cambiar de pestaña). */
  scrollRef?: Ref<HTMLDivElement>;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Al entrar, el lector de pantalla empieza por el título de la vista.
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  const head = (
    <header className="hm2-page-head">
      {eyebrow && <p className="hm2-page-eyebrow">{eyebrow}</p>}
      <h1 id={titleId} ref={heading} tabIndex={-1} className="hm2-page-title">
        {icon && <span className="hm2-page-mark" aria-hidden="true"><IonIcon icon={icon} /></span>}
        {title}
      </h1>
      {subtitle && <p className="hm2-page-subtitle">{subtitle}</p>}
    </header>
  );
  return (
    <Screen className={`hm2-page hm2-${kind}-page`}>
      {toolbar && <div className="hm2-page-top">{head}{toolbar}</div>}
      <Scroll className="hm2-page-scroll" ref={scrollRef}>
        <main className="hm2-page-inner">
          {!toolbar && head}
          {children}
        </main>
      </Scroll>
      {footer && <div className="hm2-page-footer">{footer}</div>}
    </Screen>
  );
}
