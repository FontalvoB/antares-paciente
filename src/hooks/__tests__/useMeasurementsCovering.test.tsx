import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { MeasurementItemDto } from "../../services/measurements/types";

const getMyMeasurementsMock = vi.fn();
vi.mock("../../services/measurements/my-measurements-service", () => ({
  getMyMeasurements: (...args: unknown[]) => getMyMeasurementsMock(...args),
}));

import { needsMoreMeasurementPages, useMeasurementsCovering } from "../useMyMeasurements";

const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY).toISOString();
const item = (id: string, ageDays: number): MeasurementItemDto => ({
  id, metricCode: "waist", metricName: "Cintura", value: 90, unitCode: "cm", unitSymbol: "cm",
  observedAt: daysAgo(ageDays), source: "clinic",
} as MeasurementItemDto);
const page = (items: MeasurementItemDto[], next: string | null) =>
  ({ items, nextCursor: next, hasNextPage: next !== null });

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe("needsMoreMeasurementPages", () => {
  const now = new Date("2026-12-17T12:00:00Z");
  const cov = { maxPages: 10, days: 365, now };
  it("pide otra página mientras la última no llega a 365 días", () => {
    expect(needsMoreMeasurementPages({ hasNextPage: true, pageCount: 1, oldestObservedAt: "2026-06-01T00:00:00Z" }, cov)).toBe(true);
  });
  it("no pide de más si la última página ya pasa de 365 días", () => {
    expect(needsMoreMeasurementPages({ hasNextPage: true, pageCount: 1, oldestObservedAt: "2025-12-01T00:00:00Z" }, cov)).toBe(false);
  });
  it("respeta el tope de páginas y el fin del historial", () => {
    expect(needsMoreMeasurementPages({ hasNextPage: true, pageCount: 10, oldestObservedAt: "2026-12-01T00:00:00Z" }, cov)).toBe(false);
    expect(needsMoreMeasurementPages({ hasNextPage: false, pageCount: 1, oldestObservedAt: "2026-12-01T00:00:00Z" }, cov)).toBe(false);
  });
  it("sin fecha legible sigue (acotado por el tope)", () => {
    expect(needsMoreMeasurementPages({ hasNextPage: true, pageCount: 2, oldestObservedAt: null }, cov)).toBe(true);
  });
});

describe("useMeasurementsCovering", () => {
  beforeEach(() => getMyMeasurementsMock.mockReset());

  it("sigue nextCursor hasta cubrir 365 días y no pide la página siguiente", async () => {
    getMyMeasurementsMock.mockImplementation((opts?: { cursor?: string }) => { const cursor = opts?.cursor; return Promise.resolve(
      cursor === undefined ? page([item("a", 1), item("b", 40)], "c1")
        : cursor === "c1" ? page([item("c", 200), item("d", 400)], "c2")
          : page([item("e", 500)], null),
    ); });
    const { result } = renderHook(() => useMeasurementsCovering({ codes: ["waist"], pageSize: 2 }), { wrapper });
    await waitFor(() => expect(result.current.items.map((i) => i.id)).toEqual(["a", "b", "c", "d"]));
    await new Promise((r) => setTimeout(r, 30));
    expect(getMyMeasurementsMock).toHaveBeenCalledTimes(2);
    expect(getMyMeasurementsMock.mock.calls[1][0]).toMatchObject({ cursor: "c1", codes: ["waist"], pageSize: 2 });
  });

  it("se detiene en el tope de páginas aunque queden más", async () => {
    let n = 0;
    getMyMeasurementsMock.mockImplementation(() => { n += 1; return Promise.resolve(page([item(`i${n}`, 1)], `c${n}`)); });
    const { result } = renderHook(() => useMeasurementsCovering({ codes: ["waist"] }, { maxPages: 3 }), { wrapper });
    await waitFor(() => expect(result.current.pageCount).toBe(3));
    await new Promise((r) => setTimeout(r, 30));
    expect(getMyMeasurementsMock).toHaveBeenCalledTimes(3);
    expect(result.current.hasNextPage).toBe(true);
  });
});
