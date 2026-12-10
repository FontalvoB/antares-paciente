import { AuthBurbujaBrand } from "../../../components/brand/AuthBurbujaBrand";
import { LanguageToggle } from "../../../components/LanguageToggle";
import { BRAND_NAME } from "../../../utils/brand";

/**
 * Cabecera de la membresía. `variant="questionnaire"` (solo el cuestionario de
 * `WellnessJourneyPage`) usa la Burbuja sin rostro de Perla Viva; la bienvenida
 * conserva la marca pequeña de siempre.
 */
export function PaidJourneyMasthead({ subtitle, variant }: { subtitle: string; variant?: "questionnaire" }) {
  if (variant === "questionnaire") {
    return (
      <header className="journey-masthead journey-masthead--burbuja">
        <div className="journey-burbuja">
          <AuthBurbujaBrand compact className="journey-burbuja-brand" />
          <small className="journey-burbuja-caption">{subtitle}</small>
        </div>
        <LanguageToggle />
      </header>
    );
  }
  return (
    <header className="journey-masthead">
      <div className="journey-brand">
        <img src={`${import.meta.env.BASE_URL}brand/perla-iris/hero-800.webp`} alt="" width={25} height={25} />
        <div><strong>{BRAND_NAME}</strong><small>{subtitle}</small></div>
      </div>
      <LanguageToggle />
    </header>
  );
}
