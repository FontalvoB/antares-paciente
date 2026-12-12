/** Resuelve el imán al soltar. Las filas densas siempre tienen el refugio del pie. */
export function snapOrb(button: HTMLElement, x: number, y: number) {
  const rail = button.parentElement;
  const layout = button.closest(".patient-layout");
  const page = layout?.querySelector(".patient-screen");
  if (!rail || !page) return;
  const bounds = rail.getBoundingClientRect();
  const side = x < bounds.left + bounds.width / 2 ? "left" : "right";
  button.dataset.edge = side;
  const size = button.offsetHeight;
  if (!size) return;
  const left = side === "left" ? bounds.left : bounds.right - size;
  const top = page.getBoundingClientRect().top;
  const occupied: DOMRect[] = [];
  const add = (r: DOMRect) => {
    if (r.width && r.height && r.right > left - 6 && r.left < left + size + 6) occupied.push(r);
  };
  // Una caja de párrafo puede ocupar toda la fila aunque el texto no la llene.
  const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode()) {
    if (!walker.currentNode.textContent?.trim()) continue;
    range.selectNodeContents(walker.currentNode);
    Array.from(range.getClientRects()).forEach(add);
  }
  page.querySelectorAll("a,button,input,textarea,select,ion-button,ion-item,ion-toggle,ion-input,ion-icon,[role=button],[tabindex],img,video,svg,canvas,.patient-toolbar")
    .forEach(el => add(el.getBoundingClientRect()));
  const target = Math.min(bounds.top, Math.max(top, y - size / 2));
  let best = bounds.top;
  for (let start = top; start + size <= bounds.top; start += 8) {
    if (Math.abs(target - start) >= Math.abs(target - best)) continue;
    if (!occupied.some(r => r.top < start + size + 6 && r.bottom > start - 6)) best = start;
  }
  button.style.setProperty("--orb-lift", (best - bounds.top) + "px");
}
