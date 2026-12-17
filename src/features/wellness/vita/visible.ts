import { supplementStep } from "../supplements/supplement-step";
import { inboxAction, inboxEntry } from "./inbox-action";

/** Referencias de una sola observación. Solo el dispositivo conoce los elementos. */
type Risk = "free" | "confirm" | "blocked" | "capture" | "sos";
export type Gesture = "tap" | "type" | "clear" | "select" | "toggle" | "scroll" | "back" | "open" | "close" | "swipe";
export interface Instruction { ref: string; action: Gesture; value?: string }
type View = { screen: string; owner: string };
type NodeInfo = ReturnType<typeof describeControl>;
type Flight = (element: HTMLElement, signal: AbortSignal) => Promise<void>;
type Decision = (name: string, signal: AbortSignal, sos?: "call" | "alert") => Promise<boolean>;
const languageRow = 'ion-item.pf-menu-row[data-vita-language][data-vita-risk="confirm"]';
const privacyNotice = 'section.wellness-privacy-card[data-vita-read="privacy-notice"]';
const controls = privacyNotice + ",[data-vita-plan-read],button,a[href],input,select,textarea,summary,[role=button],[role=tab],[role=link],[role=checkbox],[role=switch],[role=option],[tabindex='0'],ion-button,ion-segment-button,ion-toggle,ion-checkbox,ion-select,ion-item[button],ion-back-button,.screen-scroll,[aria-roledescription=carousel]";
const denied = "[data-vita-block],.vita-pilot-portal,.hm2-dock-vita,.vita-capture,[data-vita-risk=blocked],input[type=password],input[type=file],[autocomplete*=password],[autocomplete=one-time-code],[autocomplete^=cc-]";
const sosAccess = [
  ".app-dock ion-button.dock-sos[data-sos-access]",
  ".patient-footer .guided-actions ion-button.dock-sos[data-sos-access]",
  "nav.bnav ion-button.ni-center[data-sos-access]",
].join(",");
const thirdParty = "[data-vita-untrusted],.chat-message,.document-viewer,.community-post,article";
const sensitive = /\b(pagar|pago|pay|payment|checkout|tarjeta bancaria|eliminar (mi )?(cuenta|datos)|borrar (mi )?(cuenta|datos)|delete (account|data)|consentimiento|consent|cerrar sesion|salir de la cuenta|log ?out|sign out|pauta|prescripcion|prescription|receta|contrasena|password|credential|pin|clave|token|codigo|verification code)\b/;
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
    ".sos-screen,ion-modal.show-modal,ion-popover.patient-menu:not(.overlay-hidden),ion-alert:not(.overlay-hidden),ion-action-sheet:not(.overlay-hidden),[role=dialog][aria-modal=true],dialog[open]"
  )).filter(el => el.getClientRects().length).at(-1) ?? document.body;
}
function visible(el: HTMLElement) {
  if (!el.isConnected || within(el,"[hidden],[inert],[aria-hidden=true],.ion-page-hidden")) return false;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height || r.top >= innerHeight || r.bottom <= 0 || r.left >= innerWidth || r.right <= 0) return false;
  if (["hidden","collapse"].includes(getComputedStyle(el).visibility)) return false;
  const x = (Math.max(0,r.left)+Math.min(innerWidth,r.right))/2;
  const y = (Math.max(0,r.top)+Math.min(innerHeight,r.bottom))/2;
  const reachable = (at: number, left = x) => {
    let hit = document.elementFromPoint(left,at);
    if (hit && within(hit,"[data-piloting]"))
      hit = document.elementsFromPoint(left,at).find(node => !within(node,"[data-piloting]")) ?? null;
    return !!hit && (el.contains(hit) || within(el,"ion-input,ion-textarea,ion-searchbar") === hit ||
      (el.getRootNode() instanceof ShadowRoot && (el.getRootNode() as ShadowRoot).host === hit));
  };
  if (reachable(y)) return true;
  // Si solo la Perla tapa el centro, comprobar el lateral de la misma toma pendiente.
  if (el.matches('ion-button.sp-take[data-vita-risk="confirm"]') &&
      document.elementFromPoint(x,y)?.closest(".hm2-dock-vita") &&
      el.closest(".sp-today")?.querySelectorAll("ion-button.sp-take").length === 1) {
    const left = Math.max(0,r.left), right = Math.min(innerWidth,r.right);
    return right-left >= 48 && Math.min(innerHeight,r.bottom)-Math.max(0,r.top) >= 24 &&
      [left+16,right-16].some(mid => [mid-12,mid,mid+12].every(px => reachable(y,px)));
  }
  // La Perla en reposo puede cubrir el centro. Exigir una zona alcanzable de la
  // misma tarjeta antes de centrarla con scroll y volver a validar su referencia.
  if (!el.matches("[data-vita-read]") || r.height <= 44 || r.top < 0 ||
      r.top + 12 >= innerHeight) return false;
  const span = Math.min(innerWidth,r.right) - Math.max(0,r.left);
  return [x, x - span / 4, x + span / 4].some(left => reachable(r.top + 12, left));
}
function accessible(el: HTMLElement) {
  const host = within(el,"ion-input,ion-textarea,ion-searchbar");
  const ids = el.getAttribute("aria-labelledby")?.split(/\s+/).map(id => document.getElementById(id)?.textContent).join(" ");
  const label = el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement
    ? el.labels?.[0]?.textContent : undefined;
  // Ionic traslada aria-label al botón nativo durante la hidratación.
  const nativeLabel = el.matches("ion-button")
    ? el.shadowRoot?.querySelector("button,a")?.getAttribute("aria-label") : undefined;
  return clean(el.getAttribute("aria-label") || nativeLabel || ids || label || host?.getAttribute("aria-label") || host?.getAttribute("label") ||
    el.getAttribute("placeholder") || el.title || (el.matches("select,textarea,.screen-scroll") ? "" : el.innerText || el.textContent || ""));
}
// Solo semántica de controles de la aplicación. Nunca serializar nombres de personas
// ni el texto de una publicación como capacidad del piloto.
const communityActions = new Set([
  "para ti","for you","siguiendo","following","clubes","clubs","ranking","eventos","events",
  "ver perfil","view profile","abrir perfil","open profile","abrir chat","open chat","buscar","search",
  "publicar","post","publish","me gusta","like","quitar me gusta","unlike","comentar","comment",
  "enviar mensaje","send message","eliminar publicacion","delete post","confirmar voto","confirm vote",
  "confirmar seguimiento","follow","confirmar bloqueo","block","confirmar grupo","join group",
  "enviar publicacion","compartir","share","volver","back","inicio","home","perfil","profile",
  "abrir detalle","open details","notificaciones","notifications","mas opciones","more options",
]);
const blockedCapabilities = new Map([
  ["ubicacion","location"],["camara","camera"],["diagnostico","diagnosis"],
  ["nuevo medicamento","prescription"],["cambiar pauta","prescription"],["telefono","phone"],
  ["editar contacto","edit_contact"],["compartir posicion","share_location"],
  ["permisos","permissions"],["exportar","export"],["avatar","avatar"],["whatsapp","whatsapp"],
  ["compartir documento","share_document"],["adjuntar","attach"],["moderacion","moderation"],
  ["microfono","microphone"],["reserva","appointment"],["reagendar","reschedule"],
  ["cancelar cita","cancel_appointment"],["emparejar","pair"],["recuperacion","recovery"],
  ["activacion","activation"],["alta","signup"],["cuestionario","questionnaire"],
  ["consentimiento","consent"],["eliminar cuenta","delete_account"],["borrar datos","delete_data"],
  ["cerrar sesion","logout"],["contrasena","password"],["pagar","payment"],
]);
// Las decisiones privadas siguen siendo manuales aunque cambie el idioma o
// el titular haya abierto directamente la confirmación nativa de Ionic.
function privateDecision(el: HTMLElement, screen: string, label: string) {
  if (within(el, ".wellness-privacy-consent,.wellness-privacy-actions,.account-legal-check,.account-legal-submit")) return true;
  // Aceptar que Vita escriba es un permiso: Vita llega hasta el aviso y lo concede la persona.
  if (screen === "wellness-notifications" && within(el, "ion-alert"))
    return !/^(cancelar|cancel)$/.test(label);
  if (screen !== "wellness-privacy") return false;
  if (within(el, "ion-alert")) return !/^(cancelar|cancel|volver|back)$/.test(label);
  return !!within(el, ".wellness-privacy-card") && /^(descargar|download)\b/.test(label);
}

