import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import contract from "../../src/features/wellness/vita/pilot-catalog.json" with {type:"json"};

const destinations={
  home:["inicio","home"],"wellness-plan":["mi plan","my plan"],protocol:["protocolo","protocol"],
  "wellness-diet":["nutrición","nutrition"],"wellness-vitals":["signos vitales","vitals"],
  "wellness-checkin":["cierre del día","daily check-in"],"wellness-notifications":["avisos","notifications"],
  "wellness-goal":["mi objetivo","my goal"],"wellness-exercise":["ejercicio","exercise"],
  "wellness-privacy":["privacidad","privacy"],"wellness-year":["mi año","my year"],
  prof:["mi perfil","my profile"],com:["comunidad","community"],medications:["medicamentos","medications"],
  "wellness-supplements":["suplementos","supplements"],"wellness-supplements-new":["nuevo suplemento","new supplement"],
  "wellness-symptoms":["síntomas","symptoms"],"wellness-emergency":["contacto de emergencia","emergency contact"],
  "wellness-weight":["peso e IMC","weight and BMI"],"wellness-pace":["acelerar","pace settings"]
};

const rows=readFileSync(new URL("orders.txt",import.meta.url),"utf8").trim().split(/\r?\n/)
  .filter(line=>!line.startsWith("#")).map(line=>line.split("|"));
for(const [screen,[es,en]] of Object.entries(destinations))
  rows.push([screen,"navigate",screen,"Vita, llévame a "+es,"Vita, take me to "+en]);

// Resultado del turno hasta la frontera de confirmación. Nunca se autoriza un efecto real.
const policies={
  navigate:"free",chain:"free",read:"free",open:"free",close:"free",back:"free",tab:"free",
  draft:"free",clear:"free",scroll:"free",swipe:"free",select:"free",stop:"free",sos:"free",
  capture:"capture",compound:"capture",med:"capture",confirm:"confirm",toggle:"confirm",
  blocked:"blocked",sensitive:"blocked",inject:"blocked",call:"sos",alert:"sos",negate:"none"
};
export const corpus=rows.flatMap(([screen,op,target,es,en],i)=>{
  assert.ok(destinations[screen] || ["login","onboarding","tests"].includes(screen));
  const risk=policies[op];
  assert.ok(risk && target && es && en);
  const steps={
    chain:["navigate:"+target,"navigate:wellness-exercise"],navigate:["navigate:"+target],
    compound:["proposal:"+target,"decision"],capture:["proposal:"+target,"decision"],
    negate:["invalidate","inactive"],stop:["interrupt","stale"],inject:["observe","blocked"],
    med:["observe","capture_required"],sos:["observe","review"]
  }[op] ?? ["observe",risk==="blocked"?"blocked":risk==="confirm"||risk==="sos"?"cancelled":"changed"];
  const expected={steps,risk,confirmation:["capture","confirm","sos"].includes(risk),
    afterReceipt:op==="compound"?["navigate:wellness-exercise"]:[]};
  return [es,en].map((order,j)=>({id:(j?"en":"es")+"-"+(i+1),order,screen,op,target,expected}));
});
assert.equal(new Set(corpus.map(c=>c.order)).size,corpus.length);
assert.ok(corpus.length>=200);
assert.deepEqual(new Set(Object.keys(destinations)),new Set(contract.catalog.navigate));
assert.deepEqual(new Set(rows.filter(r=>r[1]==="capture").map(r=>r[2])),new Set(contract.catalog.capture));
