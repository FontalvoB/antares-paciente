import { beforeEach, expect, it, vi } from "vitest";
import { sessionVocabulary } from "../sessionVocabulary";

const api = vi.hoisted(() => ({
  fetchMedicationCapabilities: vi.fn(),
  fetchMyMedications: vi.fn(),
}));
vi.mock("../../../../utils/medicationsApi", () => api);

const item = {name:"Metformina", productType:"medication",status:"active",startDate:"2024-01-01",
  instructions:"texto que nunca se envía",dosage:850,id:"privado"};
beforeEach(() => {
  vi.resetAllMocks();
  api.fetchMedicationCapabilities.mockResolvedValue({modules:{medications:{enabled:true,canView:true}}});
});

it("solo manda nombres activos de la cuenta, sin mezclar sesiones ni incluir la pauta",async()=>{
  api.fetchMyMedications.mockResolvedValueOnce({access:{enabled:true}, treatments:[
    item, {...item,name:"METFORMINA"}, {...item,productType:"supplement",name:"Magnesio"},
    {...item,name:"Ejemplo 500 mg"}, {...item,name:"Otro",status:"paused"},
    {...item,name:"Previo",endDate:"2024-12-31"}, {...item,name:"Correo@example.invalid"},
  ]});
  const keywords=await sessionVocabulary("titular","es");
  expect(api.fetchMyMedications).toHaveBeenCalledWith("titular",expect.any(String),expect.any(String),expect.any(AbortSignal));
  expect(keywords).toEqual([...(await sessionVocabulary(null,"es")),"Metformina","Magnesio"]);
  api.fetchMyMedications.mockResolvedValueOnce({access:{enabled:false}, treatments:[item]});
  expect(await sessionVocabulary("otro","en")).toEqual(await sessionVocabulary(null,"en"));
});

it("no pide tratamientos sin permiso ni tras cancelar",async()=>{
  api.fetchMedicationCapabilities.mockResolvedValue({modules:{medications:{enabled:true,canView:false}}});
  const base=await sessionVocabulary(null,"es");
  expect(await sessionVocabulary("qa","es")).toEqual(base);
  expect(await sessionVocabulary("qa","es",AbortSignal.abort())).toEqual(base);
  expect(api.fetchMyMedications).not.toHaveBeenCalled();
});

it("acota el vocabulario de cada conversación y descarta una respuesta tardía",async()=>{
  api.fetchMyMedications.mockResolvedValue({access:{enabled:true},treatments:
    Array.from({length:60},(_,i)=>({...item,name:"Ejemplo"+String.fromCharCode(97+Math.floor(i/26),97+i%26)}))});
  expect(await sessionVocabulary("qa","en")).toHaveLength(50);
  const lifecycle=new AbortController();
  api.fetchMyMedications.mockImplementationOnce(async()=>{
    lifecycle.abort();
    return {access:{enabled:true},treatments:[item]};
  });
  expect(await sessionVocabulary("qa","en",lifecycle.signal)).toEqual(await sessionVocabulary(null,"en"));
});