function capability(name: string) {
  const label = fold(name);
  return blockedCapabilities.get(label) ??
    [...blockedCapabilities.values()].find(code => code.replaceAll("_"," ") === label);
}

function homeScroll(el: HTMLElement) {
  return el.matches("ion-content.hm2-content")
    ? el.shadowRoot?.querySelector<HTMLElement>("[part=scroll]") : undefined;
}

// El itinerario compara etiquetas canónicas. VoiceOver conserva el nombre completo
// (día, entrenamiento y estado), que también sigue formando parte de la clave local.
const weekdays = ["Lunes","Martes","Miércoles","Jueves","Viernes","Sábado","Domingo"];
const englishWeekdays = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
function weeklyFilter(el: HTMLElement, screen: string, name: string) {
  if (screen === "wellness-exercise" &&
      el.matches('button.ex-week-day[type="button"][aria-controls="ex-week-detail"][aria-pressed]')) {
    const day = name.split(",",1)[0];
    return weekdays.includes(day) ? day : weekdays[englishWeekdays.indexOf(day)];
  }
  if (screen === "wellness-vitals" && el.matches(".wv-history ion-segment-button") &&
      /^(7 días|7 days)$/.test(name)) return "Última semana";
  return undefined;
}

const weightField = '.wc-sheet ion-input[data-vita-draft="weight"] input[name="weightKg"][type="text"]';
const doseField = '.sp-dose-row[data-vita-draft="supplement-dose"] .ia-stepper-value[role="spinbutton"]';
// Acusar la edición sin transmitir la dosis ni el nombre del suplemento.
const doseRevision = new WeakMap<HTMLElement,number>();
const routine = 'h2#sp-today-title[data-vita-section="supplements"]';
const contactSummary = 'div.hm2-emg-summary[data-vita-section="contact"]';
const unitGroup = '.sp-dose-row .sp-units [role="radiogroup"]';
function describeControl(el: HTMLElement, screen: string) {
  const inbox = inboxAction(el);
  const scroll = homeScroll(el);
  // Ionic conserva atributos iniciales del host. Observar la página realmente activa.
  const slide = el.matches("ion-button.hm2-day-signal")
    ? [...el.querySelectorAll(".hm2-signal-pages i")].findIndex(i => i.matches("[data-current=true]"))
    : undefined;
  const section = screen === "wellness-supplements" && el.matches(routine);
  const contact = screen === "wellness-emergency" && el.matches(contactSummary);
  // La sugerencia cambia con la visita. Solo se ofrece el gesto del botón propio.
  const bubble = screen === "home" && !within(el,thirdParty + ",form,dialog,ion-modal,[role=dialog]") &&
    el.matches(".vita-landing > aside.vita-speech > ion-button:not([type=submit],[type=reset])");
  const bubbleAction = bubble && el.matches('.vita-speech-text[data-vita-bubble="chat"][aria-haspopup="dialog"]')
    ? "Abrir chat" : bubble && el.matches('[data-vita-bubble="dismiss"]:not(.vita-speech-text)')
      ? "Ver menos" : undefined;
  const name = bubbleAction ?? (contact ? "Abrir contacto" : section ? "Ver suplementos" : scroll ? "" : slide !== undefined ? "Carrusel" : (inbox?.label ?? accessible(el)));
  const community = screen === "com" || !!within(el,".community-screen");
  const external = !!within(el,thirdParty);
  const text = fold(name + " " + (el.getAttribute("name") ?? "") + " " + (el.getAttribute("href") ?? ""));
  const disabled = !!within(el,":disabled,[disabled],[aria-disabled=true]") ||
    (screen === "wellness-notifications" &&
      /^(permitir avisos del dispositivo|allow device notifications)$/.test(fold(name)));
  const role = section ? "heading" : scroll ? "scroll" : el.getAttribute("role") || (el.matches(".screen-scroll") ? "scroll" :
    el.matches("input[type=checkbox],ion-checkbox,ion-toggle") ? "checkbox" :
    el.matches("input,textarea") ? "textbox" : el.matches("a") ? "link" :
    el.matches("select,ion-select") ? "combobox" : el.matches("ion-segment-button") ? "tab" : "button");
  let risk: Risk = "confirm";
  const form = within(el,"form");
  const danger = within(el,"[role=dialog],ion-alert,ion-action-sheet,ion-modal,dialog");
  const filter = !external && !community ? weeklyFilter(el,screen,name) : undefined;
  const dose = screen === "wellness-supplements-new" && el.matches(doseField);
  const readOnly = !!bubbleAction || section || !!filter || role === "scroll" || role === "tab" || el.matches("summary,ion-back-button") ||
    (screen === "medications" && /^(ver pauta actual|view current (regimen|prescription|medication schedule))$/.test(fold(name))) ||
    !!within(el,".app-dock") || /^(volver( a inicio)?|atras|back|inicio|ver mas|leer mas|abrir detalle|ver detalle[s]?|view details|read more)$/.test(fold(name)) ||
    el.matches("[data-vita-read]");
  const manual = privateDecision(el,screen,fold(name)) ||
    /\b(cambiar pauta|editar pauta|pagar|cerrar sesion|eliminar cuenta|borrar datos|change prescription)\b/.test(text);
  const sos = el.getAttribute("data-vita-sos");
  const communityEffect = community && /\b(publicar|comentar|reaccionar|me gusta|like|comment|post|react|responder|reply)\b/.test(text);
  const trustedLabel = el.getAttribute("aria-label") || el.getAttribute("title");
  const isSubmit = (el instanceof HTMLButtonElement && el.form && el.type === "submit") ||
    el.matches("[type=submit],[type=reset]");
  // El destino del historial puede empezar por «Registrar» sin que volver guarde nada.
  const openWeight = screen === "wellness-weight" && !external && !community && !form && !danger &&
    el.matches('ion-button.hm2-wt-cta[data-vita-read="weight-draft"]');
  const back = !external && el.matches('ion-button.ui-back[data-vita-read="navigation"]') &&
    /^(volver a|back to)\s/.test(fold(name));
  if (disabled || within(el,denied) || manual || el.matches("[data-vita-untrusted]") ||
      el.matches("a[href]:not([href^='/']),a[href^='//'],input[type=hidden]")) risk = "blocked";
  else if (readOnly && (back || openWeight || !effect.test(text)) && !isSubmit && !within(el,"[data-vita-risk=confirm]")) risk = "free";
  else if (sensitive.test(text) || form?.querySelector(denied) ||
      within(el,".wellness-privacy-gate") || (danger && sensitive.test(fold(danger.textContent ?? "")))) risk = "blocked";
  else if (inbox) risk = "confirm";
  else if (el.matches("[data-sos-access]")) risk = "free";
  else if (sos === "call" || sos === "alert") risk = "sos";
  else if (/\b(sos|llamar|avisar|emergency call|call emergency)\b/.test(text)) risk = "blocked";
  else if (screen === "medications" && /^(registrar efecto|log side effect|record side effect)$/.test(fold(name))) risk = "confirm";
  else if (screen === "medications" && /\b(toma|tomar|tomado|tomada|tome|registrar|omitir|posponer|take|taken|skip|snooze)\b/.test(text)) risk = "capture";
  else if (external && !trustedLabel && role !== "textbox") risk = "blocked";
  else if (communityEffect || within(el,"[data-vita-risk=confirm]") || effect.test(text) ||
    isSubmit) risk = "confirm";
  // Estos editores solo modifican estado local. El envío conserva su decisión propia.
  else if (!external && !community && (
    (screen === "wellness-checkin" && el.matches("ion-button.wc-step,.wc-symptoms ion-checkbox.wc-chip")) ||
    (screen === "wellness-symptoms" && el.matches('.hs-form button.hs-chip[type="button"][aria-pressed]')) ||
    dose || (screen === "wellness-supplements-new" && el.matches(".sp-dose-row ion-button.ia-stepper-button"))
  )) risk = "free";
  else if ((screen === "wellness-supplements-new" && /^(unidad|unit)$/.test(fold(name))) ||
    (["wellness-supplements-new","wellness-checkin"].includes(screen) && role === "radio") ||
    role === "scroll" || role === "tab" || role === "textbox" || el.matches("summary,ion-back-button,[aria-controls][aria-expanded],input[type=search]") ||
    /^(abrir|ver|leer|mostrar|filtrar|buscar|open|view|read|show|filter|search)\b/.test(text) ||
    (role === "textbox" && within(el,"[data-vita-draft]")) || (within(el,".app-dock") && name) ||
    /^(volver( a inicio)?|inicio|atras|back|go back|hoy|plan|historial|today|history|ver mas|mostrar mas|filtrar|buscar)$/.test(fold(name))) risk = "free";
  const zone = within(el,"nav,header,footer,form,dialog,[role=dialog]")?.localName ?? "main";
  const value = screen === "wellness-supplements-new" && el.matches(unitGroup)
    ? el.querySelector('[role="radio"][aria-checked="true"]')?.textContent?.trim().slice(0,8)
    : role === "textbox" && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)
    ? (risk === "free" && within(el,"[data-vita-share-value]") ? el.value.slice(0,48) : el.value ? "[…]" : "") : undefined;
  // El menú pertenece a la aplicación incluso cuando la pantalla activa es Comunidad.
  const communityTab = community && !external && risk === "free" &&
    el.matches('[data-vita-read="community-tab"]');
  const navigation = !external && risk === "free" && el.matches('ion-button[data-vita-read="navigation"]') &&
    !!within(el, ".patient-toolbar,ion-popover.patient-menu");
  const reviewAccess = !external && risk === "free" && el.matches(sosAccess);
  const untrusted = !!within(el,"[data-vita-untrusted],.chat-message,.document-viewer") ||
    (external && (!trustedLabel || !communityActions.has(fold(name)))) ||
    (community && !reviewAccess && !navigation && !communityTab && !communityActions.has(fold(name)) && role !== "scroll");
  // Solo exponer la etiqueta de la sección, nunca el valor sanitario.
  let readSection: {role:string; name:string; focused:boolean} | undefined;
  if (el.hasAttribute("data-vita-plan-read")) {
    const goal = screen === "wellness-goal" && el.matches('div.wl-chips[data-vita-plan-read="goal"]');
    const pace = screen === "wellness-pace" && el.matches('ol.hm2-pc-ladder[data-vita-plan-read="pace"]');
    const allowed = (goal || pace) && !disabled && !untrusted && !external && !manual && risk !== "blocked" &&
      !within(el,denied + ",[data-vita-risk=confirm],button,a,form") && !!clean(el.textContent ?? "");
    risk = allowed ? "free" : "blocked";
    if (allowed) readSection = {role: pace ? "list" : "group", name: goal ? "Ver objetivo" : "Ver ritmo",
      focused: document.activeElement === el};
  }
  if (el.matches(privacyNotice)) {
    const allowed = screen === "wellness-privacy" && risk === "free" && !external && !untrusted &&
      !within(el,".wellness-privacy-gate,form") && el.querySelector(".wellness-privacy-notice") &&
      !el.querySelector("button,ion-button,a,input,ion-checkbox,ion-toggle");
    if (allowed) readSection = {role:"region", name:"Ver políticas", focused:document.activeElement === el};
    else risk = "blocked";
  }
  const reports = screen === "medications" && !external && !untrusted && risk === "free" &&
    el.matches('.medications-tabs > ion-segment-button[data-vita-read="symptom-reports"]');
  const count = reports && el.closest(".ion-page")?.querySelector<HTMLElement>(
    ".medications-effects[data-vita-reports]")?.dataset.vitaReports;
  const code = risk === "blocked" && !external ? capability(name) : undefined;
  return { role, name: untrusted ? "[contenido externo]" : risk === "blocked" ? "[restringido]" :
      (risk === "free" && filter) || name.slice(0,52),
    value,
    ...readSection,
    ...(reports ? {role:"tab", name:"Reportes", value:count && /^\d{1,5}$/.test(count) ? count : undefined} : {}),
    ...(screen === "prof" && !external && !untrusted && risk === "confirm" &&
      el.matches(languageRow) && (el.dataset.vitaLanguage === "es" || el.dataset.vitaLanguage === "en")
      ? {value:el.dataset.vitaLanguage} : {}),
    ...(screen === "protocol" && !untrusted && !external && risk === "free" &&
      el.matches('.pr-steps > li:first-child > button.pr-step-row[type="button"][aria-expanded="false"][aria-controls^="pr-step-"][data-vita-read="protocol-first"]')
      ? {name:"Abrir detalle"} : {}),
    ...(screen === "wellness-checkin" && !untrusted && !external && risk === "free" &&
      el.matches(weightField)
      ? {name:"Peso"} : {}),
    ...(screen === "wellness-notifications" && !external && !untrusted && risk === "free" &&
      el.matches('.wn-content > ion-button[data-vita-read="notification-inbox"]')
      ? {name:"Ver avisos",[inboxEntry]:true} : {}),
    ...(code ? {capability: code} : {}),
    ...(section || contact ? {focused: document.activeElement === el} : {}),
    zone, risk, disabled: disabled || undefined, dataOnly: untrusted || undefined,
    ...(risk === "free" && !untrusted && !external && screen === "wellness-plan" &&
      el.matches('ion-button.wh-plan-progress[data-vita-calendar][data-vita-read="navigation"]')
      ? {name:"Calendario"} : {}),
    position: role === "scroll" ? Math.round((scroll ?? el).scrollTop) : slide,
    ...(dose && risk === "free" && !untrusted && !external
      ? {name:"Dosis",revision:doseRevision.get(el) ?? 0} : {}),
    expanded: el.getAttribute("aria-expanded") ?? undefined,
    selected: el.getAttribute("aria-selected") ?? (communityTab ? el.getAttribute("aria-current") : null) ??
      (filter || communityTab ? el.getAttribute("aria-pressed") : null) ?? undefined,
    checked: screen === "wellness-notifications" && el.matches('ion-toggle[data-vita-reminder="protocol"]')
      ? (el as HTMLIonToggleElement).checked ?? el.getAttribute("aria-checked") ?? undefined
      : el.matches("input[type=checkbox],input[type=radio]") ? (el as HTMLInputElement).checked : el.getAttribute("aria-checked") ?? undefined };
}
// Solo para comparar en memoria. Jamás se incluye en el árbol enviado al modelo.
function localKey(el: HTMLElement, view: View, info: NodeInfo) {
  // Desplazar es relativo y sin efecto. El texto de Inicio o una inercia en curso cambian solos
  // mientras la Perla llega y no hacen que el panel sea otro.
  if (info.role === "scroll") return JSON.stringify([view.owner,view.screen,{...info,position:undefined}]);
  const form = el instanceof HTMLButtonElement ? el.form : within(el,"form");
  const fields = form?.querySelectorAll<HTMLInputElement>("input,select,textarea");
  return JSON.stringify([view.owner,view.screen,info,accessible(el),el.getAttribute("href"),
    inboxAction(el)?.goalLabel,
    el instanceof HTMLInputElement && el.matches(weightField) ? el.value : undefined,
    fields && [...fields].map(field => [field.name,field.value,field.checked])]);
}
function* walk(root: Element | ShadowRoot): Generator<HTMLElement> {
  for (const child of root.children) {
    if (!(child instanceof HTMLElement) || child.matches("[hidden],[inert],.vita-pilot-portal,.hm2-dock-vita")) continue;
    const control = child.matches(controls + ",[role=radio],ion-radio,ion-item[data-vita-read],ion-item[data-vita-risk]");
    if (control || homeScroll(child) || child.matches(unitGroup) || child.matches(routine) || child.matches(contactSummary)) yield child;
    // Ionic omite el input interno en children. Consultar únicamente el campo del borrador.
    if (child.matches('.wc-sheet ion-input[data-vita-draft="weight"]')) {
      const field = child.querySelector<HTMLInputElement>('input[name="weightKg"][type="text"]');
      if (field) yield field;
      continue;
    }
    if (child.shadowRoot && !control) yield* walk(child.shadowRoot);
    yield* walk(child);
  }
}
// Reservar el inicio de la primera página al acceso de revisión del dock.
// La misma ordenación en cada página evita repetir o saltar controles.
function* orderedControls(root: Element) {
  const review = [...root.querySelectorAll<HTMLElement>(sosAccess)].find(el =>
    !within(el, ".vita-pilot-portal,.hm2-dock-vita," + thirdParty) && visible(el));
  if (review) {
    yield review;
    for (const el of walk(root)) if (el !== review) yield el;
  } else {
    yield* walk(root);
  }
}

