/**
 * Content type detail — fields (schema) editor + entries list, tabbed.
 * Converts ElmapiCMS's FieldController/ContentController admin screens.
 * Field types: see src/features/cms/reference/field-types.ts (CMS_FIELD_TYPES).
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useRef } from "react";
import { toast } from "sonner";
import { Plus, Trash2, GripVertical, Copy, Undo2, Archive, Columns3, Download, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { AppTopbar } from "@/components/app/app-topbar";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { CMS_FIELD_TYPES, type CmsFieldType } from "@/features/cms/reference/field-types";
import {
  useFields,
  useCreateField,
  useDeleteField,
  useEntries,
  useCreateEntry,
  useDuplicateEntry,
  useRestoreEntry,
  useBulkTrashEntries,
  useContentTypes,
  useColumnSettings,
  useSaveColumnSettings,
  useExportContentType,
  useImportContentTypeEntries,
} from "@/features/cms/hooks/use-cms";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

export const Route = createFileRoute("/_authenticated/cms/content-types/$contentTypeId")({
  component: ContentTypeDetailPage,
});

function ContentTypeDetailPage() {
  const { contentTypeId } = Route.useParams();
  const { data: workspace } = useCurrentWorkspace();
  const { data: fields, isLoading: fieldsLoading } = useFields(contentTypeId);
  const createField = useCreateField();
  const deleteField = useDeleteField();
  const [entryStateFilter, setEntryStateFilter] = useState<"draft" | "published" | "trashed" | undefined>(undefined);
  const { data: entries, isLoading: entriesLoading } = useEntries(contentTypeId, entryStateFilter);
  const [entrySearch, setEntrySearch] = useState("");
  const filteredEntries = (entries ?? []).filter((entry: Any) => {
    if (!entrySearch.trim()) return true;
    const needle = entrySearch.trim().toLowerCase();
    return JSON.stringify(entry.draft_content ?? {}).toLowerCase().includes(needle);
  });
  const createEntry = useCreateEntry();
  const duplicateEntry = useDuplicateEntry();
  const restoreEntry = useRestoreEntry();
  const bulkTrashEntries = useBulkTrashEntries();
  const [selectedEntryIds, setSelectedEntryIds] = useState<string[]>([]);
  const columnSettingsPage = `entries:${contentTypeId}`;
  const { data: columnSettings } = useColumnSettings(columnSettingsPage);
  const saveColumnSettings = useSaveColumnSettings();
  const visibleColumns: string[] = columnSettings?.columns ?? [];
  const exportContentType = useExportContentType();
  const importEntries = useImportContentTypeEntries();
  const importInputRef = useRef<HTMLInputElement>(null);

  const { data: allContentTypes } = useContentTypes(workspace?.id);
  const currentContentType = allContentTypes?.find((ct: Any) => ct.id === contentTypeId);
  // is_singleton was stored/shown but never enforced (final audit, round 4) —
  // the server now rejects a second entry; mirror that here so the button
  // disappears instead of surfacing a create-time error.
  const isSingletonFull = currentContentType?.is_singleton && (entries ?? []).some((e: Any) => e.state !== "trashed");

  const [fieldDialogOpen, setFieldDialogOpen] = useState(false);
  const [fieldName, setFieldName] = useState("");
  const [fieldLabel, setFieldLabel] = useState("");
  const [fieldType, setFieldType] = useState<CmsFieldType>("text");
  const [fieldRequired, setFieldRequired] = useState(false);
  const [enumChoicesText, setEnumChoicesText] = useState("");
  const [relationTargetId, setRelationTargetId] = useState("");

  const handleCreateField = async () => {
    if (!fieldName.trim() || !fieldLabel.trim()) return;
    const options: Record<string, unknown> | undefined =
      fieldType === "enumeration"
        ? { choices: enumChoicesText.split(",").map((c) => c.trim()).filter(Boolean) }
        : fieldType === "relation"
          ? { targetContentTypeId: relationTargetId }
          : undefined;
    try {
      await createField.mutateAsync({
        data: {
          workspaceId: workspace?.id ?? "",
          contentTypeId,
          type: fieldType,
          name: fieldName.trim().toLowerCase().replace(/\s+/g, "_"),
          label: fieldLabel.trim(),
          options,
          validations: fieldRequired ? { required: true } : undefined,
          sortOrder: fields?.length ?? 0,
        },
      });
      toast.success(`Field "${fieldLabel}" added`);
      setFieldDialogOpen(false);
      setFieldName("");
      setFieldLabel("");
      setFieldType("text");
      setFieldRequired(false);
      setEnumChoicesText("");
      setRelationTargetId("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add field");
    }
  };

  return (
    <div className="flex h-full flex-col">
      <AppTopbar title="Content type" />
      <div className="flex-1 overflow-y-auto p-6">
        <Tabs defaultValue="fields">
          <TabsList>
            <TabsTrigger value="fields">Fields</TabsTrigger>
            <TabsTrigger value="entries">Entries</TabsTrigger>
          </TabsList>

          <TabsContent value="fields" className="mt-4 space-y-3">
            <div className="flex justify-end">
              <Dialog open={fieldDialogOpen} onOpenChange={setFieldDialogOpen}>
                <DialogTrigger asChild>
                  <Button size="sm">
                    <Plus className="mr-1.5 h-4 w-4" /> Add field
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Add field</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4 py-2">
                    <div className="space-y-1.5">
                      <Label>Label</Label>
                      <Input value={fieldLabel} onChange={(e) => setFieldLabel(e.target.value)} placeholder="e.g. Hero Headline" />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Machine name</Label>
                      <Input value={fieldName} onChange={(e) => setFieldName(e.target.value)} placeholder="e.g. hero_headline" />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Type</Label>
                      <Select value={fieldType} onValueChange={(v) => setFieldType(v as CmsFieldType)}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {CMS_FIELD_TYPES.map((t) => (
                            <SelectItem key={t} value={t}>
                              {t}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    {fieldType === "enumeration" && (
                      <div className="space-y-1.5">
                        <Label>Choices (comma-separated)</Label>
                        <Input value={enumChoicesText} onChange={(e) => setEnumChoicesText(e.target.value)} placeholder="draft, in review, approved" />
                      </div>
                    )}
                    {fieldType === "relation" && (
                      <div className="space-y-1.5">
                        <Label>Relates to</Label>
                        <Select value={relationTargetId} onValueChange={setRelationTargetId}>
                          <SelectTrigger>
                            <SelectValue placeholder="Choose a content type" />
                          </SelectTrigger>
                          <SelectContent>
                            {(allContentTypes ?? []).map((ct: any) => (
                              <SelectItem key={ct.id} value={ct.id}>
                                {ct.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <Checkbox checked={fieldRequired} onCheckedChange={(c) => setFieldRequired(!!c)} />
                      <Label className="font-normal">Required</Label>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button onClick={handleCreateField} disabled={createField.isPending}>
                      Add
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>

            {fieldsLoading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : !fields || fields.length === 0 ? (
              <p className="text-sm text-muted-foreground">No fields yet.</p>
            ) : (
              <div className="divide-y rounded-md border">
                {fields.map((field: any) => (
                  <div key={field.id} className="flex items-center gap-3 px-4 py-3">
                    <GripVertical className="h-4 w-4 text-muted-foreground" />
                    <div className="flex-1">
                      <p className="text-sm font-medium">{field.label}</p>
                      <p className="text-xs text-muted-foreground">{field.name}</p>
                    </div>
                    <Badge variant="secondary">{field.type}</Badge>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      onClick={async () => {
                        await deleteField.mutateAsync({ data: { id: field.id } });
                        toast.success("Field removed");
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="entries" className="mt-4 space-y-3">
            <div className="flex items-center justify-between">
              <Tabs value={entryStateFilter ?? "all"} onValueChange={(v) => setEntryStateFilter(v === "all" ? undefined : (v as any))}>
                <TabsList>
                  <TabsTrigger value="all">All</TabsTrigger>
                  <TabsTrigger value="draft">Draft</TabsTrigger>
                  <TabsTrigger value="published">Published</TabsTrigger>
                  <TabsTrigger value="trashed">Trashed</TabsTrigger>
                </TabsList>
              </Tabs>
              <div className="flex items-center gap-2">
                <Input
                  value={entrySearch}
                  onChange={(e) => setEntrySearch(e.target.value)}
                  placeholder="Search entries…"
                  className="h-8 w-48"
                />
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm">
                      <Columns3 className="mr-1.5 h-4 w-4" /> Columns
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-64 space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">Show field columns</p>
                    {(fields ?? []).map((field: Any) => (
                      <label key={field.id} className="flex items-center gap-2 text-sm">
                        <Checkbox
                          checked={visibleColumns.includes(field.name)}
                          onCheckedChange={(checked) => {
                            const next = checked ? [...visibleColumns, field.name] : visibleColumns.filter((c) => c !== field.name);
                            saveColumnSettings.mutate({ data: { page: columnSettingsPage, columns: next } });
                          }}
                        />
                        {field.label}
                      </label>
                    ))}
                    {(fields ?? []).length === 0 && <p className="text-xs text-muted-foreground">No fields yet.</p>}
                  </PopoverContent>
                </Popover>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={exportContentType.isPending}
                  onClick={async () => {
                    const payload = await exportContentType.mutateAsync({ data: { contentTypeId } });
                    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `${payload.contentType.slug}-export.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  <Download className="mr-1.5 h-4 w-4" /> Export
                </Button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file || !workspace?.id) return;
                    try {
                      const parsed = JSON.parse(await file.text());
                      if (parsed.format !== "euromiles-cms-content-export") throw new Error("Not a recognized export file.");
                      const result = await importEntries.mutateAsync({
                        data: { workspaceId: workspace.id, contentTypeId, entries: parsed.entries ?? [] },
                      });
                      toast.success(`Imported ${result.imported} entries`);
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : "Import failed");
                    }
                  }}
                />
                <Button variant="outline" size="sm" disabled={importEntries.isPending} onClick={() => importInputRef.current?.click()}>
                  <Upload className="mr-1.5 h-4 w-4" /> Import
                </Button>
                {selectedEntryIds.length > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      if (!confirm(`Trash ${selectedEntryIds.length} entries?`)) return;
                      await bulkTrashEntries.mutateAsync({ data: { ids: selectedEntryIds } });
                      setSelectedEntryIds([]);
                      toast.success("Entries trashed");
                    }}
                  >
                    <Archive className="mr-1.5 h-4 w-4" /> Trash {selectedEntryIds.length} selected
                  </Button>
                )}
                {!isSingletonFull && (
                  <Button
                    size="sm"
                    onClick={async () => {
                      try {
                        const row = await createEntry.mutateAsync({
                          data: { workspaceId: workspace?.id ?? "", contentTypeId },
                        });
                        toast.success("Entry created");
                        return row;
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Could not create entry");
                      }
                    }}
                  >
                    <Plus className="mr-1.5 h-4 w-4" /> New entry
                  </Button>
                )}
              </div>
            </div>

            {entriesLoading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : filteredEntries.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-sm text-muted-foreground">
                  {entrySearch.trim() ? "No entries match your search." : "No entries yet."}
                </CardContent>
              </Card>
            ) : (
              <div className="divide-y rounded-md border">
                {filteredEntries.map((entry: any) => (
                  <div key={entry.id} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50">
                    <Checkbox
                      checked={selectedEntryIds.includes(entry.id)}
                      onCheckedChange={(checked) =>
                        setSelectedEntryIds((prev) => (checked ? [...prev, entry.id] : prev.filter((id) => id !== entry.id)))
                      }
                    />
                    <Link to="/cms/entries/$entryId" params={{ entryId: entry.id }} className="flex-1 text-sm">
                      {entry.draft_content?.title ?? entry.id}
                    </Link>
                    {visibleColumns.map((columnName) => {
                      const raw = (entry.draft_content as Record<string, unknown> | null)?.[columnName];
                      const display = raw == null ? "" : typeof raw === "object" ? JSON.stringify(raw) : String(raw);
                      return (
                        <span key={columnName} className="w-32 shrink-0 truncate text-xs text-muted-foreground" title={display}>
                          {display}
                        </span>
                      );
                    })}
                    <Badge variant={entry.state === "published" ? "default" : "secondary"}>{entry.state}</Badge>
                    {entry.state === "trashed" ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground"
                        onClick={async () => {
                          await restoreEntry.mutateAsync({ data: { id: entry.id } });
                          toast.success("Restored");
                        }}
                      >
                        <Undo2 className="h-4 w-4" />
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground"
                        onClick={async () => {
                          const row = await duplicateEntry.mutateAsync({ data: { id: entry.id } });
                          toast.success("Entry duplicated");
                          return row;
                        }}
                      >
                        <Copy className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
