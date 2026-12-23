import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { KpiTile } from "@/components/ui/pro-patterns";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RichTextarea } from "@/shared/components/rich-textarea";
import { Label } from "@/components/ui/label";
import { ModelSelect } from "@/components/app/ai/model-select";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Save,
  Sparkles,
  GitBranch,
  FlaskConical,
  BarChart3,
  Library,
  Play,
  Share2,
  Star,
  Trash2,
  Loader2,
  Plus,
  Pencil,
} from "lucide-react";
import { SearchBox } from "@/shared/components/search-box";
import { SelectMenu } from "@/components/ui/select-menu";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import { toast } from "sonner";
import { upsertChatbot, type Chatbot } from "@/lib/chatbots/chatbots.functions";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import {
  listPrompts,
  upsertPrompt,
  deletePrompt,
  setPromptShared,
  forkPromptVersion,
  listPromptVersions,
  runPromptTest,
  listPromptTests,
  ratePromptTest,
  promptAnalytics,
  type ChatbotPrompt,
  type PromptCategory,
  type ChatbotPromptTest,
} from "@/lib/chatbots/training.functions";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useTranslation } from "react-i18next";

const CATEGORIES: { value: PromptCategory; label: string }[] = [
  { value: "system", label: "System" },
  { value: "organization", label: "Organization" },
  { value: "department", label: "Department" },
  { value: "personality", label: "Personality" },
  { value: "tone", label: "Tone" },
  { value: "greeting", label: "Greeting" },
  { value: "fallback", label: "Fallback" },
  { value: "escalation", label: "Escalation" },
  { value: "custom", label: "Custom" },
];

const TONES = ["professional", "friendly", "casual", "formal", "witty", "empathetic", "concise"];

export function ChatbotTrainingTab({ bot, onSaved }: { bot: Chatbot; onSaved: () => void }) {
  const { t: tx } = useTranslation("chatbots");
  return (
    <Tabs defaultValue="prompts" className="space-y-4">
      <TabsList>
        <TabsTrigger value="prompts">
          <Sparkles className="h-3.5 w-3.5 " /> {tx("chatbotTrainingTab.corePrompts")}
        </TabsTrigger>
        <TabsTrigger value="library">
          <Library className="h-3.5 w-3.5 " /> {tx("chatbotTrainingTab.library")}
        </TabsTrigger>
        <TabsTrigger value="testing">
          <FlaskConical className="h-3.5 w-3.5 " /> {tx("chatbotTrainingTab.testing")}
        </TabsTrigger>
        <TabsTrigger value="analytics">
          <BarChart3 className="h-3.5 w-3.5 " /> {tx("chatbotTrainingTab.analytics")}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="prompts">
        <CorePromptsPanel bot={bot} onSaved={onSaved} />
      </TabsContent>
      <TabsContent value="library">
        <PromptLibraryPanel bot={bot} />
      </TabsContent>
      <TabsContent value="testing">
        <PromptTestingPanel bot={bot} />
      </TabsContent>
      <TabsContent value="analytics">
        <PromptAnalyticsPanel bot={bot} />
      </TabsContent>
    </Tabs>
  );
}

// ---------- Core prompts (per-bot training) ----------