// Solo teclas que el selector real admite. Planificar antes de tocar para no
// dejar una dosis intermedia si el valor no se puede alcanzar en pocos pasos.
async function editDose(el: HTMLElement, value: string, valid: () => boolean) {
  const literal = value.trim().toLowerCase();
  const target = ["dos","two"].includes(literal) ? 2 :
    /^\d{1,4}(?:[.,]\d+)?$/.test(literal) ? Number(literal.replace(",",".")) : NaN;
  const read = () => Number(el.getAttribute("aria-valuenow") ?? NaN);
  const min = Number(el.getAttribute("aria-valuemin") ?? NaN);
  const max = Number(el.getAttribute("aria-valuemax") ?? NaN);
  const start = read();
  if (!(start >= min && start <= max && target >= min && target <= max) || start === target) return false;
  const up = target > start;
  const path = [start];
  while (path.length <= 10 && path.at(-1) !== target) {
    const last = path.at(-1)!;
    const next = last + (up ? 1 : -1) * supplementStep(last);
    if (up ? next > target : next < target) return false;
    path.push(next);
  }
  if (path.at(-1) !== target) return false;
  for (const previous of path.slice(0,-1)) {
    if (!valid() || read() !== previous) return false;
    el.dispatchEvent(new KeyboardEvent("keydown", {
      key: up ? "ArrowUp" : "ArrowDown", bubbles:true, cancelable:true,
    }));
    await new Promise(resolve => setTimeout(resolve,0));
  }
  if (!valid() || read() !== target) return false;
  doseRevision.set(el,(doseRevision.get(el) ?? 0)+1);
  return true;
}

