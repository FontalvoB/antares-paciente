export const AGENTIC_APEX_ORIGIN = "https://agenticwellness.ai";
export const AGENTIC_WWW_ORIGIN = "https://www.agenticwellness.ai";

// CloudFront serves the same iOS association file on both first-party aliases.
export function isAgenticUniversalLinkOrigin(origin: string): boolean {
  return origin === AGENTIC_APEX_ORIGIN || origin === AGENTIC_WWW_ORIGIN;
}
