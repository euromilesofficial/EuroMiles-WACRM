/**
 * Loads the per-node funnel for one automation.
 *
 * Kept out of the panel so the panel stays renderable in a test with fixture data
 * — the fetch is the part that needs a database, and the panel is the part a
 * person reads.
 */
import * as React from "react";
import { supabase } from "@/integrations/supabase/client";
import { getAutomationFunnel, type AutomationFunnel } from "@/lib/workflows/funnel.server";
import type { WorkflowGraph } from "@/lib/workflows/types";
import type { SupabaseLike } from "@/lib/workflows/engine.server";
import { nodeLabels } from "@/lib/workflows/funnel-view";

export function useAutomationFunnel(params: {
  automationId: string | null | undefined;
  workspaceId: string | null | undefined;
  graph?: WorkflowGraph | null;
  enabled: boolean;
  days?: number;
}): {
  funnel: AutomationFunnel | null;
  /** node id → node type, for the fallback label; the panel takes real labels when it has them. */
  labels: Record<string, string>;
  loading: boolean;
  error: string | null;
} {
  const { automationId, workspaceId, graph, enabled, days = 30 } = params;
  const [funnel, setFunnel] = React.useState<AutomationFunnel | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // The graph object is rebuilt on every render; key the effect on its shape, not
  // its identity, or the panel refetches forever.
  const graphKey = React.useMemo(
    () => (graph?.nodes ?? []).map((n) => `${n.id}:${n.type}`).join("|"),
    [graph],
  );

  React.useEffect(() => {
    if (!enabled || !automationId || !workspaceId) return;
    let cancelled = false;

    setLoading(true);
    setError(null);
    getAutomationFunnel(supabase as unknown as SupabaseLike, {
      workspaceId,
      automationId,
      graph,
      since: new Date(Date.now() - days * 86_400_000),
    })
      .then((result) => {
        if (!cancelled) setFunnel(result);
      })
      .catch((err: unknown) => {
        // A funnel that cannot load must say so: an empty panel reads as "nothing
        // ran", which is a different and much worse answer.
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- graphKey stands in for graph
  }, [enabled, automationId, workspaceId, days, graphKey]);

  const labels = React.useMemo(() => nodeLabels(graph), [graphKey]); // eslint-disable-line react-hooks/exhaustive-deps -- graphKey stands in for graph

  return { funnel, labels, loading, error };
}
