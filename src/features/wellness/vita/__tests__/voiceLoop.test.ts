import {afterEach, expect, it, vi} from "vitest";
import {inboxEntry} from "../inbox-action";
import {voiceLoop} from "../voiceLoop";
import type {PilotSession} from "../PilotHost";

const recorded=vi.hoisted(()=>vi.fn());
vi.mock("../../../../services/chat/vita-voice-events",()=>({voiceEvent:recorded}));

afterEach(()=>vi.useRealTimers());
function testTurn(progress: boolean) {
  let state=0;
  let serial=0;
  const session: PilotSession = {
    owner:"qa",id:"test",signal:new AbortController().signal,stop:vi.fn(),checkReceipt:vi.fn(),
    observe:()=>({screen:"home",nodes:[{
      ref:String(++serial),role:"tab",name:String(state),zone:"nav",risk:"free",value:undefined,
      dataOnly:undefined,expanded:undefined,selected:undefined,checked:undefined,disabled:undefined,position:undefined,
    }]}),
    interact:vi.fn(async()=>{ if(progress)state++;return "dispatched"; }),
  };
  return {session,loop:voiceLoop(session,async()=>{})};
}
it.each([false,true])("espera el montaje solo para la entrada real de avisos (%s)",async marked=>{
  vi.useFakeTimers();
  const {session,loop}=testTurn(true);
  const observe=session.observe!;
  session.observe=()=>{
    const {nodes:[node]}=observe(0);
    return {screen:"wellness-notifications",nodes:[{...node,name:"Ver avisos",
      expanded:String(node.name==="1"),...(marked?{[inboxEntry]:true}:{})}]};
  };
  loop.begin("inbox");
  await loop.invoke({action:"observe"});
  const response=loop.invoke({action:"tap",ref:"1"});
  await vi.advanceTimersByTimeAsync(1100);
  expect((await response).status).toBe(marked?"unverified":"changed");
  expect(session.interact).toHaveBeenCalledOnce();
});

it("navega solo a destinos del catálogo y exige verificar su montaje",async()=>{
  const {session}=testTurn(true);
  const prepare=vi.fn(async (_screen?:string)=>{});
  const loop=voiceLoop(session,prepare);
  loop.begin("command");
  expect((await loop.invoke({action:"observe",value:"unlisted"})).status).toBe("invalid");
  expect(prepare).not.toHaveBeenCalled();
  expect((await loop.invoke({action:"observe",value:"home|[]"})).status).toBe("observed");
  expect(prepare).toHaveBeenCalledWith("home");
  expect((await loop.invoke({action:"observe",value:"wellness-diet|[]"})).status).toBe("unverified");
  expect((await loop.invoke({action:"tap",ref:"2"})).status).toBe("inactive");
  expect(session.interact).not.toHaveBeenCalled();
});

it("ignora referencias cambiantes cuando el estado no avanza y no repite la acción",async()=>{
  vi.useFakeTimers();
  const {session,loop}=testTurn(false);
  expect((await loop.invoke({action:"observe"})).status).toBe("inactive");
  loop.begin("turn");
  await loop.invoke({action:"observe"});
  const response=loop.invoke({action:"tap",ref:"1"});
  expect((await loop.invoke({action:"tap",ref:"1"})).status).toBe("inactive");
  await vi.runAllTimersAsync();
  expect((await response).status).toBe("unverified");
  expect(session.interact).toHaveBeenCalledOnce();
});
it("el mismo turno no restablece el máximo de 15 acciones verificadas",async()=>{
  vi.useFakeTimers();
  const {session,loop}=testTurn(true);
  loop.begin("turn");
  await loop.invoke({action:"observe"});
  for(let i=1;i<=15;i++) {
    const response=loop.invoke({action:"tap",ref:String(i)});
    await vi.runAllTimersAsync();
    expect((await response).status).toBe("changed");
  }
  loop.begin("turn");
  expect((await loop.invoke({action:"tap",ref:"16"})).status).toBe("inactive");
  expect(session.interact).toHaveBeenCalledTimes(15);
});

it.each(["wellness-vitals","protocol","prof"])("espera el fin del scroll en %s antes de entregar referencias",async screen=>{
  vi.useFakeTimers();
  const {session,loop}=testTurn(false);
  const observe=session.observe!;
  const positions=[0,156,340,452,452];
  session.observe=()=>{
    const node=observe().nodes[0];
    return {screen,nodes:[{...node,role:"scroll",position:positions.shift()}]};
  };
  loop.begin("week");
  await loop.invoke({action:"observe"});
  const response=loop.invoke({action:"scroll",ref:"1",value:"down"});
  await vi.advanceTimersByTimeAsync(400);
  expect(await response).toMatchObject({status:"changed",view:{nodes:[{ref:"5",position:452}]}});
  expect(session.interact).toHaveBeenCalledTimes(1);
});

it("registra el resultado de cada gesto sin referencias ni valores",async()=>{
  vi.useFakeTimers();
  recorded.mockClear();
  const {loop}=testTurn(true);
  loop.begin("turn");
  await loop.invoke({action:"observe"});
  const response=loop.invoke({action:"tap",ref:"1",value:"dato privado"});
  await vi.runAllTimersAsync();
  await response;
  await loop.invoke({action:"tap",ref:"no existe"});
  expect(recorded.mock.calls.map(([stage,code,details])=>[stage,code,details.screen,details.tool])).toEqual([
    ["gesture","observed","home","observe"],["gesture","changed","home","tap"],["gesture","stale","home","tap"],
  ]);
  expect(JSON.stringify(recorded.mock.calls)).not.toContain("dato privado");
});
