import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Plus,
  Pencil,
  Trash2,
  Lock,
  Save,
  Copy,
  Check,
  Variable as VarIcon,
  Eye,
  EyeOff,
  Braces,
  Search,
  X,
} from "lucide-react";
import {
  listVariables,
  listWorkflowOptions,
  upsertVariable,
  deleteVariable,
  previewExpression,
} from "@/lib/workflows/variables.functions";
import { VARIABLE_SCOPE_META, type VariableScope } from "@/lib/workflows/variables";
import { SelectMenu } from "@/components/ui/select-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/shared/components/empty-state";
import { SearchBox } from "@/shared/components/search-box";
import { VariableCatalogTabs } from "./variable-picker";
import { useTranslation } from "react-i18next";

const DATA_TYPES = ["string", "number", "boolean", "json", "secret"] as const;
const KEY_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

type VariableRow = {
  id: string;
  scope: VariableScope;
  automation_id: string | null;
  key: string;
  value: unknown;
  data_type: string;
  description: string | null;
  is_secret: boolean;
  updated_at: string;
};

type EditingRow = {
  id?: string;
  scope: VariableScope;
  automationId?: string;
  key: string;
  value: string;
  dataType: (typeof DATA_TYPES)[number];
  description: string;
  isSecret: boolean;
};

function scopeNamespace(scope: VariableScope): string {
  return VARIABLE_SCOPE_META.find((s) => s.key === scope)?.namespace ?? scope;
}

