import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { serve, open } from "./vita-evals/app.mjs";

const dir=process.env.COP_E2E_SHOTS || "test-results/vita-orb";
mkdirSync(dir,{recursive:true});
const server=await serve(false);
let browser;
try {
  const origin=server.resolvedUrls.local[0];
  assert.equal((await fetch(origin)).status,200);
  browser=await chromium.launch();
  const page=await open(browser,origin,false);
  const errors=[];
  page.on("pageerror",e=>errors.push(e.name));
  const orb=page.locator(".hm2-dock-vita").first();
  const dock=page.locator(".patient-footer .app-dock").first();
  const move=async(x,y)=>{
    const box=await orb.boundingBox();
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.down();
    await page.mouse.move(x,y,{steps:18});
    await page.waitForTimeout(100);
    await page.mouse.up();
    await page.waitForTimeout(420);
  };
  for(const reducedMotion of ["no-preference","reduce"]){
    await page.emulateMedia({reducedMotion});
    await move(185,350);
    const b=await orb.boundingBox();
    assert.ok(Math.abs(b.x+b.width/2-185)<5 && Math.abs(b.y+b.height/2-350)<5,JSON.stringify(b));
    await page.screenshot({path:dir+"/"+reducedMotion+".png"});
    await move(195,822);
    const edge=await orb.boundingBox();
    assert.ok(edge.y>b.y+100,JSON.stringify(edge));
    assert.ok(edge.y+edge.height<=(await dock.boundingBox()).y);
    const moveAction=page.getByRole("button",{name:"Mover Vita",exact:true});
    await moveAction.focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    assert.ok((await orb.boundingBox()).y<edge.y);
    console.log(reducedMotion,"OK",b.x,b.y,edge.y);
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  await server.close();
}