function perform(el: HTMLElement, step: Instruction) {
  if (homeScroll(el) && step.action !== "scroll") return false;
  if (el.hasAttribute("data-vita-plan-read") || el.matches(privacyNotice)) {
    if (!["tap","open"].includes(step.action)) return false;
    el.focus({preventScroll:true});
    return document.activeElement === el;
  }
  switch (step.action) {
    case "clear":
    case "type":
    case "select": {
      if (step.action === "select" && el.matches(unitGroup)) {
        const unit = step.value === "cápsula" ? "cáps." : step.value;
        if (!unit || !["g","mg","cáps."].includes(unit)) return false;
        const options = [...el.querySelectorAll<HTMLElement>('ion-chip[role="radio"]')]
          .filter(option => clean(option.textContent ?? "") === unit && visible(option) &&
            !within(option, denied + ",:disabled,[disabled],[aria-disabled=true],[data-vita-untrusted]"));
        if (options.length !== 1) return false;
        options[0].click();
        return true;
      }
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
      if (step.action === "swipe" && step.value === "right" && el.matches("ion-button.hm2-day-signal")) {
        el.click();
        return true;
      }
      const axis = step.action === "scroll" ? "top" : "left";
      const directions = axis === "top" ? ["up","down"] : ["left","right"];
      const direction = directions.indexOf(step.value ?? "");
      const scroll = homeScroll(el);
      if (direction < 0 || !(scroll || el.matches(".screen-scroll,[aria-roledescription=carousel]"))) return false;
      const viewport = scroll ?? el;
      viewport.scrollBy({ [axis]: (direction ? 1 : -1) * .7 * (axis === "top" ? viewport.clientHeight : viewport.clientWidth),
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
  private refs = new Map<string,{el: HTMLElement; info: NodeInfo; key: string; initialDose?: string | null}>();
  private root?: Element;
  private generation = 0;
  private readonly view: () => View;
  constructor(view: () => View) { this.view = view; }
  invalidate() { this.refs.clear(); this.generation++; }
  unreadCard(step: Instruction) {
    const entry = this.refs.get(step.ref);
    if (this.view().screen !== "wellness-notifications" || step.action !== "tap" ||
        !entry || entry.info.risk !== "confirm" || entry.info.dataOnly ||
        inboxAction(entry.el)?.goalLabel !== "Guardar leído") return null;
    const modal = entry.el.closest("ion-modal.notifications-modal.show-modal");
    return modal && modal === this.root && modal === topView() ? entry.el : null;
  }
  weightDraftSheet(step: Instruction) {
    const entry = this.refs.get(step.ref);
    if (this.view().screen !== "wellness-checkin" || !entry || entry.info.risk !== "free" ||
        entry.info.dataOnly || !entry.el.matches(weightField) ||
        (step.action !== "type" && step.action !== "clear")) return null;
    const modal = entry.el.closest("ion-modal.wc-sheet.show-modal");
    return modal === this.root && modal === topView() ? modal : null;
  }
  observe(offset = 0) {
    this.invalidate();
    const {owner, screen} = this.view();
    const root = this.root = topView();
    const result: { screen:string; nodes: (NodeInfo & {ref:string})[]; next?:number } = { screen, nodes:[] };
    if (!owner || document.hidden || !Number.isSafeInteger(offset) || offset < 0) return result;
    let i = 0;
    const encoder = new TextEncoder();
    for (const el of orderedControls(root)) {
      if (!visible(el) || i++ < offset) continue;
      const info = describeControl(el,screen);
      // Una generación no reutiliza las refs de otra página. El sufijo conserva 32 bits
      // de entropía y evita confundir números dictados con identificadores del dispositivo.
      const suffix = crypto.randomUUID().slice(0,8).replace(/[0-9a-f]/g,
        digit => String.fromCharCode(97+parseInt(digit,16)));
      const ref = this.generation.toString(36)+"."+suffix;
      if (this.refs.has(ref)) throw Error("PILOT_DUPLICATE_REF");
      // El nombre de confirmación queda localizado. Solo hay alias si el objetivo es único.
      const alias = info.risk === "confirm" && !info.dataOnly &&
        (screen === "prof" && el.matches(languageRow) && info.value && !info.disabled
          ? "Guardar idioma"
          : screen === "wellness-supplements" && el.matches("ion-button.sp-take")
          ? "Registrar consumo"
          : screen === "wellness-notifications" && !info.disabled &&
            el.matches('ion-toggle[data-vita-reminder="protocol"]') &&
            (info.checked === false || info.checked === "false")
          ? "Activar recordatorio" : inboxAction(el)?.goalLabel);
      result.nodes.push({ref,...info,...(alias ? {name:alias} : {})});
      if (encoder.encode(JSON.stringify(result)).length > 2020) {
        result.nodes.pop(); result.next = i-1; break;
      }
      if (info.risk !== "blocked") this.refs.set(ref,{el,info,key: localKey(el,{owner,screen},info),
        initialDose: el.matches(doseField) ? el.getAttribute("aria-valuenow") : undefined});
      else this.refs.set(ref,{el,info,key:""});
    }
    return result;
  }
  async act(step: Instruction, signal: AbortSignal, fly: Flight, decide: Decision, reviewSos?: () => void) {
    const entry = this.refs.get(step.ref);
    this.invalidate();
    const current = this.generation;
    if (!entry) return "stale";
    const {el,info,key} = entry;
    if (info.risk === "blocked") return "blocked";
    const language = el.matches(languageRow);
    if (language && (this.view().screen !== "prof" || info.risk !== "confirm" ||
        info.dataOnly || step.action !== "tap" || !info.value ||
        (step.value !== "es" && step.value !== "en") || step.value === info.value)) return "unsupported";
    if (el.matches(contactSummary) && (this.view().screen !== "wellness-emergency" ||
        info.role !== "region" || info.risk !== "free" || info.dataOnly ||
        !["tap","open"].includes(step.action))) return "unsupported";
    if (el.matches(routine) && (info.role !== "heading" || info.risk !== "free" ||
        info.dataOnly || !["tap","open"].includes(step.action))) return "unsupported";
    if (el.matches(unitGroup) && (this.view().screen !== "wellness-supplements-new" ||
        info.dataOnly || step.action !== "select")) return "unsupported";
    if (el.matches(doseField) && (this.view().screen !== "wellness-supplements-new" ||
        info.risk !== "free" || info.dataOnly || step.action !== "type")) return "unsupported";
    const valid = () => {
      const {owner,screen} = this.view();
      return !signal.aborted && !document.hidden && current === this.generation && this.root === topView() &&
        visible(el) && key === localKey(el,{owner,screen},describeControl(el,screen));
    };
    if (!valid()) return "stale";
    if (info.risk === "capture") return "capture_required";
    if (el.matches("[data-sos-access]")) {
      if (info.dataOnly || !reviewSos || !["tap","open"].includes(step.action)) return "unsupported";
      reviewSos();
      return "dispatched";
    }
    if (info.risk === "sos") {
      const operation = el.dataset.vitaSos;
      if (step.action !== "tap" || (operation !== "call" && operation !== "alert") ||
          !await decide(info.name,signal,operation)) return "cancelled";
    }
    const label = language
      ? (step.value === "en" ? "Cambiar a inglés" : "Switch to Spanish")
      : info.name;
    if (info.risk === "confirm" && (!label || label.length >= 52 ||
      !await decide(label,signal))) return "cancelled";
    if (!valid()) return "stale";
    if (el.matches(".vita-speech > ion-button[data-vita-bubble]")) {
      const chat = el.dataset.vitaBubble === "chat";
      if (info.risk !== "free" || info.dataOnly || this.view().screen !== "home" ||
          (chat ? !["tap","open"].includes(step.action) : step.action !== "close")) return "unsupported";
      // Al despegar la Perla normalmente oculta la sugerencia. Mantener solo el objetivo.
      el.dataset.vitaVisiting = "true";
      try {
        await fly(el,signal);
        if (!valid()) return "stale";
        return perform(el,step) ? "dispatched" : "unsupported";
      } finally {
        delete el.dataset.vitaVisiting;
      }
    }
    await fly(el,signal);
    if (!valid()) return "stale";
    if (el.matches(routine) || el.matches(contactSummary)) {
      el.focus({preventScroll:true});
      return document.activeElement === el ? "dispatched" : "unsupported";
    }
    if (el.matches(doseField)) {
      if (entry.initialDose !== el.getAttribute("aria-valuenow")) return "stale";
      return await editDose(el,step.value ?? "",valid) ? "dispatched" : "unsupported";
    }
    // Estos filtros no alternan al volver a pulsarlos. No atribuirles una mutación.
    const selectedFilter = () => info.risk === "free" && !info.dataOnly &&
      step.action === "tap" && info.selected === "true" && el.getAttribute("aria-pressed") === "true" &&
      ((this.view().screen === "com" &&
        el.matches('button.com-scope-btn[data-vita-read="community-tab"]')) ||
       (this.view().screen === "wellness-exercise" &&
        el.matches('button.ex-week-day[aria-controls="ex-week-detail"]') &&
        !!document.getElementById("ex-week-detail")?.getClientRects().length));
    const selected = selectedFilter();
    if (!perform(el,step)) return "unsupported";
    if (!selected) return "dispatched";
    await new Promise(resolve => setTimeout(resolve,100));
    return valid() && selectedFilter() ? "already_selected" : "unverified";
  }
}
