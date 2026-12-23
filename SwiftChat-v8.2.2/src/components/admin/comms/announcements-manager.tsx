import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { format, formatDistanceToNow } from "date-fns";
import {
  Megaphone,
  Plus,
  Trash2,
  Wrench,
  Loader2,
  Info,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DateTimePicker,
  fromLocalDateTimeString,
  toLocalDateTimeString,
} from "@/shared/components";
import { RichTextarea } from "@/shared/components/rich-textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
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
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  listAnnouncements,
  upsertAnnouncement,
  toggleAnnouncement,
  deleteAnnouncement,
} from "@/lib/admin/communications.functions";
import { TranslationsEditor } from "./translations-editor";
import type { Translations } from "@/lib/i18n/languages";
import {
  ANNOUNCEMENT_ICON_NAMES,
  readAnnouncementDisplay,
  translationLanguages,
  withAnnouncementDisplay,
  type AnnouncementDisplay,
} from "@/lib/announcements/display";
import { AnnouncementNotice } from "@/components/app/announcement-banner";
import { useTranslation } from "react-i18next";

type Kind = "announcement" | "maintenance";
type Severity = "info" | "success" | "warning" | "critical";

interface Row {
  id: string;
  title: string;
  body: string | null;
  severity: Severity;
  kind: Kind;
  audience: string;
  cta_label: string | null;
  cta_url: string | null;
  starts_at: string | null;
  expires_at: string | null;
  published_at: string | null;
  translations: Translations;
  created_at: string;
}

const severityMeta: Record<Severity, { icon: typeof Info; className: string }> = {
  info: { icon: Info, className: "bg-sky-500/10 text-sky-600 border-sky-500/20" },
  success: {
    icon: CheckCircle2,
    className: "bg-(--brand-soft) text-emerald-600 border-emerald-500/20",
  },
  warning: { icon: AlertTriangle, className: "bg-amber-500/10 text-amber-600 border-amber-500/20" },
  critical: { icon: AlertCircle, className: "bg-red-500/10 text-red-600 border-red-500/20" },
};

