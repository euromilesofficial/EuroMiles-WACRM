import * as React from "react";
import { Handle, Position, type NodeProps } from "reactflow";
import * as Icons from "lucide-react";
import { NODE_REGISTRY_BY_TYPE, type FieldSchema } from "@/lib/workflows/node-registry";
import { getNodeOutputBranches } from "@/lib/workflows/node-branches";
import { ChannelIcon } from "@/components/app/inbox/channel-icon";
import { nodeChannel } from "./node-channel";
import { PICKER_KINDS, useReferenceOptions } from "./reference-options";
import { useBuilderActions } from "./builder-actions-context";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

export type WFNodeData = {
  type: string;
  label?: string;
  config: Record<string, unknown>;
  hasError?: boolean;
};

const KIND_STYLES: Record<string, { badge: string; iconBg: string; accent: string }> = {
  trigger: {
    badge: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
    iconBg: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
    accent: "bg-emerald-500/85",
  },
  action: {
    badge: "bg-sky-500/12 text-sky-700 dark:text-sky-300",
    iconBg: "bg-sky-500/12 text-sky-600 dark:text-sky-400",
    accent: "bg-sky-500/85",
  },
  logic: {
    badge: "bg-amber-500/14 text-amber-700 dark:text-amber-300",
    iconBg: "bg-amber-500/14 text-amber-600 dark:text-amber-400",
    accent: "bg-amber-500/85",
  },
  ai: {
    badge: "bg-fuchsia-500/12 text-fuchsia-700 dark:text-fuchsia-300",
    iconBg: "bg-fuchsia-500/12 text-fuchsia-600 dark:text-fuchsia-400",
    accent: "bg-fuchsia-500/85",
  },
};

