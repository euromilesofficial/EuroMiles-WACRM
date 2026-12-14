/**
 * Entry editor: a dynamic form built from the content type's field
 * definitions, plus draft/publish/revert/discard controls and version
 * history. Converts ElmapiCMS's content-entry edit screen + its
 * versioning UI (ContentEntryVersioningService) — see
 * docs/cms/ELMAPICMS_FULL_CATALOG.md §3-4.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { History, RotateCcw, Undo2, UploadCloud, Images, Sparkles, Languages } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { AppTopbar } from "@/components/app/app-topbar";
import { supabase } from "@/integrations/supabase/client";
import {
  useUpdateEntryDraft,
  usePublishEntry,
  useUnpublishEntry,
  useRevertEntryToVersion,
  useDiscardUnpublishedChanges,
  useEntryVersions,
  useImproveFieldText,
  useTranslations,
  useCreateTranslation,
  useTranslateWithAi,
  useUnlinkTranslation,
} from "@/features/cms/hooks/use-cms";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/cms/entries/$entryId")({
  component: EntryEditorPage,
});

function useEntry(entryId: string) {
  return useQuery({
    queryKey: ["cms", "entry", entryId],
    queryFn: async () => {
      const { data, error } = await supabase.from("cms_entries").select("*").eq("id", entryId).single();
      if (error) throw error;
      return data;
    },
  });
}

function useContentTypeFields(contentTypeId: string | undefined) {
  return useQuery({
    queryKey: ["cms", "fields-for-entry", contentTypeId],
    queryFn: async () => {
      const { data, error } = await supabase.from("cms_fields").select("*").eq("content_type_id", contentTypeId!).order("sort_order");
      if (error) throw error;
      return data;
    },
    enabled: !!contentTypeId,
  });
}

function useRelationOptions(targetContentTypeId: string | undefined) {
  return useQuery({
    queryKey: ["cms", "relation-options", targetContentTypeId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cms_entries")
        .select("id, draft_content")
        .eq("content_type_id", targetContentTypeId!)
        .neq("state", "trashed")
        .limit(200);
      if (error) throw error;
      return data as Array<{ id: string; draft_content: Record<string, unknown> }>;
    },
    enabled: !!targetContentTypeId,
  });
}

function RelationFieldInput({ field, value, onChange }: { field: any; value: unknown; onChange: (v: unknown) => void }) {
  const targetContentTypeId = field.options?.targetContentTypeId;
  const { data: options, isLoading } = useRelationOptions(targetContentTypeId);
  if (!targetContentTypeId) {
    return <p className="text-xs text-muted-foreground">Relation target not configured on this field.</p>;
  }
  return (
    <Select value={(value as string) ?? ""} onValueChange={onChange}>
      <SelectTrigger>
        <SelectValue placeholder={isLoading ? "Loading…" : "Choose an entry"} />
      </SelectTrigger>
      <SelectContent>
        {(options ?? []).map((entry) => (
          <SelectItem key={entry.id} value={entry.id}>
            {(entry.draft_content?.title as string) ?? (entry.draft_content?.name as string) ?? entry.id}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** "Pick an existing asset" — previously a media field could only upload a new file (final audit, round 4). */
