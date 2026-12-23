import * as React from "react";
import * as Icons from "lucide-react";
import {
  AlertCircle,
  AlertTriangle,
  Braces,
  Check,
  ChevronDown,
  Copy,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { NODE_REGISTRY_BY_TYPE, type FieldSchema } from "@/lib/workflows/node-registry";
import type { ValidationIssue } from "@/lib/workflows/validation";
import type { WorkflowNode } from "@/lib/workflows/types";
import { VariableCatalogTabs } from "../variable-picker";
import { useAiProviderOptions } from "@/hooks/use-ai-settings";
import { readActiveWorkspaceId } from "@/lib/tenant/active-tenant";
import { ChannelIcon } from "@/components/app/inbox/channel-icon";
import { nodeChannel } from "./node-channel";
import { PICKER_KINDS, REFERENCE_VARIABLE_HINTS, useReferenceOptions } from "./reference-options";
import {
  adaptSocialFieldSchema,
  applySocialFieldUpdate,
  resolveSocialPlatform,
} from "./social-field-rules";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SelectMenu } from "@/components/ui/select-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

export type UpstreamVariableGroup = {
  nodeId: string;
  label: string;
  fields: string[];
};

const KIND_BADGE_VARIANT: Record<string, "success" | "info" | "warning" | "purple"> = {
  trigger: "success",
  action: "info",
  logic: "warning",
  ai: "purple",
};

