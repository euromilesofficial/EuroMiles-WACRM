import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { requireWorkspaceRole } from "@/lib/rbac";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus, Pencil, Trash2, Save, X, GripVertical } from "lucide-react";
import { toast } from "sonner";
import { useNavLabel } from "@/lib/i18n/nav-label";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import {
  useCustomFields,
  useCreateCustomField,
  useUpdateCustomField,
  useDeleteCustomField,
  useCustomFieldsRealtime,
  CUSTOM_FIELD_ENTITIES,
  CUSTOM_FIELD_TYPES,
  type CustomFieldDefinition,
  type CustomFieldEntity,
  type CustomFieldType,
  type CustomFieldOption,
} from "@/hooks/use-custom-fields";
import { AppTopbar } from "@/components/app/app-topbar";

export const Route = createFileRoute("/_authenticated/custom-fields")({
  beforeLoad: requireWorkspaceRole("owner", "admin"),
  component: CustomFieldsPage,
});

const OPTION_TYPES: CustomFieldType[] = ["select", "multi_select", "radio"];

const ENTITY_LABEL_KEYS = {
  contact: "customFieldsPage.entities.contact",
  company: "customFieldsPage.entities.company",
  lead: "customFieldsPage.entities.lead",
  customer: "customFieldsPage.entities.customer",
  deal: "customFieldsPage.entities.deal",
  task: "customFieldsPage.entities.task",
} as const satisfies Record<CustomFieldEntity, string>;

const FIELD_TYPE_LABEL_KEYS = {
  text: "customFieldsPage.fieldTypes.text",
  textarea: "customFieldsPage.fieldTypes.textarea",
  number: "customFieldsPage.fieldTypes.number",
  decimal: "customFieldsPage.fieldTypes.decimal",
  currency: "customFieldsPage.fieldTypes.currency",
  email: "customFieldsPage.fieldTypes.email",
  phone: "customFieldsPage.fieldTypes.phone",
  url: "customFieldsPage.fieldTypes.url",
  date: "customFieldsPage.fieldTypes.date",
  datetime: "customFieldsPage.fieldTypes.datetime",
  boolean: "customFieldsPage.fieldTypes.boolean",
  checkbox: "customFieldsPage.fieldTypes.checkbox",
  switch: "customFieldsPage.fieldTypes.switch",
  select: "customFieldsPage.fieldTypes.select",
  multi_select: "customFieldsPage.fieldTypes.multiSelect",
  radio: "customFieldsPage.fieldTypes.radio",
  file: "customFieldsPage.fieldTypes.file",
  image: "customFieldsPage.fieldTypes.image",
  relationship: "customFieldsPage.fieldTypes.relationship",
} as const satisfies Record<CustomFieldType, string>;

