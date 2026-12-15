/** La intención inicial solo puede venir de la transcripción del titular, nunca del modelo. */
export function explicitSos(phrase: string) {
  const text = phrase.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().trim().replace(/[.!]+$/,"");
  if (/^(vita,? )?(llamar? a (emergencias|mi contacto)( ya| ahora)?|call (emergency services|my contact)( now)?)$/.test(text)) return "call";
  if (/^(vita,? )?(activar? (mi |el )?sos|envia ((el |un )?aviso|(una |la )?alerta) sos|activate (my )?sos|send (an? )?sos alert)$/.test(text)) return "alert";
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
