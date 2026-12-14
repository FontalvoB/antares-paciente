const key = "vita.orb.position.v1";
type Anchor = { edge: "left" | "right"; height: number };

function readAnchor(): Anchor {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    if ((saved?.edge === "left" || saved?.edge === "right")
      && Number.isFinite(saved.height) && saved.height >= 0 && saved.height <= 1) return saved;
  } catch { /* WebView sin almacenamiento o preferencia antigua. */ }
  return { edge: "right", height: 1 };
}

/** Guarda la intención del arrastre, independiente del tamaño y del contenido de la ruta. */
export function snapOrb(button: HTMLElement, x: number, y: number) {
  const area = button.closest(".patient-layout")?.getBoundingClientRect();
  const rail = button.parentElement?.getBoundingClientRect();
  if (!area || !rail) return;
  const anchor: Anchor = {
    edge: x < area.left + area.width / 2 ? "left" : "right",
    height: Math.max(0, Math.min(1, (y - area.top - button.offsetHeight / 2) / Math.max(1, rail.top - area.top))),
  };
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
    const speech = rail.querySelector<HTMLElement>(".vita-speech");
    const speechOverhang = Math.max(0, (speech?.offsetHeight ?? 0) - size);
    const visibleTop = Math.min(bounds.top, Math.max(target, top + speechOverhang));
    button.dataset.edge = anchor.edge;
    rail.style.setProperty("--orb-lift", `${visibleTop - bounds.top}px`);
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