function MediaLibraryPicker({ workspaceId, onPick }: { workspaceId?: string; onPick: (url: string) => void }) {
  const [open, setOpen] = useState(false);
  const { data: assets, isLoading } = useQuery({
    queryKey: ["cms", "media", workspaceId],
    queryFn: async () => {
      const { listCmsMedia } = await import("@/features/cms/media-upload");
      return listCmsMedia(workspaceId!);
    },
    enabled: open && !!workspaceId,
  });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="icon" disabled={!workspaceId}>
          <Images className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72">
        <p className="mb-2 text-xs font-medium text-muted-foreground">Media library</p>
        {isLoading ? (
          <p className="text-xs text-muted-foreground">Loading…</p>
        ) : !assets || assets.length === 0 ? (
          <p className="text-xs text-muted-foreground">No images uploaded yet.</p>
        ) : (
          <div className="grid max-h-64 grid-cols-4 gap-1.5 overflow-y-auto">
            {assets.map((asset) => (
              <button
                key={asset.path}
                type="button"
                className="overflow-hidden rounded border hover:ring-2 hover:ring-primary"
                onClick={() => {
                  onPick(asset.url);
                  setOpen(false);
                }}
              >
                <img src={asset.url} alt={asset.name} className="h-14 w-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** Per-field "Ask AI" helper — ElmapiCMS's ContentTextAgent (ELMAPICMS_FULL_CATALOG.md §7.2), a small single-field improve/generate tool distinct from the page-builder's own agent. */
function AskAiTextButton({ currentText, onResult }: { currentText: string; onResult: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const [instruction, setInstruction] = useState("");
  const improve = useImproveFieldText();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="icon" className="h-6 w-6" title="Ask AI">
          <Sparkles className="h-3.5 w-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 space-y-2">
        <Label className="text-xs">{currentText.trim() ? "Improve this text" : "Generate text"}</Label>
        <Input
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder={currentText.trim() ? "e.g. make it more concise" : "e.g. a short welcome message"}
        />
        <Button
          size="sm"
          className="w-full"
          disabled={improve.isPending || !instruction.trim()}
          onClick={async () => {
            try {
              const result = await improve.mutateAsync({ data: { currentText, instruction: instruction.trim() } });
              onResult(result.text);
              setOpen(false);
              setInstruction("");
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "AI request failed");
            }
          }}
        >
          {improve.isPending ? "Thinking…" : "Generate"}
        </Button>
      </PopoverContent>
    </Popover>
  );
}

function FieldInput({
  field,
  value,
  onChange,
  workspaceId,
  allFields,
}: {
  field: any;
  value: unknown;
  onChange: (v: unknown) => void;
  workspaceId?: string;
  allFields?: any[];
}) {
  switch (field.type) {
    case "group": {
      // CMS_FIELD_TYPES includes "group" (nesting via parent_field_id), but
      // the switch had no case for it — it fell to `default`, a plain
      // <Input> bound to what is actually a nested object, rendering
      // "[object Object]" and overwriting the group's data with a string on
      // any edit (final audit, round 4).
      const children = (allFields ?? []).filter((f) => f.parent_field_id === field.id);
      const groupValue = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
      if (children.length === 0) {
        return <p className="text-xs text-muted-foreground">This group has no sub-fields yet.</p>;
      }
      return (
        <div className="space-y-3 rounded-md border p-3">
          {children.map((child) => (
            <div key={child.id} className="space-y-1.5">
              <Label className="text-xs">{child.label}</Label>
              <FieldInput
                field={child}
                value={groupValue[child.name]}
                onChange={(v) => onChange({ ...groupValue, [child.name]: v })}
                workspaceId={workspaceId}
                allFields={allFields}
              />
            </div>
          ))}
        </div>
      );
    }
    case "enumeration": {
      const options: string[] = field.options?.choices ?? [];
      return (
        <Select value={(value as string) ?? ""} onValueChange={onChange}>
          <SelectTrigger>
            <SelectValue placeholder="Choose an option" />
          </SelectTrigger>
          <SelectContent>
            {options.map((opt) => (
              <SelectItem key={opt} value={opt}>
                {opt}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    }
    case "relation":
      return <RelationFieldInput field={field} value={value} onChange={onChange} />;
    case "json":
      return (
        <Textarea
          value={typeof value === "string" ? value : JSON.stringify(value ?? {}, null, 2)}
          onChange={(e) => {
            try {
              onChange(JSON.parse(e.target.value));
            } catch {
              onChange(e.target.value);
            }
          }}
          rows={6}
          className="font-mono text-xs"
        />
      );
    case "slug":
      return (
        <Input
          value={(value as string) ?? ""}
          onChange={(e) => onChange(e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-"))}
        />
      );
    case "longtext":
    case "richtext":
      return (
        <div className="relative">
          <Textarea value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} rows={5} className="pr-8" />
          <div className="absolute right-1 top-1">
            <AskAiTextButton currentText={(value as string) ?? ""} onResult={onChange} />
          </div>
        </div>
      );
    case "boolean":
      return <Switch checked={!!value} onCheckedChange={onChange} />;
    case "number":
      return <Input type="number" value={(value as number) ?? ""} onChange={(e) => onChange(Number(e.target.value))} />;
    case "date":
      return <Input type="date" value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />;
    case "datetime":
      return <Input type="datetime-local" value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />;
    case "color":
      return <Input type="color" value={(value as string) ?? "#000000"} onChange={(e) => onChange(e.target.value)} />;
    case "email":
      return <Input type="email" value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />;
    case "password":
      return <Input type="password" value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />;
    case "media": {
      // The upload button had no onClick at all — uploadCmsImage() (media-upload.ts)
      // was real and exported but never called from here (final audit, round 4).
      const inputId = `cms-media-upload-${field.name}`;
      return (
        <div className="flex items-center gap-2">
          <Input value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} placeholder="Media URL" />
          <input
            id={inputId}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file || !workspaceId) return;
              try {
                const { uploadCmsImage } = await import("@/features/cms/media-upload");
                const { url } = await uploadCmsImage(file, workspaceId);
                onChange(url);
                toast.success("Image uploaded");
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Upload failed");
              }
            }}
          />
          <Button type="button" variant="outline" size="icon" disabled={!workspaceId} onClick={() => document.getElementById(inputId)?.click()}>
            <UploadCloud className="h-4 w-4" />
          </Button>
          <MediaLibraryPicker workspaceId={workspaceId} onPick={onChange} />
        </div>
      );
    }
    default:
      return <Input value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />;
  }
}

function EntryEditorPage() {
  const { entryId } = Route.useParams();
  const { data: entry, isLoading } = useEntry(entryId);
  const { data: fields } = useContentTypeFields(entry?.content_type_id);
  const { data: versions } = useEntryVersions(entryId);

  const updateDraft = useUpdateEntryDraft();
  const publish = usePublishEntry();
  const unpublish = useUnpublishEntry();
  const revert = useRevertEntryToVersion();
  const discard = useDiscardUnpublishedChanges();
  const { data: translations } = useTranslations(entryId);
  const createTranslation = useCreateTranslation();
  const translateWithAi = useTranslateWithAi();
  const unlinkTranslation = useUnlinkTranslation();
  const [newLocale, setNewLocale] = useState("");

  const [draftContent, setDraftContent] = useState<Record<string, unknown>>({});

  useEffect(() => {
    if (entry?.draft_content) setDraftContent(entry.draft_content);
  }, [entry?.id]);

  if (isLoading || !entry) {
    return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;
  }

  const setFieldValue = (name: string, value: unknown) => setDraftContent((prev) => ({ ...prev, [name]: value }));

  const handleSaveDraft = async () => {
    await updateDraft.mutateAsync({ data: { id: entryId, draftContent } });
    toast.success("Draft saved");
  };

  const handlePublish = async () => {
    try {
      await updateDraft.mutateAsync({ data: { id: entryId, draftContent } });
      await publish.mutateAsync({ data: { id: entryId } });
      toast.success("Published");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to publish");
    }
  };

  return (
    <div className="flex h-full flex-col">
      <AppTopbar title="Edit entry" />
      <div className="flex items-center justify-between border-b px-6 py-3">
        <div className="flex items-center gap-2">
          <Badge variant={entry.state === "published" ? "default" : "secondary"}>{entry.state}</Badge>
          {entry.is_draft_dirty && <Badge variant="outline">Unpublished changes</Badge>}
        </div>
        <div className="flex items-center gap-2">
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm">
                <History className="mr-1.5 h-4 w-4" /> Version history
              </Button>
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Version history</SheetTitle>
              </SheetHeader>
              <div className="mt-4 space-y-2">
                {!versions || versions.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No published versions yet.</p>
                ) : (
                  versions.map((v: any) => (
                    <div key={v.id} className="flex items-center justify-between rounded-md border px-3 py-2">
                      <div>
                        <p className="text-sm font-medium">Version {v.version_number}</p>
                        <p className="text-xs text-muted-foreground">{new Date(v.published_at ?? v.created_at).toLocaleString()}</p>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={async () => {
                          const updated = await revert.mutateAsync({ data: { id: entryId, versionNumber: v.version_number } });
                          setDraftContent(updated.draft_content);
                          toast.success(`Reverted to version ${v.version_number}`);
                        }}
                      >
                        <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Revert to this
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </SheetContent>
          </Sheet>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm">
                <Languages className="mr-1.5 h-4 w-4" /> {entry.locale}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-72 space-y-3">
              <p className="text-xs font-medium text-muted-foreground">Translations</p>
              {(translations ?? []).length <= 1 ? (
                <p className="text-xs text-muted-foreground">No linked translations yet.</p>
              ) : (
                <div className="space-y-1">
                  {(translations ?? []).map((t: any) => (
                    <div key={t.id} className="flex items-center justify-between text-sm">
                      {t.id === entryId ? (
                        <span className="font-medium">{t.locale} (this entry)</span>
                      ) : (
                        <Link to="/cms/entries/$entryId" params={{ entryId: t.id }} className="hover:underline">
                          {t.locale}
                        </Link>
                      )}
                      {t.id === entryId && (translations ?? []).length > 1 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 px-1.5 text-xs text-muted-foreground"
                          onClick={async () => {
                            await unlinkTranslation.mutateAsync({ data: { entryId } });
                            toast.success("Unlinked from translation group");
                          }}
                        >
                          Unlink
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <div className="space-y-1.5 border-t pt-3">
                <Label className="text-xs">New locale code</Label>
                <Input value={newLocale} onChange={(e) => setNewLocale(e.target.value)} placeholder="e.g. fr, de, es" />
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    disabled={createTranslation.isPending || !newLocale.trim()}
                    onClick={async () => {
                      try {
                        const row = await createTranslation.mutateAsync({ data: { entryId, locale: newLocale.trim() } });
                        toast.success(`Created ${newLocale} copy`);
                        setNewLocale("");
                        return row;
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Failed to create translation");
                      }
                    }}
                  >
                    Copy as-is
                  </Button>
                  <Button
                    size="sm"
                    className="flex-1"
                    disabled={translateWithAi.isPending || !newLocale.trim()}
                    onClick={async () => {
                      try {
                        await translateWithAi.mutateAsync({ data: { entryId, locale: newLocale.trim() } });
                        toast.success(`Translated to ${newLocale}`);
                        setNewLocale("");
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Translation failed");
                      }
                    }}
                  >
                    <Sparkles className="mr-1.5 h-3.5 w-3.5" /> {translateWithAi.isPending ? "Translating…" : "Translate with AI"}
                  </Button>
                </div>
              </div>
            </PopoverContent>
          </Popover>
          {entry.published_version_id && entry.is_draft_dirty && (
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                const updated = await discard.mutateAsync({ data: { id: entryId } });
                setDraftContent(updated.draft_content);
                toast.success("Discarded unpublished changes");
              }}
            >
              <Undo2 className="mr-1.5 h-4 w-4" /> Discard changes
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={handleSaveDraft} disabled={updateDraft.isPending}>
            Save draft
          </Button>
          {entry.state === "published" && (
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                await unpublish.mutateAsync({ data: { id: entryId } });
                toast.success("Unpublished");
              }}
            >
              Unpublish
            </Button>
          )}
          <Button size="sm" onClick={handlePublish} disabled={publish.isPending}>
            Publish
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-2xl space-y-5">
          {!fields || fields.length === 0 ? (
            <p className="text-sm text-muted-foreground">This content type has no fields yet — add some first.</p>
          ) : (
            fields
              .filter((field: any) => !field.parent_field_id)
              .map((field: any) => (
              <div key={field.id} className="space-y-1.5">
                <Label>
                  {field.label}
                  {field.validations?.required && <span className="ml-1 text-destructive">*</span>}
                </Label>
                {field.description && <p className="text-xs text-muted-foreground">{field.description}</p>}
                <FieldInput
                  field={field}
                  value={draftContent[field.name]}
                  onChange={(v) => setFieldValue(field.name, v)}
                  workspaceId={entry.workspace_id}
                  allFields={fields}
                />
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