export function NodeInspector({
  node,
  onChange,
  onClose,
  onDelete,
  onDuplicate,
  issues = [],
  upstreamNodes = [],
  readOnly = false,
  readOnlyReason,
}: {
  node: WorkflowNode;
  onChange: (patch: Partial<WorkflowNode>) => void;
  onClose: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  issues?: ValidationIssue[];
  upstreamNodes?: UpstreamVariableGroup[];
  /** When true every field and destructive action is inert. */
  readOnly?: boolean;
  readOnlyReason?: string;
}) {
  const { t: tx } = useTranslation("automations");
  const [copiedToken, setCopiedToken] = React.useState<string | null>(null);
  const def = NODE_REGISTRY_BY_TYPE[node.type];
  const hasSocialChannelField = Boolean(
    def?.inputs?.some((input) => input.reference === "social_channel"),
  );
  const { data: socialChannelOptions } = useReferenceOptions(
    "social_channel",
    hasSocialChannelField,
  );
  const resolvedSocialPlatform = React.useMemo(
    () => resolveSocialPlatform(node.config, socialChannelOptions),
    [node.config, socialChannelOptions],
  );
  if (!def) return null;

  const isTrigger = def.kind === "trigger";
  const Icon =
    (def.icon &&
      (Icons as unknown as Record<string, React.ComponentType<{ className?: string }>>)[
        def.icon
      ]) ||
    Icons.Box;

  const setField = (key: string, value: unknown) =>
    onChange({
      config: applySocialFieldUpdate(node.config, key, value, def.inputs, socialChannelOptions),
    });

  const retryCfg = (
    node.config?.retry && typeof node.config.retry === "object" ? node.config.retry : {}
  ) as { attempts?: number };
  const timeoutSec =
    typeof node.config?.timeout_ms === "number" && Number.isFinite(node.config.timeout_ms)
      ? Math.round(node.config.timeout_ms / 1000)
      : "";

  const outputKeys = Object.keys(def.outputSchema ?? {});

  const copyToken = async (token: string) => {
    try {
      await navigator.clipboard.writeText(token);
      setCopiedToken(token);
      window.setTimeout(() => setCopiedToken(null), 1500);
    } catch {
      /* ignore clipboard unavailability */
    }
  };

  return (
    <aside className="w-[364px] max-w-full shrink-0 overflow-hidden border-l border-[var(--hairline)] bg-background flex flex-col h-full min-h-0 animate-slide-in-right">
      {/* Header */}
      <div className="p-4 border-b border-[var(--hairline)] space-y-2 shrink-0 bg-background">
        <div className="flex items-start gap-3">
          {nodeChannel(node.type) ? (
            <ChannelIcon channel={nodeChannel(node.type)} boxed className="w-10 h-10 shrink-0" />
          ) : (
            <div className="w-10 h-10 rounded-[12px] bg-[var(--brand-soft)] text-brand grid place-items-center shrink-0">
              <Icon className="w-4.5 h-4.5" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Badge variant={KIND_BADGE_VARIANT[def.kind] ?? "neutral"} size="xs">
                {def.category}
              </Badge>
              <code className="text-[11px] font-mono text-muted-foreground bg-[var(--bg-recessed)] bg-card border px-1.5 py-0.5 rounded-[6px]">
                {node.id}
              </code>
            </div>
            <div className="text-[15px] font-semibold truncate text-foreground mt-1">
              {node.label || def.label}
            </div>
          </div>
          <Button
            size="iconSM"
            variant="close"
            onClick={onClose}
            aria-label={tx("nodeInspector.closeInspector")}
          >
            <X className="w-4 h-4" />
          </Button>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">{def.description}</p>
      </div>

      {readOnly && readOnlyReason ? (
        <p
          data-testid="inspector-readonly-note"
          className="px-4 py-2.5 text-xs text-amber-700 dark:text-amber-400 bg-amber-500/10 border-b border-amber-500/30"
        >
          {readOnlyReason}
        </p>
      ) : null}

      <fieldset
        disabled={readOnly}
        className="flex-1 min-h-0 min-w-0 w-full flex flex-col disabled:opacity-100"
        aria-disabled={readOnly}
      >
        <ScrollArea
          type="hover"
          className="flex-1 min-h-0 min-w-0"
          viewportClassName="[&>div]:!block [&>div]:min-w-0"
        >
          <div className="p-4 space-y-4 min-w-0">
            {issues.length > 0 && (
              <div className="rounded-[10px] border border-rose-500/35 bg-rose-500/10 p-3 space-y-1.5">
                {issues.map((issue, idx) => (
                  <div
                    key={idx}
                    className={cn(
                      "flex items-start gap-2 text-xs leading-snug",
                      issue.level === "error"
                        ? "text-rose-700 dark:text-rose-300"
                        : "text-amber-700 dark:text-amber-300",
                    )}
                  >
                    {issue.level === "error" ? (
                      <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    )}
                    <span>{issue.message}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Step name section */}
            <div className="layer-2 p-3.5 space-y-2 min-w-0">
              <div className="text-[11px] font-semibold uppercase  text-muted-foreground">
                {tx("nodeInspector.stepIdentity")}
              </div>
              <div className="min-w-0">
                <label className="text-xs font-medium text-muted-foreground">
                  {tx("nodeInspector.label")}
                </label>
                <Input
                  value={node.label ?? ""}
                  onChange={(e) => onChange({ label: e.target.value })}
                  placeholder={def.label}
                  className="mt-1.5 w-full disabled:opacity-60 disabled:cursor-not-allowed h-9 px-3"
                />
              </div>
            </div>

            {/* Parameters section */}
            <div className="layer-2 p-3.5 space-y-3.5 min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase  text-muted-foreground">
                <SlidersHorizontal className="w-3 h-3" />
                <span>{tx("nodeInspector.configuration")}</span>
              </div>

              {(def.inputs ?? []).map((f) => {
                const adapted = adaptSocialFieldSchema(f, node.config, resolvedSocialPlatform);
                return (
                  <FieldEditor
                    key={adapted.key}
                    field={adapted}
                    value={node.config?.[adapted.key]}
                    onChange={(v) => setField(adapted.key, v)}
                    upstreamNodes={upstreamNodes}
                    disabled={readOnly}
                  />
                );
              })}

              {(def.inputs?.length ?? 0) === 0 && (
                <div className="text-xs text-muted-foreground italic py-1">
                  {tx("nodeInspector.noConfigurationForThisNode")}
                </div>
              )}
            </div>

            {/* Step outputs preview */}
            {outputKeys.length > 0 && (
              <div className="layer-2 p-3.5 space-y-2">
                <div className="text-[11px] font-semibold uppercase  text-muted-foreground">
                  {tx("nodeInspector.outputsTitle")}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {outputKeys.map((k) => {
                    const token = `{{${node.id}.${k}}}`;
                    const isCopied = copiedToken === token;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => void copyToken(token)}
                        title={token}
                        className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-recessed)] bg-card border hover:bg-[var(--brand-soft)] px-2.5 py-1 text-[11px] font-mono text-foreground hover:text-brand transition-colors"
                      >
                        <span>{token}</span>
                        {isCopied ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-2.5 h-2.5 opacity-60" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Execution options (retries + timeout supported by engine.server.ts) */}
            {!isTrigger && (
              <details className="layer-2 overflow-hidden">
                <summary className="px-3.5 py-2.5 text-xs font-semibold text-muted-foreground cursor-pointer select-none flex items-center justify-between hover:bg-[var(--bg-row-hover)] transition-colors">
                  <span>{tx("nodeInspector.executionOptions")}</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </summary>
                <div className="px-3.5 pb-3.5 pt-2.5 space-y-3 border-t border-[var(--hairline)]">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">
                      {tx("nodeInspector.retryAttempts")}
                    </label>
                    <Input
                      type="number"
                      min={1}
                      max={5}
                      value={retryCfg.attempts ?? ""}
                      placeholder="1"
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        const val =
                          raw === "" ? undefined : Math.min(5, Math.max(1, Number(raw) || 1));
                        setField(
                          "retry",
                          val === undefined ? undefined : { ...retryCfg, attempts: val },
                        );
                      }}
                      className="mt-1.5 w-full h-9 px-3"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground">
                      {tx("nodeInspector.timeoutSeconds")}
                    </label>
                    <Input
                      type="number"
                      min={1}
                      max={60}
                      value={timeoutSec}
                      placeholder="30"
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        const sec =
                          raw === "" ? undefined : Math.min(60, Math.max(1, Number(raw) || 30));
                        setField("timeout_ms", sec === undefined ? undefined : sec * 1000);
                      }}
                      className="mt-1.5 w-full h-9 px-3"
                    />
                  </div>
                </div>
              </details>
            )}
          </div>
        </ScrollArea>

        <div className="p-3.5 border-t border-[var(--hairline)] flex gap-2 shrink-0 bg-background">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onDuplicate}
            title={readOnly ? readOnlyReason : undefined}
            className="flex-1 rounded-full"
          >
            <Copy className="w-3.5 h-3.5" /> {tx("nodeInspector.duplicate")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={onDelete}
            title={readOnly ? readOnlyReason : undefined}
            className="flex-1 rounded-full bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 hover:text-rose-700 dark:text-rose-400"
          >
            <Trash2 className="w-3.5 h-3.5" /> {tx("nodeInspector.delete")}
          </Button>
        </div>
      </fieldset>
    </aside>
  );
}

function VariableInserter({
  upstreamNodes,
  onInsert,
  disabled,
}: {
  upstreamNodes: UpstreamVariableGroup[];
  onInsert: (token: string) => void;
  disabled?: boolean;
}) {
  const { t: tx } = useTranslation("automations");
  const [open, setOpen] = React.useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          title={tx("nodeInspector.insertVariable")}
          aria-label={tx("nodeInspector.insertVariable")}
          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium bg-[var(--brand-soft)] text-brand hover:bg-[var(--brand-soft-strong)] transition-colors disabled:opacity-40"
        >
          <Braces className="w-3 h-3" />
          <span>{"{{…}}"}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[460px] max-w-[92vw] p-3">
        <VariableCatalogTabs
          mode="insert"
          upstreamNodes={upstreamNodes}
          maxHeightClassName="max-h-64"
          onSelect={(token) => {
            onInsert(token);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

function ReferenceSelect({
  kind,
  value,
  onChange,
  className,
}: {
  kind: string;
  value: string;
  onChange: (v: string) => void;
  className: string;
}) {
  const { t: tx } = useTranslation("automations");
  const { data: options, isLoading } = useReferenceOptions(kind, true);
  const hints = REFERENCE_VARIABLE_HINTS[kind] ?? [];
  const isDynamic = value.includes("{{") || value.includes("${");
  const known = hints.includes(value) || (options?.some((o) => o.value === value) ?? false);
  return (
    <SelectMenu
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={className}
      disabled={isLoading}
    >
      <option value="">
        {isLoading ? tx("nodeInspector.loading") : tx("nodeInspector.selectOption")}
      </option>
      {hints.map((token) => (
        <option key={token} value={token}>
          {token}
        </option>
      ))}
      {value && !known && (
        <option value={value}>
          {isDynamic ? value : `${tx("referenceSelect.unknownItem")}${value.slice(0, 8)})`}
        </option>
      )}
      {(options ?? []).map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </SelectMenu>
  );
}

function ModelSelectField({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  className: string;
}) {
  const { t: tx } = useTranslation("automations");
  const workspaceId = readActiveWorkspaceId() ?? "";
  const { data: providers, isLoading } = useAiProviderOptions(workspaceId || undefined);
  const groups = React.useMemo(() => {
    const seen = new Set<string>();
    const out: Array<{ id: string; name: string; models: Array<{ id: string; label: string }> }> =
      [];
    for (const p of providers ?? []) {
      const uniqueModels = p.models.filter((m) => {
        if (seen.has(m.id)) return false;
        seen.add(m.id);
        return true;
      });
      if (uniqueModels.length > 0) {
        out.push({ id: p.id, name: p.name, models: uniqueModels });
      }
    }
    return out;
  }, [providers]);
  const known = groups.some((p) => p.models.some((m) => m.id === value));
  return (
    <SelectMenu
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={className}
      disabled={isLoading}
    >
      <option value="">
        {isLoading ? tx("nodeInspector.loading") : tx("nodeInspector.workspaceDefault")}
      </option>
      {value && !known && (
        <option value={value}>{tx("modelSelectField.unavailable", { value })}</option>
      )}
      {groups.map((p) => (
        <optgroup key={p.id} label={p.name}>
          {p.models.map((m) => (
            <option key={`${p.id}:${m.id}`} value={m.id}>
              {m.label}
            </option>
          ))}
        </optgroup>
      ))}
    </SelectMenu>
  );
}

function FieldEditor({
  field,
  value,
  onChange,
  upstreamNodes,
  disabled,
}: {
  field: FieldSchema;
  value: unknown;
  onChange: (v: unknown) => void;
  upstreamNodes: UpstreamVariableGroup[];
  disabled?: boolean;
}) {
  const { t: tx } = useTranslation("automations");
  const cls = "mt-1.5 w-full min-w-0 h-9 px-3";
  const str = value == null ? "" : String(value);
  const supportsVariables =
    field.type === "text" ||
    field.type === "textarea" ||
    field.type === "json" ||
    field.type === "reference";

  const appendVariable = (token: string) => {
    if (field.type === "reference") {
      onChange(token);
      return;
    }
    const next = str ? (/\s$/.test(str) ? `${str}${token}` : `${str} ${token}`) : token;
    onChange(next);
  };

  const labelRow = (
    <div className="flex items-center justify-between gap-2">
      <label className="text-xs font-medium text-muted-foreground flex items-center gap-1 min-w-0">
        <span className="truncate">{field.label}</span>
        {field.required && <span className="text-rose-500">*</span>}
      </label>
      {supportsVariables && (
        <VariableInserter
          upstreamNodes={upstreamNodes}
          onInsert={appendVariable}
          disabled={disabled}
        />
      )}
    </div>
  );

  const control = (() => {
    switch (field.type) {
      case "textarea":
      case "json":
        return (
          <Textarea
            value={str}
            onChange={(e) => onChange(e.target.value)}
            placeholder={field.placeholder}
            rows={field.type === "json" ? 5 : 3}
            className="mt-1.5 w-full px-3 py-2 font-mono resize-y text-xs"
          />
        );
      case "number":
        return (
          <Input
            type="number"
            value={str}
            onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))}
            placeholder={field.placeholder}
            className={cls}
          />
        );
      case "boolean": {
        const checkboxId = `wf-field-${field.key}`;
        return (
          <label
            htmlFor={checkboxId}
            className="mt-1.5 inline-flex items-center gap-2 text-base cursor-pointer select-none"
          >
            <Checkbox
              id={checkboxId}
              checked={Boolean(value)}
              onCheckedChange={(v) => onChange(v === true)}
            />
            <span>{field.helpText ?? tx("nodeInspector.enabledFallback")}</span>
          </label>
        );
      }
      case "reference":
        if (field.reference && PICKER_KINDS.has(field.reference)) {
          return (
            <ReferenceSelect
              kind={field.reference}
              value={str}
              onChange={onChange}
              className={cls}
            />
          );
        }
        return (
          <Input
            value={str}
            onChange={(e) => onChange(e.target.value)}
            placeholder={field.placeholder ?? "ID"}
            className={cls}
          />
        );
      case "model":
        return <ModelSelectField value={str} onChange={onChange} className={cls} />;
      case "select": {
        const known = field.options?.some((o) => o.value === str) ?? true;
        return (
          <SelectMenu value={str} onChange={(e) => onChange(e.target.value)} className={cls}>
            <option value="">{tx("fieldEditor.select")}</option>
            {str && !known && <option value={str}>{str}</option>}
            {field.options?.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </SelectMenu>
        );
      }
      default:
        return (
          <Input
            value={str}
            onChange={(e) => onChange(e.target.value)}
            placeholder={field.placeholder}
            className={cls}
          />
        );
    }
  })();

  return (
    <div className="min-w-0">
      {labelRow}
      {control}
      {field.helpText && field.type !== "boolean" && (
        <div className="mt-1.5 text-[11.5px] text-muted-foreground leading-snug">
          {field.helpText}
        </div>
      )}
    </div>
  );
}
