/**
 * The hook is the only piece of the funnel panel that talks to the database, so
 * it is the only piece worth mocking: `getAutomationFunnel` is replaced with a
 * stub and the Supabase client with an empty object. What is asserted here is the
 * part that cannot be seen by looking at a screen — that a failed query surfaces
 * as an error and *not* as a zeroed funnel, because "0 runs" and "we could not
 * count" are different answers and only one of them is true.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

const getAutomationFunnel = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => ({}) } }));
vi.mock("@/lib/workflows/funnel.server", () => ({
  getAutomationFunnel: (...args: unknown[]) => getAutomationFunnel(...args),
}));

const { useAutomationFunnel } = await import(
  "@/components/app/automations/builder/use-automation-funnel"
);

const GRAPH = {
  nodes: [
    { id: "trigger", type: "trigger.deal.won" },
    { id: "notify", type: "notify.internal" },
  ],
  edges: [{ id: "e1", source: "trigger", target: "notify" }],
} as never;

const RESULT = {
  automationId: "a1",
  totals: { reachedTrigger: 4, completed: 3, failed: 1 },
  nodes: [],
};

afterEach(() => getAutomationFunnel.mockReset());

describe("useAutomationFunnel", () => {
  it("does not query until the panel is opened", async () => {
    const { result } = renderHook(() =>
      useAutomationFunnel({ automationId: "a1", workspaceId: "w1", graph: GRAPH, enabled: false }),
    );
    expect(getAutomationFunnel).not.toHaveBeenCalled();
    expect(result.current.funnel).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it("loads the funnel for the open automation and derives labels from the graph", async () => {
    getAutomationFunnel.mockResolvedValue(RESULT);
    const { result } = renderHook(() =>
      useAutomationFunnel({ automationId: "a1", workspaceId: "w1", graph: GRAPH, enabled: true }),
    );

    await waitFor(() => expect(result.current.funnel).toEqual(RESULT));
    expect(result.current.error).toBeNull();
    expect(result.current.loading).toBe(false);

    // The graph is passed through for run ordering — losing it would silently
    // reorder rows by whatever the view happened to return.
    const [, params] = getAutomationFunnel.mock.calls[0];
    expect(params).toMatchObject({ workspaceId: "w1", automationId: "a1", graph: GRAPH });
    expect(params.since).toBeInstanceOf(Date);

    expect(result.current.labels).toEqual({
      trigger: "trigger.deal.won",
      notify: "notify.internal",
    });
  });

  it("reports a failed query as an error, never as an empty funnel", async () => {
    getAutomationFunnel.mockRejectedValue(new Error("Funnel query failed: permission denied"));
    const { result } = renderHook(() =>
      useAutomationFunnel({ automationId: "a1", workspaceId: "w1", graph: GRAPH, enabled: true }),
    );

    await waitFor(() => expect(result.current.error).toContain("permission denied"));
    expect(result.current.funnel).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it("does not set state after the panel closes mid-flight", async () => {
    let reject: (e: Error) => void = () => {};
    getAutomationFunnel.mockImplementation(
      () => new Promise((_resolve, rej) => { reject = rej; }),
    );
    const { result, unmount } = renderHook(() =>
      useAutomationFunnel({ automationId: "a1", workspaceId: "w1", graph: GRAPH, enabled: true }),
    );
    unmount();
    reject(new Error("late failure"));
    await Promise.resolve();
    expect(result.current.error).toBeNull();
  });
});
