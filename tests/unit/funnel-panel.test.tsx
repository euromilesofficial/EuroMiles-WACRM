/**
 * Funnel panel — DOM assertions, not eyeballing.
 *
 * This sandbox cannot render a browser, so the panel is verified two ways that do
 * not need one: the arithmetic is tested as a pure function, and the component is
 * rendered with @testing-library into jsdom and asserted on its DOM — row order,
 * the numbers a person reads, the zero rows that must not be hidden, and the
 * failure states that must say what went wrong.
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { FunnelPanel } from "@/components/app/automations/builder/funnel-panel";
import { buildFunnelView, type FunnelData } from "@/lib/workflows/funnel-view";

const node = (
  nodeId: string,
  reached: number,
  overrides: Partial<FunnelData["nodes"][number]> = {},
): FunnelData["nodes"][number] => ({
  nodeId,
  nodeType: `action.${nodeId}`,
  reached,
  completed: reached,
  failed: 0,
  pending: 0,
  avgDurationMs: 12,
  p95DurationMs: 30,
  lastSeenAt: "2026-11-30T10:00:00.000Z",
  dropOff: 0,
  ...overrides,
});

/** trigger 120 → notify 120 → task 90 (30 lost) → email 0 (never reached). */
const FUNNEL: FunnelData = {
  automationId: "a1",
  totals: { reachedTrigger: 120, completed: 2, failed: 1 },
  nodes: [
    node("trigger", 120, { dropOff: 0 }),
    node("notify", 120, { dropOff: 0, failed: 2 }),
    node("task", 90, { dropOff: 30 }),
    node("email", 0, { dropOff: 90, avgDurationMs: null, lastSeenAt: null }),
  ],
};

const LABELS = { trigger: "deal.won", notify: "notify.internal", task: "task.create", email: "email.send" };

describe("buildFunnelView", () => {
  it("computes percentages against the trigger, not the previous node", () => {
    const view = buildFunnelView(FUNNEL, LABELS);
    expect(view.rows.map((r) => r.pctOfTrigger)).toEqual([100, 100, 75, 0]);
  });

  it("marks unreached nodes and summarises where runs stopped", () => {
    const view = buildFunnelView(FUNNEL, LABELS);
    expect(view.rows[3].unreached).toBe(true);
    expect(view.headline).toEqual({
      runs: 120,
      deepestReachedLabel: "task.create",
      failedNodes: 1,
      lost: 30,
    });
    expect(view.empty).toBe(false);
  });

  it("treats an automation with no runs as empty rather than all-zero", () => {
    const view = buildFunnelView(
      { automationId: "a2", totals: { reachedTrigger: 0, completed: 0, failed: 0 }, nodes: [node("t", 0)] },
      {},
    );
    expect(view.empty).toBe(true);
  });
});

describe("<FunnelPanel />", () => {
  it("renders one row per node, in run order", () => {
    render(<FunnelPanel funnel={FUNNEL} labels={LABELS} onClose={() => {}} />);
    const rows = within(screen.getByTestId("funnel-rows")).getAllByRole("listitem");
    expect(rows).toHaveLength(4);
    expect(rows.map((r) => r.getAttribute("data-testid"))).toEqual([
      "funnel-row-trigger",
      "funnel-row-notify",
      "funnel-row-task",
      "funnel-row-email",
    ]);
  });

  it("shows the numbers a person came for", () => {
    render(<FunnelPanel funnel={FUNNEL} labels={LABELS} onClose={() => {}} />);
    expect(screen.getByTestId("funnel-runs")).toHaveTextContent("120");
    expect(screen.getByTestId("funnel-deepest")).toHaveTextContent("task.create");
    expect(screen.getByTestId("funnel-lost")).toHaveTextContent("30");
    expect(screen.getByTestId("funnel-dropoff-task")).toHaveTextContent("30 runs stopped before this step");
  });

  it("keeps a never-reached node as a visible row of zeros", () => {
    render(<FunnelPanel funnel={FUNNEL} labels={LABELS} onClose={() => {}} />);
    const email = screen.getByTestId("funnel-row-email");
    expect(email.getAttribute("data-unreached")).toBe("true");
    expect(email).toHaveTextContent("0 runs · 0%");
    expect(screen.getByTestId("funnel-dropoff-email")).toHaveTextContent("never reached");
    // A zero-width bar, not a hidden one: the row still shows where it would go.
    expect(screen.getByTestId("funnel-bar-email")).toHaveStyle({ width: "0%" });
  });

  it("flags failures and summarises them", () => {
    render(<FunnelPanel funnel={FUNNEL} labels={LABELS} onClose={() => {}} />);
    expect(screen.getByTestId("funnel-row-notify").getAttribute("data-failed")).toBe("true");
    expect(screen.getByTestId("funnel-failed-summary")).toHaveTextContent("1 node has recorded failures.");
  });

  it("falls back to the node type when no label is supplied", () => {
    render(<FunnelPanel funnel={FUNNEL} onClose={() => {}} />);
    expect(screen.getByTestId("funnel-row-task")).toHaveTextContent("action.task");
  });

  it("says 'counting' while loading, and 'no runs' only when there really are none", () => {
    const { rerender } = render(<FunnelPanel funnel={null} loading onClose={() => {}} />);
    expect(screen.getByTestId("funnel-loading")).toBeTruthy();

    rerender(<FunnelPanel funnel={FUNNEL} loading={false} onClose={() => {}} />);
    expect(screen.queryByTestId("funnel-empty")).toBeNull();

    const empty: FunnelData = {
      automationId: "a3",
      totals: { reachedTrigger: 0, completed: 0, failed: 0 },
      nodes: [node("t", 0)],
    };
    rerender(<FunnelPanel funnel={empty} onClose={() => {}} />);
    expect(screen.getByTestId("funnel-empty")).toBeTruthy();
  });

  it("shows the error instead of an empty panel when the query fails", () => {
    render(<FunnelPanel funnel={null} error="Funnel query failed: permission denied" onClose={() => {}} />);
    expect(screen.getByRole("alert")).toHaveTextContent("permission denied");
    expect(screen.queryByTestId("funnel-empty")).toBeNull();
  });

  it("closes", () => {
    const onClose = vi.fn();
    render(<FunnelPanel funnel={FUNNEL} labels={LABELS} onClose={onClose} />);
    screen.getByRole("button", { name: /close run funnel/i }).click();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
