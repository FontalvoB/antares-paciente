/** Incremento del selector de dosis en el borrador de suplemento. */
export function supplementStep(dosage: number) {
  return dosage < 5 ? 0.5 : 1;
}