export function AnnouncementsManager({ kind }: { kind: Kind }) {
  const { t: tx } = useTranslation("admin");
  const qc = useQueryClient();
  const fetchAll = useServerFn(listAnnouncements);
  const upsert = useServerFn(upsertAnnouncement);
  const toggle = useServerFn(toggleAnnouncement);
  const remove = useServerFn(deleteAnnouncement);

  const { data: all = [], isLoading } = useQuery({
    queryKey: ["platform_announcements"],
    queryFn: () => fetchAll(),
  });
  const rows = (all as Row[]).filter((r) => r.kind === kind);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<Row> | null>(null);

  const mUpsert = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => upsert({ data: payload as never }),
    onSuccess: () => {
      toast.success(editing?.id ? "Updated" : "Created");
      qc.invalidateQueries({ queryKey: ["platform_announcements"] });
      setOpen(false);
      setEditing(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const mToggle = useMutation({
    mutationFn: async (v: { id: string; publish: boolean }) => toggle({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["platform_announcements"] }),
  });

  const mDelete = useMutation({
    mutationFn: async (id: string) => remove({ data: { id } }),
    onSuccess: () => {
      toast.success(tx("announcementsManager.toastDeleted"));
      qc.invalidateQueries({ queryKey: ["platform_announcements"] });
    },
  });

  const openNew = () => {
    setEditing({
      title: "",
      body: "",
      severity: kind === "maintenance" ? "warning" : "info",
      kind,
      audience: "all",
      translations: {},
    });
    setOpen(true);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display font-semibold">
            {kind === "maintenance" ? "Maintenance notices" : "Announcements"}
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            {kind === "maintenance"
              ? "Scheduled downtime, incident advisories, and service impact notices."
              : "Product news, policy updates and broadcast messages to tenants."}
          </p>
        </div>
        <Button variant="outline" onClick={openNew} className="gap-1.5">
          <Plus className="w-4 h-4" /> {tx("announcementsManager.new")}{" "}
          {kind === "maintenance" ? "notice" : "announcement"}
        </Button>
      </div>

      <div className="layer-2 divide-y divide-[var(--hairline)]">
        {isLoading ? (
          <div className="p-6 flex items-center justify-center text-muted-foreground text-base">
            <Loader2 className="w-4 h-4 animate-spin" /> {tx("announcementsManager.loading")}
          </div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-base text-muted-foreground">
            {tx("announcementsManager.no")}{" "}
            {kind === "maintenance" ? "maintenance notices" : "announcements"} yet.
          </div>
        ) : (
          rows.map((a) => {
            const meta = severityMeta[a.severity];
            const Icon = kind === "maintenance" ? Wrench : meta.icon;
            const published = !!a.published_at;
            return (
              <div key={a.id} className="p-4 flex items-start justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div
                    className={`w-9 h-9 rounded-[10px] grid place-items-center shrink-0 border ${meta.className}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="font-medium truncate">{a.title}</div>
                      <Badge variant={published ? "default" : "secondary"} className="text-xs">
                        {published
                          ? tx("announcementsManager.published")
                          : tx("announcementsManager.draft")}
                      </Badge>
                      <Badge variant="outline" className="text-xs">
                        {tx(
                          `announcementsManager.placement_${readAnnouncementDisplay(a.translations).placement}`,
                        )}
                      </Badge>
                      {translationLanguages(a.translations).length > 0 && (
                        <Badge variant="outline" className="text-xs">
                          {translationLanguages(a.translations).length + 1}{" "}
                          {tx("announcementsManager.languages")}
                        </Badge>
                      )}
                    </div>
                    {a.body && (
                      <div className="text-xs text-muted-foreground mt-1 line-clamp-2">
                        {a.body}
                      </div>
                    )}
                    <div className="text-xs text-muted-foreground mt-1.5 flex items-center gap-3">
                      <span>
                        {tx("announcementsManager.audience")}: {a.audience}
                      </span>
                      {a.starts_at && (
                        <span>
                          {tx("announcementsManager.starts")}{" "}
                          {format(new Date(a.starts_at), "PP p")}
                        </span>
                      )}
                      {a.expires_at && (
                        <span>
                          {tx("announcementsManager.expires")}{" "}
                          {format(new Date(a.expires_at), "PP p")}
                        </span>
                      )}
                      <span>
                        {formatDistanceToNow(new Date(a.created_at), { addSuffix: true })}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => mToggle.mutate({ id: a.id, publish: !published })}
                    disabled={mToggle.isPending}
                  >
                    {published
                      ? tx("announcementsManager.unpublish")
                      : tx("announcementsManager.publish")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditing(a);
                      setOpen(true);
                    }}
                  >
                    {tx("announcementsManager.edit")}
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="text-destructive"
                    onClick={async () => {
                      if (await confirmDialog("Delete this?")) mDelete.mutate(a.id);
                    }}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Megaphone className="w-4 h-4" />
              {editing?.id ? "Edit" : "New"}{" "}
              {kind === "maintenance" ? "maintenance notice" : "announcement"}
            </DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div>
                <Label className="text-xs">{tx("announcementsManager.titleEnglish")}</Label>
                <Input
                  value={editing.title ?? ""}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                />
              </div>
              <div>
                <Label className="text-xs">{tx("announcementsManager.bodyEnglish")}</Label>
                <RichTextarea
                  rows={4}
                  value={editing.body ?? ""}
                  onChange={(v) => setEditing({ ...editing, body: v })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">{tx("announcementsManager.severity")}</Label>
                  <Select
                    value={editing.severity ?? "info"}
                    onValueChange={(v) => setEditing({ ...editing, severity: v as Severity })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="info">{tx("announcementsManager.info")}</SelectItem>
                      <SelectItem value="success">{tx("announcementsManager.success")}</SelectItem>
                      <SelectItem value="warning">{tx("announcementsManager.warning")}</SelectItem>
                      <SelectItem value="critical">
                        {tx("announcementsManager.critical")}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs">{tx("announcementsManager.audience")}</Label>
                  <Select
                    value={editing.audience ?? "all"}
                    onValueChange={(v) => setEditing({ ...editing, audience: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{tx("announcementsManager.allTenants")}</SelectItem>
                      <SelectItem value="paid">{tx("announcementsManager.paidPlans")}</SelectItem>
                      <SelectItem value="trial">{tx("announcementsManager.trialPlans")}</SelectItem>
                      <SelectItem value="owners">
                        {tx("announcementsManager.workspaceOwners")}
                      </SelectItem>
                      <SelectItem value="admins">
                        {tx("announcementsManager.workspaceAdmins")}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">{tx("announcementsManager.startsAt")}</Label>
                    <DateTimePicker
                      value={fromLocalDateTimeString(editing.starts_at?.slice(0, 16) ?? "")}
                      onChange={(d) =>
                        setEditing({ ...editing, starts_at: toLocalDateTimeString(d) })
                      }
                    />
                  </div>
                  <div>
                    <Label className="text-xs">{tx("announcementsManager.expiresAt")}</Label>
                    <DateTimePicker
                      value={fromLocalDateTimeString(editing.expires_at?.slice(0, 16) ?? "")}
                      onChange={(d) =>
                        setEditing({ ...editing, expires_at: toLocalDateTimeString(d) })
                      }
                    />
                  </div>
                </div>
              }
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">{tx("announcementsManager.ctaLabelOptional")}</Label>
                  <Input
                    value={editing.cta_label ?? ""}
                    onChange={(e) => setEditing({ ...editing, cta_label: e.target.value })}
                  />
                </div>
                <div>
                  <Label className="text-xs">{tx("announcementsManager.ctaUrlOptional")}</Label>
                  <Input
                    value={editing.cta_url ?? ""}
                    onChange={(e) => setEditing({ ...editing, cta_url: e.target.value })}
                  />
                </div>
              </div>
              <DisplaySettings
                display={readAnnouncementDisplay(editing.translations)}
                onChange={(d) =>
                  setEditing({
                    ...editing,
                    translations: withAnnouncementDisplay(editing.translations, d),
                  })
                }
                preview={{
                  title: editing.title || tx("announcementsManager.previewTitle"),
                  body: editing.body,
                  severity: (editing.severity ?? "info") as Severity,
                  kind,
                  ctaLabel: editing.cta_label,
                  ctaUrl: editing.cta_url,
                }}
              />
              <TranslationsEditor
                translations={editing.translations ?? {}}
                onChange={(t) => setEditing({ ...editing, translations: t })}
              />
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {tx("announcementsManager.cancel")}
            </Button>
            <Button
              variant="outline"
              onClick={() => editing && mUpsert.mutate({ ...editing, publish: false })}
              disabled={mUpsert.isPending}
            >
              {tx("announcementsManager.saveDraft")}
            </Button>
            <Button
              onClick={() => editing && mUpsert.mutate({ ...editing, publish: true })}
              disabled={mUpsert.isPending}
            >
              {mUpsert.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save & publish"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

type PreviewInput = {
  title: string;
  body?: string | null;
  severity: Severity;
  kind: Kind;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
};

/** Per-announcement look in the tenant app, with a live preview. */
function DisplaySettings({
  display,
  onChange,
  preview,
}: {
  display: AnnouncementDisplay;
  onChange: (d: AnnouncementDisplay) => void;
  preview: PreviewInput;
}) {
  const { t: tx } = useTranslation("admin");
  const set = <K extends keyof AnnouncementDisplay>(k: K, v: AnnouncementDisplay[K]) =>
    onChange({ ...display, [k]: v });
  return (
    <div className="space-y-3 rounded-control border border-[var(--hairline)] p-3">
      <div>
        <p className="text-base font-semibold">{tx("announcementsManager.display")}</p>
        <p className="text-xs text-muted-foreground">{tx("announcementsManager.displayHint")}</p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <Label className="text-xs">{tx("announcementsManager.placement")}</Label>
          <Select
            value={display.placement}
            onValueChange={(v) => set("placement", v as AnnouncementDisplay["placement"])}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="banner">{tx("announcementsManager.placement_banner")}</SelectItem>
              <SelectItem value="popup">{tx("announcementsManager.placement_popup")}</SelectItem>
              <SelectItem value="card">{tx("announcementsManager.placement_card")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">{tx("announcementsManager.appearance")}</Label>
          <Select
            value={display.appearance}
            onValueChange={(v) => set("appearance", v as AnnouncementDisplay["appearance"])}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="soft">{tx("announcementsManager.appearance_soft")}</SelectItem>
              <SelectItem value="solid">{tx("announcementsManager.appearance_solid")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">{tx("announcementsManager.showOn")}</Label>
          <Select
            value={display.pages}
            onValueChange={(v) => set("pages", v as AnnouncementDisplay["pages"])}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{tx("announcementsManager.pages_all")}</SelectItem>
              <SelectItem value="dashboard">
                {tx("announcementsManager.pages_dashboard")}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">{tx("announcementsManager.icon")}</Label>
          <Select
            value={display.icon}
            onValueChange={(v) => set("icon", v as AnnouncementDisplay["icon"])}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ANNOUNCEMENT_ICON_NAMES.map((iconName) => (
                <SelectItem key={iconName} value={iconName}>
                  {tx(`announcementsManager.icon_${iconName}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">{tx("announcementsManager.ctaStyle")}</Label>
          <Select
            value={display.ctaStyle}
            onValueChange={(v) => set("ctaStyle", v as AnnouncementDisplay["ctaStyle"])}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="link">{tx("announcementsManager.ctaStyle_link")}</SelectItem>
              <SelectItem value="button">{tx("announcementsManager.ctaStyle_button")}</SelectItem>
              <SelectItem value="pill">{tx("announcementsManager.ctaStyle_pill")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="flex flex-wrap gap-6">
        <label className="flex items-center gap-2 text-base">
          <Switch checked={display.dismissible} onCheckedChange={(v) => set("dismissible", v)} />
          {tx("announcementsManager.dismissible")}
        </label>
        <label className="flex items-center gap-2 text-base">
          <Switch checked={display.showIcon} onCheckedChange={(v) => set("showIcon", v)} />
          {tx("announcementsManager.showIcon")}
        </label>
      </div>
      <div>
        <p className="mb-1.5 text-xs font-medium uppercase text-muted-foreground">
          {tx("announcementsManager.preview")}
        </p>
        <div className="overflow-hidden rounded-control border border-[var(--hairline)] bg-background">
          <AnnouncementNotice
            {...preview}
            display={display}
            onDismiss={() => undefined}
            className={display.placement === "banner" ? "" : "m-3"}
          />
        </div>
      </div>
    </div>
  );
}
