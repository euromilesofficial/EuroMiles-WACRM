import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus, Pencil, Trash2, Save, Star, Wand2, Sparkles, BarChart3 } from "lucide-react";
import { toast } from "sonner";
import { useNavLabel } from "@/lib/i18n/nav-label";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ColorPicker } from "@/components/ui/color-picker";
import { SearchBox } from "@/shared/components/search-box";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card as StatCard } from "@/components/ui/card";
import { AppTopbar } from "@/components/app/app-topbar";

import {
  useTags,
  useCreateTag,
  useUpdateTag,
  useDeleteTag,
  useTagsRealtime,
  useTagAnalytics,
  TAG_ENTITIES,
  type TagRow,
  type SegmentRules,
  type TagEntity,
} from "@/hooks/use-tags";
import { TagBadge } from "@/components/app/tags/tag-badge";
import { SegmentBuilder } from "@/components/app/tags/segment-builder";
import { SegmentList } from "@/components/app/tags/segment-list";

export const Route = createFileRoute("/_authenticated/tags")({
  component: TagsPage,
});

const ENTITY_LABEL_KEYS = {
  contact: "tagsPage.entities.contact",
  company: "tagsPage.entities.company",
  lead: "tagsPage.entities.lead",
  customer: "tagsPage.entities.customer",
  deal: "tagsPage.entities.deal",
  task: "tagsPage.entities.task",
} as const satisfies Record<TagEntity, string>;

const DEFAULT_COLORS = [
  "#6366f1",
  "#ec4899",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#06b6d4",
  "#0ea5e9",
  "#8b5cf6",
  "#64748b",
];