function CorePromptsPanel({ bot, onSaved }: { bot: Chatbot; onSaved: () => void }) {
  const { t: tx } = useTranslation("chatbots");
  const [systemPrompt, setSystemPrompt] = useState(bot.system_prompt);
  const [orgPrompt, setOrgPrompt] = useState(bot.organization_prompt ?? "");
  const [deptPrompt, setDeptPrompt] = useState(bot.department_prompt ?? "");
  const [personality, setPersonality] = useState(bot.personality ?? "");
  const [tone, setTone] = useState(bot.tone ?? "professional");
  const [language, setLanguage] = useState(bot.language ?? "en");
  const [greeting, setGreeting] = useState(bot.greeting ?? bot.welcome_message ?? "");
  const [fallback, setFallback] = useState(bot.fallback_message);
  const [escalation, setEscalation] = useState(bot.escalation_prompt ?? "");

  const save = useMutation({
    mutationFn: () =>
      upsertChatbot({
        data: {
          id: bot.id,
          workspaceId: bot.workspace_id,
          name: bot.name,
          system_prompt: systemPrompt,
          organization_prompt: orgPrompt || null,
          department_prompt: deptPrompt || null,
          personality: personality || null,
          tone: tone || null,
          language,
          greeting: greeting || null,
          welcome_message: greeting || bot.welcome_message,
          fallback_message: fallback,
          escalation_prompt: escalation || null,
        },
      }),
    onSuccess: () => {
      toast.success(tx("corePromptsPanel.toastTrainingSaved"));
      onSaved();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Field
        label={tx("corePromptsPanel.systemPrompt")}
        hint={tx("corePromptsPanel.baseInstructionsForThisBot")}
      >
        <Textarea rows={6} value={systemPrompt} onChange={(e) => setSystemPrompt(e.target.value)} />
      </Field>
      <Field
        label={tx("corePromptsPanel.organizationPrompt")}
        hint={tx("corePromptsPanel.sharedContextDescribingYourCompany")}
      >
        <Textarea rows={6} value={orgPrompt} onChange={(e) => setOrgPrompt(e.target.value)} />
      </Field>
      <Field
        label={tx("corePromptsPanel.departmentPrompt")}
        hint={tx("corePromptsPanel.domainRulesForThisBot")}
      >
        <Textarea rows={6} value={deptPrompt} onChange={(e) => setDeptPrompt(e.target.value)} />
      </Field>
      <Field
        label={tx("corePromptsPanel.personality")}
        hint={tx("corePromptsPanel.howTheBotShouldBehave")}
      >
        <Textarea rows={6} value={personality} onChange={(e) => setPersonality(e.target.value)} />
      </Field>

      <div className="layer-2 p-6 space-y-4">
        <div>
          <Label>{tx("corePromptsPanel.tone")}</Label>
          <Select value={tone} onValueChange={setTone}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TONES.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>{tx("corePromptsPanel.language")}</Label>
          <Input
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            placeholder={tx("corePromptsPanel.enEsFrDeAr")}
          />
        </div>
        <div>
          <Label>{tx("corePromptsPanel.greeting")}</Label>
          <RichTextarea
            rows={3}
            value={greeting}
            onChange={(v) => setGreeting(v)}
            placeholder="Hi! I'm {{botName}}, how can I help today?"
          />
          <p className="text-xs text-muted-foreground mt-1">
            Supports variables like {"{{name}}"}.
          </p>
        </div>
      </div>

      <div className="layer-2 p-6 space-y-4">
        <div>
          <Label>{tx("corePromptsPanel.fallbackMessage")}</Label>
          <RichTextarea rows={3} value={fallback} onChange={(v) => setFallback(v)} />
        </div>
        <div>
          <Label>{tx("corePromptsPanel.escalationPrompt")}</Label>
          <Textarea
            rows={4}
            value={escalation}
            onChange={(e) => setEscalation(e.target.value)}
            placeholder={tx("corePromptsPanel.whenUserAsksForA")}
          />
        </div>
      </div>

      <div className="lg:col-span-2">
        <Button onClick={() => save.mutate()} disabled={save.isPending}>
          <Save className="h-4 w-4 " /> {tx("corePromptsPanel.saveTraining")}
        </Button>
      </div>
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="layer-2 p-6 space-y-2">
      <Label className="text-base font-semibold">{label}</Label>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {children}
    </div>
  );
}

// ---------- Prompt library ----------

function PromptLibraryPanel({ bot }: { bot: Chatbot }) {
  const { t: tx } = useTranslation("chatbots");
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>("all");
  const [editing, setEditing] = useState<ChatbotPrompt | null>(null);
  const [creating, setCreating] = useState(false);
  const [versionsFor, setVersionsFor] = useState<ChatbotPrompt | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ChatbotPrompt | null>(null);

  const prompts = useQuery({
    queryKey: ["prompts", bot.workspace_id, bot.id, category, search],
    queryFn: () =>
      listPrompts({
        data: {
          workspaceId: bot.workspace_id,
          chatbotId: bot.id,
          category: category === "all" ? undefined : category,
          search: search || undefined,
        },
      }),
  });

  const del = useMutation({
    mutationFn: (id: string) => deletePrompt({ data: { id } }),
    onSuccess: () => {
      toast.success(tx("promptLibraryPanel.toastDeleted"));
      qc.invalidateQueries({ queryKey: ["prompts"] });
    },
  });

  const share = useMutation({
    mutationFn: (p: { id: string; shared: boolean }) =>
      setPromptShared({ data: { id: p.id, is_shared: p.shared } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["prompts"] }),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 items-center">
        <SearchBox
          placeholder={tx("promptLibraryPanel.searchPrompts")}
          value={search}
          onValueChange={setSearch}
          size="sm"
          className="w-64"
        />
        <SelectMenu
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-44 h-9"
        >
          <option value="all">{tx("promptLibraryPanel.allCategories")}</option>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </SelectMenu>
        <div className="ml-auto">
          <Button
            size="sm"
            className="rounded-full h-9 px-4 text-xs gap-1.5"
            onClick={() => setCreating(true)}
          >
            <Plus className="h-3.5 w-3.5" />
            {tx("promptLibraryPanel.newPrompt")}
          </Button>
        </div>
      </div>

      <div className="layer-2 overflow-hidden">
        <table className="w-full text-base">
          <thead className="bg-muted/40 uppercase text-[11px] text-muted-foreground">
            <tr>
              <th className="text-left p-3">{tx("promptLibraryPanel.name")}</th>
              <th className="text-left p-3">{tx("promptLibraryPanel.category")}</th>
              <th className="text-left p-3">{tx("promptLibraryPanel.scope")}</th>
              <th className="text-left p-3">{tx("promptLibraryPanel.version")}</th>
              <th className="text-right p-3">{tx("promptLibraryPanel.uses")}</th>
              <th className="text-right p-3">{tx("promptLibraryPanel.rating")}</th>
              <th className="text-right p-3">
                {tx("promptLibraryPanel.actions", { defaultValue: "Actions" })}
              </th>
            </tr>
          </thead>
          <tbody>
            {prompts.isLoading && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-muted-foreground">
                  <Loader2 className="animate-spin inline h-4 w-4 mr-2" />
                  {tx("promptLibraryPanel.loading")}
                </td>
              </tr>
            )}
            {prompts.data?.map((p) => (
              <tr
                key={p.id}
                className="border-t border-[var(--hairline)] hover:bg-[var(--bg-row-hover)]/40 transition-colors"
              >
                <td className="p-3 font-medium">{p.name}</td>
                <td className="p-3">
                  <Badge variant="neutral" size="xs" className="capitalize">
                    {p.category}
                  </Badge>
                </td>
                <td className="p-3 text-xs">
                  {p.chatbot_id === null
                    ? "Workspace"
                    : p.chatbot_id === bot.id
                      ? "This bot"
                      : "Other bot"}
                  {p.is_shared && (
                    <Badge variant="outline" size="xs" className="ml-1.5 gap-1">
                      <Share2 className="h-3 w-3" />
                      {tx("promptLibraryPanel.shared")}
                    </Badge>
                  )}
                </td>
                <td className="p-3 text-xs tabular-nums">v{p.version}</td>
                <td className="p-3 text-right tabular-nums">{p.usage_count}</td>
                <td className="p-3 text-right tabular-nums">
                  {p.avg_rating != null ? p.avg_rating.toFixed(1) : "—"}
                </td>
                <td className="p-3">
                  <div className="flex items-center justify-end gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="iconXS"
                      className="h-7 w-7 text-muted-foreground hover:text-foreground"
                      onClick={() => setVersionsFor(p)}
                      aria-label={tx("promptLibraryPanel.versions")}
                      title={tx("promptLibraryPanel.versions")}
                    >
                      <GitBranch className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="iconXS"
                      className={
                        p.is_shared
                          ? "h-7 w-7 text-brand bg-[var(--brand-soft)] hover:bg-[var(--brand-soft)]"
                          : "h-7 w-7 text-muted-foreground hover:text-foreground"
                      }
                      onClick={() => share.mutate({ id: p.id, shared: !p.is_shared })}
                      aria-label={tx("promptLibraryPanel.toggleShared")}
                      title={tx("promptLibraryPanel.toggleShared")}
                    >
                      <Share2 className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="iconXS"
                      className="h-7 w-7 text-muted-foreground hover:text-foreground"
                      onClick={() => setEditing(p)}
                      aria-label={tx("promptLibraryPanel.edit")}
                      title={tx("promptLibraryPanel.edit")}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="iconXS"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                      onClick={() => setConfirmDelete(p)}
                      aria-label={tx("promptLibraryPanel.delete", { defaultValue: "Delete" })}
                      title={tx("promptLibraryPanel.delete", { defaultValue: "Delete" })}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
            {prompts.data && prompts.data.length === 0 && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-muted-foreground">
                  {tx("promptLibraryPanel.noPromptsYetCreateOne")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={confirmDelete !== null}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title={tx("promptLibraryPanel.deletePromptTitle", { defaultValue: "Delete prompt?" })}
        description={tx("promptLibraryPanel.deletePromptDesc", {
          defaultValue: "This prompt will be permanently removed from the library.",
        })}
        destructive
        confirmLabel={tx("promptLibraryPanel.delete", { defaultValue: "Delete" })}
        onConfirm={async () => {
          if (!confirmDelete) return;
          await del.mutateAsync(confirmDelete.id);
          setConfirmDelete(null);
        }}
      />

      {(editing || creating) && (
        <PromptEditor
          bot={bot}
          prompt={editing}
          onClose={() => {
            setEditing(null);
            setCreating(false);
          }}
          onSaved={() => {
            setEditing(null);
            setCreating(false);
            qc.invalidateQueries({ queryKey: ["prompts"] });
          }}
        />
      )}
      {versionsFor && (
        <VersionsDialog
          prompt={versionsFor}
          onClose={() => setVersionsFor(null)}
          onRestored={() => {
            setVersionsFor(null);
            qc.invalidateQueries({ queryKey: ["prompts"] });
          }}
        />
      )}
    </div>
  );
}

function PromptEditor({
  bot,
  prompt,
  onClose,
  onSaved,
}: {
  bot: Chatbot;
  prompt: ChatbotPrompt | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t: tx } = useTranslation("chatbots");
  const [name, setName] = useState(prompt?.name ?? "");
  const [category, setCategory] = useState<PromptCategory>(prompt?.category ?? "system");
  const [content, setContent] = useState(prompt?.content ?? "");
  const [tags, setTags] = useState((prompt?.tags ?? []).join(", "));
  const [isShared, setIsShared] = useState(prompt?.is_shared ?? false);
  const [scope, setScope] = useState<"bot" | "workspace">(
    prompt ? (prompt.chatbot_id ? "bot" : "workspace") : "bot",
  );
  const [notes, setNotes] = useState(prompt?.notes ?? "");

  const save = useMutation({
    mutationFn: () =>
      upsertPrompt({
        data: {
          id: prompt?.id,
          workspaceId: bot.workspace_id,
          chatbotId: scope === "bot" ? bot.id : null,
          name,
          category,
          content,
          tags: tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean),
          is_shared: isShared,
          notes: notes || null,
        },
      }),
    onSuccess: () => {
      toast.success(prompt ? "Updated" : "Created");
      onSaved();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const fork = useMutation({
    mutationFn: () => forkPromptVersion({ data: { id: prompt!.id, content, notes } }),
    onSuccess: () => {
      toast.success(tx("promptEditor.toastNewVersionCreated"));
      onSaved();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{prompt ? `Edit prompt · v${prompt.version}` : "New prompt"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{tx("promptEditor.name")}</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <Label>{tx("promptEditor.category")}</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as PromptCategory)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>{tx("promptEditor.content")}</Label>
            <Textarea
              rows={10}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Use {{variables}} for interpolation"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{tx("promptEditor.tagsCommaSeparated")}</Label>
              <Input value={tags} onChange={(e) => setTags(e.target.value)} />
            </div>
            <div>
              <Label>{tx("promptEditor.scope")}</Label>
              <Select value={scope} onValueChange={(v) => setScope(v as "bot" | "workspace")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bot">{tx("promptEditor.thisBotOnly")}</SelectItem>
                  <SelectItem value="workspace">{tx("promptEditor.workspaceLibrary")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-base font-semibold">{tx("promptEditor.shareWithAllBots")}</p>
              <p className="text-xs text-muted-foreground">
                {tx("promptEditor.makesThisPromptVisibleTo")}
              </p>
            </div>
            <Switch checked={isShared} onCheckedChange={setIsShared} />
          </div>
          <div>
            <Label>{tx("promptEditor.notes")}</Label>
            <RichTextarea rows={2} value={notes} onChange={(v) => setNotes(v)} />
          </div>
        </div>
        <DialogFooter>
          {prompt && (
            <Button variant="outline" onClick={() => fork.mutate()} disabled={fork.isPending}>
              <GitBranch className="h-4 w-4 " /> {tx("promptEditor.saveAsNewVersion")}
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            {tx("promptEditor.cancel")}
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending || !name || !content}>
            <Save className="h-4 w-4 " /> {prompt ? "Update" : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function VersionsDialog({
  prompt,
  onClose,
  onRestored,
}: {
  prompt: ChatbotPrompt;
  onClose: () => void;
  onRestored: () => void;
}) {
  const { t: tx } = useTranslation("chatbots");
  const fmtZoned = useZonedDateFormatter();
  const versions = useQuery({
    queryKey: ["prompt-versions", prompt.id],
    queryFn: () => listPromptVersions({ data: { id: prompt.id } }),
  });
  const restore = useMutation({
    mutationFn: (v: ChatbotPrompt) =>
      forkPromptVersion({
        data: { id: v.id, content: v.content, notes: `Restored from v${v.version}` },
      }),
    onSuccess: () => {
      toast.success(tx("versionsDialog.toastRestoredAsNewVersion"));
      onRestored();
    },
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{tx("versionsDialog.versions", { name: prompt.name })}</DialogTitle>
        </DialogHeader>
        <ScrollArea type="hover" viewportClassName="max-h-[60vh] [&>div]:!block">
          <div className="space-y-2">
            {versions.data?.map((v) => (
              <div key={v.id} className="rounded-control border border-border p-3">
                <div className="flex items-center gap-2 mb-1">
                  <Badge>v{v.version}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {fmtZoned(new Date(v.created_at), { dateStyle: "medium", timeStyle: "short" })}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-auto"
                    onClick={() => restore.mutate(v)}
                  >
                    {tx("versionsDialog.restore")}
                  </Button>
                </div>
                <p className="text-xs whitespace-pre-wrap font-mono text-muted-foreground line-clamp-4">
                  {v.content}
                </p>
                {v.notes && <p className="text-xs italic mt-1">{v.notes}</p>}
              </div>
            ))}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Testing ----------

function PromptTestingPanel({ bot }: { bot: Chatbot }) {
  const { t: tx } = useTranslation("chatbots");
  const qc = useQueryClient();
  const prompts = useQuery({
    queryKey: ["prompts-test-select", bot.workspace_id, bot.id],
    queryFn: () => listPrompts({ data: { workspaceId: bot.workspace_id, chatbotId: bot.id } }),
  });
  const tests = useQuery({
    queryKey: ["prompt-tests", bot.id],
    queryFn: () =>
      listPromptTests({ data: { workspaceId: bot.workspace_id, chatbotId: bot.id, limit: 25 } }),
  });

  const [selectedId, setSelectedId] = useState<string>("");
  const selected = prompts.data?.find((p) => p.id === selectedId);
  const [content, setContent] = useState("");
  const [userInput, setUserInput] = useState("What are your business hours?");
  const [model, setModel] = useState(bot.model ?? "google/gemini-3.8-flash");

  const run = useMutation({
    mutationFn: () =>
      runPromptTest({
        data: {
          workspaceId: bot.workspace_id,
          chatbotId: bot.id,
          promptId: selectedId || null,
          promptContent: content || selected?.content || bot.system_prompt,
          userInput,
          model,
        },
      }),
    onSuccess: () => {
      toast.success(tx("promptTestingPanel.toastTestComplete"));
      qc.invalidateQueries({ queryKey: ["prompt-tests", bot.id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="layer-2 p-5 space-y-3">
        <h3 className="font-semibold flex items-center gap-2">
          <FlaskConical className="h-4 w-4 text-primary" /> {tx("promptTestingPanel.testPrompt")}
        </h3>
        <div>
          <Label>{tx("promptTestingPanel.promptFromLibrary")}</Label>
          <Select
            value={selectedId}
            onValueChange={(v) => {
              setSelectedId(v);
              const p = prompts.data?.find((x) => x.id === v);
              if (p) setContent(p.content);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder={tx("promptTestingPanel.typeManually")} />
            </SelectTrigger>
            <SelectContent>
              {prompts.data?.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name} · v{p.version}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>{tx("promptTestingPanel.promptContent")}</Label>
          <Textarea rows={6} value={content} onChange={(e) => setContent(e.target.value)} />
        </div>
        <div>
          <Label>{tx("promptTestingPanel.userMessage")}</Label>
          <Textarea rows={2} value={userInput} onChange={(e) => setUserInput(e.target.value)} />
        </div>
        <div>
          <Label>{tx("promptTestingPanel.model")}</Label>
          <ModelSelect
            workspaceId={bot.workspace_id}
            providerId={bot.provider_id}
            value={model}
            onChange={setModel}
          />
        </div>
        <Button onClick={() => run.mutate()} disabled={run.isPending || !userInput}>
          {run.isPending ? (
            <Loader2 className="h-4 w-4 mr-1 animate-spin" />
          ) : (
            <Play className="h-4 w-4 " />
          )}
          {tx("promptTestingPanel.runTest")}
        </Button>
      </div>

      <div className="layer-2 p-5 space-y-3">
        <h3 className="text-md font-semibold">{tx("promptTestingPanel.recentRuns")}</h3>
        <ScrollArea type="hover" viewportClassName="max-h-[600px]">
          <div className="space-y-2">
            {tests.data?.map((t) => (
              <TestRow key={t.id} test={t} />
            ))}
            {tests.data && tests.data.length === 0 && (
              <p className="text-base text-muted-foreground text-center py-6">
                {tx("promptTestingPanel.noTestRunsYet")}
              </p>
            )}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}

function TestRow({ test }: { test: ChatbotPromptTest }) {
  const { t: tx } = useTranslation("chatbots");
  const fmtZoned = useZonedDateFormatter();
  const qc = useQueryClient();
  const [rating, setRating] = useState(test.rating ?? 0);
  const rate = useMutation({
    mutationFn: (r: number) => ratePromptTest({ data: { id: test.id, rating: r } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["prompt-tests"] }),
  });
  return (
    <div className="rounded-control border border-border p-3 space-y-2">
      <div className="flex items-center gap-2 text-xs">
        <Badge variant={test.success ? "default" : "destructive"}>
          {test.success ? "ok" : "error"}
        </Badge>
        <span className="text-muted-foreground">
          {fmtZoned(new Date(test.created_at), { dateStyle: "medium", timeStyle: "short" })}
        </span>
        {test.latency_ms != null && (
          <span className="text-muted-foreground">
            {tx("testRow.ms", { latency_ms: test.latency_ms })}
          </span>
        )}
        <span className="ml-auto text-muted-foreground">{test.model}</span>
      </div>
      <div className="text-xs">
        <span className="text-muted-foreground">User:</span> {test.input}
      </div>
      <div className="text-xs whitespace-pre-wrap">
        <span className="text-muted-foreground">Bot:</span> {test.output || test.error}
      </div>
      <div className="flex items-center gap-1 pt-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            onClick={() => {
              setRating(n);
              rate.mutate(n);
            }}
            className={`transition-colors ${n <= rating ? "text-yellow-500" : "text-muted-foreground/40"}`}
          >
            <Star className="h-4 w-4 fill-current" />
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------- Analytics ----------

function PromptAnalyticsPanel({ bot }: { bot: Chatbot }) {
  const { t: tx } = useTranslation("chatbots");
  const a = useQuery({
    queryKey: ["prompt-analytics", bot.id],
    queryFn: () =>
      promptAnalytics({ data: { workspaceId: bot.workspace_id, chatbotId: bot.id, days: 30 } }),
  });
  if (a.isLoading)
    return (
      <div className="p-8 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin inline mr-2" />
        {tx("promptAnalyticsPanel.loading")}
      </div>
    );
  const d = a.data;
  if (!d) return null;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Kpi label={tx("promptAnalyticsPanel.totalTests30d")} value={d.totalTests} />
        <Kpi label={tx("promptAnalyticsPanel.successRate")} value={`${d.successRate}%`} />
        <Kpi label={tx("promptAnalyticsPanel.failed")} value={d.failedTests} />
        <Kpi label={tx("promptAnalyticsPanel.avgLatency")} value={`${d.avgLatency}ms`} />
        <Kpi label={tx("promptAnalyticsPanel.avgRating")} value={d.avgRating.toFixed(1)} />
      </div>
      <div className="layer-2 p-5">
        <h3 className="font-semibold mb-2">{tx("promptAnalyticsPanel.topPrompts")}</h3>
        {d.topPrompts.length === 0 ? (
          <p className="text-base text-muted-foreground">
            {tx("promptAnalyticsPanel.noTestDataYet")}
          </p>
        ) : (
          <ul className="space-y-1 text-base">
            {d.topPrompts.map((p) => (
              <li key={p.prompt_id} className="flex justify-between">
                <span className="font-mono text-xs">{p.prompt_id.slice(0, 8)}</span>
                <span>{tx("promptAnalyticsPanel.runs", { count: p.count })}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string | number }) {
  return <KpiTile label={label} value={value} />;
}
