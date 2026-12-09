import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** `animate` de framer-motion sustituido para leer destino, spring y velocidad. */
const anim = vi.hoisted(() => ({
  calls: [] as { to: number; options: Record<string, unknown>; stop: ReturnType<typeof vi.fn>; finish: () => void }[],
}));
vi.mock("framer-motion", async (importOriginal) => ({
  ...(await importOriginal<typeof import("framer-motion")>()),
  animate: (_value: unknown, to: number, options: Record<string, unknown>) => {
    let finish = () => undefined as void;
    const finished = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const stop = vi.fn();
    anim.calls.push({ to, options, stop, finish });
    return { stop, finished };
  },
}));

import { springs } from "../../../design/motion";
import {
  createSheetMotion,
  detentOffset,
  dragOffset,
  footerLift,
  projectOffset,
  releaseTarget,
  releaseVelocity,
  sheetProgress,
} from "../sheet-motion";
import type { SheetDetent } from "../sheet-motion";

const H = 662; // 812 − 150: altura completa en el viewport de referencia.
const BOTH: readonly SheetDetent[] = ["medium", "large"];

describe("física del sheet (AWA-204)", () => {
  it("el pie sube lo que la superficie baja hasta medium y no se mueve en large", () => {
    expect(footerLift(0, H, BOTH)).toBe(0);
    expect(footerLift(-12, H, BOTH)).toBe(0); // rubber-band sobre large
    expect(footerLift(200, H, BOTH)).toBe(200);
    expect(footerLift(331, H, BOTH)).toBe(331); // medium: pie en el borde de pantalla
    expect(footerLift(600, H, BOTH)).toBe(331); // cerrando: baja con el sheet
    expect(footerLift(200, H, ["large"])).toBe(0);
  });

  it("coloca medium a media altura y large arriba del todo", () => {
    expect(detentOffset("large", H)).toBe(0);
    expect(detentOffset("medium", H)).toBe(331);
  });

  it("proyecta la velocidad con la deceleración normal de UIScrollView", () => {
    expect(projectOffset(100, 0)).toBe(100);
    expect(projectOffset(0, 1000)).toBeCloseTo(499, 0);
  });

  it("elige el destino con la velocidad al soltar, no solo con la posición", () => {
    // Misma posición (algo por encima de medium), distinta velocidad.
    expect(releaseTarget(300, 0, H, BOTH)).toBe("medium");
    expect(releaseTarget(300, -800, H, BOTH)).toBe("large");
    expect(releaseTarget(300, 900, H, BOTH)).toBe("dismiss");
    // Un tirón corto pero rápido desde large baja a medium.
    expect(releaseTarget(40, 900, H, BOTH)).toBe("medium");
    // Con un solo detent, el resto es cerrar.
    expect(releaseTarget(400, 600, H, ["medium"])).toBe("dismiss");
  });

  it("la velocidad de salida es la del final del arrastre, y 0 si el dedo paró", () => {
    const moving = [
      { t: 0, y: 0 },
      { t: 16, y: 10 },
      { t: 32, y: 30 },
      { t: 48, y: 60 },
    ];
    expect(releaseVelocity(moving, 50)).toBeCloseTo((60 / 48) * 1000, 5);
    // Arrastró rápido, se quedó quieto 200 ms y soltó: sin velocidad heredada
    // (el `velocityY` de Ionic conservaría la de antes de parar).
    expect(releaseVelocity(moving, 248)).toBe(0);
    // Solo cuenta la ventana de 100 ms previa al último movimiento.
    expect(releaseVelocity([{ t: 0, y: 500 }, { t: 200, y: 100 }, { t: 216, y: 108 }], 220)).toBeCloseTo(500, 5);
    expect(releaseVelocity([], 0)).toBe(0);
  });

  it("por encima de large cede con resistencia y por debajo no pasa de cerrado", () => {
    expect(dragOffset(120, H)).toBe(120);
    expect(dragOffset(H + 50, H)).toBe(H);
    const pulled = dragOffset(-200, H);
    expect(pulled).toBeLessThan(0);
    expect(pulled).toBeGreaterThan(-200);
    expect(dragOffset(-5000, H)).toBeGreaterThan(-H);
  });

  it("el fondo sigue la posición", () => {
    expect(sheetProgress(0, H)).toBe(1);
    expect(sheetProgress(331, H)).toBe(0.5);
    expect(sheetProgress(H, H)).toBe(0);
    expect(sheetProgress(-10, H)).toBe(1);
  });
});