function slug(s: string) {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

function CustomFieldsPage() {
  useCustomFieldsRealtime();
  const { t } = useTranslation(["crm", "common"]);
  const navLabel = useNavLabel();
  const [entity, setEntity] = useState<CustomFieldEntity>("contact");
  const { data: fields = [], isLoading } = useCustomFields(entity);
  const [editing, setEditing] = useState<CustomFieldDefinition | null>(null);
  const [creating, setCreating] = useState(false);

  const grouped = useMemo(() => fields, [fields]);

  return (
    <>
      <AppTopbar
        title={navLabel("Custom Fields")}
        subtitle={t("customFieldsPage.subtitle")}
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4 " />
            {t("customFieldsPage.newField")}
          </Button>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <Tabs value={entity} onValueChange={(v) => setEntity(v as CustomFieldEntity)}>
          <TabsList>
            {CUSTOM_FIELD_ENTITIES.map((e) => (
              <TabsTrigger key={e.value} value={e.value}>
                {t(ENTITY_LABEL_KEYS[e.value])}
              </TabsTrigger>
            ))}
          </TabsList>

          {CUSTOM_FIELD_ENTITIES.map((e) => (
            <TabsContent key={e.value} value={e.value} className="mt-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    {t("customFieldsPage.sectionTitle", { entity: t(ENTITY_LABEL_KEYS[e.value]) })}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {isLoading ? (
                    <p className="text-base text-muted-foreground">{t("common:actions.loading")}</p>
                  ) : grouped.length === 0 ? (
                    <div className="text-center py-10 text-base text-muted-foreground">
                      {t("customFieldsPage.empty")}
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="w-8"></TableHead>
                            <TableHead>{t("customFieldsPage.table.label")}</TableHead>
                            <TableHead>{t("customFieldsPage.table.key")}</TableHead>
                            <TableHead>{t("customFieldsPage.table.type")}</TableHead>
                            <TableHead>{t("customFieldsPage.table.section")}</TableHead>
                            <TableHead>{t("customFieldsPage.table.required")}</TableHead>
                            <TableHead>{t("customFieldsPage.table.visible")}</TableHead>
                            <TableHead className="text-right">
                              {t("customFieldsPage.table.actions")}
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {grouped.map((f) => (
                            <TableRow key={f.id}>
                              <TableCell className="text-muted-foreground">
                                <GripVertical className="h-4 w-4" />
                              </TableCell>
                              <TableCell className="font-medium">{f.label}</TableCell>
                              <TableCell className="font-mono text-xs">{f.key}</TableCell>
                              <TableCell>
                                <Badge variant="secondary">
                                  {FIELD_TYPE_LABEL_KEYS[f.field_type]
                                    ? t(FIELD_TYPE_LABEL_KEYS[f.field_type])
                                    : f.field_type}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-base text-muted-foreground">
                                {f.section || "—"}
                              </TableCell>
                              <TableCell>
                                {f.is_required
                                  ? t("customFieldsPage.values.yes")
                                  : t("customFieldsPage.values.no")}
                              </TableCell>
                              <TableCell>
                                {f.is_visible
                                  ? t("customFieldsPage.values.yes")
                                  : t("customFieldsPage.values.hidden")}
                              </TableCell>
                              <TableCell className="text-right">
                                <Button
                                  variant="outline"
                                  size="iconSM"
                                  className="rounded-full"
                                  onClick={() => setEditing(f)}
                                  aria-label={t("common:actions.edit")}
                                  title={t("common:actions.edit")}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <DeleteButton id={f.id} label={f.label} />
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          ))}
        </Tabs>

        {(creating || editing) && (
          <FieldEditorDialog
            entity={entity}
            existing={editing}
            onClose={() => {
              setCreating(false);
              setEditing(null);
            }}
          />
        )}
      </main>
    </>
  );
}

function DeleteButton({ id, label }: { id: string; label: string }) {
  const { t } = useTranslation(["crm", "common"]);
  const del = useDeleteCustomField();
  return (
    <Button
      variant="outline"
      size="iconSM"
      className="rounded-full"
      aria-label={t("common:actions.delete")}
      title={t("common:actions.delete")}
      onClick={async () => {
        if (!(await confirmDialog(t("customFieldsPage.confirmDelete", { label })))) return;
        del.mutate(id, {
          onSuccess: () => toast.success(t("customFieldsPage.toasts.deleted")),
          onError: (e) =>
            toast.error(e instanceof Error ? e.message : t("customFieldsPage.toasts.deleteFailed")),
        });
      }}
    >
      <Trash2 className="h-4 w-4 text-destructive" />
    </Button>
  );
}

interface EditorProps {
  entity: CustomFieldEntity;
  existing: CustomFieldDefinition | null;
  onClose: () => void;
}

function FieldEditorDialog({ entity, existing, onClose }: EditorProps) {
  const { t } = useTranslation(["crm", "common"]);
  const create = useCreateCustomField();
  const update = useUpdateCustomField();

  const [label, setLabel] = useState(existing?.label ?? "");
  const [key, setKey] = useState(existing?.key ?? "");
  const [keyDirty, setKeyDirty] = useState(!!existing);
  const [fieldType, setFieldType] = useState<CustomFieldType>(existing?.field_type ?? "text");
  const [placeholder, setPlaceholder] = useState(existing?.placeholder ?? "");
  const [helpText, setHelpText] = useState(existing?.help_text ?? "");
  const [section, setSection] = useState(existing?.section ?? "");
  const [isRequired, setIsRequired] = useState(existing?.is_required ?? false);
  const [isUnique, setIsUnique] = useState(existing?.is_unique ?? false);
  const [isVisible, setIsVisible] = useState(existing?.is_visible ?? true);
  const [options, setOptions] = useState<CustomFieldOption[]>(existing?.options ?? []);
  const [relEntity, setRelEntity] = useState(existing?.relationship_entity ?? "contact");

  const needsOptions = OPTION_TYPES.includes(fieldType);

  const onLabelChange = (v: string) => {
    setLabel(v);
    if (!keyDirty) setKey(slug(v));
  };

  const submit = async () => {
    if (!label.trim()) return toast.error(t("customFieldsPage.toasts.labelRequired"));
    if (!key.trim()) return toast.error(t("customFieldsPage.toasts.keyRequired"));
    if (needsOptions && options.length === 0)
      return toast.error(t("customFieldsPage.toasts.optionsRequired"));

    const payload = {
      entity_type: entity,
      label: label.trim(),
      key: key.trim(),
      field_type: fieldType,
      placeholder: placeholder || null,
      help_text: helpText || null,
      section: section || null,
      is_required: isRequired,
      is_unique: isUnique,
      is_visible: isVisible,
      options: needsOptions ? options : [],
      relationship_entity: fieldType === "relationship" ? relEntity : null,
    };

    try {
      if (existing) {
        await update.mutateAsync({ id: existing.id, patch: payload });
        toast.success(t("customFieldsPage.toasts.updated"));
      } else {
        await create.mutateAsync(payload);
        toast.success(t("customFieldsPage.toasts.created"));
      }
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("customFieldsPage.toasts.saveFailed"));
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {existing
              ? t("customFieldsPage.editor.titleEdit")
              : t("customFieldsPage.editor.titleNew")}
          </DialogTitle>
          <DialogDescription>
            {t("customFieldsPage.editor.description", { entity: t(ENTITY_LABEL_KEYS[entity]) })}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 grid-cols-1 md:grid-cols-2">
          <div className="space-y-2">
            <Label>{t("customFieldsPage.editor.label")}</Label>
            <Input value={label} onChange={(e) => onLabelChange(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>{t("customFieldsPage.editor.key")}</Label>
            <Input
              value={key}
              disabled={!!existing}
              onChange={(e) => {
                setKeyDirty(true);
                setKey(slug(e.target.value));
              }}
              className="font-mono text-xs"
            />
          </div>
          <div className="space-y-2">
            <Label>{t("customFieldsPage.editor.type")}</Label>
            <Select
              value={fieldType}
              onValueChange={(v) => setFieldType(v as CustomFieldType)}
              disabled={!!existing}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CUSTOM_FIELD_TYPES.map((ft) => (
                  <SelectItem key={ft.value} value={ft.value}>
                    {t(FIELD_TYPE_LABEL_KEYS[ft.value])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>{t("customFieldsPage.editor.section")}</Label>
            <Input
              value={section}
              onChange={(e) => setSection(e.target.value)}
              placeholder={t("customFieldsPage.editor.sectionPlaceholder")}
            />
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>{t("customFieldsPage.editor.placeholder")}</Label>
            <Input value={placeholder} onChange={(e) => setPlaceholder(e.target.value)} />
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>{t("customFieldsPage.editor.helpText")}</Label>
            <Textarea value={helpText} rows={2} onChange={(e) => setHelpText(e.target.value)} />
          </div>

          {fieldType === "relationship" && (
            <div className="space-y-2 md:col-span-2">
              <Label>{t("customFieldsPage.editor.relatedEntity")}</Label>
              <Select value={relEntity} onValueChange={setRelEntity}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CUSTOM_FIELD_ENTITIES.map((e) => (
                    <SelectItem key={e.value} value={e.value}>
                      {t(ENTITY_LABEL_KEYS[e.value])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {needsOptions && (
            <div className="space-y-2 md:col-span-2">
              <Label>{t("customFieldsPage.editor.options")}</Label>
              <OptionsEditor value={options} onChange={setOptions} />
            </div>
          )}

          <div className="flex items-center justify-between md:col-span-2 gap-4 pt-2 flex-wrap">
            <label className="flex items-center gap-2 text-base">
              <Switch checked={isRequired} onCheckedChange={setIsRequired} />
              {t("customFieldsPage.editor.required")}
            </label>
            <label className="flex items-center gap-2 text-base">
              <Switch checked={isUnique} onCheckedChange={setIsUnique} />
              {t("customFieldsPage.editor.unique")}
            </label>
            <label className="flex items-center gap-2 text-base">
              <Switch checked={isVisible} onCheckedChange={setIsVisible} />
              {t("customFieldsPage.editor.visibleInForms")}
            </label>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("common:actions.cancel")}
          </Button>
          <Button onClick={submit} disabled={create.isPending || update.isPending}>
            <Save className="h-4 w-4 " />
            {existing ? t("common:actions.saveChanges") : t("customFieldsPage.editor.createField")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function OptionsEditor({
  value,
  onChange,
}: {
  value: CustomFieldOption[];
  onChange: (v: CustomFieldOption[]) => void;
}) {
  const { t } = useTranslation(["crm", "common"]);
  const [newLabel, setNewLabel] = useState("");
  const add = () => {
    const l = newLabel.trim();
    if (!l) return;
    const v = slug(l);
    if (value.some((o) => o.value === v)) {
      toast.error(t("customFieldsPage.options.duplicate"));
      return;
    }
    onChange([...value, { label: l, value: v }]);
    setNewLabel("");
  };
  return (
    <div className="space-y-2">
      {value.map((o, i) => (
        <div key={o.value} className="flex items-center gap-2">
          <Input
            value={o.label}
            onChange={(e) => {
              const next = [...value];
              next[i] = { ...o, label: e.target.value };
              onChange(next);
            }}
          />
          <span className="text-xs font-mono text-muted-foreground w-24 truncate">{o.value}</span>
          <Button
            variant="outline"
            size="iconSM"
            className="rounded-full shrink-0"
            aria-label={t("common:actions.remove")}
            onClick={() => onChange(value.filter((_, idx) => idx !== i))}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      ))}
      <div className="flex items-center gap-2">
        <Input
          placeholder={t("customFieldsPage.options.addPlaceholder")}
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <Button
          type="button"
          onClick={add}
          variant="secondary"
          aria-label={t("common:actions.add")}
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
