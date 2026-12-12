/**
 * Ícono por nombre (N16): el plan del equipo trae los alimentos como texto
 * libre («Huevo entero», «Yogur griego natural sin azúcar»), sin código.
 * Se busca la primera palabra clave conocida; sin coincidencia, `undefined`
 * (la tarjeta usa la ilustración de la comida).
 */
const KEYWORDS: [RegExp, string][] = [
  [/\bhuevo|\bclara/, "egg"],
  [/\byog[uo]r/, "yog"],
  [/\bqueso|\bcottage|\breques[oó]n/, "queso"],
  [/\barepa/, "arepa"],
  [/\bpan\b|\btostada/, "bread"],
  [/\bavena/, "oats"],
  [/\bch[ií]a/, "chia"],
  [/\balmendra|\bnuez|\bnueces|\bman[ií]\b|\bmaran/, "alm"],
  [/mantequilla de man[ií]|crema de man[ií]/, "pb"],
  [/\baceite/, "oil"],
  [/\baguacate/, "avo"],
  [/\bsalm[oó]n/, "salmon"],
  [/\bat[uú]n/, "tuna"],
  [/\btilapia|\bpescado|\bmerluza|\bbagre/, "fish"],
  [/\bpollo/, "chicken"],
  [/\bpavo/, "turkey"],
  [/\bres\b|\bcarne|\blomo|\bternera/, "beef"],
  [/\btofu/, "tofu"],
  [/\blenteja/, "lent"],
  [/\bgarbanzo|\bhummus/, "chick"],
  [/\bfr[ií]jol/, "bean"],
  [/\bquinoa|\bquinua/, "quin"],
  [/\barroz/, "rice"],
  [/\bpasta|\bespagueti/, "pasta"],
  [/\bbatata|\bcamote|\bboniato/, "batata"],
  [/\bpapa\b|\bpapas\b|\bpatata/, "potato"],
  [/\byuca/, "yuca"],
  [/\bpl[aá]tano/, "platano"],
  [/\bbanano|\bbanana/, "ban"],
  [/\bmanzana/, "apple"],
  [/\bnaranja|\bmandarina/, "orange"],
  [/\bmango/, "mango"],
  [/\bpapaya/, "papaya"],
  [/\bfresa|\bmora|\bar[aá]ndano|\bfrutos rojos|\bframbuesa/, "berry"],
  [/\bbr[oó]coli|\bcoliflor/, "brocc"],
  [/\bespinaca|\bensalada|\bverdura|\bvegetal|\bzanahoria|\blechuga|\btomate|\bpepino|\bcalabac/, "veg"],
];

export function foodCodeByName(name: string): string | undefined {
  const text = name.toLocaleLowerCase("es");
  // «Mantequilla de maní» antes que «maní» suelto.
  if (/mantequilla de man[ií]|crema de man[ií]/.test(text)) return "pb";
  return KEYWORDS.find(([pattern]) => pattern.test(text))?.[1];
}
