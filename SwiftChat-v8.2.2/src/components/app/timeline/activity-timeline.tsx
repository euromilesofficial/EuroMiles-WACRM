import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AtSign,
  CheckCircle2,
  MessageSquare,
  Paperclip,
  Pencil,
  Phone,
  Pin,
  PinOff,
  Send,
  Sparkles,
  Tag,
  Trash2,
  UserPlus,
  Zap,
  FileText,
  Mail,
  Calendar,
  RefreshCw,
  Plus,
  Download,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { FiltersPopover } from "@/components/ui/filters-popover";
import { toast } from "sonner";
import {
  useMergedTimeline,
  useTimelineRealtime,
  useCreateNote,
  useUpdateNote,
  useDeleteNote,
  useUploadAttachment,
  getAttachmentUrl,
  verbCategory,
  formatVerb,
  type TimelineEntity,
  type TimelineItem,
  type NoteRow,
  type ActivityRow,
  type AttachmentRow,
} from "@/hooks/use-activity-timeline";
import { useCurrentWorkspace, useWorkspaceMembers } from "@/hooks/use-workspace";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";

type Props = {
  entityType: TimelineEntity;
  entityId: string;
  compact?: boolean;
};

const CATEGORY_META = {
  created: {
    labelKey: "timeline.categories.created",
    icon: Plus,
    color: "bg-emerald-500/15 text-emerald-600",
  },
  updated: {
    labelKey: "timeline.categories.updated",
    icon: RefreshCw,
    color: "bg-slate-500/15 text-slate-500",
  },
  note: {
    labelKey: "timeline.categories.note",
    icon: FileText,
    color: "bg-amber-500/15 text-amber-600",
  },
  assigned: {
    labelKey: "timeline.categories.assigned",
    icon: UserPlus,
    color: "bg-blue-500/15 text-blue-600",
  },
  status: {
    labelKey: "timeline.categories.status",
    icon: CheckCircle2,
    color: "bg-indigo-500/15 text-indigo-500",
  },
  tag: {
    labelKey: "timeline.categories.tag",
    icon: Tag,
    color: "bg-fuchsia-500/15 text-fuchsia-500",
  },
  message: {
    labelKey: "timeline.categories.message",
    icon: MessageSquare,
    color: "bg-sky-500/15 text-sky-500",
  },
  call: {
    labelKey: "timeline.categories.call",
    icon: Phone,
    color: "bg-green-500/15 text-green-600",
  },
  email: {
    labelKey: "timeline.categories.email",
    icon: Mail,
    color: "bg-cyan-500/15 text-cyan-500",
  },
  meeting: {
    labelKey: "timeline.categories.meeting",
    icon: Calendar,
    color: "bg-violet-500/15 text-violet-500",
  },
  task: {
    labelKey: "timeline.categories.task",
    icon: CheckCircle2,
    color: "bg-orange-500/15 text-orange-500",
  },
  campaign: {
    labelKey: "timeline.categories.campaign",
    icon: Send,
    color: "bg-pink-500/15 text-pink-500",
  },
  ai: {
    labelKey: "timeline.categories.ai",
    icon: Sparkles,
    color: "bg-purple-500/15 text-purple-500",
  },
  automation: {
    labelKey: "timeline.categories.automation",
    icon: Zap,
    color: "bg-yellow-500/15 text-yellow-500",
  },
  generic: {
    labelKey: "timeline.categories.generic",
    icon: Activity,
    color: "bg-muted text-muted-foreground",
  },
} as const satisfies Record<
  string,
  {
    labelKey: `timeline.categories.${string}`;
    icon: React.ComponentType<{ className?: string }>;
    color: string;
  }
>;

type CategoryKey = keyof typeof CATEGORY_META;
const ALL_CATS = Object.keys(CATEGORY_META) as CategoryKey[];

