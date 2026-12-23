import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Play, CheckCircle2, AlertTriangle, ExternalLink } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { runIntegrationActionFn } from "@/lib/integrations/actions.functions";
import type { IntegrationProvider } from "@/lib/integrations/core";

type Capability = IntegrationProvider["capabilities"][number];
type Field = NonNullable<Capability["inputs"]>[number];

/** Providers whose actions run on server-held credentials (no client config needed). */
export const RUNNABLE_PROVIDERS = new Set([
  "google-workspace",
  "google-calendar",
  "google-drive",
  "google-contacts",
]);

const isDateField = (f: Field) => /iso|date\/time/i.test(f.label) || /^(start|end)$/.test(f.key);
const isLongField = (f: Field) =>
  f.type === "json" || /^(body|message|html|description)$/i.test(f.key);

function toValue(f: Field, raw: string): unknown {
  if (raw === "") return undefined;
  if (f.type === "number") return Number(raw);
  if (f.type === "boolean") return raw === "true";
  if (f.type === "json") return JSON.parse(raw);
  if (isDateField(f)) return new Date(raw).toISOString();
  return raw;
}

type Row = { label: string; href?: string };

/** Turn a Google API response into a short human list. */
function summarize(data: string | null | undefined): Row[] {
  if (!data) return [];
  try {
    const j = JSON.parse(data) as Record<string, unknown>;
    const list = (j.files ?? j.items ?? j.connections) as
      Array<Record<string, unknown>> | undefined;
    if (Array.isArray(list))
      return list.slice(0, 25).map((x) => ({
        label: String(
          x.name ??
            x.summary ??
            (x.names as Array<{ displayName?: string }> | undefined)?.[0]?.displayName ??
            x.id ??
            "Item",
        ),
        href: (x.webViewLink ?? x.htmlLink) as string | undefined,
      }));
    const href = (j.htmlLink ?? j.webViewLink) as string | undefined;
    const label = String(j.summary ?? j.name ?? (j.id ? `ID ${j.id}` : ""));
    return label ? [{ label, href }] : [];
  } catch {
    return [];
  }
}

export function RunActionDialog({
  provider,
  capability,
  onOpenChange,
}: {
  provider: IntegrationProvider;
  capability: Capability | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { active } = useCurrentWorkspace();
  const run = useServerFn(runIntegrationActionFn);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; error?: string; rows: Row[] } | null>(null);

  useEffect(() => {
    setValues({});
    setResult(null);
  }, [capability?.id]);

  const fields = capability?.inputs ?? [];
  const missing = fields.some((f) => f.required && !values[f.key]?.trim());

  async function submit() {
    if (!capability || !active?.id) return;
    setBusy(true);
    setResult(null);
    try {
      const input: Record<string, unknown> = {};
      for (const f of fields) {
        const v = toValue(f, values[f.key] ?? "");
        if (v !== undefined) input[f.key] = v;
      }
      const res = await run({
        data: {
          providerId: provider.id,
          capabilityId: capability.id,
          workspaceId: active.id,
          input,
        },
      });
      setResult({ ok: res.ok, error: res.error, rows: res.ok ? summarize(res.data) : [] });
    } catch (e) {
      setResult({ ok: false, error: e instanceof Error ? e.message : "Action failed", rows: [] });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={!!capability} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{capability?.label}</DialogTitle>
          <DialogDescription>Runs now with your {provider.name} connection.</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {fields.map((f) => (
            <div key={f.key} className="space-y-1.5">
              <Label htmlFor={`act-${f.key}`}>
                {f.label.replace(/\s*\(ISO.*\)$/i, "")}
                {f.required && <span className="text-destructive"> *</span>}
              </Label>
              {isLongField(f) ? (
                <Textarea
                  id={`act-${f.key}`}
                  rows={4}
                  value={values[f.key] ?? ""}
                  onChange={(e) => setValues((s) => ({ ...s, [f.key]: e.target.value }))}
                />
              ) : (
                <Input
                  id={`act-${f.key}`}
                  type={isDateField(f) ? "datetime-local" : f.type === "number" ? "number" : "text"}
                  value={values[f.key] ?? ""}
                  onChange={(e) => setValues((s) => ({ ...s, [f.key]: e.target.value }))}
                />
              )}
            </div>
          ))}
          {fields.length === 0 && <p className="text-sm text-muted-foreground">No input needed.</p>}

          {result && (
            <div
              className={
                result.ok
                  ? "rounded-control border border-success/30 bg-success/5 p-3 text-sm"
                  : "rounded-control border border-destructive/30 bg-destructive/5 p-3 text-sm"
              }
              role="status"
            >
              <div className="flex items-center gap-2 font-medium">
                {result.ok ? (
                  <CheckCircle2 className="h-4 w-4 text-success" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-destructive" />
                )}
                {result.ok ? "Done" : "Didn't work"}
              </div>
              {!result.ok && <p className="mt-1 text-muted-foreground">{result.error}</p>}
              {result.ok && result.rows.length > 0 && (
                <ul className="mt-2 max-h-48 space-y-1 overflow-auto">
                  {result.rows.map((r, i) => (
                    <li key={i} className="flex items-center gap-1.5 truncate">
                      {r.href ? (
                        <a
                          href={r.href}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 truncate text-primary hover:underline"
                        >
                          {r.label} <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      ) : (
                        <span className="truncate">{r.label}</span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {result.ok && result.rows.length === 0 && (
                <p className="mt-1 text-muted-foreground">Nothing to show.</p>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button onClick={submit} disabled={busy || missing || !active?.id}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            Run
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
