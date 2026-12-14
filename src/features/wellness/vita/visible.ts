/** Referencias de una sola observación. Solo el dispositivo conoce los elementos. */
type Risk = "free" | "confirm" | "blocked";
export type Gesture = "tap" | "type" | "clear" | "select" | "toggle" | "scroll" | "back" | "open" | "close" | "swipe";
export interface Instruction { ref: string; action: Gesture; value?: string }
type View = { screen: string; owner: string };
type NodeInfo = ReturnType<typeof describeControl>;
type Flight = (element: HTMLElement, signal: AbortSignal) => Promise<void>;
type Decision = (name: string, signal: AbortSignal) => Promise<boolean>;
const controls = "button,a[href],input,select,textarea,summary,[role=button],[role=tab],[role=link],[role=checkbox],[role=switch],[role=option],[tabindex='0'],ion-button,ion-segment-button,ion-toggle,ion-checkbox,ion-select,ion-item[button],ion-back-button,.screen-scroll,[aria-roledescription=carousel]";
const denied = "[data-vita-block],[data-sos-access],.sos-overlay,.wellness-privacy-gate,.vita-pilot-portal,.hm2-dock-vita,.vita-capture,[data-vita-risk=blocked],input[type=password],input[type=file],[autocomplete*=password],[autocomplete=one-time-code],[autocomplete^=cc-]";
const thirdParty = "[data-vita-untrusted],.community-screen,.chat-message,.document-viewer,[data-vita-screen=com]";
const sensitive = /\b(sos|emergencia|emergency|panic|llamar|call|pagar|pay|payment|checkout|tarjeta bancaria|eliminar (mi )?(cuenta|datos)|borrar (mi )?(cuenta|datos)|delete (account|data)|consentimiento|consent|privacidad|privacy|cerrar sesion|salir de la cuenta|log ?out|sign out|pauta|prescripcion|dosis|dose|medicacion|medication|receta|contrasena|password|credential|pin|clave|token|codigo de verificacion)\b/;
const effect = /\b(guardar|enviar|publicar|reservar|cancelar|borrar|eliminar|confirmar|aceptar|registrar|completar|terminar|iniciar|activar|save|send|submit|post|book|cancel|delete|remove|confirm|accept|finish|start|record)\b/;
const clean = (text: string) => text.replace(/\s+/g," ").trim();
const fold = (text: string) => clean(text.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase());
function parent(node: Element): Element | null {
  const tree = node.getRootNode();
  return node.parentElement ?? (tree instanceof ShadowRoot ? tree.host : null);
}
function within(node: Element, selector: string) {
  for (let n: Element | null = node; n; n = parent(n)) if (n.matches(selector)) return n;
  return null;
}
function topView() {
  return Array.from(document.querySelectorAll<HTMLElement>(
    "ion-modal.show-modal,ion-alert:not(.overlay-hidden),ion-action-sheet:not(.overlay-hidden),[role=dialog][aria-modal=true],dialog[open]"
  )).filter(el => el.getClientRects().length).at(-1) ?? document.body;
}
function visible(el: HTMLElement) {
  if (!el.isConnected || within(el,"[hidden],[inert],[aria-hidden=true],.ion-page-hidden")) return false;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height || r.top >= innerHeight || r.bottom <= 0 || r.left >= innerWidth || r.right <= 0) return false;
  if (["hidden","collapse"].includes(getComputedStyle(el).visibility)) return false;
  const x = (Math.max(0,r.left)+Math.min(innerWidth,r.right))/2;
  const y = (Math.max(0,r.top)+Math.min(innerHeight,r.bottom))/2;
  let hit = document.elementFromPoint(x,y);
  if (hit && within(hit,"[data-piloting]"))
    hit = document.elementsFromPoint(x,y).find(node => !within(node,"[data-piloting]")) ?? null;
  return !!hit && (el.contains(hit) || within(el,"ion-input,ion-textarea,ion-searchbar") === hit ||
    (el.getRootNode() instanceof ShadowRoot && (el.getRootNode() as ShadowRoot).host === hit));
}
function accessible(el: HTMLElement) {
  const host = within(el,"ion-input,ion-textarea,ion-searchbar");
  const ids = el.getAttribute("aria-labelledby")?.split(/\s+/).map(id => document.getElementById(id)?.textContent).join(" ");
  const label = el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement
    ? el.labels?.[0]?.textContent : undefined;
  return clean(el.getAttribute("aria-label") || ids || label || host?.getAttribute("label") ||
    el.getAttribute("placeholder") || el.title || (el.matches("select,textarea,.screen-scroll") ? "" : el.innerText || el.textContent || ""));
}
function describeControl(el: HTMLElement, screen: string) {
  const name = accessible(el);
  const external = !!within(el,thirdParty) || screen === "com";
  const text = fold(name + " " + (el.getAttribute("name") ?? "") + " " + (el.getAttribute("href") ?? ""));
  const disabled = !!within(el,":disabled,[disabled],[aria-disabled=true]");
  const role = el.getAttribute("role") || (el.matches(".screen-scroll") ? "scroll" :
    el.matches("input[type=checkbox],ion-checkbox,ion-toggle") ? "checkbox" :
    el.matches("input,textarea") ? "textbox" : el.matches("a") ? "link" :
    el.matches("select,ion-select") ? "combobox" : el.matches("ion-segment-button") ? "tab" : "button");
  let risk: Risk = "confirm";
  const form = within(el,"form");
  const danger = within(el,"[role=dialog],ion-alert,ion-action-sheet,ion-modal,dialog");
  if (disabled || external || within(el,denied) || sensitive.test(text) || form?.querySelector(denied) ||
      (danger && sensitive.test(fold(danger.textContent ?? ""))) ||
      ["wellness-emergency","wellness-privacy","medications"].includes(screen) ||
      el.matches("a[href]:not([href^='/']),a[href^='//'],input[type=hidden]")) risk = "blocked";
  else if (within(el,"[data-vita-risk=confirm]") || effect.test(text) ||
    (el instanceof HTMLButtonElement && el.form && el.type === "submit") ||
    el.matches("[type=submit],[type=reset]")) risk = "confirm";
  else if (role === "scroll" || role === "tab" || el.matches("summary,ion-back-button,[aria-controls][aria-expanded],input[type=search]") ||
    (role === "textbox" && within(el,"[data-vita-draft]")) || (within(el,".app-dock") && name) ||
    /^(volver( a inicio)?|inicio|atras|back|go back|hoy|plan|historial|today|history|ver mas|mostrar mas|filtrar|buscar)$/.test(fold(name))) risk = "free";
  const zone = within(el,"nav,header,footer,form,dialog,[role=dialog]")?.localName ?? "main";
  const value = role === "textbox" && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)
    ? (risk === "free" && within(el,"[data-vita-share-value]") ? el.value.slice(0,48) : el.value ? "[…]" : "") : undefined;
  return { role, name: external ? "[contenido externo]" : risk === "blocked" ? "[restringido]" : name.slice(0,52),
    zone, risk, disabled: disabled || undefined, value, dataOnly: external || undefined,
    expanded: el.getAttribute("aria-expanded") ?? undefined, selected: el.getAttribute("aria-selected") ?? undefined,
    checked: el.matches("input[type=checkbox],input[type=radio]") ? (el as HTMLInputElement).checked : el.getAttribute("aria-checked") ?? undefined };
}
function* walk(root: Element | ShadowRoot): Generator<HTMLElement> {
  for (const child of root.children) {
    if (!(child instanceof HTMLElement) || child.matches("[hidden],[inert],.vita-pilot-portal,.hm2-dock-vita")) continue;
    if (child.matches(controls)) yield child;
    if (child.shadowRoot && !child.matches(controls)) yield* walk(child.shadowRoot);
    yield* walk(child);
  }
}
function perform(el: HTMLElement, step: Instruction) {
  switch (step.action) {
    case "clear":
    case "type":
    case "select": {
      const select = el instanceof HTMLSelectElement;
      if (select !== (step.action === "select")) return false;
      const value = step.action === "clear" ? "" : step.value;
      if (typeof value !== "string" || value.length > 256) return false;
      if (select) {
        if (![...el.options].some(o => !o.disabled && o.value === value)) return false;
      } else if (!(el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement &&
        ["text","search","number"].includes(el.type)) || el.readOnly) return false;
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),"value")?.set;
      if (!setter) return false;
      setter.call(el,value);
      el.dispatchEvent(new Event(select ? "change" : "input",{ bubbles:true, composed:true }));
      return true;
    }
    case "scroll":
    case "swipe": {
      const axis = step.action === "scroll" ? "top" : "left";
      const directions = axis === "top" ? ["up","down"] : ["left","right"];
      const direction = directions.indexOf(step.value ?? "");
      if (direction < 0 || !el.matches(".screen-scroll,[aria-roledescription=carousel]")) return false;
      el.scrollBy({ [axis]: (direction ? 1 : -1) * .7 * (axis === "top" ? el.clientHeight : el.clientWidth),
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
      return true;
    }
    case "back": if (!el.matches("ion-back-button") && !/^(volver|atras|back)\b/.test(fold(accessible(el)))) return false;
      break;
    case "toggle": if (!el.matches("[role=switch],[role=checkbox],input[type=checkbox],ion-toggle,ion-checkbox")) return false;
      break;
    case "tap": case "open": case "close": break;
    default: return false;
  }
  if (el.matches(".screen-scroll,textarea,input:not([type=checkbox]):not([type=radio]):not([type=submit])")) return false;
  el.click();
  return true;
}

