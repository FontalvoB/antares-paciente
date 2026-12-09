import { afterEach, describe, expect, it, vi } from "vitest";
import { cssSpring } from "../../../design/spring-easing";
import { sheetEnterAnimation, sheetLeaveAnimation } from "../sheet-animations";
import type { SheetMotion } from "../sheet-motion";

function modalElement(surfaceHeight = 662) {
  const modal = document.createElement("div");
  const root = modal.attachShadow({ mode: "open" });
  root.append(document.createElement("ion-backdrop"));
  const wrapper = document.createElement("div");
  wrapper.className = "modal-wrapper";
  root.append(wrapper);
  const surface = document.createElement("div");
  surface.className = "ia-sheet-surface";
  Object.defineProperty(surface, "offsetHeight", { value: surfaceHeight });
  modal.append(surface);
  return modal;
}

function fakeMotion() {
  return { setHeight: vi.fn(), enter: vi.fn(), leave: vi.fn() } as unknown as SheetMotion & {
    setHeight: ReturnType<typeof vi.fn>;
    enter: ReturnType<typeof vi.fn>;
    leave: ReturnType<typeof vi.fn>;
  };
}

const child = (animation: { childAnimations: { id?: string }[] }, suffix: string) =>
  animation.childAnimations.find((c) => c.id?.endsWith(suffix)) as unknown as {
    getKeyframes(): Record<string, unknown>[];
  };

afterEach(() => vi.unstubAllGlobals());

describe("animaciones del BottomSheet (AWA-204)", () => {
  it("mide la superficie y deja el recorrido al spring sheet de SheetMotion", () => {
    const motion = fakeMotion();
    const enter = sheetEnterAnimation(motion, "medium", false)(modalElement());
    expect(motion.setHeight).toHaveBeenCalledWith(662);
    expect(motion.enter).toHaveBeenCalledWith("medium");
    expect(enter.getDuration()).toBe(cssSpring("sheet").duration);
    // Ninguna Web Animation mueve la superficie: solo marca la duración.
    expect(child(enter, "-hold").getKeyframes()).toEqual([
      { offset: 0, opacity: 1 },
      { offset: 1, opacity: 1 },
    ]);

    const leave = sheetLeaveAnimation(motion, false)(modalElement());
    expect(motion.leave).toHaveBeenCalledTimes(1);
    expect(leave.getDuration()).toBe(cssSpring("sheet").duration);
  });

  it("con reduced motion entra y sale con un fundido de 200 ms sin desplazamiento", () => {
    const motion = fakeMotion();
    const enter = sheetEnterAnimation(motion, "large", true)(modalElement());
    const leave = sheetLeaveAnimation(motion, true)(modalElement());
    expect(enter.getDuration()).toBe(200);
    expect(leave.getDuration()).toBe(200);
    // Al entrar el CSS retoma el control al terminar (el fondo sigue al sheet).
    expect(enter.getFill()).toBe("none");
    for (const [animation, from, to] of [[enter, 0, 1], [leave, 1, 0]] as const) {
      const frames = child(animation, "-fade").getKeyframes();
      expect(frames.map((frame) => frame.opacity)).toEqual([from, to]);
      expect(frames.some((frame) => "transform" in frame)).toBe(false);
    }
  });
});

describe("cssSpring", () => {
  it("muestrea el spring de framer-motion como linear() cuando el motor lo soporta", async () => {
    vi.resetModules();
    vi.stubGlobal("CSS", { supports: () => true });
    const { cssSpring: fresh } = await import("../../../design/spring-easing");
    const sheet = fresh("sheet");
    expect(sheet.duration).toBe(350);
    expect(sheet.easing.startsWith("linear(0, ")).toBe(true);
    expect(sheet.easing.endsWith(", 1)")).toBe(true);
  });

  it("cae al easing de entrada sin soporte de linear()", async () => {
    vi.resetModules();
    vi.stubGlobal("CSS", { supports: () => false });
    const { cssSpring: fresh } = await import("../../../design/spring-easing");
    expect(fresh("sheet")).toEqual({ duration: 350, easing: "cubic-bezier(.16,1,.3,1)" });
  });
});