export function ActivityTimeline({ entityType, entityId, compact }: Props) {
  const { t, i18n } = useTranslation(["crm", "common"]);
  const locale = i18n.language || "en";
  useTimelineRealtime(entityType, entityId);
  const { items, notes, isLoading } = useMergedTimeline(entityType, entityId);
  const { data: ws } = useCurrentWorkspace();
  const { data: members } = useWorkspaceMembers(ws?.id);
  const memberById = useMemo(() => {
    const m = new Map<
      string,
      { display_name: string | null; avatar_url: string | null; email: string | null }
    >();
    for (const x of members ?? []) m.set(x.user_id, x);
    return m;
  }, [members]);

  const [search, setSearch] = useState("");
  const [enabledCats, setEnabledCats] = useState<Set<string>>(new Set(ALL_CATS));

  const pinned = useMemo(() => notes.filter((n) => n.is_pinned), [notes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      const cat =
        it.kind === "note"
          ? "note"
          : it.kind === "activity"
            ? verbCategory(it.data.verb)
            : "generic";
      if (!enabledCats.has(cat)) return false;
      if (!q) return true;
      if (it.kind === "note") return it.data.body.toLowerCase().includes(q);
      if (it.kind === "activity")
        return (it.data.summary ?? it.data.verb).toLowerCase().includes(q);
      if (it.kind === "attachment") return (it.data.file?.name ?? "").toLowerCase().includes(q);
      return false;
    });
  }, [items, search, enabledCats]);

  const grouped = useMemo(() => groupByDay(filtered, t, locale), [filtered, t, locale]);

  return (
    <div className="layer-2 overflow-hidden">
      <div className="p-4 border-b border-border flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2 mr-auto">
          <Activity className="w-4 h-4 text-muted-foreground" />
          <h3 className="font-semibold text-base">{t("timeline.activityTitle")}</h3>
          <Badge variant="outline" className="text-xs">
            {items.length}
          </Badge>
        </div>
        <ExpandableSearch
          value={search}
          onChange={setSearch}
          placeholder={t("timeline.searchNotesPlaceholder")}
        />
        <FiltersPopover
          count={ALL_CATS.length - enabledCats.size}
          onClear={() => setEnabledCats(new Set(ALL_CATS))}
          label={t("timeline.filter")}
          clearLabel={t("timeline.showAll", { defaultValue: "Show all" })}
          className="w-80"
        >
          <div className="flex items-center justify-between">
            <span className="font-medium uppercase text-[11px] text-muted-foreground">
              {t("timeline.showCategories")}
            </span>
            <button
              type="button"
              className="text-xs text-muted-foreground hover:text-foreground"
              onClick={() => setEnabledCats(new Set())}
            >
              {t("timeline.hideAll", { defaultValue: "Hide all" })}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {ALL_CATS.map((c) => {
              const meta = CATEGORY_META[c];
              const Icon = meta.icon;
              const on = enabledCats.has(c);
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setEnabledCats((cur) => {
                      const n = new Set(cur);
                      if (on) n.delete(c);
                      else n.add(c);
                      return n;
                    })
                  }
                  className={cn(
                    "control-focus flex items-center gap-2 rounded-full border px-2.5 py-1.5 text-left text-xs font-medium transition-colors",
                    on
                      ? "border-transparent " + meta.color
                      : "border-border bg-background text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{t(meta.labelKey)}</span>
                </button>
              );
            })}
          </div>
        </FiltersPopover>
      </div>

      <NoteComposer entityType={entityType} entityId={entityId} />

      {pinned.length > 0 && (
        <div className="p-4 border-b border-border bg-amber-500/5 space-y-2">
          <div className="flex items-center gap-1.5 font-medium text-amber-500 uppercase text-[11px]">
            <Pin className="w-3 h-3" /> {t("timeline.pinned")}
          </div>
          {pinned.map((n) => (
            <NoteCard key={n.id} note={n} memberById={memberById} />
          ))}
        </div>
      )}

      <div className={cn("relative", compact ? "max-h-[520px] overflow-y-auto" : "")}>
        {isLoading && (
          <div className="p-6 text-xs text-muted-foreground">{t("timeline.loading")}</div>
        )}
        {!isLoading && filtered.length === 0 && (
          <div className="p-8 text-center text-base text-muted-foreground">
            <Activity className="w-8 h-8 mx-auto mb-2 opacity-40" />
            {t("timeline.emptyActivity")}
          </div>
        )}

        {grouped.map(([day, group]) => (
          <div key={day} className="relative">
            <div className="sticky top-0 z-10 bg-surface/95 backdrop-blur px-4 py-1.5 text-xs font-medium  text-muted-foreground border-b border-border">
              {day}
            </div>
            <ol className="relative">
              <div className="absolute bottom-6 left-[27px] top-6 w-px bg-border" aria-hidden />
              {group.map((it) => (
                <TimelineNode key={itemKey(it)} item={it} memberById={memberById} />
              ))}
            </ol>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------- Timeline node ---------------------------- */

function TimelineNode({
  item,
  memberById,
}: {
  item: TimelineItem;
  memberById: Map<
    string,
    { display_name: string | null; avatar_url: string | null; email: string | null }
  >;
}) {
  const { t, i18n } = useTranslation("crm");
  const locale = i18n.language || "en";
  if (item.kind === "note") {
    return (
      <li className="relative pl-12 pr-4 py-3">
        <NodeBubble category="note" />
        <NoteCard note={item.data} memberById={memberById} />
      </li>
    );
  }
  if (item.kind === "attachment") {
    const a = item.data;
    return (
      <li className="relative pl-12 pr-4 py-3">
        <NodeBubble category="generic" icon={Paperclip} />
        <AttachmentCard att={a} memberById={memberById} />
      </li>
    );
  }
  const act = item.data;
  const cat = verbCategory(act.verb);
  const meta = cat in CATEGORY_META ? CATEGORY_META[cat as CategoryKey] : CATEGORY_META.generic;
  const actor = act.actor_id ? memberById.get(act.actor_id) : null;
  return (
    <li className="relative pl-12 pr-4 py-2.5">
      <NodeBubble category={cat} align="text" />
      <div className="flex items-start gap-2 text-base">
        <div className="flex-1 min-w-0">
          <p className="leading-tight">
            <span className="font-medium">
              {actor?.display_name ??
                (act.actor_id ? t("timeline.actor.user") : t("timeline.actor.system"))}
            </span>{" "}
            <span className="text-muted-foreground">{formatVerb(act.verb, act.summary)}</span>
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {fmtTime(act.created_at, locale)} · {t(meta.labelKey)}
          </p>
        </div>
      </div>
    </li>
  );
}

function NodeBubble({
  category,
  icon,
  align = "card",
}: {
  category: string;
  icon?: React.ComponentType<{ className?: string }>;
  /** "text": centre on a one/two-line text row; "card": align with a card's top edge. */
  align?: "text" | "card";
}) {
  const meta =
    category in CATEGORY_META ? CATEGORY_META[category as CategoryKey] : CATEGORY_META.generic;
  const Icon = icon ?? meta.icon;
  return (
    <span
      className={cn(
        "absolute left-[15px] z-10 h-6 w-6 rounded-full bg-surface ring-4 ring-surface",
        align === "text" ? "top-[7px]" : "top-3",
      )}
    >
      <span
        className={cn(
          "flex h-full w-full items-center justify-center rounded-full ring-1 ring-inset ring-current/25",
          meta.color,
        )}
      >
        <Icon className="h-3 w-3" />
      </span>
    </span>
  );
}

/* ------------------------------- Notes -------------------------------- */

function NoteCard({
  note,
  memberById,
}: {
  note: NoteRow;
  memberById: Map<
    string,
    { display_name: string | null; avatar_url: string | null; email: string | null }
  >;
}) {
  const { t, i18n } = useTranslation(["crm", "common"]);
  const locale = i18n.language || "en";
  const { user } = useAuth();
  const author = note.author_id ? memberById.get(note.author_id) : null;
  const updateNote = useUpdateNote();
  const deleteNote = useDeleteNote();
  const [editing, setEditing] = useState(false);
  const [body, setBody] = useState(note.body);
  const canEdit = user?.id && user.id === note.author_id;

  return (
    <div className="layer-2 p-3 group">
      <div className="flex items-start gap-2">
        <Avatar className="w-7 h-7 shrink-0">
          {author?.avatar_url && <AvatarImage src={author.avatar_url} />}
          <AvatarFallback className="text-xs">
            {(author?.display_name ?? author?.email ?? "?").slice(0, 2).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap text-xs">
            <span className="font-medium">
              {author?.display_name ?? author?.email ?? t("timeline.unknown")}
            </span>
            <span className="text-muted-foreground">· {fmtTime(note.created_at, locale)}</span>
            {note.updated_at !== note.created_at && (
              <span className="text-muted-foreground italic">{t("timeline.edited")}</span>
            )}
            {note.is_pinned && (
              <Badge variant="outline" className="text-xs gap-1">
                <Pin className="w-3 h-3" />
                {t("timeline.pinned")}
              </Badge>
            )}
          </div>
          {editing ? (
            <div className="mt-2 space-y-2">
              <Textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={3}
                className="text-base"
              />
              <div className="flex gap-2 justify-end">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEditing(false);
                    setBody(note.body);
                  }}
                >
                  {t("common:actions.cancel")}
                </Button>
                <Button
                  size="sm"
                  onClick={async () => {
                    await updateNote.mutateAsync({
                      id: note.id,
                      body,
                      mentions: extractMentions(body, undefined),
                    });
                    setEditing(false);
                    toast.success(t("timeline.toasts.noteUpdated"));
                  }}
                >
                  {t("common:actions.save")}
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-1 text-base whitespace-pre-wrap break-words">
              <RenderNoteBody body={note.body} mentions={note.mentions} memberById={memberById} />
            </div>
          )}
        </div>
        <div className="opacity-0 group-hover:opacity-100 transition flex gap-1">
          <Button
            size="icon"
            variant="outline"
            onClick={() => updateNote.mutate({ id: note.id, is_pinned: !note.is_pinned })}
          >
            {note.is_pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
          </Button>
          {canEdit && !editing && (
            <Button size="icon" variant="outline" onClick={() => setEditing(true)}>
              <Pencil className="w-3.5 h-3.5" />
            </Button>
          )}
          {canEdit && (
            <Button
              size="icon"
              variant="outline"
              className="text-destructive"
              onClick={async () => {
                await deleteNote.mutateAsync({
                  id: note.id,
                  entity_type: note.entity_type as TimelineEntity,
                  entity_id: note.entity_id,
                });
                toast.success(t("timeline.toasts.noteDeleted"));
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function RenderNoteBody({
  body,
  mentions,
  memberById,
}: {
  body: string;
  mentions: string[];
  memberById: Map<
    string,
    { display_name: string | null; avatar_url: string | null; email: string | null }
  >;
}) {
  // Replace @[Name](uuid) with a badge; also highlight plain @Name occurrences.
  const parts: (string | { id: string; label: string })[] = [];
  const rx = /@\[([^\]]+)\]\(([0-9a-f-]{36})\)/gi;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(body)) !== null) {
    if (m.index > last) parts.push(body.slice(last, m.index));
    parts.push({ id: m[2], label: m[1] });
    last = m.index + m[0].length;
  }
  if (last < body.length) parts.push(body.slice(last));
  return (
    <>
      {parts.map((p, i) =>
        typeof p === "string" ? (
          <span key={i}>{p}</span>
        ) : (
          <span
            key={i}
            className="inline-flex items-center gap-1 rounded bg-(--brand-soft) text-accent px-1 text-base font-medium"
          >
            <AtSign className="w-3 h-3" />
            {memberById.get(p.id)?.display_name ?? p.label}
          </span>
        ),
      )}
    </>
  );
}

/* ---------------------------- Composer -------------------------------- */

function NoteComposer({ entityType, entityId }: { entityType: TimelineEntity; entityId: string }) {
  const { t } = useTranslation("crm");
  const { data: ws } = useCurrentWorkspace();
  const { data: members } = useWorkspaceMembers(ws?.id);
  const create = useCreateNote();
  const upload = useUploadAttachment();
  const [body, setBody] = useState("");
  const [pinned, setPinned] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const filteredMembers = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return (members ?? [])
      .filter((m) => (m.display_name ?? m.email ?? "").toLowerCase().includes(q))
      .slice(0, 6);
  }, [mentionQuery, members]);

  function handleChange(v: string) {
    setBody(v);
    const caret = ref.current?.selectionStart ?? v.length;
    const upTo = v.slice(0, caret);
    const match = upTo.match(/@(\w{0,30})$/);
    setMentionQuery(match ? match[1] : null);
  }

  function insertMention(id: string, name: string) {
    const ta = ref.current;
    if (!ta) return;
    const caret = ta.selectionStart;
    const upTo = body.slice(0, caret);
    const rest = body.slice(caret);
    const replaced = upTo.replace(/@(\w{0,30})$/, `@[${name}](${id}) `);
    const next = replaced + rest;
    setBody(next);
    setMentionQuery(null);
    setTimeout(() => ta.focus(), 0);
  }

  async function submit() {
    if (!body.trim()) return;
    const mentions = extractMentions(body);
    const note = await create.mutateAsync({
      entity_type: entityType,
      entity_id: entityId,
      body: body.trim(),
      mentions,
      is_pinned: pinned,
    });
    setBody("");
    setPinned(false);
    toast.success(t("timeline.toasts.noteAdded"));
    return note;
  }

  async function handleFile(f: File) {
    setUploading(true);
    try {
      await upload.mutateAsync({ entity_type: entityType, entity_id: entityId, file: f });
      toast.success(t("timeline.toasts.attached", { name: f.name }));
    } catch (e) {
      toast.error(t("timeline.toasts.uploadFailed", { message: (e as Error).message }));
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="p-4 border-b border-border">
      <div className="pro-input  rounded-[12px]">
        <Textarea
          ref={ref}
          value={body}
          onChange={(e) => handleChange(e.target.value)}
          placeholder={t("timeline.composer.placeholder")}
          rows={3}
          className="border-0 bg-transparent resize-none focus-visible:ring-0 shadow-none"
        />
        {mentionQuery !== null && filteredMembers.length > 0 && (
          <div className="border-t border-border p-1 bg-popover">
            {filteredMembers.map((m) => (
              <button
                key={m.user_id}
                onClick={() => insertMention(m.user_id, m.display_name ?? m.email ?? "user")}
                className="w-full flex items-center gap-2 rounded-control px-2 py-1.5 hover:bg-[var(--bg-row-hover)] text-left text-base"
              >
                <Avatar className="w-5 h-5">
                  {m.avatar_url && <AvatarImage src={m.avatar_url} />}
                  <AvatarFallback className="text-xs">
                    {(m.display_name ?? m.email ?? "?").slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate">{m.display_name ?? m.email}</span>
              </button>
            ))}
          </div>
        )}
        <div className="flex items-center gap-1 border-t border-border p-1.5">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
          >
            <Paperclip className="w-3.5 h-3.5 " /> {t("timeline.composer.attach")}
          </Button>
          <input
            ref={fileRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
              e.target.value = "";
            }}
          />
          <Button
            size="sm"
            variant={pinned ? "default" : "ghost"}
            onClick={() => setPinned((p) => !p)}
          >
            <Pin className="w-3.5 h-3.5 " />{" "}
            {pinned ? t("timeline.pinned") : t("timeline.composer.pin")}
          </Button>
          <div className="ml-auto">
            <Button size="sm" onClick={submit} disabled={!body.trim() || create.isPending}>
              <Send className="w-3.5 h-3.5 " /> {t("timeline.composer.post")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* --------------------------- Attachment card --------------------------- */

function AttachmentCard({
  att,
  memberById,
}: {
  att: AttachmentRow;
  memberById: Map<
    string,
    { display_name: string | null; avatar_url: string | null; email: string | null }
  >;
}) {
  const { t, i18n } = useTranslation("crm");
  const locale = i18n.language || "en";
  const uploader = att.attached_by ? memberById.get(att.attached_by) : null;
  const [busy, setBusy] = useState(false);

  async function open() {
    if (!att.file) return;
    setBusy(true);
    const url = await getAttachmentUrl(att.file.bucket, att.file.path);
    setBusy(false);
    if (url) window.open(url, "_blank");
    else toast.error(t("timeline.toasts.linkFailed"));
  }

  return (
    <div className="layer-2 p-3 flex items-center gap-3 text-base">
      <div className="w-8 h-8 rounded bg-(--brand-soft) text-accent flex items-center justify-center">
        <Paperclip className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-medium truncate">{att.file?.name ?? t("timeline.attachment.file")}</p>
        <p className="text-xs text-muted-foreground">
          {uploader?.display_name ?? t("timeline.attachment.someone")} ·{" "}
          {fmtTime(att.created_at, locale)} · {formatBytes(att.file?.size_bytes ?? 0)}
        </p>
      </div>
      <Button size="sm" variant="ghost" onClick={open} disabled={busy}>
        <Download className="w-3.5 h-3.5 " /> {t("timeline.attachment.open")}
      </Button>
    </div>
  );
}

/* -------------------------------- Utils ------------------------------- */

function itemKey(it: TimelineItem) {
  return `${it.kind}:${(it.data as { id: string }).id}`;
}
function fmtTime(iso: string, locale: string) {
  const d = new Date(iso);
  const now = new Date();
  const diff = (d.getTime() - now.getTime()) / 1000;
  const absDiff = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" });
  if (absDiff < 60) return rtf.format(Math.round(diff), "second");
  if (absDiff < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (absDiff < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}
function groupByDay(items: TimelineItem[], t: TFunction<["crm", "common"]>, locale: string) {
  const map = new Map<string, TimelineItem[]>();
  for (const it of items) {
    const d = new Date(it.at);
    const key = d.toDateString();
    const arr = map.get(key) ?? [];
    arr.push(it);
    map.set(key, arr);
  }
  const today = new Date().toDateString();
  const yest = new Date(Date.now() - 86400000).toDateString();
  return Array.from(map.entries()).map(([k, v]) => {
    const label =
      k === today
        ? t("timeline.day.today")
        : k === yest
          ? t("timeline.day.yesterday")
          : new Intl.DateTimeFormat(locale, {
              weekday: "long",
              month: "short",
              day: "numeric",
            }).format(new Date(k));
    return [label, v] as const;
  });
}
function formatBytes(n: number) {
  if (!n) return "0 B";
  const u = ["B", "KB", "MB", "GB"];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(1)} ${u[i]}`;
}
function extractMentions(body: string, _extraIds?: string[]) {
  const ids = new Set<string>();
  const rx = /@\[[^\]]+\]\(([0-9a-f-]{36})\)/gi;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(body)) !== null) ids.add(m[1]);
  return Array.from(ids);
}
