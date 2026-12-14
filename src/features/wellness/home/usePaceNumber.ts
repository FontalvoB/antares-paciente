import { useI18n } from "../../../i18n/I18nContext";

/** Cifras de la vista de ritmo en el idioma de la app, con un decimal como mucho. */
export function usePaceNumber() {
  const { lang } = useI18n();
  return new Intl.NumberFormat(lang === "en" ? "en-US" : "es-CO", { maximumFractionDigits: 1 });
}
