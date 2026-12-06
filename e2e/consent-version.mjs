import { readFileSync } from "node:fs";

// La versión del consentimiento vive en la fuente. Los E2E la leen de ahí para
// que subirla (por ejemplo a 1.0) no deje los escenarios con una aceptación
// vieja que ya no vale y abra el muro de datos sensibles.
const source = readFileSync(
  new URL(
    "../src/features/wellness/privacy/privacy-consent-store.ts",
    import.meta.url,
  ),
  "utf8",
);
const match = source.match(/"sensitive-data":\s*"([^"]+)"/);
if (!match)
  throw new Error("No se pudo leer la versión del consentimiento sensible");
export const SENSITIVE_CONSENT_VERSION = match[1];