function TagsPage() {
  useTagsRealtime();
  const { t } = useTranslation(["crm", "common"]);
  const navLabel = useNavLabel();
  const { data: tags = [], isLoading } = useTags();
  const [editing, setEditing] = useState<TagRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState("");
  const [tab, setTab] = useState("all");
  const [segmentEntity, setSegmentEntity] = useState<TagEntity>("contact");

  const view = useMemo(() => {
    let list = tags;
    if (tab === "favorites") list = list.filter((tag) => tag.is_favorite);
    if (tab === "smart") list = list.filter((tag) => tag.is_smart);
    if (tab === "ai") list = list.filter((tag) => tag.is_ai_generated);
    const q = filter.trim().toLowerCase();
    if (q) list = list.filter((tag) => tag.name.toLowerCase().includes(q));
    return list;
  }, [tags, tab, filter]);

  return (
    <>
      <AppTopbar
        title={navLabel("Tags & Segments")}
        subtitle={t("tagsPage.subtitle")}
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4 " /> {t("tagsPage.newTag")}
          </Button>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <TagStats />

        <Tabs value={tab} onValueChange={setTab}>
          <div className="flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
            <TabsList>
              <TabsTrigger value="all">{t("tagsPage.tabs.all")}</TabsTrigger>
              <TabsTrigger value="favorites">
                <Star className="h-3.5 w-3.5 " /> {t("tagsPage.tabs.favorites")}
              </TabsTrigger>
              <TabsTrigger value="smart">
                <Wand2 className="h-3.5 w-3.5 " /> {t("tagsPage.tabs.smart")}
              </TabsTrigger>
              <TabsTrigger value="ai">
                <Sparkles className="h-3.5 w-3.5 " /> {t("tagsPage.tabs.ai")}
              </TabsTrigger>
              <TabsTrigger value="segments">{navLabel("Segments")}</TabsTrigger>
            </TabsList>
            {tab !== "segments" && (
              <SearchBox
                size="sm"
                placeholder={t("tagsPage.searchPlaceholder")}
                value={filter}
                onValueChange={setFilter}
                className="w-full md:max-w-xs"
              />
            )}
          </div>

          <TabsContent value={tab === "segments" ? "all" : tab} className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t("tagsPage.table.cardTitle")}</CardTitle>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <p className="text-base text-muted-foreground">{t("common:actions.loading")}</p>
                ) : view.length === 0 ? (
                  <div className="text-center py-10 text-base text-muted-foreground">
                    {t("tagsPage.empty")}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t("tagsPage.table.columns.tag")}</TableHead>
                          <TableHead>{t("tagsPage.table.columns.description")}</TableHead>
                          <TableHead>{t("tagsPage.table.columns.type")}</TableHead>
                          <TableHead>{t("tagsPage.table.columns.favorite")}</TableHead>
                          <TableHead className="text-right">
                            {t("tagsPage.table.columns.actions")}
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {view.map((tag) => (
                          <TableRow key={tag.id}>
                            <TableCell>
                              <TagBadge tag={tag} />
                            </TableCell>
                            <TableCell className="text-base text-muted-foreground max-w-md">
                              {tag.description || "—"}
                            </TableCell>
                            <TableCell className="text-base">
                              {tag.is_smart
                                ? t("tagsPage.types.smart")
                                : tag.is_ai_generated
                                  ? t("tagsPage.types.ai")
                                  : t("tagsPage.types.manual")}
                            </TableCell>
                            <TableCell>{tag.is_favorite ? "★" : "—"}</TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="outline"
                                size="iconSM"
                                className="rounded-full"
                                onClick={() => setEditing(tag)}
                                aria-label={t("common:actions.edit")}
                                title={t("common:actions.edit")}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <DeleteBtn id={tag.id} name={tag.name} />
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
          <TabsContent value="segments" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t("tagsPage.segments.cardTitle")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-3">
                  <Label htmlFor="segment-entity">{t("tagsPage.segments.recordType")}</Label>
                  <Select
                    value={segmentEntity}
                    onValueChange={(value) => setSegmentEntity(value as TagEntity)}
                  >
                    <SelectTrigger id="segment-entity" className="w-48">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TAG_ENTITIES.map((entity) => (
                        <SelectItem key={entity.value} value={entity.value}>
                          {t(ENTITY_LABEL_KEYS[entity.value])}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <SegmentList
                  key={segmentEntity}
                  entityType={segmentEntity}
                  showAllRecords={false}
                />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {(creating || editing) && (
          <TagEditor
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

function DeleteBtn({ id, name }: { id: string; name: string }) {
  const { t } = useTranslation(["crm", "common"]);
  const del = useDeleteTag();
  return (
    <Button
      variant="outline"
      size="iconSM"
      className="rounded-full"
      aria-label={t("common:actions.delete")}
      title={t("common:actions.delete")}
      onClick={async () => {
        if (!(await confirmDialog(t("tagsPage.confirmDelete", { name })))) return;
        del.mutate(id, {
          onSuccess: () => toast.success(t("tagsPage.toasts.deleted")),
          onError: (e) =>
            toast.error(e instanceof Error ? e.message : t("tagsPage.toasts.deleteFailed")),
        });
      }}
    >
      <Trash2 className="h-4 w-4 text-destructive" />
    </Button>
  );
}

type TagStatRow = TagRow & { counts?: { total?: number } };

function TagStats() {
  const { t, i18n } = useTranslation("crm");
  const locale = i18n.language || "en";
  const { data = [], isLoading } = useTagAnalytics();
  if (isLoading || data.length === 0) return null;
  const stats = data as TagStatRow[];
  const totalTags = stats.length;
  const totalAssigns = stats.reduce((s, tag) => s + (tag.counts?.total ?? 0), 0);
  const smart = stats.filter((tag) => tag.is_smart).length;
  const ai = stats.filter((tag) => tag.is_ai_generated).length;
  const top = [...stats]
    .sort((a, b) => (b.counts?.total ?? 0) - (a.counts?.total ?? 0))
    .slice(0, 5);
  return (
    <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
      <StatCard className="p-4">
        <p className="text-xs text-muted-foreground">{t("tagsPage.stats.totalTags")}</p>
        <p className="text-2xl font-bold">{new Intl.NumberFormat(locale).format(totalTags)}</p>
      </StatCard>
      <StatCard className="p-4">
        <p className="text-xs text-muted-foreground">{t("tagsPage.stats.assignments")}</p>
        <p className="text-2xl font-bold">{new Intl.NumberFormat(locale).format(totalAssigns)}</p>
      </StatCard>
      <StatCard className="p-4">
        <p className="text-xs text-muted-foreground">{t("tagsPage.stats.smartTags")}</p>
        <p className="text-2xl font-bold">{new Intl.NumberFormat(locale).format(smart)}</p>
      </StatCard>
      <StatCard className="p-4">
        <p className="text-xs text-muted-foreground">{t("tagsPage.stats.aiGenerated")}</p>
        <p className="text-2xl font-bold">{new Intl.NumberFormat(locale).format(ai)}</p>
      </StatCard>
      <Card className="col-span-2 md:col-span-4">
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <BarChart3 className="h-4 w-4" /> {t("tagsPage.stats.topTags")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {top.map((tag) => (
            <div key={tag.id} className="flex items-center gap-3">
              <div className="w-40 truncate">
                <TagBadge tag={tag as TagRow} />
              </div>
              <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                <div
                  className="h-full"
                  style={{
                    width: `${totalAssigns ? ((tag.counts?.total ?? 0) / totalAssigns) * 100 : 0}%`,
                    backgroundColor: tag.color || "#6366f1",
                  }}
                />
              </div>
              <span className="text-xs w-10 text-right text-muted-foreground">
                {new Intl.NumberFormat(locale).format(tag.counts?.total ?? 0)}
              </span>
            </div>
          ))}
          {top.length === 0 && (
            <p className="text-xs text-muted-foreground">{t("tagsPage.stats.noAssignments")}</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function TagEditor({ existing, onClose }: { existing: TagRow | null; onClose: () => void }) {
  const { t } = useTranslation(["crm", "common"]);
  const { data: allTags = [] } = useTags();
  const create = useCreateTag();
  const update = useUpdateTag();

  const [name, setName] = useState(existing?.name ?? "");
  const [description, setDescription] = useState(existing?.description ?? "");
  const [color, setColor] = useState(existing?.color ?? DEFAULT_COLORS[0]);
  const [parentId, setParentId] = useState<string | "none">(existing?.parent_id ?? "none");
  const [isFavorite, setIsFavorite] = useState(existing?.is_favorite ?? false);
  const [isSmart, setIsSmart] = useState(existing?.is_smart ?? false);
  const [smartEntity, setSmartEntity] = useState<TagEntity>(
    existing?.rules?.entity_type ?? "contact",
  );
  const [rules, setRules] = useState<SegmentRules>(
    existing?.rules && (existing.rules as SegmentRules).conditions
      ? (existing.rules as SegmentRules)
      : { operator: "AND", conditions: [] },
  );

  const submit = async () => {
    if (!name.trim()) return toast.error(t("tagsPage.toasts.nameRequired"));
    const payload = {
      name: name.trim(),
      description: description || null,
      color,
      parent_id: parentId === "none" ? null : parentId,
      is_favorite: isFavorite,
      is_smart: isSmart,
      rules: isSmart
        ? { ...rules, entity_type: smartEntity }
        : ({ operator: "AND", conditions: [] } as SegmentRules),
    };
    try {
      if (existing) {
        await update.mutateAsync({ id: existing.id, patch: payload });
        toast.success(t("tagsPage.toasts.updated"));
      } else {
        await create.mutateAsync(payload);
        toast.success(t("tagsPage.toasts.created"));
      }
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common:status.somethingWrong"));
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {existing ? t("tagsPage.editor.titleEdit") : t("tagsPage.editor.titleNew")}
          </DialogTitle>
          <DialogDescription>{t("tagsPage.editor.description")}</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>{t("tagsPage.editor.name")}</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>{t("tagsPage.editor.color")}</Label>
            <div className="flex items-center gap-2 flex-wrap">
              {DEFAULT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={t("tagsPage.editor.colorAria", { color: c })}
                  onClick={() => setColor(c)}
                  className={`h-10 w-10 rounded-full border-2 ${
                    color === c ? "border-foreground" : "border-transparent"
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
              <ColorPicker
                showInput={false}
                allowOpacity={false}
                value={color}
                onChange={setColor}
                presets={DEFAULT_COLORS}
                ariaLabel={t("tagsPage.editor.customColorAria")}
                swatchClassName="h-10 w-10 rounded-full"
              />
            </div>
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>{t("tagsPage.editor.descriptionLabel")}</Label>
            <Textarea
              rows={2}
              value={description ?? ""}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>{t("tagsPage.editor.parentTag")}</Label>
            <Select value={parentId} onValueChange={setParentId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t("tagsPage.editor.noParent")}</SelectItem>
                {allTags
                  .filter((tag) => tag.id !== existing?.id)
                  .map((tag) => (
                    <SelectItem key={tag.id} value={tag.id}>
                      {tag.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-6 md:col-span-2 flex-wrap">
            <label className="flex items-center gap-2 text-base">
              <Switch checked={isFavorite} onCheckedChange={setIsFavorite} />
              {t("tagsPage.editor.favorite")}
            </label>
            <label className="flex items-center gap-2 text-base">
              <Switch checked={isSmart} onCheckedChange={setIsSmart} />
              {t("tagsPage.editor.smartTag")}
            </label>
          </div>

          {isSmart && (
            <div className="space-y-3 md:col-span-2 border rounded-control p-3 bg-muted/30">
              <div className="flex items-center gap-2">
                <Label className="text-base">{t("tagsPage.editor.appliesTo")}</Label>
                <Select value={smartEntity} onValueChange={(v) => setSmartEntity(v as TagEntity)}>
                  <SelectTrigger className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TAG_ENTITIES.map((e) => (
                      <SelectItem key={e.value} value={e.value}>
                        {t(ENTITY_LABEL_KEYS[e.value])}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <SegmentBuilder entityType={smartEntity} value={rules} onChange={setRules} />
              <p className="text-xs text-muted-foreground">{t("tagsPage.editor.rulesHelp")}</p>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("common:actions.cancel")}
          </Button>
          <Button onClick={submit} disabled={create.isPending || update.isPending}>
            <Save className="h-4 w-4 " />
            {existing ? t("common:actions.saveChanges") : t("tagsPage.editor.createTag")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
