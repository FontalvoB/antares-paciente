import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { parseHomeCommunityEvents, useHomeCommunityEvents } from "../useHomeCommunityEvents";

const mock = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("urql", () => ({ useClient: () => mock }));

const event = {
  id: "11111111-1111-4111-8111-111111111111",
  clubId: "22222222-2222-4222-8222-222222222222",
  clubName: "Club QA",
  title: "Caminata",
  startsAt: "2027-01-05T13:00:00Z",
};
const next = {
  ...event, id: "33333333-3333-4333-8333-333333333333", startsAt: "2027-01-06T13:00:00Z",
};
const payload = (homeCommunityEvents: unknown) => ({ data: { homeCommunityEvents } });

describe("home community events", () => {
  it("sorts valid, unique events and distinguishes an empty result from malformed data", () => {
    const malformed = { ...event, clubId: "invalid" };
    expect(parseHomeCommunityEvents([next, malformed, event, event])).toEqual([event, next]);
    expect(parseHomeCommunityEvents([malformed])).toBeNull();
    expect(parseHomeCommunityEvents(null)).toBeNull();
    expect(parseHomeCommunityEvents([])).toEqual([]);
  });

  it("does not show another account's events or issue a signed-out request", async () => {
    let finishFirst!: (result: ReturnType<typeof payload>) => void;
    const first = new Promise<ReturnType<typeof payload>>((resolve) => { finishFirst = resolve; });
    mock.query.mockImplementationOnce(() => ({ toPromise: () => first }))
      .mockImplementationOnce(() => ({ toPromise: async () => payload([next]) }));
    const { result, rerender } = renderHook(({ owner }: { owner: string | null }) => useHomeCommunityEvents(owner), {
      initialProps: { owner: null as string | null },
    });
    expect(result.current).toBeNull();
    expect(mock.query).not.toHaveBeenCalled();
    rerender({ owner: "first" });
    rerender({ owner: "second" });
    await waitFor(() => expect(result.current).toEqual([next]));
    await act(async () => { finishFirst(payload([event])); });
    expect(result.current).toEqual([next]);
    rerender({ owner: null });
    expect(result.current).toBeNull();
  });

  it("reloads on refresh and degrades silently against an older schema", async () => {
    mock.query.mockImplementationOnce(() => ({ toPromise: async () => payload([]) }))
      .mockImplementationOnce(() => ({ toPromise: async () => ({ error: new Error("unknown field") }) }));
    const { result, rerender } = renderHook(({ key }) => useHomeCommunityEvents("owner", key), {
      initialProps: { key: 0 },
    });
    await waitFor(() => expect(result.current).toEqual([]));
    rerender({ key: 1 });
    await waitFor(() => expect(result.current).toBeNull());
    expect(mock.query).toHaveBeenCalledTimes(2);
    expect(mock.query.mock.calls[1][2]).toEqual({ requestPolicy: "network-only" });
  });
});
