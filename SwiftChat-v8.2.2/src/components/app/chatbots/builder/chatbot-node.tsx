import * as React from "react";
import { Handle, Position, type NodeProps } from "reactflow";
import { NODE_DEF_BY_TYPE, type ChatbotNodeType, type NodeKind } from "@/lib/chatbots/flow-types";
import { useChatbotBuilderActions } from "./chatbot-actions-context";
import { AlertCircle, Copy, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

export type ChatbotNodeData = {
  type: ChatbotNodeType;
  label?: string;
  config: Record<string, unknown>;
  hasError?: boolean;
  selected?: boolean;
};

const KIND_ACCENT: Record<NodeKind, string> = {
  trigger: "bg-emerald-500/85",
  message: "bg-sky-500/85",
  input: "bg-violet-500/85",
  logic: "bg-amber-500/85",
  ai: "bg-fuchsia-500/85",
  action: "bg-orange-500/85",
  terminal: "bg-rose-500/85",
};

const KIND_BADGE: Record<NodeKind, { cls: string; label: string }> = {
  trigger: { cls: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300", label: "Trigger" },
  message: { cls: "bg-sky-500/12 text-sky-700 dark:text-sky-300", label: "Message" },
  input: { cls: "bg-violet-500/12 text-violet-700 dark:text-violet-300", label: "Input" },
  logic: { cls: "bg-amber-500/14 text-amber-700 dark:text-amber-300", label: "Logic" },
  ai: { cls: "bg-fuchsia-500/12 text-fuchsia-700 dark:text-fuchsia-300", label: "AI" },
  action: { cls: "bg-orange-500/12 text-orange-700 dark:text-orange-300", label: "Action" },
  terminal: { cls: "bg-rose-500/12 text-rose-700 dark:text-rose-300", label: "Terminal" },
};

function previewText(type: ChatbotNodeType, config: Record<string, unknown>): string | null {
  switch (type) {
    case "message":
    case "question":
    case "button":
    case "quick_reply":
      return (config.text as string) ?? null;
    case "condition":
      return `${config.variable || "variable"} ${config.operator ?? "equals"} ${
        config.operator === "exists"
          ? ""
          : config.value !== undefined && config.value !== ""
            ? `"${config.value}"`
            : '""'
      }`.trim();
    case "delay":
      return `Wait ${Number(config.seconds ?? 0)}s before next step`;
    case "webhook":
      return `${config.method ?? "POST"} ${config.url || "https://…"}`;
    case "ai":
      return (config.prompt as string) ?? null;
    case "transfer":
      return config.team ? `Route to ${config.team}` : "Assign to next available agent";
    case "start":
      return "Conversation entry point";
    case "end":
      return "Close conversation";
    default:
      return null;
  }
}

export const ChatbotFlowNode = React.memo(function ChatbotFlowNode(
  props: NodeProps<ChatbotNodeData>,
) {
  const { t } = useTranslation("chatbots");
  const { id, data, selected } = props;
  const actions = useChatbotBuilderActions();
  const def = NODE_DEF_BY_TYPE[data.type];
  if (!def) return null;
  const Icon = def.icon;
  const p = previewText(data.type, data.config);
  const kindBadge = KIND_BADGE[def.kind];
  const topAccent = KIND_ACCENT[def.kind];
  const showTarget = def.kind !== "trigger";
  const showSource = def.kind !== "terminal";

  const choiceList: string[] =
    data.type === "button" && Array.isArray(data.config.buttons)
      ? (data.config.buttons as string[]).filter((x) => typeof x === "string")
      : data.type === "quick_reply" && Array.isArray(data.config.replies)
        ? (data.config.replies as string[]).filter((x) => typeof x === "string")
        : [];
  const formFields =
    data.type === "form" && Array.isArray(data.config.fields)
      ? (data.config.fields as { label?: string; key?: string; type?: string }[])
      : [];

  const hasPerBranchHandles =
    data.type === "condition" ||
    ((data.type === "button" || data.type === "quick_reply") && choiceList.length > 0);

  return (
    <div
      className={cn(
        "group relative w-[272px] rounded-[16px] border border-[var(--hairline)] bg-background transition-all duration-200",
        "shadow-[0_3px_12px_-4px_rgba(15,23,42,0.06)] hover:shadow-[0_10px_24px_-6px_rgba(15,23,42,0.11)]",
        selected &&
          "border-[var(--brand-primary)] ring-2 ring-[var(--brand-primary)]/30 shadow-[0_12px_28px_-8px_var(--brand-shadow)]",
        data.hasError && !selected && "border-rose-400/80 ring-2 ring-rose-500/20",
      )}
    >
      {/* Hover/selected quick action pill */}
      {actions && (
        <div
          className={cn(
            "nodrag nopan absolute -top-3.5 right-3 z-10 flex items-center gap-0.5 rounded-full bg-[var(--bg-float)] px-1.5 py-0.5",
            "border border-[var(--rim-color)] shadow-md transition-opacity duration-150",
            selected
              ? "opacity-100"
              : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100",
          )}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              actions.onDuplicateNode(id);
            }}
            aria-label={t("chatbotNodeInspector.duplicate")}
            title={t("chatbotNodeInspector.duplicate")}
            className="h-6 w-6 rounded-full grid place-items-center text-muted-foreground hover:text-foreground hover:bg-[var(--bg-row-hover)] transition-colors"
          >
            <Copy className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              actions.onDeleteNode(id);
            }}
            aria-label={t("chatbotNodeInspector.delete2")}
            title={t("chatbotNodeInspector.delete2")}
            className="h-6 w-6 rounded-full grid place-items-center text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Inset top accent bar */}
      <div
        aria-hidden="true"
        className={cn("pointer-events-none mx-4 h-[2px] rounded-b-full", topAccent)}
      />

      {showTarget && (
        <Handle
          type="target"
          position={Position.Left}
          className="cb-handle-target"
          style={{ left: -6 }}
        />
      )}

      {/* Header zone */}
      <div className="flex items-start gap-2.5 px-3.5 pt-2.5 pb-2.5 border-b border-[var(--hairline)]">
        <div
          className={cn(
            "grid h-9 w-9 shrink-0 place-items-center rounded-[11px] border",
            def.color,
          )}
        >
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1.5">
            <span
              className={cn(
                "inline-flex items-center rounded-full px-2 py-0.5 font-semibold uppercase text-[11px]",
                kindBadge.cls,
              )}
            >
              {kindBadge.label}
            </span>
            {data.hasError && (
              <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-rose-600 shrink-0">
                <AlertCircle className="h-3.5 w-3.5" />
              </span>
            )}
          </div>
          <div className="truncate text-[13.5px] font-semibold leading-snug text-foreground mt-0.5">
            {data.label || def.label}
          </div>
        </div>
      </div>

      {/* Body preview */}
      <div className="px-3.5 py-2.5 space-y-2">
        {p ? (
          <div className="rounded-[10px] bg-[var(--bg-layer-2)] px-2.5 py-2 text-xs text-foreground/85 leading-relaxed line-clamp-3 whitespace-pre-wrap">
            {p}
          </div>
        ) : (
          <div className="text-[11.5px] text-muted-foreground">{def.description}</div>
        )}

        {data.type === "question" && Boolean(data.config.variable) && (
          <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground px-0.5">
            <span>{t("chatbotNodeInspector.saveReplyToVariable")}</span>
            <code className="rounded-md bg-violet-500/10 text-violet-700 dark:text-violet-300 px-1.5 py-0.5 font-mono text-[10.5px]">
              {`{{${String(data.config.variable)}}}`}
            </code>
          </div>
        )}

        {data.type === "ai" && (
          <div className="flex items-center gap-1.5 text-[11px]">
            <span
              className={cn(
                "inline-flex items-center rounded-full px-2 py-0.5 font-medium",
                data.config.useRag
                  ? "bg-fuchsia-500/12 text-fuchsia-700 dark:text-fuchsia-300"
                  : "bg-[var(--bg-recessed)] text-muted-foreground",
              )}
            >
              {data.config.useRag ? "Knowledge base ON" : "Knowledge base OFF"}
            </span>
          </div>
        )}

        {data.type === "form" && formFields.length > 0 && (
          <div className="space-y-1">
            {formFields.slice(0, 4).map((f, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-2 rounded-[8px] bg-[var(--bg-layer-2)] px-2.5 py-1 text-[11px]"
              >
                <span className="truncate font-medium text-foreground/85">
                  {f.label || `Field ${i + 1}`}
                </span>
                <span className="uppercase text-[11px] text-muted-foreground shrink-0">
                  {f.type || "text"}
                </span>
              </div>
            ))}
            {formFields.length > 4 && (
              <div className="text-[11px] text-muted-foreground px-1">
                {t("chatbotFlowNode.moreFields", { count: formFields.length - 4 })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Choice option branch handles */}
      {(data.type === "button" || data.type === "quick_reply") && choiceList.length > 0 && (
        <div className="border-t border-[var(--hairline)] px-3.5 py-2 space-y-1.5 bg-[var(--bg-layer-1)]/55 rounded-b-[16px]">
          {choiceList.map((choice, i) => (
            <div
              key={`${choice}-${i}`}
              className="relative flex items-center justify-between gap-2 rounded-[9px] bg-background border border-[var(--hairline)] px-2.5 py-1 text-[11.5px]"
            >
              <span className="truncate font-medium text-foreground/90">
                {choice || `Option ${i + 1}`}
              </span>
              <span className="text-[10px] font-mono text-muted-foreground shrink-0">→</span>
              <Handle
                id={`btn-${i}`}
                type="source"
                position={Position.Right}
                className="cb-handle-option"
                style={{ right: -20, top: "50%", transform: "translateY(-50%)" }}
              />
            </div>
          ))}
        </div>
      )}

      {/* Condition true/false branch handles */}
      {data.type === "condition" && (
        <div className="border-t border-[var(--hairline)] px-3.5 py-2 space-y-1.5 bg-[var(--bg-layer-1)]/55 rounded-b-[16px]">
          <div className="relative flex items-center justify-end py-0.5 text-[11px]">
            <span className="rounded-full px-2.5 py-0.5 font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
              {t("chatbotFlowNode.true")}
            </span>
            <Handle
              id="true"
              type="source"
              position={Position.Right}
              className="cb-handle-true"
              style={{ right: -20, top: "50%", transform: "translateY(-50%)" }}
            />
          </div>
          <div className="relative flex items-center justify-end py-0.5 text-[11px]">
            <span className="rounded-full px-2.5 py-0.5 font-semibold bg-rose-500/12 text-rose-700 dark:text-rose-300">
              {t("chatbotFlowNode.false")}
            </span>
            <Handle
              id="false"
              type="source"
              position={Position.Right}
              className="cb-handle-false"
              style={{ right: -20, top: "50%", transform: "translateY(-50%)" }}
            />
          </div>
        </div>
      )}

      {/* Single default source handle */}
      {showSource && !hasPerBranchHandles && (
        <Handle type="source" position={Position.Right} style={{ right: -6 }} />
      )}
    </div>
  );
});
