// Contraste independiente con el árbol AX de Chromium, incluso en shadow DOM abierto.
async function scan(screen) {
  const {VisibleControls}=window.qa;
  const pilot=new VisibleControls(()=>({screen,owner:"qa"}));
  window.qaSeen=new WeakMap();
  window.qaTagged=[];
  let offset=0;
  do {
    const view=pilot.observe(offset);
    // Probar cada ref hasta el vuelo, sin pulsar el control ni aceptar decisiones.
    for(const [i,node] of view.nodes.entries()){
      const current=pilot.observe(offset+i).nodes[0];
      if(!current || current.role!==node.role || current.name!==node.name) throw Error("Control inestable");
      const controller=new AbortController();
      const probe=await pilot.act({action:"tap",ref:current.ref},controller.signal,
        async()=>controller.abort(),async()=>false);
      if(probe==="dispatched") throw Error("Despacho inesperado");
    }
    if(view.next!==undefined && view.next<=offset) throw Error("Paginación sin avance");
    offset=view.next;
  } while(offset!==undefined);
  const rows=[];
  function walk(root) {
    for(const el of root.children) {
      if(el.shadowRoot) walk(el.shadowRoot);
      walk(el);
      if(!el.matches("button,a[href],input,textarea,select,summary,[role],[tabindex],ion-button,ion-toggle,ion-select,ion-checkbox,ion-segment-button,[contenteditable=true]") && !el.onclick) continue;
      const r=el.getBoundingClientRect();
      if(!r.width || !r.height || r.top>=innerHeight || r.bottom<=0 || r.left>=innerWidth || r.right<=0 ||
         getComputedStyle(el).visibility!=="visible") continue;
      const hit=document.elementFromPoint((Math.max(0,r.left)+Math.min(innerWidth,r.right))/2,
        (Math.max(0,r.top)+Math.min(innerHeight,r.bottom))/2);
      const host=el.getRootNode().host;
      if(!hit || !(el.contains(hit) || host?.contains(hit))) continue;
      if(el.matches("ion-button,ion-item,ion-segment-button") && el.shadowRoot?.querySelector("button,a")) continue;
      el.dataset.qaIndex=String(rows.length);
      window.qaTagged.push(el);
      const info=window.qaSeen.get(el)??window.qaSeen.get(host);
      rows.push({tag:el.localName,css:[...(host??el).classList].filter(c=>/^[a-z][a-z0-9-]{2,45}$/.test(c)).slice(0,2).join("."),
        seen:!!info,risk:info?.risk,click:!!el.onclick && !el.localName.startsWith("ion-") && Object.keys(el).some(k=>k.startsWith("__reactProps") && el[k]?.onClick)});
    }
  }
  walk(document.body);
  return rows;
}

const WIRE_TO_SCREEN={"wellness-weight":"wellness-health"};

export async function inventory(page,screen,real) {
  if(["login","onboarding","tests"].includes(screen)){
    await page.evaluate(s=>window.changeFlow(s),screen);
    await page.waitForFunction(s=>window.qaFlow===s && !document.querySelector("[data-vita-screen]"),screen,{timeout:5000});
  } else {
    // El corpus habla el idioma del contrato (pilot-catalog.json); la app traduce
    // «wellness-weight» a Salud (AWA-217, fromWire en pilot.ts).
    const local=WIRE_TO_SCREEN[screen] ?? screen;
    await page.evaluate(s=>window.qa.navigate(s),screen);
    await page.waitForFunction(s=>window.qa.screen===s && document.querySelector('[data-vita-screen="'+s+'"]') &&
      !document.querySelector("[data-vita-loading]"),local,{timeout:5000});
  }
  await page.waitForTimeout(screen==="home"?2000:650);
  const cdp=await page.context().newCDPSession(page);
  const controls=new Map();
  try {
    await cdp.send("Accessibility.enable");
    for(let pos=0;pos<24;pos++){
      const rows=await page.evaluate(scan,screen);
      const {documents,strings}=await cdp.send("DOMSnapshot.captureSnapshot",{computedStyles:[]});
      const {nodes}=await cdp.send("Accessibility.getFullAXTree");
      const ax=new Map(nodes.map(n=>[n.backendDOMNodeId,n]));
      const dom=documents[0].nodes;
      dom.attributes.forEach((attrs,i)=>{
        const key=attrs.findIndex((v,j)=>j%2===0 && strings[v]==="data-qa-index");
        if(key<0) return;
        const row=rows[Number(strings[attrs[key+1]])];
        const backend=dom.backendNodeId[i], node=ax.get(backend);
        const role=node?.role?.value;
        if(!row || (!row.click && !/^(button|link|checkbox|radio|switch|tab|textbox|searchbox|combobox|option|slider|spinbutton|menuitem|treeitem|DisclosureTriangle)$/.test(role)
          && !/^(button|input|textarea|select|summary)$/.test(row.tag))) return;
        const prev=controls.get(backend);
        controls.set(backend,{...row,role,named:!!node?.name?.value?.trim(),seen:row.seen||!!prev?.seen,risk:row.risk??prev?.risk,
          ...(!real && {label:node?.name?.value?.slice(0,45)}),pos:prev?.pos??pos});
      });
      const more=await page.evaluate(()=>{
        window.qaSeen=undefined;
        window.qaTagged.forEach(el=>el.removeAttribute("data-qa-index"));
        window.qaTagged=[];
        const el=[...document.querySelectorAll(".screen-scroll")].find(e=>e.clientHeight && e.scrollHeight>e.clientHeight);
        if(!el || el.scrollTop+el.clientHeight>=el.scrollHeight-1) return false;
        el.scrollBy({top:el.clientHeight*.7,behavior:"instant"});
        return true;
      });
      if(!more) break;
      await page.waitForTimeout(120);
    }
    return [...controls.values()];
  } finally { await cdp.detach(); }
}
