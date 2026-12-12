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
  // Los rectángulos del texto dejan libres los huecos a ambos lados de un párrafo.
  const text: DOMRect[] = [];
  page.querySelectorAll("ion-icon, img, canvas, svg, [role=progressbar], .hm2-hero-ring").forEach(el => text.push(el.getBoundingClientRect()));
  const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode()) {
    if (!walker.currentNode.textContent?.trim()) continue;
    range.selectNodeContents(walker.currentNode);
    if (range.getClientRects) text.push(...Array.from(range.getClientRects()));
  }
  // En un borde denso, probar primero el diámetro táctil mínimo. Si no
  // cabe, buscar en el lado contrario sin sobrescribir la preferencia.
  const minSize = parseFloat(getComputedStyle(button).getPropertyValue("--ui-target")) || 44;
  let best = bounds.top;
  let edge = anchor.edge;
  let diameter = size;
  let score = Infinity;
  const height = bounds.bottom - top;
  for (const side of ["left", "right"] as const) {
    for (const width of [size, Math.min(size, minSize)]) {
      const left = side === "left" ? bounds.left : bounds.right - width;
      const atEdge = (r: DOMRect) => r.width && r.height && r.right > left - 2 && r.left < left + width + 2;
      const buttons = controls.filter(atEdge);
      const lines = text.filter(atEdge);
      for (let y = bounds.top; y >= top; y -= 2) {
        const touches = (r: DOMRect) => r.top < y + width + 2 && r.bottom > y - 2;
        if (buttons.some(touches)) continue;
        const cost = Math.abs(target - y) + (width < size ? size : 0)
          + (side === anchor.edge ? 0 : height + size)
          + (lines.some(touches) ? 3 * height : 0);
        if (cost < score) {
          score = cost;
          edge = side;
          diameter = width;
          best = y;
        }
      }
    }
  }
  // Si una fila de Inicio tiene hueco entre el título y su acción,
  // ceder ese margen al orbe sin cambiar el alto de la fila ni mover la acción.
  let alongside: HTMLElement | undefined;
  const previous = page.querySelector<HTMLElement>("[data-orb-space]");
  if (anchor.edge === "left") {
    for (const title of Array.from(page.querySelectorAll<HTMLElement>(".hm2-section-head .hm2-section-title"))) {
      const row = title.parentElement!;
      const rect = row.getBoundingClientRect();
      const y = rect.top + (rect.height - minSize) / 2;
      if (y < top || y > bounds.top || Math.abs(y - target) > score + (title === previous ? minSize : 0)) continue;
      const end = title.nextElementSibling?.getBoundingClientRect().left ?? rect.right;
      const shift = minSize + 8;
      if (shift <= 0 || rect.left + title.offsetWidth + shift + 8 > end) continue;
      if (controls.some(r => r.right > bounds.left && r.left < bounds.left + minSize
        && r.bottom > y && r.top < y + minSize)) continue;
      alongside = title;
      best = y;
      edge = "left";
      diameter = minSize;
      score = Math.abs(y - target);
    }
  }
  if (previous !== alongside) {
    previous?.removeAttribute("data-orb-space");
    alongside?.setAttribute("data-orb-space", "");
  }
  button.dataset.edge = edge;
  button.style.setProperty("--orb-size", diameter + "px");
  button.style.setProperty("--orb-lift", (best - bounds.top) + "px");
}
