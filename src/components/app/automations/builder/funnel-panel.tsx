import * as React from "react";
import { AlertTriangle, Loader2, X } from "lucide-react";
import {
  buildFunnelView,
  type FunnelData,
  type FunnelRow,
} from "@/lib/workflows/funnel-view";

/**
 * Per-node funnel panel.
 *
 * Reads the aggregate from `20261128200000_workflow_node_funnel.sql` (through
 * `useAutomationFunnel`) and answers the question a builder actually asks: *where
 * did my runs stop?* Rows are in graph run order, so the first row that drops is
 * the step to look at — that is why an unreached node is rendered as a row of
 * zeros rather than hidden.
 *
 * Deliberately dumb: no fetching, no graph walking, no arithmetic. Everything
 * except painting lives in `funnel-view.ts`, because this sandbox cannot render a
 * browser and a component that can only be verified by eye is a component nobody
 * verifies. The DOM assertions in `tests/unit/funnel-panel.test.tsx` pin the
 * structure and the numbers.
 */
export function FunnelPanel({
  funnel,
  loading,
  error,
  labels,
  days = 30,
  onClose,
}: {
  funnel: FunnelData | null;
  loading?: boolean;
  error?: string | null;
  /** node id → human label; falls back to the node type. */
  labels?: Record<string, string>;
  days?: number;
  onClose: () => void;
}) {
  const view = React.useMemo(
    () => (funnel ? buildFunnelView(funnel, labels ?? {}) : null),
    [funnel, labels],
  );

  return (
    <aside
      aria-label="Run funnel"
      data-testid="funnel-panel"
      className="absolute right-3 top-3 z-20 w-[360px] max-w-[calc(100%-1.5rem)] rounded-control border border-border bg-surface shadow-lg"
    >
      <header className="flex items-center justify-between border-b border-border px-3 py-2">
        <div>
          <h2 className="text-sm font-semibold">Run funnel</h2>
          <p className="text-[11px] text-muted-foreground">
            Last {days} days · per node, in run order
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close run funnel"
          className="rounded-control p-1 text-muted-foreground hover:bg-muted"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </header>

      {loading ? (
        <div
          data-testid="funnel-loading"
          className="flex items-center gap-2 px-3 py-6 text-xs text-muted-foreground"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Counting runs…
        </div>
      ) : error ? (
        <div
          data-testid="funnel-error"
          role="alert"
          className="flex items-start gap-2 px-3 py-4 text-xs text-rose-600"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : !view || view.empty ? (
        <div data-testid="funnel-empty" className="px-3 py-6 text-xs text-muted-foreground">
          No runs in this window yet. Publish the workflow, or widen the window.
        </div>
      ) : (
        <>
          <div
            data-testid="funnel-headline"
            className="grid grid-cols-3 gap-2 border-b border-border px-3 py-2 text-center"
          >
            <Stat label="Runs" value={String(view.headline.runs)} testId="funnel-runs" />
            <Stat
              label="Deepest step"
              value={view.headline.deepestReachedLabel}
              testId="funnel-deepest"
              small
            />
            <Stat
              label="Stopped early"
              value={String(view.headline.lost)}
              testId="funnel-lost"
              tone={view.headline.lost > 0 ? "warn" : undefined}
            />
          </div>

          <ol data-testid="funnel-rows" className="max-h-[60vh] overflow-auto px-2 py-1">
            {view.rows.map((row) => (
              <FunnelRowView key={row.nodeId} row={row} />
            ))}
          </ol>

          {view.headline.failedNodes > 0 && (
            <p
              data-testid="funnel-failed-summary"
              className="border-t border-border px-3 py-2 text-[11px] text-rose-600"
            >
              {view.headline.failedNodes}{" "}
              {view.headline.failedNodes === 1 ? "node has" : "nodes have"} recorded failures.
            </p>
          )}
        </>
      )}
    </aside>
  );
}

function Stat({
  label,
  value,
  testId,
  small,
  tone,
}: {
  label: string;
  value: string;
  testId: string;
  small?: boolean;
  tone?: "warn";
}) {
  return (
    <div>
      <div
        data-testid={testId}
        className={[
          "truncate font-semibold",
          small ? "text-[11px]" : "text-base",
          tone === "warn" ? "text-amber-600" : "",
        ].join(" ")}
        title={value}
      >
        {value}
      </div>
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
    </div>
  );
}

function FunnelRowView({ row }: { row: FunnelRow }) {
  return (
    <li
      data-testid={`funnel-row-${row.nodeId}`}
      data-unreached={row.unreached ? "true" : "false"}
      data-failed={row.failed > 0 ? "true" : "false"}
      className={[
        "rounded-control px-2 py-1.5",
        row.unreached ? "opacity-60" : "",
        row.failed > 0 ? "bg-rose-500/5" : "",
      ].join(" ")}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate text-xs font-medium" title={row.nodeType}>
          {row.label}
        </span>
        <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
          {row.reached} {row.reached === 1 ? "run" : "runs"} · {row.pctOfTrigger}%
        </span>
      </div>

      {/* Bar length is the share of trigger runs that made it this far. */}
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          data-testid={`funnel-bar-${row.nodeId}`}
          className={row.failed > 0 ? "h-full bg-rose-500" : "h-full bg-emerald-500"}
          style={{ width: `${Math.max(row.reached > 0 ? 4 : 0, row.pctOfTrigger)}%` }}
        />
      </div>

      <div className="mt-0.5 flex items-center justify-between text-[10px] text-muted-foreground">
        <span data-testid={`funnel-dropoff-${row.nodeId}`}>
          {row.unreached ? "never reached" : row.dropOffLabel}
        </span>
        <span className="tabular-nums">
          {row.failed > 0 ? `${row.failed} failed · ` : ""}
          {row.avgDurationMs === null ? "—" : `${row.avgDurationMs} ms avg`}
        </span>
      </div>
    </li>
  );
}
