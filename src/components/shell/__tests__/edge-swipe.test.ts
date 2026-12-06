import { describe, expect, it } from "vitest";
import {
  EDGE_ZONE,
  lockDirection,
  shouldComplete,
  startsAtEdge,
  swipeProgress,
} from "../edge-swipe";

describe("gesto de borde para volver", () => {
  it("solo empieza en la franja del borde izquierdo", () => {
    expect(startsAtEdge(0)).toBe(true);
    expect(startsAtEdge(EDGE_ZONE)).toBe(true);
    expect(startsAtEdge(EDGE_ZONE + 1)).toBe(false);
  });

  it("espera a superar el umbral antes de decidir la dirección", () => {
    expect(lockDirection("pending", 4, 3)).toBe("pending");
    expect(lockDirection("pending", 30, 5)).toBe("horizontal");
    expect(lockDirection("pending", 8, 30)).toBe("vertical");
    // Hacia la izquierda nunca es "volver".
    expect(lockDirection("pending", -30, 0)).toBe("vertical");
    // Una vez decidida, no cambia.
    expect(lockDirection("horizontal", 2, 80)).toBe("horizontal");
  });

  it("calcula el progreso acotado a 0..1", () => {
    expect(swipeProgress(195, 390)).toBe(0.5);
    expect(swipeProgress(-20, 390)).toBe(0);
    expect(swipeProgress(900, 390)).toBe(1);
  });

  it("completa por distancia o por un gesto rápido", () => {
    expect(shouldComplete(140, 600, 390)).toBe(true);
    expect(shouldComplete(60, 80, 390)).toBe(true);
    expect(shouldComplete(60, 600, 390)).toBe(false);
    expect(shouldComplete(30, 20, 390)).toBe(false);
    expect(shouldComplete(-50, 50, 390)).toBe(false);
  });
});
