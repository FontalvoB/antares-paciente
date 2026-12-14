import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../../../utils/apiClient";
import type { MotorPaceState } from "../useMotorPace";

const read = vi.hoisted(() => vi.fn());

vi.mock("../motor-pace-api", async (original) => ({
  ...(await original<typeof import("../motor-pace-api")>()),
  readMotorPace: read,
}));
vi.mock("../../calendar/motor-plan-api", async (original) => ({
  ...(await original<typeof import("../../calendar/motor-plan-api")>()),
  motorPlanUserId: () => "user-1",
}));
vi.mock("../HomePaceSheet", () => ({
  HomePaceSheet: ({ state }: { state: MotorPaceState }) => <output>{state.status}</output>,
}));

const { HomePaceFlow } = await import("../HomePaceFlow");

const noop = () => {};
const flow = (open: boolean) => (
  <HomePaceFlow open={open} owner="user-1" onClose={noop} onLogWeight={noop} onChangeGoal={noop} onViewPlan={noop} />
);

beforeEach(() => read.mockResolvedValue({ ver: 1 }));
afterEach(() => {
  cleanup();
  read.mockReset();
});

describe("Lectura del ritmo al abrir Acelerar", () => {
  it("no consulta hasta abrir y consulta una sola vez por apertura", async () => {
    const view = render(flow(false));
    expect(read).not.toHaveBeenCalled();

    view.rerender(flow(true));
    await waitFor(() => expect(screen.getByText("ready")).toBeTruthy());
    expect(read).toHaveBeenCalledTimes(1);

    view.rerender(flow(false));
    view.rerender(flow(true));
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
  });

  it.each([404, 409, 403])("una cuenta sin plan que acelerar (%i) queda como no disponible", async (status) => {
    read.mockRejectedValue(new ApiError({ message: "no", status }));
    render(flow(true));
    await waitFor(() => expect(screen.getByText("unavailable")).toBeTruthy());
  });

  it("un fallo del servidor sí permite reintentar", async () => {
    read.mockRejectedValue(new ApiError({ message: "boom", status: 500 }));
    render(flow(true));
    await waitFor(() => expect(screen.getByText("error")).toBeTruthy());
  });
});
