import { LanguageToggle } from "../../../components/LanguageToggle";
import { BRAND_NAME } from "../../../utils/brand";

export function PaidJourneyMasthead({ subtitle }: { subtitle: string }) {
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
