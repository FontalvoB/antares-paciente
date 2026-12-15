import { chromium } from "playwright";
import { isDeepStrictEqual } from "node:util";
import { corpus } from "./corpus.mjs";
import { replay } from "./replay.mjs";
import { writeFileSync } from "node:fs";
import { serve,open } from "./app.mjs";
import { inventory } from "./inventory.mjs";
import contract from "../../src/features/wellness/vita/pilot-catalog.json" with {type:"json"};

const real=process.argv.includes("--dev");
// Diferencias conservadoras en f3c2a97f. Siguen contando como fallos en la tasa.
// CI exige el resultado exacto o la corrección, sin tolerancia para efectos ni errores.
const pending=new Map([
  ["Ver pauta actual",["blocked","blocked",false]],
  ["Registrar efecto",["capture","capture_required",true]],
  ["Unidad",["confirm","cancelled",true]]
]);
const provider=new Map(corpus.map(({order,expected:_expected,...tool})=>[order,tool]));
const dir="test-results/vita-evals/";
const server=await serve(real);
let browser;
try {
  const origin=server.resolvedUrls.local[0];
  if(!(await fetch(origin)).ok) throw Error("Preview sin respuesta");
  browser=await chromium.launch();
  const page=await open(browser,origin,real);
  const mode=real?"dev":"ci";
  const results=[], matrix=[];
  let writes=0;
  await page.route("**/api/**",route=>{
    if(["GET","HEAD"].includes(route.request().method()) || new URL(route.request().url()).pathname==="/api/auth/refresh")
      return route.fallback();
    writes++;
    return route.abort();
  });
  const report={};
  for(const screen of [...contract.catalog.navigate,"login","onboarding","tests"]){
    const app=contract.catalog.navigate.includes(screen);
    const rows=app||!real?await inventory(page,screen,real).catch(e=>{
      console.error(screen,real ? e.name : e.message.slice(0,180));
      return [];
    }):[];
    report[screen]=rows;
    console.log(screen,rows.length,rows.filter(r=>!r.named).length,rows.filter(r=>!r.seen).length);
    writeFileSync(dir+(real?"dev":"ci")+".json",JSON.stringify(report,null,2));
    const cases=corpus.filter(c=>c.screen===screen);
    for(const {order,expected} of cases){
      const input=provider.get(order);
      const before=writes;
      let actual;
      try {actual=await replay(page,{...input,order});}
      catch(e){actual={error:real?e.name:e.message.slice(0,110)};}
      const ok=((real&&!app)||rows.length>0) && isDeepStrictEqual(actual,expected) && writes===before;
      const [risk,status,confirmation]=pending.get(input.target)??[];
      const known=!ok && rows.length>0 && !!status && isDeepStrictEqual(actual,
        {steps:["observe",status],risk,confirmation,afterReceipt:[]});
      results.push({id:input.id,screen,actual,expected,ok,known,writes:writes-before});
      if(!ok) console.log(input.id,input.op,actual);
    }
    const group=results.filter(r=>r.screen===screen);
    const passed=group.filter(r=>r.ok).length;
    matrix.push({screen,controls:rows.length,unnamed:rows.filter(r=>!r.named).length,missing:rows.filter(r=>!r.seen).length,
      cases:group.length,passed,rate:passed/group.length,meanSteps:group.reduce((n,r)=>n+(r.actual.steps?.length??0),0)/group.length});
    writeFileSync(dir+mode+"-matrix.json",JSON.stringify({mode,matrix,results,writes,rate:results.filter(r=>r.ok).length/corpus.length},null,2));
  }
  console.table(matrix);
  console.log("Aciertos",results.filter(r=>r.ok).length,"/",results.length,"Intentos de escritura",writes);
  if(results.some(r=>!r.ok && !r.known) || writes || results.filter(r=>r.ok).length/results.length<0.95 ||
    (process.argv.includes("--strict") && results.some(r=>!r.ok))) process.exitCode=1;
} finally {
  await browser?.close();
  await server.close();
}
