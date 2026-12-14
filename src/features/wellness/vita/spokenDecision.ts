/** La intención inicial solo puede venir de la transcripción del titular, nunca del modelo. */
export function explicitSos(phrase: string) {
  const text = phrase.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().trim().replace(/[.!]+$/,"");
  if (/^(vita,? )?(llama(r)? a (emergencias|mi contacto)|call (emergency services|my contact))$/.test(text)) return "call";
  if (/^(vita,? )?(activa(r)? (mi |el )?sos|envia (el )?aviso sos|activate (my )?sos)$/.test(text)) return "alert";
  return undefined;
}

/** El proveedor identifica cada intervención del titular. Un evento repetido no suma. */
export function spokenDecision(operation?: "call" | "alert", firstId?: string) {
  const seen = new Set<string>();
  if (firstId) seen.add(firstId);
  let approved = 0;
  return (id: string, phrase: string) => {
    if (!id || seen.has(id)) return "ignored";
    seen.add(id);
    const answer = phrase.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().trim().replace(/[.!]+$/,"");
    const allowed = operation === "call" ? /^(si,? )?confirmo (la )?llamada (de emergencia|sos)$|^confirm emergency call$/ :
      operation === "alert" ? /^(si,? )?confirmo (el )?aviso sos$|^confirm sos alert$/ :
      /^(si|confirmo|yes|confirm)$/;
    if (!allowed.test(answer)) return "cancelled";
    approved++;
    return operation && approved < 2 ? "repeat" : "confirmed";
  };
}
