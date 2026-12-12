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
  if (rail.matches(".app-dock + .vita-landing") && anchor.height === 1) {
    // El hueco reservado al pie no depende de la posición del scroll.
    button.dataset.edge = anchor.edge;
    button.style.removeProperty("--orb-lift");
    rail.style.removeProperty("--bubble-lift");
    return;
  }
  const bounds = rail.getBoundingClientRect();
  const size = rail.offsetHeight || button.offsetHeight;
  if (!size) {
    button.dataset.edge = anchor.edge;
    return;
  }
  const top = page.getBoundingClientRect().top;
  const target = top + (bounds.top - top) * anchor.height;
  const controls = Array.from(page.querySelectorAll(
    "a,button,input,textarea,select,ion-button,ion-item,ion-toggle,ion-input,[role=button],[tabindex],.patient-toolbar"
  ), el => el.getBoundingClientRect());
  const text = Array.from(page.querySelectorAll(
    "h1,h2,h3,p,img,[role=progressbar],.hm2-hero-ring"
  ), el => el.getBoundingClientRect());
  // Mantener el área táctil completa incluso en un borde denso.
  let best = bounds.top;
  let edge = anchor.edge;
  let score = Infinity;
  const height = bounds.bottom - top;
  for (const side of [anchor.edge, anchor.edge === "left" ? "right" : "left"] as const) {
    const left = side === "left" ? bounds.left : bounds.right - size;
    const atEdge = (r: DOMRect) => r.width && r.height && r.right > left - 2 && r.left < left + size + 2;
    const buttons = controls.filter(atEdge);
    const lines = text.filter(atEdge);
    // El punto más cercano de cada hueco es el ancla o el límite de un obstáculo.
    const candidates = [bounds.top, target, top];
    for (const rect of [...buttons, ...lines]) {
      candidates.push(rect.top - size - 2, rect.bottom + 2);
    }
    for (const y of candidates) {
      if (y < top || y > bounds.top) continue;
      const touches = (r: DOMRect) => r.top < y + size + 2 && r.bottom > y - 2;
      if (buttons.some(touches)) continue;
      const cost = Math.abs(target - y) + (side === anchor.edge ? 0 : height + size)
        + (lines.some(touches) ? 3 * height : 0);
      if (cost < score) {
        score = cost;
        edge = side;
        best = y;
      }
    }
  }
  button.dataset.edge = edge;
  button.style.setProperty("--orb-size", size + "px");
  rail.style.setProperty("--bubble-lift", (best - bounds.top) + "px");
  button.style.setProperty("--orb-lift", (best - bounds.top) + "px");
}
