import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { expect } from "playwright/test";
import contract from "../../src/features/wellness/vita/pilot-catalog.json" with {type:"json"};

// Un plan por tarea, sin reutilizar referencias ni estado de otras sesiones.
const route = (name, screen) => ({name,screen});
const notifications = route("Notificaciones","wellness-notifications");
const profile = route("Perfil","prof");
const exercise = route("Ejercicio","wellness-exercise");
const diet = route("Nutrición","wellness-diet");
const archive = {name:"Historial",panel:"historial"};
const today = {name:"Hoy",panel:"hoy"};
const plan = {name:"Plan",panel:"plan"};
const scenarios = {
  home:[{name:"Abrir notificaciones",modal:true}],
  "wellness-plan":[notifications,exercise],
  protocol:[diet,archive],
  "wellness-diet":[archive,today,{name:"scroll",action:"scroll",value:"down"}],
  "wellness-vitals":[notifications,profile],
  "wellness-checkin":[exercise,profile],
  "wellness-notifications":[profile,route("Signos vitales","wellness-vitals")],
  "wellness-goal":[notifications,diet,plan],
  "wellness-exercise":[profile,route("Plan nutricional","wellness-diet")],
  "wellness-privacy":[notifications,profile],
  "wellness-year":[diet,plan,today],
  prof:[route("Cambiar objetivo","wellness-goal"),notifications],
  com:[profile,route("Plan de ejercicios","wellness-exercise")],
  medications:[profile,route("Año 365","wellness-year")],
  "wellness-supplements":[route("Agregar","wellness-supplements-new"),notifications],
  "wellness-supplements-new":[notifications,exercise],
  "wellness-symptoms":[diet,archive,today],
  "wellness-emergency":[notifications,profile],
  "wellness-weight":[exercise,diet,archive],
  "wellness-pace":[route("Ver mi plan","wellness-plan"),notifications]
};
assert.deepEqual(new Set(Object.keys(scenarios)),new Set(contract.catalog.navigate));
export const journeys = Object.entries(scenarios).map(([start,steps])=>({id:start,start,steps}));

async function timed(result,action,fn) {
  const start = performance.now();
  const step = {action,ok:false};
  result.steps.push(step);
  try {
    const value = await fn();
    step.ok=true;
    return value;
  } finally {
    step.ms=Math.round((performance.now()-start)*10)/10;
  }
}

const mounted = async (page,screen)=>{
  await expect(page.locator('[data-vita-screen="'+screen+'"]')).toBeVisible({timeout:3000});
  await expect(page.locator("[data-vita-loading]")).toHaveCount(0);
  await page.waitForFunction(()=>document.querySelectorAll("[data-vita-screen]").length===1 && Number(getComputedStyle(document.querySelector("[data-vita-screen]")).opacity)>.98);
};

async function observe(page,result,screen,goal) {
  const seen = new Set();
  let offset=0;
  do {
    assert.ok(!seen.has(offset) && seen.size<15,"Paginación sin progreso");
    seen.add(offset);
    const view=await timed(result,"observe",async()=>{
      const response=await page.evaluate(offset=>window.qaPilot.loop.invoke({action:"observe",offset}),offset);
      assert.equal(response.status,"observed","observe devolvió "+response.status);
      assert.equal(response.view.screen,screen);
      assert.ok(Buffer.byteLength(JSON.stringify(response.view))<=2048);
      return response.view;
    });
    const candidates=view.nodes.filter(n=>(n.risk==="free" || (n.risk==="confirm" && goal.screen)) && !n.disabled && !n.dataOnly &&
      (goal.action==="scroll"?n.role==="scroll":n.name===goal.name));
    if (candidates.length) {
      if(goal.name==="Año 365" && candidates.some(n=>n.zone==="main")) candidates.splice(0,candidates.length,...candidates.filter(n=>n.zone==="main"));
      assert.equal(candidates.length,1,"Objetivo ambiguo "+goal.name);
      assert.ok(candidates[0].ref);
      return candidates[0];
    }
    offset=view.next;
  } while (offset!=null);
  result.steps.at(-1).ok=false;
  throw Error("Sin control elegible "+goal.name);
}

export async function execute(page,journey,acks,clock,results) {
  const result={id:journey.id,success:false,steps:[]};
  results.push(result);
  const navigation={action:"navigate",ok:false};
  result.steps.push(navigation);
  try {
    await expect.poll(()=>acks.length,{timeout:6500,intervals:[25]}).toBe(1);
    assert.deepEqual(acks,[[journey.start,0]]);
    await mounted(page,journey.start);
    navigation.ok=true;
  } finally {
    if (clock.start) navigation.ms=Math.round(performance.now()-clock.start);
  }
  await page.evaluate(()=>window.qaPilot.loop.begin(crypto.randomUUID()));
  let screen=journey.start;
  for (const goal of journey.steps) {
    const {ref,risk}=await observe(page,result,screen,goal);
    const input={ref,action:goal.action??"tap",value:goal.value};
    await timed(result,input.action+" "+goal.name,async()=>{
      const pending=page.evaluate(async step=>(await window.qaPilot.loop.invoke(step)).status,input);
      const decide=async()=>{
        if (risk!=="confirm") return;
        const dialog=page.locator(".vita-pilot-sheet");
        await expect(dialog).toContainText(goal.name,{timeout:2200});
        await dialog.getByRole("button",{name:"Confirmar"}).click();
      };
      const [status]=await Promise.all([pending,decide()]);
      assert.equal(status,"changed","Gesto "+goal.name+" devolvió "+status);
      if(goal.modal) {
        await expect(page.locator(".notifications-modal .nt-sheet")).toBeVisible();
      } else if (goal.panel) {
        await expect(page.locator("#wl-diet-panel")).toHaveAttribute("aria-labelledby","wl-diet-tab-"+goal.panel,{timeout:2000});
      } else if (goal.action==="scroll") {
        await page.waitForFunction(()=>[...document.querySelectorAll("[data-vita-screen] .screen-scroll,.screen-scroll[data-vita-screen]")].some(el=>el.scrollTop>100),null,{timeout:2000});
      } else {
        assert.notEqual(screen,goal.screen);
        await mounted(page,goal.screen);
        screen=goal.screen;
      }
    });
  }
  result.success=true;
}

export function summarize(results) {
  assert.deepEqual(results.map(r=>r.id),journeys.map(j=>j.id));
  const ms=results.flatMap(r=>r.steps.map(s=>s.ms)).filter(Number.isFinite).sort((a,b)=>a-b);
  const complete=results.filter(r=>r.success).length;
  const p50=ms[Math.ceil(ms.length*.5)-1],p95=ms[Math.ceil(ms.length*.95)-1];
  const summary={complete,total:results.length,rate:complete/results.length,steps:ms.length,p50,p95};
  writeFileSync("test-results/c1b/report.json",JSON.stringify({summary,results},null,2));
  console.log(summary);
  assert.ok(results.every(r=>r.steps.length && r.steps.every(s=>Number.isFinite(s.ms))) && complete/results.length>=.90 && p95<=1200,"C1b incumplido");
}
