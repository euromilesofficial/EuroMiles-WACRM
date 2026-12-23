import * as React from "react";
import { Bot, Play, RotateCcw, Send, User, Variable, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type { ChatbotFlow, ChatbotNode } from "@/lib/chatbots/flow-types";
import { NODE_DEF_BY_TYPE } from "@/lib/chatbots/flow-types";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useTranslation } from "react-i18next";

type Msg = { role: "bot" | "user" | "system"; text: string; buttons?: string[]; nodeId?: string };

type AwaitingState = {
  node: ChatbotNode;
  formIndex?: number;
};

type FormField = { label?: string; key?: string; type?: string };

function interpolateVars(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, path: string) => {
    const key = path.trim();
    return vars[key] ?? `{{${key}}}`;
  });
}

function evalCondition(op: string, actual: string, target: string): boolean {
  switch (op) {
    case "equals":
      return actual === target;
    case "not_equals":
      return actual !== target;
    case "contains":
      return actual.includes(target);
    case "starts_with":
      return actual.startsWith(target);
    case "greater_than": {
      const a = Number(actual);
      const b = Number(target);
      return !Number.isNaN(a) && !Number.isNaN(b) && a > b;
    }
    case "less_than": {
      const a = Number(actual);
      const b = Number(target);
      return !Number.isNaN(a) && !Number.isNaN(b) && a < b;
    }
    case "gte": {
      const a = Number(actual);
      const b = Number(target);
      return !Number.isNaN(a) && !Number.isNaN(b) && a >= b;
    }
    case "lte": {
      const a = Number(actual);
      const b = Number(target);
      return !Number.isNaN(a) && !Number.isNaN(b) && a <= b;
    }
    case "exists":
      return Boolean(actual.trim());
    default:
      return false;
  }
}