describe("SheetMotion", () => {
  let reduced = false;
  const requestDismiss = vi.fn();
  const onRelease = vi.fn();
  const onDetentChange = vi.fn();
  const make = (detents: readonly SheetDetent[] = BOTH) => {
    const sheet = createSheetMotion({
      detents: () => detents,
      reducedMotion: () => reduced,
      requestDismiss,
      onRelease,
      onDetentChange,
    });
    sheet.setHeight(H);
    return sheet;
  };

  beforeEach(() => {
    reduced = false;
    anim.calls.length = 0;
    requestDismiss.mockClear();
    onRelease.mockClear();
    onDetentChange.mockClear();
  });
  afterEach(() => vi.clearAllMocks());

  it("antes de entrar queda fuera de pantalla aunque cambie la altura", () => {
    const sheet = make();
    expect(sheet.offset.get()).toBeGreaterThan(H);
    sheet.setHeight(700);
    expect(sheet.offset.get()).toBeGreaterThan(700);
    expect(sheetProgress(sheet.offset.get(), 700)).toBe(0);
  });

  it("entra desde abajo con el spring sheet hasta el detent inicial", () => {
    const sheet = make();
    sheet.enter("large");
    expect(sheet.offset.get()).toBe(H);
    expect(anim.calls).toHaveLength(1);
    expect(anim.calls[0].to).toBe(0);
    expect(anim.calls[0].options).toEqual({ ...springs.sheet, velocity: 0 });
  });

  it("al soltar hereda la velocidad en el spring y da un solo haptic", () => {
    const sheet = make();
    sheet.enter("large");
    sheet.offset.set(0); // El spring de entrada ya llegó a large.
    sheet.startDrag();
    expect(anim.calls[0].stop).toHaveBeenCalled();
    sheet.drag(320, 1000);
    sheet.drag(300, 1025); // Subiendo a 800 px/s al soltar.
    expect(sheet.offset.get()).toBe(300);
    sheet.release(1030);
    expect(onRelease).toHaveBeenCalledTimes(1);
    const settle = anim.calls.at(-1)!;
    expect(settle.to).toBe(0);
    expect(settle.options).toEqual({ ...springs.sheet, velocity: -800 });
    expect(sheet.detent).toBe("large");
  });

  it("con frames lentos usa la posición y el tiempo del evento de soltar", () => {
    const sheet = make();
    sheet.enter("large");
    sheet.offset.set(0);
    sheet.startDrag();
    // El último `onMove` que llegó fue a 100 px; el dedo soltó a 200 px 63 ms después.
    sheet.drag(50, 1160);
    sheet.drag(100, 1222);
    sheet.release(1285, 200);
    const settle = anim.calls.at(-1)!;
    // Ventana de 100 ms antes de la última muestra: 100 px en 63 ms.
    expect(settle.options.velocity).toBeCloseTo((100 / 63) * 1000, 5);
    // 200 px + proyección de ~1600 px/s: cierra (con solo el último onMove, a
    // 100 px y sin velocidad, se habría quedado en large).
    expect(settle.to).toBe(H);
    expect(requestDismiss).toHaveBeenCalledTimes(1);
  });

  it("soltar quieto en la misma posición no inventa velocidad", () => {
    const sheet = make();
    sheet.enter("large");
    sheet.offset.set(0);
    sheet.startDrag();
    sheet.drag(280, 1000);
    sheet.drag(300, 1016);
    sheet.release(1300, 300);
    expect(anim.calls.at(-1)!.options.velocity).toBe(0);
    expect(anim.calls.at(-1)!.to).toBe(331);
  });

  it("es interrumpible desde el valor en pantalla", () => {
    const sheet = make();
    sheet.enter("large");
    // El spring de entrada va por 240 px cuando el dedo vuelve a tocar.
    sheet.offset.set(240);
    sheet.interrupt();
    expect(anim.calls[0].stop).toHaveBeenCalled();
    expect(sheet.offset.get()).toBe(240);
    sheet.startDrag();
    sheet.drag(20);
    expect(sheet.offset.get()).toBe(260);
  });

  it("un toque sin arrastre retoma el asentamiento detenido", () => {
    const sheet = make();
    sheet.enter("medium");
    sheet.offset.set(500);
    sheet.interrupt();
    sheet.resume();
    expect(anim.calls.at(-1)!.to).toBe(331);
    expect(anim.calls.at(-1)!.options).toEqual({ ...springs.sheet, velocity: 0 });
  });

  it("cerrar arrastrando sigue con la velocidad y Ionic no reinicia la salida", () => {
    const sheet = make();
    sheet.enter("large");
    sheet.offset.set(0);
    sheet.startDrag();
    sheet.drag(390, 1000);
    sheet.drag(420, 1020); // 1500 px/s hacia abajo.
    sheet.release(1025);
    expect(requestDismiss).toHaveBeenCalledTimes(1);
    const out = anim.calls.at(-1)!;
    expect(out.to).toBe(H);
    expect(out.options.velocity).toBe(1500);
    const count = anim.calls.length;
    sheet.leave(); // Lo que llama Ionic desde `leaveAnimation`.
    expect(anim.calls).toHaveLength(count);
    expect(out.stop).not.toHaveBeenCalled();
  });

  it("el asa alterna medium y large con el spring", () => {
    const sheet = make();
    sheet.enter("large");
    sheet.cycle();
    expect(sheet.detent).toBe("medium");
    expect(anim.calls.at(-1)!.to).toBe(331);
    sheet.cycle();
    expect(sheet.detent).toBe("large");
    expect(onDetentChange.mock.calls.map(([detent]) => detent)).toEqual(["large", "medium", "large"]);
  });

  it("recoloca el detent sin animar si cambia la altura en reposo", () => {
    const sheet = make();
    sheet.enter("medium");
    anim.calls[0].finish();
    return Promise.resolve().then(() => {
      expect(sheet.isSettling()).toBe(false);
      sheet.setHeight(800);
      expect(sheet.offset.get()).toBe(400);
    });
  });

  describe("con reduced motion", () => {
    beforeEach(() => {
      reduced = true;
    });

    it("abre directamente en el detent, sin recorrido", () => {
      const sheet = make();
      sheet.enter("large");
      expect(sheet.offset.get()).toBe(0);
      expect(anim.calls).toHaveLength(0);
    });

    it("al soltar queda en el detent sin animar el trayecto", () => {
      const sheet = make();
      sheet.enter("large");
      sheet.startDrag();
      sheet.drag(300, 1000);
      sheet.release(1200);
      expect(sheet.offset.get()).toBe(331);
      expect(anim.calls).toHaveLength(0);
      expect(onRelease).toHaveBeenCalledTimes(1);
    });

    it("cerrar arrastrando no desplaza más: pide el cierre (fundido) desde donde se soltó", () => {
      const sheet = make();
      sheet.enter("large");
      sheet.startDrag();
      sheet.drag(470, 1000);
      sheet.drag(500, 1020);
      sheet.release(1025);
      expect(requestDismiss).toHaveBeenCalledTimes(1);
      sheet.leave();
      expect(sheet.offset.get()).toBe(500);
      expect(anim.calls).toHaveLength(0);
    });
  });
});
