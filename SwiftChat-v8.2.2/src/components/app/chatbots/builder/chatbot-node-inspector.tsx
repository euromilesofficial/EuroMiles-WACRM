import * as React from "react";
import type { ChatbotNode, FlowIssue } from "@/lib/chatbots/flow-types";
import { NODE_DEF_BY_TYPE } from "@/lib/chatbots/flow-types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RichTextarea } from "@/shared/components/rich-textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { AlertCircle, Copy, Plus, SlidersHorizontal, Trash2, X } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SelectMenu } from "@/components/ui/select-menu";
import { InlineVariableInserter } from "@/components/app/automations/variable-picker";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

type Props = {
  node: ChatbotNode | null;
  issues?: FlowIssue[];
  onChange: (patch: Partial<ChatbotNode>) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onClose: () => void;
};

export function ChatbotNodeInspector({
  node,
  issues = [],
  onChange,
  onDelete,
  onDuplicate,
  onClose,
}: Props) {
  const { t } = useTranslation("chatbots");
  if (!node) {
    return (
      <aside className="w-[328px] border-l border-[var(--hairline)] bg-background shrink-0 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-11 h-11 rounded-[14px] bg-[var(--bg-layer-2)] border border-[var(--hairline)] grid place-items-center text-muted-foreground mb-3">
          <SlidersHorizontal className="w-5 h-5" />
        </div>
        <div className="text-base font-semibold text-foreground">
          {t("chatbotNodeInspector.inspectorTitle")}
        </div>
        <p className="text-xs text-muted-foreground mt-1 max-w-[220px] leading-relaxed">
          {t("chatbotNodeInspector.selectANodeToEdit")}
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="rounded-md bg-[var(--bg-layer-2)] px-2 py-0.5 font-mono">
            {t("chatbotNodeInspector.undoHint")}
          </span>
          <span className="rounded-md bg-[var(--bg-layer-2)] px-2 py-0.5 font-mono">
            {t("chatbotNodeInspector.duplicateHint")}
          </span>
          <span className="rounded-md bg-[var(--bg-layer-2)] px-2 py-0.5 font-mono">
            {t("chatbotNodeInspector.deleteHint")}
          </span>
        </div>
      </aside>
    );
  }

  const def = NODE_DEF_BY_TYPE[node.type];
  const Icon = def?.icon;
  const setCfg = (patch: Record<string, unknown>) =>
    onChange({ config: { ...node.config, ...patch } });

  return (
    <aside className="w-[328px] border-l border-[var(--hairline)] bg-background shrink-0 flex flex-col min-h-0">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[var(--hairline)] flex items-center gap-2.5 shrink-0">
        {Icon && (
          <div
            className={cn(
              "w-9 h-9 rounded-[11px] border grid place-items-center shrink-0",
              def.color,
            )}
          >
            <Icon className="w-4 h-4" />
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="font-semibold uppercase text-[11px]  text-muted-foreground">
            {def?.label}
          </div>
          <Input
            value={node.label ?? ""}
            placeholder={def?.label}
            onChange={(e) => onChange({ label: e.target.value })}
            className="h-7 px-1.5 -ml-1.5 mt-0.5 text-base font-semibold border-transparent bg-transparent hover:bg-[var(--bg-layer-2)] focus:bg-[var(--bg-float)]"
          />
        </div>
        <Button
          type="button"
          size="iconXS"
          variant="close"
          onClick={onClose}
          aria-label={t("chatbotNodeInspector.close")}
        >
          <X className="w-4 h-4" />
        </Button>
      </div>

      <ScrollArea type="hover" className="flex-1 min-h-0" viewportClassName="[&>div]:!block">
        <div className="p-4 space-y-4 text-base">
          {issues.length > 0 && (
            <div className="space-y-1.5">
              {issues.map((iss, idx) => (
                <div
                  key={idx}
                  className={cn(
                    "flex items-start gap-2 rounded-[10px] border px-3 py-2 text-xs",
                    iss.level === "error"
                      ? "border-rose-500/30 bg-rose-500/8 text-rose-700 dark:text-rose-300"
                      : "border-amber-500/30 bg-amber-500/8 text-amber-700 dark:text-amber-300",
                  )}
                >
                  <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span>{iss.message}</span>
                </div>
              ))}
            </div>
          )}

          {def?.description && (
            <div className="rounded-[10px] bg-[var(--bg-layer-2)]/70 border border-[var(--hairline)] px-3 py-2 text-xs text-muted-foreground leading-relaxed">
              {def.description}
              {(node.type === "button" || node.type === "quick_reply") && (
                <span className="block mt-1 text-[11px] text-foreground/75">
                  {t("chatbotNodeInspector.branchChoiceHint")}
                </span>
              )}
            </div>
          )}

          {node.type === "message" && (
            <Field
              label={t("chatbotNodeInspector.messageText")}
              action={
                <InlineVariableInserter
                  onInsert={(tok) =>
                    setCfg({ text: `${(node.config.text as string) ?? ""}${tok}` })
                  }
                />
              }
            >
              <RichTextarea
                rows={4}
                value={(node.config.text as string) ?? ""}
                onChange={(v) => setCfg({ text: v })}
              />
            </Field>
          )}

          {node.type === "question" && (
            <>
              <Field
                label={t("chatbotNodeInspector.question")}
                action={
                  <InlineVariableInserter
                    onInsert={(tok) =>
                      setCfg({ text: `${(node.config.text as string) ?? ""}${tok}` })
                    }
                  />
                }
              >
                <RichTextarea
                  rows={3}
                  value={(node.config.text as string) ?? ""}
                  onChange={(v) => setCfg({ text: v })}
                />
              </Field>
              <Field label={t("chatbotNodeInspector.saveReplyToVariable")}>
                <Input
                  value={(node.config.variable as string) ?? ""}
                  onChange={(e) => setCfg({ variable: e.target.value.replace(/\s+/g, "_") })}
                  placeholder={t("chatbotNodeInspector.name")}
                />
              </Field>
            </>
          )}

          {node.type === "condition" && (
            <>
              <Field
                label={t("chatbotNodeInspector.variable")}
                action={
                  <InlineVariableInserter
                    onInsert={(tok) => {
                      const clean = tok.replace(/^\{\{|\}\}$/g, "").trim();
                      setCfg({ variable: clean });
                    }}
                  />
                }
              >
                <Input
                  value={(node.config.variable as string) ?? ""}
                  onChange={(e) => setCfg({ variable: e.target.value })}
                  placeholder="e.g. contact.tags or name"
                />
              </Field>
              <Field label={t("chatbotNodeInspector.operator")}>
                <SelectMenu
                  className="w-full h-9 text-base"
                  value={(node.config.operator as string) ?? "equals"}
                  onChange={(e) => setCfg({ operator: e.target.value })}
                >
                  <option value="equals">{t("chatbotNodeInspector.equals")}</option>
                  <option value="not_equals">{t("chatbotNodeInspector.notEquals")}</option>
                  <option value="contains">{t("chatbotNodeInspector.contains")}</option>
                  <option value="starts_with">{t("chatbotNodeInspector.startsWith")}</option>
                  <option value="greater_than">{t("chatbotNodeInspector.greaterThan")}</option>
                  <option value="less_than">{t("chatbotNodeInspector.lessThan")}</option>
                  <option value="gte">{t("chatbotNodeInspector.gte")}</option>
                  <option value="lte">{t("chatbotNodeInspector.lte")}</option>
                  <option value="exists">{t("chatbotNodeInspector.exists")}</option>
                </SelectMenu>
              </Field>
              {(node.config.operator as string) !== "exists" && (
                <Field label={t("chatbotNodeInspector.value")}>
                  <Input
                    value={(node.config.value as string) ?? ""}
                    onChange={(e) => setCfg({ value: e.target.value })}
                  />
                </Field>
              )}
            </>
          )}

          {(node.type === "button" || node.type === "quick_reply") && (
            <>
              <Field
                label={t("chatbotNodeInspector.prompt")}
                action={
                  <InlineVariableInserter
                    onInsert={(tok) =>
                      setCfg({ text: `${(node.config.text as string) ?? ""}${tok}` })
                    }
                  />
                }
              >
                <RichTextarea
                  rows={2}
                  value={(node.config.text as string) ?? ""}
                  onChange={(v) => setCfg({ text: v })}
                />
              </Field>
              <ListEditor
                label={node.type === "button" ? "Buttons (max 3)" : "Quick replies"}
                items={
                  (node.config[node.type === "button" ? "buttons" : "replies"] as string[]) ?? []
                }
                onChange={(items) =>
                  setCfg({ [node.type === "button" ? "buttons" : "replies"]: items })
                }
                max={node.type === "button" ? 3 : 10}
              />
            </>
          )}

          {node.type === "form" && (
            <FormFieldsEditor
              fields={(node.config.fields as { label: string; key: string; type: string }[]) ?? []}
              onChange={(fields) => setCfg({ fields })}
            />
          )}

          {node.type === "ai" && (
            <>
              <Field
                label={t("chatbotNodeInspector.prompt")}
                action={
                  <InlineVariableInserter
                    onInsert={(tok) =>
                      setCfg({ prompt: `${(node.config.prompt as string) ?? ""}${tok}` })
                    }
                  />
                }
              >
                <Textarea
                  rows={5}
                  value={(node.config.prompt as string) ?? ""}
                  onChange={(e) => setCfg({ prompt: e.target.value })}
                />
              </Field>
              <label className="flex items-center justify-between gap-3 rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-layer-2)]/60 px-3 py-2.5 text-xs font-medium cursor-pointer">
                <span>{t("chatbotNodeInspector.useKnowledgeBaseRag")}</span>
                <Switch
                  checked={Boolean(node.config.useRag)}
                  onCheckedChange={(v) => setCfg({ useRag: v })}
                />
              </label>
            </>
          )}

          {node.type === "webhook" && (
            <>
              <Field label="URL">
                <Input
                  value={(node.config.url as string) ?? ""}
                  onChange={(e) => setCfg({ url: e.target.value })}
                  placeholder="https://"
                />
              </Field>
              <Field label={t("chatbotNodeInspector.method")}>
                <SelectMenu
                  className="w-full h-9 text-base"
                  value={(node.config.method as string) ?? "POST"}
                  onChange={(e) => setCfg({ method: e.target.value })}
                >
                  <option value="GET">{t("chatbotNodeInspector.get")}</option>
                  <option value="POST">{t("chatbotNodeInspector.post")}</option>
                  <option value="PUT">{t("chatbotNodeInspector.put")}</option>
                  <option value="DELETE">{t("chatbotNodeInspector.delete")}</option>
                </SelectMenu>
              </Field>
              <Field label={t("chatbotNodeInspector.bodyJsonOptional")}>
                <Textarea
                  rows={4}
                  value={(node.config.body as string) ?? ""}
                  onChange={(e) => setCfg({ body: e.target.value })}
                  placeholder={t("chatbotNodeInspector.keyValue")}
                  className="font-mono text-xs"
                />
              </Field>
            </>
          )}

          {node.type === "delay" && (
            <Field label={t("chatbotNodeInspector.seconds")}>
              <Input
                type="number"
                min={0}
                value={Number(node.config.seconds ?? 0)}
                onChange={(e) => setCfg({ seconds: Math.max(0, Number(e.target.value) || 0) })}
              />
            </Field>
          )}

          {node.type === "transfer" && (
            <Field label={t("chatbotNodeInspector.assignToTeamOptional")}>
              <Input
                value={(node.config.team as string) ?? ""}
                onChange={(e) => setCfg({ team: e.target.value })}
                placeholder={t("chatbotNodeInspector.sales")}
              />
            </Field>
          )}

          {(node.type === "start" || node.type === "end") && (
            <p className="text-xs text-muted-foreground">
              {t("chatbotNodeInspector.thisNodeHasNoConfiguration")}
            </p>
          )}
        </div>
      </ScrollArea>

      <div className="p-3 border-t border-[var(--hairline)] bg-[var(--bg-layer-1)]/50 flex gap-2 shrink-0">
        <Button type="button" size="sm" variant="outline" className="flex-1" onClick={onDuplicate}>
          <Copy className="w-3.5 h-3.5" /> {t("chatbotNodeInspector.duplicate")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="flex-1 text-rose-600 hover:text-rose-700 hover:bg-rose-500/8 border-rose-500/20"
          onClick={onDelete}
        >
          <Trash2 className="w-3.5 h-3.5" /> {t("chatbotNodeInspector.delete2")}
        </Button>
      </div>
    </aside>
  );
}

function Field({
  label,
  action,
  children,
}: {
  label: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs font-medium">{label}</Label>
        {action}
      </div>
      {children}
    </div>
  );
}

function ListEditor({
  label,
  items,
  onChange,
  max,
}: {
  label: string;
  items: string[];
  onChange: (i: string[]) => void;
  max: number;
}) {
  const { t } = useTranslation("chatbots");
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label className="text-xs font-medium">{label}</Label>
        <span className="text-[11px] text-muted-foreground tabular-nums">
          {items.length}/{max}
        </span>
      </div>
      <div className="space-y-1.5">
        {items.map((it, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <Input
              value={it}
              onChange={(e) => {
                const next = [...items];
                next[i] = e.target.value;
                onChange(next);
              }}
              placeholder={`Choice ${i + 1}`}
            />
            <Button
              type="button"
              size="iconXS"
              variant="ghost"
              className="text-muted-foreground hover:text-rose-600 shrink-0"
              onClick={() => onChange(items.filter((_, j) => j !== i))}
              aria-label={`Remove choice ${i + 1}`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          </div>
        ))}
      </div>
      {items.length < max && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="w-full"
          onClick={() => onChange([...items, `Option ${items.length + 1}`])}
        >
          {t("listEditor.add")}
        </Button>
      )}
    </div>
  );
}

function FormFieldsEditor({
  fields,
  onChange,
}: {
  fields: { label: string; key: string; type: string }[];
  onChange: (f: { label: string; key: string; type: string }[]) => void;
}) {
  const { t } = useTranslation("chatbots");
  return (
    <div className="space-y-2">
      <Label className="text-xs font-medium">{t("formFieldsEditor.formFields")}</Label>
      <div className="space-y-2">
        {fields.map((f, i) => (
          <div
            key={i}
            className="rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-layer-2)]/60 p-2.5 space-y-1.5"
          >
            <div className="flex items-center gap-1.5">
              <Input
                placeholder={t("formFieldsEditor.label")}
                value={f.label}
                onChange={(e) => {
                  const n = [...fields];
                  n[i] = { ...f, label: e.target.value };
                  onChange(n);
                }}
              />
              <Button
                type="button"
                size="iconXS"
                variant="ghost"
                className="text-muted-foreground hover:text-rose-600 shrink-0"
                onClick={() => onChange(fields.filter((_, j) => j !== i))}
                aria-label={`Remove field ${i + 1}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
            <div className="flex gap-1.5">
              <Input
                placeholder={t("formFieldsEditor.key")}
                value={f.key}
                onChange={(e) => {
                  const n = [...fields];
                  n[i] = { ...f, key: e.target.value.replace(/\s+/g, "_") };
                  onChange(n);
                }}
              />
              <SelectMenu
                className="h-9 text-base shrink-0"
                value={f.type}
                onChange={(e) => {
                  const n = [...fields];
                  n[i] = { ...f, type: e.target.value };
                  onChange(n);
                }}
              >
                <option value="text">{t("formFieldsEditor.text")}</option>
                <option value="email">{t("formFieldsEditor.email")}</option>
                <option value="tel">{t("formFieldsEditor.tel")}</option>
                <option value="number">{t("formFieldsEditor.number")}</option>
              </SelectMenu>
            </div>
          </div>
        ))}
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="w-full"
        onClick={() => onChange([...fields, { label: "", key: "", type: "text" }])}
      >
        {t("formFieldsEditor.addField")}
      </Button>
    </div>
  );
}