export function ChatbotTestDrawer({
  open,
  onClose,
  flow,
}: {
  open: boolean;
  onClose: () => void;
  flow: ChatbotFlow;
}) {
  const { t } = useTranslation("chatbots");
  const [messages, setMessages] = React.useState<Msg[]>([]);
  const [awaiting, setAwaiting] = React.useState<AwaitingState | null>(null);
  const [input, setInput] = React.useState("");
  const [varsSnapshot, setVarsSnapshot] = React.useState<Record<string, string>>({});
  const variables = React.useRef<Record<string, string>>({});

  const run = React.useCallback(
    (fromId: string) => {
      let cursor: ChatbotNode | undefined = flow.nodes.find((n) => n.id === fromId);
      const seen = new Set<string>();
      const out: Msg[] = [];
      while (cursor && !seen.has(cursor.id)) {
        seen.add(cursor.id);
        const def = NODE_DEF_BY_TYPE[cursor.type];
        if (cursor.type === "message") {
          out.push({
            role: "bot",
            text: interpolateVars((cursor.config.text as string) ?? "", variables.current),
            nodeId: cursor.id,
          });
        } else if (cursor.type === "button" || cursor.type === "quick_reply") {
          const key = cursor.type === "button" ? "buttons" : "replies";
          out.push({
            role: "bot",
            text: interpolateVars((cursor.config.text as string) ?? "", variables.current),
            buttons: ((cursor.config[key] as string[]) ?? []).filter((b) => String(b).trim()),
            nodeId: cursor.id,
          });
          setMessages((m) => [...m, ...out]);
          setAwaiting({ node: cursor! });
          return;
        } else if (cursor.type === "question") {
          out.push({
            role: "bot",
            text: interpolateVars((cursor.config.text as string) ?? "", variables.current),
            nodeId: cursor.id,
          });
          setMessages((m) => [...m, ...out]);
          setAwaiting({ node: cursor! });
          return;
        } else if (cursor.type === "form") {
          const fields = Array.isArray(cursor.config.fields)
            ? (cursor.config.fields as FormField[])
            : [];
          if (fields.length > 0) {
            out.push({
              role: "bot",
              text: fields[0].label || "Please enter value:",
              nodeId: cursor.id,
            });
            setMessages((m) => [...m, ...out]);
            setAwaiting({ node: cursor!, formIndex: 0 });
            return;
          }
          out.push({ role: "system", text: "Form node has no fields — skipping" });
        } else if (cursor.type === "ai") {
          const promptPreview = interpolateVars(
            (cursor.config.prompt as string) ?? "",
            variables.current,
          );
          out.push({
            role: "bot",
            text: `AI reply simulation (${cursor.config.useRag ? "RAG on" : "RAG off"}): ${promptPreview}`,
            nodeId: cursor.id,
          });
        } else if (cursor.type === "webhook") {
          out.push({
            role: "system",
            text: `Webhook ${cursor.config.method ?? "POST"} ${cursor.config.url ?? ""}`,
          });
        } else if (cursor.type === "delay") {
          out.push({ role: "system", text: `Delay ${cursor.config.seconds ?? 0}s` });
        } else if (cursor.type === "transfer") {
          out.push({
            role: "system",
            text: `Handoff to ${(cursor.config.team as string) || "next available agent"}`,
          });
          break;
        } else if (cursor.type === "end") {
          out.push({ role: "system", text: "End of flow" });
          break;
        } else if (cursor.type === "condition") {
          const v = variables.current[(cursor.config.variable as string) ?? ""] ?? "";
          const target = String(cursor.config.value ?? "");
          const op = (cursor.config.operator as string) ?? "equals";
          const truthy = evalCondition(op, v, target);
          const branch = truthy ? "true" : "false";
          out.push({
            role: "system",
            text: `Condition (${cursor.config.variable || "?"} ${op} ${target}) -> ${branch}`,
          });
          const edge = flow.edges.find(
            (e) => e.source === cursor!.id && (e.sourceHandle === branch || e.label === branch),
          );
          cursor = edge ? flow.nodes.find((n) => n.id === edge.target) : undefined;
          continue;
        }
        if (!def || def.kind === "terminal") break;
        const edge = flow.edges.find((e) => e.source === cursor!.id);
        cursor = edge ? flow.nodes.find((n) => n.id === edge.target) : undefined;
      }
      setMessages((m) => [...m, ...out]);
      setAwaiting(null);
    },
    [flow],
  );

  const start = React.useCallback(() => {
    variables.current = {};
    setVarsSnapshot({});
    setMessages([]);
    setAwaiting(null);
    setInput("");
    const startNode = flow.nodes.find((n) => n.type === "start");
    if (!startNode) {
      setMessages([{ role: "system", text: "No Start node in flow." }]);
      return;
    }
    const first = flow.edges.find((e) => e.source === startNode.id);
    if (first) run(first.target);
    else setMessages([{ role: "system", text: "Start node has no outgoing connection." }]);
  }, [flow, run]);

  React.useEffect(() => {
    if (open) start();
  }, [open, start]);

  const submitUser = (text: string, choiceIndex?: number) => {
    if (!awaiting) return;
    const { node, formIndex } = awaiting;
    setMessages((m) => [...m, { role: "user", text }]);
    setInput("");

    if (node.type === "question") {
      const v = (node.config.variable as string) || "reply";
      variables.current[v] = text;
      setVarsSnapshot({ ...variables.current });
      setAwaiting(null);
      const edge = flow.edges.find((e) => e.source === node.id);
      if (edge) run(edge.target);
      else setMessages((m) => [...m, { role: "system", text: "End of connected path" }]);
      return;
    }

    if (node.type === "form") {
      const fields = Array.isArray(node.config.fields) ? (node.config.fields as FormField[]) : [];
      const idx = formIndex ?? 0;
      const curField = fields[idx];
      if (curField) {
        const key = curField.key?.trim() || `field_${idx}`;
        variables.current[key] = text;
        setVarsSnapshot({ ...variables.current });
      }
      const nextIdx = idx + 1;
      if (nextIdx < fields.length) {
        const nextField = fields[nextIdx];
        setMessages((m) => [
          ...m,
          { role: "bot", text: nextField.label || `Field ${nextIdx + 1}`, nodeId: node.id },
        ]);
        setAwaiting({ node, formIndex: nextIdx });
        return;
      }
      setAwaiting(null);
      const edge = flow.edges.find((e) => e.source === node.id);
      if (edge) run(edge.target);
      else setMessages((m) => [...m, { role: "system", text: "End of connected path" }]);
      return;
    }

    if (node.type === "button" || node.type === "quick_reply") {
      variables.current.last_choice = text;
      setVarsSnapshot({ ...variables.current });
      setAwaiting(null);
      const handleId = choiceIndex !== undefined ? `btn-${choiceIndex}` : undefined;
      const matchedEdge =
        (handleId &&
          flow.edges.find(
            (e) => e.source === node.id && (e.sourceHandle === handleId || e.sourceHandle === text),
          )) ||
        flow.edges.find((e) => e.source === node.id && e.label === text) ||
        flow.edges.find(
          (e) => e.source === node.id && (!e.sourceHandle || e.sourceHandle === "out"),
        ) ||
        flow.edges.find((e) => e.source === node.id);
      if (matchedEdge) run(matchedEdge.target);
      else
        setMessages((m) => [
          ...m,
          { role: "system", text: "No outgoing connection for this choice" },
        ]);
      return;
    }

    setAwaiting(null);
    const edge = flow.edges.find((e) => e.source === node.id);
    if (edge) run(edge.target);
  };

  if (!open) return null;
  const awaitingChoices = awaiting?.node.type === "button" || awaiting?.node.type === "quick_reply";
  const varEntries = Object.entries(varsSnapshot);

  return (
    <div className="fixed inset-y-0 right-0 w-[420px] max-w-full bg-background border-l border-[var(--hairline)] z-50 flex flex-col shadow-2xl animate-in slide-in-from-right">
      <div className="h-header border-b border-[var(--hairline)] flex items-center gap-2.5 px-4 shrink-0">
        <div className="w-8 h-8 rounded-[10px] bg-[var(--brand-soft)] text-brand grid place-items-center shrink-0">
          <Play className="w-3.5 h-3.5" />
        </div>
        <div className="text-base font-semibold flex-1">{t("chatbotTestDrawer.testMode")}</div>
        <Button
          size="iconXS"
          variant="ghost"
          onClick={start}
          aria-label={t("chatbotTestDrawer.restart")}
          title={t("chatbotTestDrawer.restart")}
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </Button>
        <Button
          size="iconXS"
          variant="close"
          onClick={onClose}
          aria-label={t("chatbotTestDrawer.close")}
        >
          <X className="w-4 h-4" />
        </Button>
      </div>

      {varEntries.length > 0 && (
        <div className="px-4 py-2 border-b border-[var(--hairline)] bg-[var(--bg-layer-1)]/60 flex items-center gap-1.5 flex-wrap">
          <Variable className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
          {varEntries.map(([k, v]) => (
            <Badge key={k} variant="neutral" size="xs" className="font-mono text-[10.5px]">
              {k}={v}
            </Badge>
          ))}
        </div>
      )}

      <ScrollArea type="hover" className="flex-1 min-h-0" viewportClassName="[&>div]:!block">
        <div className="p-4 space-y-3">
          {messages.map((m, i) =>
            m.role === "system" ? (
              <div
                key={i}
                className="text-[11.5px] text-muted-foreground text-center bg-[var(--bg-layer-2)]/70 rounded-full px-3 py-1 mx-auto w-fit max-w-full"
              >
                {m.text}
              </div>
            ) : (
              <div key={i} className={`flex gap-2 ${m.role === "user" ? "flex-row-reverse" : ""}`}>
                <div
                  className={`w-7 h-7 rounded-full grid place-items-center shrink-0 ${m.role === "user" ? "bg-[var(--brand-soft)] text-brand" : "bg-[var(--bg-layer-2)] text-muted-foreground"}`}
                >
                  {m.role === "user" ? (
                    <User className="w-3.5 h-3.5" />
                  ) : (
                    <Bot className="w-3.5 h-3.5" />
                  )}
                </div>
                <div
                  className={`rounded-[14px] px-3 py-2 max-w-[78%] text-base ${m.role === "user" ? "bg-brand text-white" : "bg-[var(--bg-layer-2)] text-foreground"}`}
                >
                  <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
                  {m.buttons && m.buttons.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {m.buttons.map((b, j) => (
                        <Button
                          size="xs"
                          variant="white"
                          className="rounded-full"
                          key={j}
                          disabled={!awaiting || awaiting.node.id !== m.nodeId}
                          onClick={() => submitUser(b, j)}
                        >
                          {b}
                        </Button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ),
          )}
        </div>
      </ScrollArea>

      <div className="p-3 border-t border-[var(--hairline)] bg-[var(--bg-layer-1)]/50 flex gap-2 shrink-0">
        <Input
          value={input}
          disabled={!awaiting || awaitingChoices}
          placeholder={
            awaitingChoices
              ? "Pick one of the choices above"
              : awaiting
                ? "Type a reply…"
                : "Conversation ended"
          }
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && input.trim()) submitUser(input.trim());
          }}
        />
        <Button
          size="sm"
          disabled={!awaiting || awaitingChoices || !input.trim()}
          onClick={() => submitUser(input.trim())}
        >
          <Send className="w-3.5 h-3.5" />
          {t("chatbotTestDrawer.send")}
        </Button>
      </div>
    </div>
  );
}
