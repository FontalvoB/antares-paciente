/**
 * Pista de una sola lectura entre Inicio y Comunidad (módulo `com`).
 *
 * Inicio guarda únicamente el id de la publicación y la cuenta que la vio;
 * Comunidad la consume al abrirse y trae el detalle con su propio cliente. Vive
 * en memoria: no sobrevive a recargas ni se comparte entre cuentas.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let pending: { owner: string; postId: string } | null = null;

export function isCommunityPostId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/** Club cuyo detalle de Eventos debe abrir Comunidad (AWA-219). */
let pendingClub: { owner: string; clubId: string } | null = null;

/** Guarda la pista; `false` si falta la cuenta o el id no es un UUID. */
export function setCommunityPostHint(owner: string | null, postId: string): boolean {
  pending = null;
  pendingClub = null;
  if (!owner || !isCommunityPostId(postId)) return false;
  pending = { owner, postId };
  return true;
}

/** Devuelve el id solo si la pista es de esta cuenta, y siempre la borra. */
export function takeCommunityPostHint(owner: string | null): string | null {
  const hint = pending;
  pending = null;
  return hint && owner && hint.owner === owner ? hint.postId : null;
}

/**
 * Pide abrir los Eventos de un club. Reemplaza cualquier pista de publicación:
 * Comunidad abre un solo destino. `false` si falta la cuenta o el id no es válido.
 */
export function setCommunityClubEventsHint(owner: string | null, clubId: string): boolean {
  pending = null;
  pendingClub = null;
  if (!owner || !isCommunityPostId(clubId)) return false;
  pendingClub = { owner, clubId };
  return true;
}

/** Devuelve el club solo si la pista es de esta cuenta, y siempre la borra. */
export function takeCommunityClubEventsHint(owner: string | null): string | null {
  const hint = pendingClub;
  pendingClub = null;
  return hint && owner && hint.owner === owner ? hint.clubId : null;
}