export function VariableManager({ automationId }: { automationId?: string }) {
  const { t: tx } = useTranslation("automations");
  const qc = useQueryClient();
  const listFn = useServerFn(listVariables);
  const workflowsFn = useServerFn(listWorkflowOptions);
  const upsertFn = useServerFn(upsertVariable);
  const delFn = useServerFn(deleteVariable);

  const [scope, setScope] = React.useState<VariableScope | "all">("all");
  const [search, setSearch] = React.useState("");
  const [searchOpen, setSearchOpen] = React.useState(false);
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const [editing, setEditing] = React.useState<EditingRow | null>(null);
  const [revealed, setRevealed] = React.useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!searchOpen) return;
    const raf = requestAnimationFrame(() => searchInputRef.current?.focus());
    return () => cancelAnimationFrame(raf);
  }, [searchOpen]);

  const query = useQuery({
    queryKey: ["workflow-variables", scope, automationId ?? "all"],
    queryFn: () =>
      listFn({
        data: {
          scope: scope === "all" ? undefined : scope,
          automationId,
        },
      }),
  });

  const workflowsQuery = useQuery({
    queryKey: ["workflow-variable-options"],
    queryFn: () => workflowsFn(),
  });

  const workflowOptions = React.useMemo(
    () => (Array.isArray(workflowsQuery.data) ? workflowsQuery.data : []),
    [workflowsQuery.data],
  );
  const workflowNameById = React.useMemo(
    () => new Map(workflowOptions.map((w) => [w.id, w.name])),
    [workflowOptions],
  );

  const saveMut = useMutation({
    mutationFn: async (row: EditingRow) => {
      const trimmedKey = row.key.trim();
      if (!KEY_PATTERN.test(trimmedKey)) {
        throw new Error(
          "Key must start with a letter or underscore and use only letters, numbers, and underscores.",
        );
      }

      const targetAutomationId =
        row.scope === "workflow"
          ? (automationId ?? row.automationId)?.trim() || undefined
          : undefined;
      if (row.scope === "workflow" && !targetAutomationId) {
        throw new Error("Select a workflow for workflow-scoped variables.");
      }

      let value: unknown = row.value;
      if (row.dataType === "number") {
        const num = Number(row.value);
        if (!row.value.trim() || !Number.isFinite(num)) {
          throw new Error("Enter a valid numeric value.");
        }
        value = num;
      } else if (row.dataType === "boolean") {
        value = row.value === "true";
      } else if (row.dataType === "json") {
        try {
          value = JSON.parse(row.value || "null");
        } catch {
          throw new Error("Enter valid JSON.");
        }
      }

      return upsertFn({
        data: {
          id: row.id,
          scope: row.scope,
          automationId: targetAutomationId,
          key: trimmedKey,
          value,
          dataType: row.dataType,
          description: row.description || undefined,
          isSecret: row.isSecret || row.dataType === "secret",
        },
      });
    },
    onSuccess: () => {
      toast.success(tx("variableManager.toastVariableSaved"));
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["workflow-variables"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => {
      toast.success(tx("variableManager.toastVariableDeleted"));
      setConfirmDeleteId(null);
      qc.invalidateQueries({ queryKey: ["workflow-variables"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const items = React.useMemo(() => {
    const raw = query.data as VariableRow[] | { items?: VariableRow[] } | undefined;
    const rows = Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : [];
    if (!search.trim()) return rows;
    const s = search.toLowerCase();
    return rows.filter(
      (r) =>
        r.key.toLowerCase().includes(s) ||
        r.scope.toLowerCase().includes(s) ||
        (r.description ?? "").toLowerCase().includes(s),
    );
  }, [query.data, search]);

  const copyToken = (v: VariableRow) => {
    const token = `{{${scopeNamespace(v.scope)}.${v.key}}}`;
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(token);
    }
    setCopiedId(v.id);
    toast.success(`Copied ${token}`);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === v.id ? null : prev));
    }, 1500);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <SelectMenu
            value={scope}
            onChange={(e) => setScope(e.target.value as VariableScope | "all")}
            className="h-9 text-xs w-52"
            contentClassName="max-h-[340px]"
            aria-label={tx("variableManager.scope")}
          >
            <option value="all">{tx("variableManager.everyScope")}</option>
            {VARIABLE_SCOPE_META.map((s) => (
              <option key={s.key} value={s.key} data-description={s.hint}>
                {s.label}
              </option>
            ))}
          </SelectMenu>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {searchOpen ? (
            <div className="flex items-center gap-1.5">
              <SearchBox
                ref={searchInputRef}
                value={search}
                onValueChange={setSearch}
                placeholder={tx("variableManager.searchVariables")}
                size="sm"
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setSearch("");
                    setSearchOpen(false);
                  }
                }}
                className="w-56"
              />
              <Button
                type="button"
                variant="ghost"
                size="iconSM"
                onClick={() => {
                  setSearch("");
                  setSearchOpen(false);
                }}
                aria-label={tx("variablePicker.closeSearch")}
                title={tx("variablePicker.closeSearch")}
                className="h-9 w-9 shrink-0"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="iconSM"
              onClick={() => setSearchOpen(true)}
              aria-label={tx("variableManager.searchVariables")}
              title={tx("variableManager.searchVariables")}
              className="h-9 w-9 shrink-0"
            >
              <Search className="w-4 h-4" />
            </Button>
          )}
          <Button
            type="button"
            onClick={() => {
              const nextScope: VariableScope = scope === "all" ? "global" : scope;
              setEditing({
                scope: nextScope,
                automationId: automationId ?? workflowOptions[0]?.id,
                key: "",
                value: "",
                dataType: nextScope === "environment" ? "secret" : "string",
                description: "",
                isSecret: nextScope === "environment",
              });
            }}
            className="gap-1.5 h-9"
          >
            <Plus className="w-4 h-4" /> {tx("variableManager.newVariable")}
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        {query.isLoading ? (
          <div className="p-8 text-center text-base text-muted-foreground">
            {tx("variableManager.loadingVariables")}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={VarIcon}
            title={tx("variableManager.noVariablesInThisScope")}
            variant="compact"
          />
        ) : (
          <table className="w-full text-base">
            <thead className="uppercase text-[11px] text-muted-foreground bg-muted/40">
              <tr>
                <th className="text-left p-3">{tx("variableManager.scope")}</th>
                <th className="text-left p-3">{tx("variableManager.key")}</th>
                <th className="text-left p-3">{tx("variableManager.value")}</th>
                <th className="text-left p-3">{tx("variableManager.type")}</th>
                <th className="text-right p-3">{tx("variableManager.actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((v) => {
                const isShown = revealed[v.id] || !v.is_secret;
                const display = typeof v.value === "string" ? v.value : JSON.stringify(v.value);
                const wfName = v.automation_id ? workflowNameById.get(v.automation_id) : undefined;
                const token = `{{${scopeNamespace(v.scope)}.${v.key}}}`;
                return (
                  <tr key={v.id} className="hover:bg-muted/20">
                    <td className="p-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="text-xs">
                          {v.scope}
                        </Badge>
                        {wfName && (
                          <span className="text-[11px] text-muted-foreground truncate max-w-[140px]">
                            {wfName}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-3 font-mono text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold">{v.key}</span>
                        {v.is_secret && (
                          <Lock className="w-3 h-3 text-amber-500" aria-label="Secret" />
                        )}
                        <Button
                          type="button"
                          size="iconXS"
                          variant="ghost"
                          onClick={() => copyToken(v)}
                          title={`Copy ${token}`}
                        >
                          {copiedId === v.id ? (
                            <Check className="w-3 h-3 text-primary" />
                          ) : (
                            <Copy className="w-3 h-3 text-muted-foreground" />
                          )}
                        </Button>
                      </div>
                      <div className="text-[11px] text-muted-foreground font-mono">{token}</div>
                      {v.description && (
                        <div className="text-[11px] font-sans text-muted-foreground mt-0.5">
                          {v.description}
                        </div>
                      )}
                    </td>
                    <td className="p-3 font-mono text-xs max-w-[260px] truncate">
                      {v.is_secret && !isShown ? "••••••••" : display}
                    </td>
                    <td className="p-3 text-xs text-muted-foreground">{v.data_type}</td>
                    <td className="p-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {v.is_secret && (
                          <Button
                            type="button"
                            size="iconXS"
                            variant="ghost"
                            onClick={() => setRevealed((r) => ({ ...r, [v.id]: !r[v.id] }))}
                            aria-label={isShown ? "Hide value" : "Reveal value"}
                          >
                            {isShown ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="iconXS"
                          variant="ghost"
                          onClick={() =>
                            setEditing({
                              id: v.id,
                              scope: v.scope,
                              automationId: v.automation_id ?? undefined,
                              key: v.key,
                              value:
                                typeof v.value === "string"
                                  ? v.value
                                  : JSON.stringify(v.value, null, 2),
                              dataType: (v.data_type as EditingRow["dataType"]) ?? "string",
                              description: v.description ?? "",
                              isSecret: v.is_secret,
                            })
                          }
                          title={tx("variableManager.edit")}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        {confirmDeleteId === v.id ? (
                          <div className="inline-flex items-center gap-1">
                            <Button
                              type="button"
                              size="xs"
                              variant="destructive"
                              disabled={delMut.isPending}
                              onClick={() => delMut.mutate(v.id)}
                            >
                              Confirm
                            </Button>
                            <Button
                              type="button"
                              size="xs"
                              variant="ghost"
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <Button
                            type="button"
                            size="iconXS"
                            variant="ghost"
                            onClick={() => setConfirmDeleteId(v.id)}
                            className="text-destructive"
                            title={tx("variableManager.delete")}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <MergeFieldReference />

      {editing && (
        <EditDrawer
          row={editing}
          automationId={automationId}
          workflowOptions={workflowOptions}
          onChange={setEditing}
          onClose={() => setEditing(null)}
          onSave={() => saveMut.mutate(editing)}
          saving={saveMut.isPending}
        />
      )}
    </div>
  );
}

function EditDrawer({
  row,
  automationId,
  workflowOptions,
  onChange,
  onClose,
  onSave,
  saving,
}: {
  row: EditingRow;
  automationId?: string;
  workflowOptions: Array<{ id: string; name: string; status: string | null }>;
  onChange: (r: EditingRow) => void;
  onClose: () => void;
  onSave: () => void;
  saving: boolean;
}) {
  const { t: tx } = useTranslation("automations");
  const trimmedKey = row.key.trim();
  const keyValid = trimmedKey.length > 0 && KEY_PATTERN.test(trimmedKey);
  const needsWorkflowPicker = row.scope === "workflow" && !automationId;
  const resolvedWorkflowId = automationId ?? row.automationId;
  const workflowValid = row.scope !== "workflow" || Boolean(resolvedWorkflowId);
  const previewToken = `{{${scopeNamespace(row.scope)}.${trimmedKey || "variable_key"}}}`;

  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent className="max-w-lg p-0 gap-0" onInteractOutside={(e) => e.preventDefault()}>
        <div className="px-4 py-3 pr-14 border-b border-border flex items-center justify-between">
          <DialogTitle className="text-base">
            {row.id ? "Edit variable" : tx("variableManager.newVariable")}
          </DialogTitle>
        </div>
        <div className="p-4 space-y-3">
          <Field label={tx("editDrawer.scope")}>
            <SelectMenu
              value={row.scope}
              contentClassName="max-h-[340px]"
              onChange={(e) => {
                const nextScope = e.target.value as VariableScope;
                onChange({
                  ...row,
                  scope: nextScope,
                  automationId:
                    nextScope === "workflow"
                      ? (row.automationId ?? automationId ?? workflowOptions[0]?.id)
                      : undefined,
                });
              }}
              className="w-full h-9 text-base"
            >
              {VARIABLE_SCOPE_META.map((s) => (
                <option key={s.key} value={s.key} data-description={s.hint}>
                  {s.label}
                </option>
              ))}
            </SelectMenu>
          </Field>

          {needsWorkflowPicker && (
            <Field label="Target workflow">
              {workflowOptions.length > 0 ? (
                <SelectMenu
                  value={row.automationId ?? ""}
                  contentClassName="max-h-[300px]"
                  onChange={(e) => onChange({ ...row, automationId: e.target.value })}
                  className="w-full h-9 text-base"
                  placeholder="Select workflow..."
                >
                  {workflowOptions.map((wf) => (
                    <option key={wf.id} value={wf.id}>
                      {wf.name}
                    </option>
                  ))}
                </SelectMenu>
              ) : (
                <div className="text-xs text-muted-foreground rounded-control border border-border bg-muted/30 px-3 py-2">
                  No workflows exist in this workspace yet. Create a workflow first or use Global /
                  Environment scope.
                </div>
              )}
            </Field>
          )}

          <Field label={tx("editDrawer.key")}>
            <Input
              value={row.key}
              onChange={(e) => onChange({ ...row, key: e.target.value })}
              placeholder={tx("editDrawer.eGWelcomeMessage")}
              className="font-mono"
            />
            <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground pt-0.5">
              <span>
                Use as: <code className="font-mono text-primary">{previewToken}</code>
              </span>
              {trimmedKey && !keyValid && (
                <span className="text-destructive">Letters, numbers, and _ only</span>
              )}
            </div>
          </Field>

          <Field label={tx("editDrawer.dataType")}>
            <SelectMenu
              value={row.dataType}
              onChange={(e) => {
                const nextType = e.target.value as EditingRow["dataType"];
                onChange({
                  ...row,
                  dataType: nextType,
                  value:
                    nextType === "boolean" && row.value !== "true" && row.value !== "false"
                      ? "false"
                      : row.value,
                  isSecret: nextType === "secret" ? true : row.isSecret,
                });
              }}
              className="w-full h-9 text-base"
            >
              {DATA_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </SelectMenu>
          </Field>

          <Field label={tx("editDrawer.value")}>
            {row.dataType === "boolean" ? (
              <SelectMenu
                value={row.value === "true" ? "true" : "false"}
                onChange={(e) => onChange({ ...row, value: e.target.value })}
                className="w-full h-9 text-base"
              >
                <option value="true">true</option>
                <option value="false">false</option>
              </SelectMenu>
            ) : (
              <Textarea
                value={row.value}
                onChange={(e) => onChange({ ...row, value: e.target.value })}
                rows={row.dataType === "json" ? 5 : 2}
                placeholder={row.dataType === "json" ? '{ "example": true }' : "Value"}
                className={
                  row.dataType === "json" || row.dataType === "secret" ? "font-mono text-xs" : ""
                }
              />
            )}
          </Field>

          <Field label={tx("editDrawer.description")}>
            <Input
              value={row.description}
              onChange={(e) => onChange({ ...row, description: e.target.value })}
              placeholder="Optional description shown in autocomplete"
            />
          </Field>

          <Label className="flex items-center gap-2 text-xs">
            <Checkbox
              checked={row.isSecret || row.dataType === "secret"}
              disabled={row.dataType === "secret"}
              onCheckedChange={(v) => onChange({ ...row, isSecret: Boolean(v) })}
            />
            <Lock className="w-3.5 h-3.5 text-amber-500" />
            {tx("editDrawer.storeAsSecretRedactedIn")}
          </Label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              {tx("editDrawer.cancel")}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!keyValid || !workflowValid || saving}
              onClick={onSave}
            >
              <Save className="w-3.5 h-3.5" /> {tx("editDrawer.save")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      {children}
    </div>
  );
}

function MergeFieldReference() {
  const { t: tx } = useTranslation("automations");

  return (
    <details open className="rounded-xl border border-border bg-card p-3">
      <summary className="cursor-pointer text-xs font-semibold text-muted-foreground">
        {tx("mergeFieldReference.availableMergeFieldsFunctions")}
      </summary>
      <div className="mt-3">
        <VariableCatalogTabs mode="copy" maxHeightClassName="max-h-96" />
      </div>
    </details>
  );
}

/**
 * Reusable variable/expression editor with autocomplete picker & debounced
 * preview via `previewExpression`.
 */
export function ExpressionBuilder({
  value,
  onChange,
  automationId,
  placeholder,
  rows = 3,
}: {
  value: string;
  onChange: (v: string) => void;
  automationId?: string;
  placeholder?: string;
  rows?: number;
}) {
  const { t: tx } = useTranslation("automations");
  const previewFn = useServerFn(previewExpression);
  const [preview, setPreview] = React.useState<string>("");
  const [showPicker, setShowPicker] = React.useState(false);

  React.useEffect(() => {
    const t = setTimeout(async () => {
      if (!value) {
        setPreview("");
        return;
      }
      try {
        const res = await previewFn({ data: { template: value, automationId } });
        setPreview(res.output);
      } catch {
        setPreview("");
      }
    }, 280);
    return () => clearTimeout(t);
  }, [value, automationId, previewFn]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Button
          type="button"
          size="xs"
          variant="outline"
          onClick={() => setShowPicker((s) => !s)}
          className="gap-1.5"
        >
          <Braces className="w-3.5 h-3.5" />
          {tx("expressionBuilder.insertField")}
        </Button>
      </div>
      <Textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        placeholder={placeholder}
        className="font-mono text-xs"
      />
      {showPicker && (
        <div className="rounded-xl border border-border bg-muted/20 p-2.5">
          <VariableCatalogTabs
            mode="insert"
            maxHeightClassName="max-h-56"
            onSelect={(token) => {
              onChange(`${value}${token}`);
              setShowPicker(false);
            }}
          />
        </div>
      )}
      {preview && (
        <div className="text-[11px] text-muted-foreground rounded-control border border-border bg-muted/30 px-2.5 py-1.5">
          <span className="font-semibold mr-1">{tx("expressionBuilder.preview")}</span>
          <span className="font-mono">{preview}</span>
        </div>
      )}
    </div>
  );
}