/** Un objeto por sesión. El llamador aporta la decisión humana y el vuelo local. */
export class VisibleControls {
  private refs = new Map<string,{el: HTMLElement; info: NodeInfo; key: string}>();
  private root?: Element;
  private generation = 0;
  private readonly view: () => View;
  constructor(view: () => View) { this.view = view; }
  invalidate() { this.refs.clear(); this.generation++; }
  observe(offset = 0) {
    this.invalidate();
    const {owner, screen} = this.view();
    const root = this.root = topView();
    const result: { screen:string; nodes: (NodeInfo & {ref:string})[]; next?:number } = { screen, nodes:[] };
    if (!owner || document.hidden || !Number.isSafeInteger(offset) || offset < 0) return result;
    let i = 0;
    const encoder = new TextEncoder();
    for (const el of walk(root)) {
      if (!visible(el) || i++ < offset) continue;
      const info = describeControl(el,screen);
      const ref = this.generation.toString(36)+"."+i.toString(36)+"."+crypto.randomUUID().slice(0,8);
      result.nodes.push({ref,...info});
      if (encoder.encode(JSON.stringify(result)).length > 2020) {
        result.nodes.pop(); result.next = i-1; break;
      }
      this.refs.set(ref,{el,info,key: JSON.stringify([owner,screen,info,accessible(el)])});
    }
    return result;
  }
  async act(step: Instruction, signal: AbortSignal, fly: Flight, decide: Decision) {
    const entry = this.refs.get(step.ref);
    this.invalidate();
    const current = this.generation;
    if (!entry) return "stale";
    const {el,info,key} = entry;
    const valid = () => {
      const {owner,screen} = this.view();
      return !signal.aborted && !document.hidden && current === this.generation && this.root === topView() &&
        visible(el) && key === JSON.stringify([owner,screen,describeControl(el,screen),accessible(el)]);
    };
    if (!valid()) return "stale";
    if (info.risk === "blocked") return "blocked";
    if (info.risk === "confirm" && (!info.name || !await decide(info.name,signal))) return "cancelled";
    if (!valid()) return "stale";
    await fly(el,signal);
    if (!valid()) return "stale";
    return perform(el,step) ? "dispatched" : "unsupported";
  }
}