const BRANCH_TONE_PILL: Record<string, { chip: string; handle: string }> = {
  emerald: {
    chip: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
    handle: "wf-handle-true",
  },
  rose: {
    chip: "bg-rose-500/12 text-rose-700 dark:text-rose-300",
    handle: "wf-handle-false",
  },
  amber: {
    chip: "bg-amber-500/14 text-amber-700 dark:text-amber-300",
    handle: "wf-handle-amber",
  },
  sky: {
    chip: "bg-sky-500/12 text-sky-700 dark:text-sky-300",
    handle: "wf-handle-sky",
  },
  neutral: {
    chip: "bg-[var(--bg-recessed)] text-muted-foreground",
    handle: "wf-handle-neutral",
  },
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatRawFieldValue(value: unknown, field: FieldSchema): string {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object" && value !== null) {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  const str = String(value);
  if (field.type === "select" && field.options) {
    const match = field.options.find((o) => o.value === str);
    if (match) return match.label;
  }
  return str;
}

function NodeFieldPreview({ field, value }: { field: FieldSchema; value: unknown }) {
  const refKind = field.type === "reference" ? field.reference : undefined;
  const shouldResolveRef = Boolean(
    refKind && PICKER_KINDS.has(refKind) && typeof value === "string" && UUID_RE.test(value),
  );
  const { data: options } = useReferenceOptions(refKind, shouldResolveRef);

  const display = React.useMemo(() => {
    if (shouldResolveRef && typeof value === "string") {
      const found = options?.find((o) => o.value === value);
      if (found) return found.label;
      return `${value.slice(0, 8)}…`;
    }
    return formatRawFieldValue(value, field);
  }, [shouldResolveRef, options, value, field]);

  return (
    <div className="flex items-center justify-between gap-2 rounded-[9px] bg-[var(--bg-layer-2)] px-2.5 py-1.5 text-[11.5px] min-w-0">
      <span className="font-medium text-muted-foreground shrink-0">{field.label}</span>
      <span className="truncate font-semibold text-foreground/85 text-right">{display}</span>
    </div>
  );
}

export const CustomNode = React.memo(function CustomNode({
  id,
  data,
  selected,
}: NodeProps<WFNodeData>) {
  const { t } = useTranslation("automations");
  const actions = useBuilderActions();
  const def = NODE_REGISTRY_BY_TYPE[data.type];
  const Icon =
    (def?.icon &&
      (Icons as unknown as Record<string, React.ComponentType<{ className?: string }>>)[
        def.icon
      ]) ||
    Icons.Box;
  const kind = def?.kind ?? "action";
  const isTrigger = kind === "trigger";
  const tone = KIND_STYLES[kind] ?? KIND_STYLES.action;
  const branches = React.useMemo(
    () => getNodeOutputBranches(data.type, data.config),
    [data.type, data.config],
  );

  const kindLabelMap: Record<string, string> = {
    trigger: t("customNode.kindTrigger"),
    action: t("customNode.kindAction"),
    logic: t("customNode.kindLogic"),
    ai: t("customNode.kindAi"),
  };

  const previewFields = React.useMemo(
    () =>
      (def?.inputs ?? [])
        .filter((f) => {
          const v = data.config?.[f.key];
          return v !== undefined && v !== null && v !== "";
        })
        .slice(0, 2),
    [def?.inputs, data.config],
  );

  const needsRequiredSetup = Boolean(!previewFields.length && def?.inputs?.some((f) => f.required));

  return (
    <div
      className={cn(
        "group relative w-[284px] rounded-[16px] border border-[var(--hairline)] bg-background transition-all duration-200",
        "shadow-[0_3px_12px_-4px_rgba(15,23,42,0.06)]",
        "hover:shadow-[0_10px_24px_-6px_rgba(15,23,42,0.11)]",
        selected &&
          "border-[var(--brand-primary)] ring-2 ring-[var(--brand-primary)]/30 shadow-[0_12px_28px_-8px_var(--brand-shadow)]",
        data.hasError && !selected && "border-rose-400/80 ring-2 ring-rose-500/20",
      )}
    >
      {/* Floating quick action pill on hover / selection */}
      {actions && !actions.readOnly && (
        <div
          className={cn(
            "nodrag nopan absolute -top-3.5 right-3 z-10 flex items-center gap-0.5 rounded-full bg-[var(--bg-float)] px-1.5 py-0.5",
            "border border-[var(--rim-color)] shadow-md transition-opacity duration-150",
            selected
              ? "opacity-100"
              : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100",
          )}
        >
          {branches.length === 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                actions.onQuickAddFromNode(id);
              }}
              aria-label={t("customNode.addNextStep")}
              title={t("customNode.addNextStep")}
              className="h-6 w-6 rounded-full grid place-items-center text-muted-foreground hover:text-brand hover:bg-[var(--brand-soft)] transition-colors"
            >
              <Icons.Plus className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              actions.onDuplicateNode(id);
            }}
            aria-label={t("nodeInspector.duplicate")}
            title={t("nodeInspector.duplicate")}
            className="h-6 w-6 rounded-full grid place-items-center text-muted-foreground hover:text-foreground hover:bg-[var(--bg-row-hover)] transition-colors"
          >
            <Icons.Copy className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              actions.onDeleteNode(id);
            }}
            aria-label={t("nodeInspector.delete")}
            title={t("nodeInspector.delete")}
            className="h-6 w-6 rounded-full grid place-items-center text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
          >
            <Icons.Trash2 className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Top accent indicator safely inset past the 16px corner radius */}
      <div
        aria-hidden="true"
        className={cn("pointer-events-none mx-4 h-[2px] rounded-b-full", tone.accent)}
      />

      {/* Header zone */}
      <div className="flex items-start gap-3 px-3.5 pt-2.5 pb-3 border-b border-[var(--hairline)]">
        {nodeChannel(data.type) ? (
          <ChannelIcon channel={nodeChannel(data.type)} boxed className="h-10 w-10 shrink-0" />
        ) : (
          <div
            className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-[12px]", tone.iconBg)}
          >
            <Icon className="h-4.5 w-4.5" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1.5">
            <span
              className={cn(
                "inline-flex items-center rounded-full px-2 py-0.5 font-semibold uppercase text-[11px] truncate",
                tone.badge,
              )}
            >
              {kindLabelMap[kind]} · {def?.category ?? kind}
            </span>
            {data.hasError && (
              <span
                className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-rose-600 shrink-0"
                title={t("customNode.needsAttention")}
              >
                <Icons.AlertCircle className="h-3.5 w-3.5" />
              </span>
            )}
          </div>
          <div className="truncate text-base font-semibold leading-snug text-foreground mt-1">
            {data.label || def?.label || data.type}
          </div>
        </div>
      </div>

      {/* Body zone */}
      <div className="px-3.5 py-2.5 space-y-2">
        {previewFields.length > 0 && (
          <div className="space-y-1.5">
            {previewFields.map((f) => (
              <NodeFieldPreview key={f.key} field={f} value={data.config?.[f.key]} />
            ))}
          </div>
        )}

        {needsRequiredSetup && (
          <div className="flex items-center gap-1.5 rounded-[9px] border border-dashed border-amber-500/40 bg-amber-500/8 px-2.5 py-1.5 text-[11.5px] font-medium text-amber-700 dark:text-amber-300">
            <Icons.SlidersHorizontal className="w-3 h-3 shrink-0" />
            <span className="truncate">{t("customNode.clickToConfigure")}</span>
          </div>
        )}

        <div
          className="text-[11.5px] leading-snug text-muted-foreground line-clamp-2"
          title={def?.description}
        >
          {def?.description}
        </div>
      </div>

      {/* Branch output rows for conditional / router nodes */}
      {branches.length > 0 && (
        <div className="border-t border-[var(--hairline)] px-3.5 py-2 space-y-1 bg-[var(--bg-layer-1)]/55 rounded-b-[16px]">
          {branches.map((b) => {
            const style = BRANCH_TONE_PILL[b.tone] ?? BRANCH_TONE_PILL.neutral;
            return (
              <div
                key={b.id}
                className="relative flex items-center justify-end gap-1.5 py-0.5 text-[11px]"
              >
                {actions && !actions.readOnly && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      actions.onQuickAddFromNode(id, b.id);
                    }}
                    title={t("customNode.addNextStep")}
                    aria-label={t("customNode.addNextStep")}
                    className="nodrag nopan opacity-0 group-hover:opacity-100 h-5 w-5 rounded-full grid place-items-center text-muted-foreground hover:text-brand hover:bg-[var(--brand-soft)] transition-all"
                  >
                    <Icons.Plus className="w-3 h-3" />
                  </button>
                )}
                <span className={cn("rounded-full px-2.5 py-0.5 font-semibold", style.chip)}>
                  {b.label}
                </span>
                <Handle
                  type="source"
                  id={b.id}
                  position={Position.Right}
                  className={style.handle}
                  style={{ right: -20, top: "50%", transform: "translateY(-50%)" }}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Target handle (non-triggers) */}
      {!isTrigger && <Handle type="target" position={Position.Left} style={{ left: -6 }} />}

      {/* Single default source handle (non-branching nodes) */}
      {branches.length === 0 && (
        <Handle type="source" position={Position.Right} style={{ right: -6 }} />
      )}
    </div>
  );
});
