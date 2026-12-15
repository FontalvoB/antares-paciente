const key = "vita.orb.position.v1";
type Anchor = { edge: "left" | "right"; height: number; x?: number };

function readAnchor(): Anchor {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    if ((saved?.edge === "left" || saved?.edge === "right")
      && Number.isFinite(saved.height) && saved.height >= 0 && saved.height <= 1
      && (saved.x === undefined || (Number.isFinite(saved.x) && saved.x >= 0 && saved.x <= 1))) return saved;
  } catch { /* WebView sin almacenamiento o preferencia antigua. */ }
  return { edge: "right", height: 1 };
}

/** Rectángulo de posiciones de la esquina de la Perla, sin invadir el dock. */
export function orbBounds(button: HTMLElement) {
  const layout = button.closest(".patient-layout");
  const rail = button.parentElement?.getBoundingClientRect();
  const page = layout?.querySelector(".patient-screen")?.getBoundingClientRect();
  if (!page || !rail) return;
  const dock = layout?.querySelector(".app-dock")?.getBoundingClientRect();
  const size = button.offsetHeight;
  const safeTop = parseFloat(getComputedStyle(button).getPropertyValue("--app-safe-top")) || 0;
  const top = Math.max(safeTop, page.top);
  const bottom = dock?.height ? Math.min(rail.top, dock.top - size - 6) : rail.top;
  return {left:rail.left, top, width:Math.max(0,rail.width-size), height:Math.max(0,bottom-top)};
}

/** Guarda la intención del arrastre, independiente del tamaño y del contenido de la ruta. */
export function snapOrb(button: HTMLElement, x: number, y: number) {
  const area = button.closest(".patient-layout")?.getBoundingClientRect();
  const rail = button.parentElement?.getBoundingClientRect();
  if (!area || !rail) return;
  const bounds = orbBounds(button);
  const anchor: Anchor = {
    edge: x < area.left + area.width / 2 ? "left" : "right",
    height: Math.max(0, Math.min(1, (y - area.top - button.offsetHeight / 2) / Math.max(1, rail.top - area.top))),
  };
  if (bounds && button.parentElement?.matches(".app-dock + .vita-landing")) {
    anchor.x = Math.max(0, Math.min(1,(x - bounds.left - button.offsetHeight / 2) / Math.max(1,bounds.width)));
    anchor.height = Math.max(0, Math.min(1,(y - bounds.top - button.offsetHeight / 2) / Math.max(1,bounds.height)));
  }
  try { localStorage.setItem(key, JSON.stringify(anchor)); } catch { /* La sesión sigue siendo utilizable. */ }
  placeOrb(button, anchor);
}

export function placeOrb(button: HTMLElement, anchor = readAnchor()) {
  const rail = button.parentElement;
  const layout = button.closest(".patient-layout");
  const page = layout?.querySelector(".patient-screen");
  if (!rail || !page) return;
  const park = () => {
    button.dataset.parked = "true";
    button.dataset.edge = anchor.edge;
    button.style.removeProperty("--orb-lift");
  };
  const bounds = rail.getBoundingClientRect();
  const size = button.offsetHeight;
  if (!size) {
    button.dataset.edge = anchor.edge;
    return;
  }
  const top = page.getBoundingClientRect().top;
  const target = top + (bounds.top - top) * anchor.height;
  if (rail.matches(".app-dock + .vita-landing")) {
    const safe = orbBounds(button)!;
    const horizontal = anchor.x ?? (anchor.edge === "left" ? 0 : 1);
    button.style.setProperty("--orb-x", horizontal * safe.width + "px");
    const speech = rail.querySelector<HTMLElement>(".vita-speech");
    const speechOverhang = Math.max(0, (speech?.offsetHeight ?? 0) - size);
    const visibleTop = safe.top + Math.min(safe.height, Math.max(anchor.height * safe.height, speechOverhang));
    button.dataset.edge = anchor.edge;
    rail.style.setProperty("--orb-lift", `${visibleTop - bounds.top}px`);
    // En el interior, la burbuja lateral invadiría el objetivo de arrastre.
    const interior = horizontal > 0 && horizontal < 1;
    rail.toggleAttribute("data-orb-interior", interior);
    const messageHeight = speech?.offsetHeight ?? 0;
    const shift = visibleTop - safe.top >= messageHeight + 8 ? -size - 8 : messageHeight + 8;
    rail.style.setProperty("--speech-shift", `${interior ? shift : 0}px`);
    return;
  }
  const obstacles = Array.from(page.querySelectorAll(
    "a,button,input,textarea,select,ion-button,ion-item,ion-toggle,ion-input,ion-checkbox,ion-segment-button," +
    "[role=button],[tabindex],.patient-toolbar,h1,h2,h3,h4,p,img,label,li,span,[role=progressbar],.hm2-hero-ring"
  ), el => el.getBoundingClientRect());

  // Combinar los intervalos ocupados de cada borde. El hueco elegido debe
  // admitir el botón completo sin sacrificar etiquetas ni objetivos táctiles.
  const gap = 2;
  for (const side of [anchor.edge, anchor.edge === "left" ? "right" : "left"] as const) {
    const left = side === "left" ? bounds.left : bounds.right - size;
    const blocked = obstacles.filter(r => r.width && r.height &&
      r.right > left - gap && r.left < left + size + gap && r.bottom > top - gap)
      .sort((a, b) => a.top - b.top);
    let start = top;
    let best: number | undefined;
    const consider = (end: number) => {
      const last = Math.min(bounds.top, end - size);
      if (last < start) return;
      const candidate = Math.max(start, Math.min(target, last));
      if (best === undefined || Math.abs(target - candidate) < Math.abs(target - best)) best = candidate;
    };
    for (const rect of blocked) {
      consider(rect.top - gap);
      start = Math.max(start, rect.bottom + gap);
      if (start > bounds.top) break;
    }
    consider(bounds.top + size);
    if (best === undefined) continue;
    if (best + size > bounds.top) return park();
    delete button.dataset.parked;
    button.dataset.edge = side;
    button.style.setProperty("--orb-size", size + "px");
    button.style.setProperty("--orb-lift", (best - bounds.top) + "px");
    return;
  }
  park();
}
