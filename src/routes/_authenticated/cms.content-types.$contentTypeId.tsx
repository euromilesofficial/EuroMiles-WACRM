/**
 * Content type detail — fields (schema) editor + entries list, tabbed.
 * Converts ElmapiCMS's FieldController/ContentController admin screens.
 * Field types: see src/features/cms/reference/field-types.ts (CMS_FIELD_TYPES).
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, GripVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AppTopbar } from "@/components/app/app-topbar";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { CMS_FIELD_TYPES, type CmsFieldType } from "@/features/cms/reference/field-types";
import { useFields, useCreateField, useDeleteField, useEntries, useCreateEntry } from "@/features/cms/hooks/use-cms";

export const Route = createFileRoute("/_authenticated/cms/content-types/$contentTypeId")({
  component: ContentTypeDetailPage,
});

function ContentTypeDetailPage() {
  const { contentTypeId } = Route.useParams();
  const { data: workspace } = useCurrentWorkspace();
  const { data: fields, isLoading: fieldsLoading } = useFields(contentTypeId);
  const createField = useCreateField();
  const deleteField = useDeleteField();
  const { data: entries, isLoading: entriesLoading } = useEntries(contentTypeId);
  const createEntry = useCreateEntry();

  const [fieldDialogOpen, setFieldDialogOpen] = useState(false);
  const [fieldName, setFieldName] = useState("");
  const [fieldLabel, setFieldLabel] = useState("");
  const [fieldType, setFieldType] = useState<CmsFieldType>("text");

  const handleCreateField = async () => {
    if (!fieldName.trim() || !fieldLabel.trim()) return;
    try {
      await createField.mutateAsync({
        data: {
          workspaceId: workspace?.id ?? "",
          contentTypeId,
          type: fieldType,
          name: fieldName.trim().toLowerCase().replace(/\s+/g, "_"),
          label: fieldLabel.trim(),
          sortOrder: fields?.length ?? 0,
        },
      });
      toast.success(`Field "${fieldLabel}" added`);
      setFieldDialogOpen(false);
      setFieldName("");
      setFieldLabel("");
      setFieldType("text");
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
            <div className="flex justify-end">
              <Button
                size="sm"
                onClick={async () => {
                  const row = await createEntry.mutateAsync({
                    data: { workspaceId: workspace?.id ?? "", contentTypeId },
                  });
                  toast.success("Entry created");
                  return row;
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" /> New entry
              </Button>
            </div>

            {entriesLoading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : !entries || entries.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-sm text-muted-foreground">No entries yet.</CardContent>
              </Card>
            ) : (
              <div className="divide-y rounded-md border">
                {entries.map((entry: any) => (
                  <Link
                    key={entry.id}
                    to="/cms/entries/$entryId"
                    params={{ entryId: entry.id }}
                    className="flex items-center justify-between px-4 py-3 hover:bg-muted/50"
                  >
                    <span className="text-sm">{entry.draft_content?.title ?? entry.id}</span>
                    <Badge variant={entry.state === "published" ? "default" : "secondary"}>{entry.state}</Badge>
                  </Link>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
