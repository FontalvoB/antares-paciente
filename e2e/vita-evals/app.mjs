import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { build, preview } from "vite";
import { installFixture } from "../fixtures/kan173.mjs";
import { openVitaHome } from "../fixtures/vita-home.mjs";

const id = "11111111-1111-4111-8111-111111111111";
const gateway = "https://erp.agenticwellness.ai";

// Instrumentación exclusiva del bundle temporal. Conserva la identidad DOM de cada ref paginada.
export async function serve(real) {
  const outDir = "test-results/vita-evals/bundle-"+(real?"dev":"ci");
  process.env.VITE_WELLNESS_JOURNEY_DEMO = String(!real);
  process.env.VITE_WEB_SAME_ORIGIN = "true";
  await build({ logLevel:"error", build:{outDir}, plugins:[{
    name:"vita-evals", enforce:"pre",
    transform(code,file) {
      if (file.endsWith("/src/features/wellness/vita/visible.ts")) {
        const marker = 'if (info.risk !== "blocked") this.refs.set';
        assert.ok(code.includes(marker));
        return code.replace(marker, 'window.qaSeen?.set(el,{risk:info.risk,ref}); '+marker);
      }
      if (!file.endsWith("/src/App.tsx")) return;
      const marker = "const [notificationAnchor, setNotificationAnchor]";
      assert.ok(code.includes(marker));
      if(!real) code=code.replace("const { flow, screen, authLoading,", "const [qaFlow,changeFlow]=qaState(null); window.changeFlow=changeFlow; const { flow:originalFlow, screen, authLoading,")
        .replace("const [instantFor,", "const flow=qaFlow??originalFlow; window.qaFlow=flow; const [instantFor,")
        .replace('(paidJourney && flow === "onboarding")','(!qaFlow && paidJourney && flow === "onboarding")');
      return `
        import { VisibleControls } from "./features/wellness/vita/visible";
        import { voiceLoop } from "./features/wellness/vita/voiceLoop";
        import { parseFrame, toWire } from "./features/wellness/vita/pilot";
        import { VitaCapture as QaCapture } from "./components/chat/VitaCapture";
        import { useState as qaState } from "react";
        import { saveWellnessConsent } from "./features/wellness/privacy/privacy-consent-store";
        ${real ? "" : 'saveWellnessConsent("sensitive-data", "'+id+'", true);'}
      ` + code.replace(marker, "const [capture,setCapture]=qaState(null); window.qa = {VisibleControls,voiceLoop,parseFrame,toWire,navigate,screen,flow,setCapture}; "+marker)
        .replace("<VitaWelcome />",'<><VitaWelcome />{capture && <div id="qa-card"><QaCapture key={capture.proposalId} action={capture} channel="voice" onDecision={()=>setCapture(null)} /></div>}</>');
    }
  }] });
  return preview({build:{outDir},preview:{host:"127.0.0.1",port:0,open:false}});
}

async function login() {
  const env = parseEnv(readFileSync(join(homedir(),".secrets","vita-qa.env"),"utf8"));
  const {VITA_QA_EMAIL:email,VITA_QA_PASSWORD:password} = env;
  assert.ok(email && password, "Cuenta QA incompleta");
  const res = await fetch(gateway+"/api/auth/login", {method:"POST", redirect:"error",
    headers:{"Content-Type":"application/json"}, body:JSON.stringify({email,password,application:"app"}),
    signal:AbortSignal.timeout(15000)});
  assert.ok(res.ok, "Login QA HTTP "+res.status);
  const {accessToken} = await res.json();
  assert.ok(accessToken);
  return accessToken;
}

export async function open(browser,origin,real) {
  const context = await browser.newContext({viewport:{width:390,height:844}, reducedMotion:"reduce",serviceWorkers:"block"});
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  const today = new Date().toISOString().slice(0,10);
  const token = real ? await login() : "x."+Buffer.from(JSON.stringify({sub:id,exp:4000000000})).toString("base64url")+".x";
  await page.addInitScript(({token,origin,today,real,id})=>{
    if(location.origin!==origin) return;
    localStorage.setItem("copp_access_token", token);
    if(real) return;
    localStorage.setItem("vita.orb.hint.v1","1");
    localStorage.setItem("wellness.reminder-preferences.v1."+id, JSON.stringify({protocol:{enabled:false},chest:{enabled:false},streak:{enabled:false},ai:{enabled:false}}));
    localStorage.setItem("wellness.plan.v1",JSON.stringify({name:"QA",goal:"bajar",startDate:today,
      createdAt:new Date().toISOString(),totalDays:365,kcal:1660,proteinG:115,carbsG:201,fatG:44,waterMl:2500,weightKg:80}));
  },{token,origin:new URL(origin).origin,today,real,id});
  await context.routeWebSocket("**/*",socket=>socket.close());
  if(real) {
    await context.route("**/*",async route=>{
      const req = route.request(), url = new URL(req.url());
      if(url.origin!==new URL(origin).origin) return route.abort();
      if(url.pathname==="/api/auth/refresh") return route.fulfill({json:{accessToken:token,expiresIn:3600}});
      if(req.method()!=="GET") return route.abort();
      if(!url.pathname.startsWith("/api/")) return route.continue();
      const response = await route.fetch({url:gateway+url.pathname+url.search,
        headers:{authorization:"Bearer "+token},maxRedirects:0}).catch(()=>null);
      if(!response || response.status()>=300 && response.status()<400) return route.abort();
      return route.fulfill({response});
    });
    await page.goto(origin);
  } else {
    await page.route("**/account-legal-consents**",r=>r.fulfill({json:{locale:"es",enforcementEnabled:true,acceptanceRequired:false,
      documents:["account-terms","account-privacy"].map((scope,i)=>({scope,receiptId:id,acceptedAt:new Date().toISOString(),
        document:{versionId:"00000000-0000-4000-8000-00000000000"+(i+1),version:"QA",title:scope,content:"QA",locale:"es"}}))}}));
    await page.route("**/patient-profile",r=>r.fulfill({json:{patientId:id,firstName:"Paciente",lastName:"QA"}}));
    await installFixture(context,origin,"es",{timeZoneId:"America/Bogota",localDate:today,supplements:true});
    await page.route("**/demo/app/status",r=>r.fulfill({json:{hasPaidJourney:true}}));
    await openVitaHome(page,origin);
  }
  await page.waitForFunction(()=>window.qa?.flow==="app" && document.querySelector("[data-vita-screen]"));
  return page;
}
