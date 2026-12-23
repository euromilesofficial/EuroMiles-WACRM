import { useEffect, useMemo, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import {
  Clock,
  Command as CommandIcon,
  Eye,
  FileText,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Star,
  Zap,
} from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  useCreateTemplate,
  useMessageTemplates,
  useRegisterTemplateUsage,
  renderTemplate,
  type MessageTemplate,
} from "@/hooks/use-productivity";
import { useSyncTemplates, useTemplates } from "@/hooks/use-wa-templates";
import { useChannelAccounts } from "@/hooks/use-channel-accounts";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import {
  TemplatePreviewDialog,
  type TemplatePreviewTarget,
} from "./template-preview-dialog";
import {
  buildTemplateSendPayload,
  type TemplateComponent,
  type TemplateSendPayload,
} from "@/lib/messaging/template-send-payload";
import type { ContactLike } from "@/lib/messaging/variable-autosuggest";

/** Approved WhatsApp Cloud template surfaced in the picker. */
type WaPickerTemplate = {
  id: string;
  name: string;
  language: string;
  category: string;
  body: string;
  components: TemplateComponent[];
};

function waBodyText(components: unknown): string {
  if (!Array.isArray(components)) return "";
  const parts: string[] = [];
  for (const raw of components) {
    const c = raw as { type?: string; text?: string };
    const type = String(c?.type ?? "").toUpperCase();
    if ((type === "HEADER" || type === "BODY" || type === "FOOTER") && typeof c.text === "string") {
      parts.push(c.text);
    }
  }
  return parts.join("\n\n").trim();
}

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onPick: (rendered: string, template: MessageTemplate) => void;
  /** One-click: insert the rendered template AND send it immediately. */
  onPickAndSend?: (
    rendered: string,
    template: MessageTemplate,
    payload?: TemplateSendPayload,
  ) => void | Promise<void>;
  contextVars?: Record<string, string | undefined | null>;
  /** Selected contact / CRM record used to auto-suggest template variables. */
  contact?: ContactLike;
  initialSearch?: string;
};

const WA_CATEGORY_KEYS = {
  marketing: "templatePicker.categories.marketing",
  utility: "templatePicker.categories.utility",
  authentication: "templatePicker.categories.authentication",
} as const;

export function TemplatePicker({
  open,
  onOpenChange,
  onPick,
  onPickAndSend,
  contextVars,
  contact,
  initialSearch,
}: Props) {
  const { t } = useTranslation(["inbox", "common"]);
  const [search, setSearch] = useState(initialSearch ?? "");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [shortcut, setShortcut] = useState("");
  const [body, setBody] = useState("");
  const { data: templates = [], isLoading } = useMessageTemplates();
  const registerUsage = useRegisterTemplateUsage();
  const createTemplate = useCreateTemplate();
  const { active } = useCurrentWorkspace();
  const { data: waData, isLoading: waLoading } = useTemplates(active?.id);
  const { data: accountsRes } = useChannelAccounts(active?.id);
  const syncTemplates = useSyncTemplates();
  const waAccountId = useMemo(() => {
    const accounts = Array.isArray(accountsRes?.accounts) ? accountsRes.accounts : [];
    const wa = accounts.filter((a) => String(a.provider ?? "").startsWith("whatsapp"));
    return (wa.find((a) => a.is_default) ?? wa[0])?.id;
  }, [accountsRes]);

  function runSync() {
    if (!active?.id || !waAccountId) return;
    syncTemplates.mutate({ workspaceId: active.id, channelAccountId: waAccountId });
  }

  const formatCategory = (cat: string) => {
    const lower = cat.toLowerCase();
    if (lower === "marketing") return t(WA_CATEGORY_KEYS.marketing);
    if (lower === "utility") return t(WA_CATEGORY_KEYS.utility);
    if (lower === "authentication") return t(WA_CATEGORY_KEYS.authentication);
    return lower;
  };

  const syncStatus = syncTemplates.isPending
    ? t("templatePicker.sync.pending")
    : syncTemplates.isError
      ? t("templatePicker.sync.error")
      : syncTemplates.isSuccess
        ? t("templatePicker.sync.success", { count: syncTemplates.data?.synced ?? 0 })
        : !waAccountId
          ? t("templatePicker.sync.noAccount")
          : null;

  const syncBar = (
    <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
      <span className="text-xs text-muted-foreground truncate">
        {syncStatus ?? t("templatePicker.sync.idle")}
      </span>
      <Button
        variant="outline"
        size="sm"
        className="shrink-0 text-xs"
        disabled={!waAccountId || syncTemplates.isPending}
        onClick={runSync}
      >
        {syncTemplates.isPending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <RefreshCw className="h-3.5 w-3.5" />
        )}
        {t("templatePicker.sync.button")}
      </Button>
    </div>
  );

  useEffect(() => {
    if (!open) {
      setCreating(false);
      setName("");
      setShortcut("");
      setBody("");
    }
  }, [open]);

  const { favorites, recent, others } = useMemo(() => {
    const term = search.trim().toLowerCase();
    const filtered = term
      ? templates.filter(
          (tpl) =>
            tpl.name.toLowerCase().includes(term) ||
            tpl.body.toLowerCase().includes(term) ||
            (tpl.shortcut && tpl.shortcut.toLowerCase().includes(term)),
        )
      : templates;
    return {
      favorites: filtered.filter((tpl) => tpl.is_favorite),
      recent: filtered
        .filter((tpl) => !tpl.is_favorite && tpl.last_used_at)
        .slice(0, 6),
      others: filtered.filter(
        (tpl) => !tpl.is_favorite && !tpl.last_used_at,
      ),
    };
  }, [templates, search]);

  const waTemplates: WaPickerTemplate[] = useMemo(() => {
    const rows = (waData?.templates ?? []) as unknown as Array<Record<string, unknown>>;
    const term = search.trim().toLowerCase();
    return rows
      .filter((r) => String(r.status ?? "").toUpperCase() === "APPROVED")
      .map((r) => ({
        id: String(r.id),
        name: String(r.name ?? ""),
        language: String(r.language ?? ""),
        category: String(r.category ?? ""),
        body: waBodyText(r.components),
        components: (Array.isArray(r.components) ? r.components : []) as TemplateComponent[],
      }))
      .filter((tpl) => tpl.body.length > 0)
      .filter(
        (tpl) =>
          !term ||
          tpl.name.toLowerCase().includes(term) ||
          tpl.body.toLowerCase().includes(term),
      );
  }, [waData, search]);

  const waAsTemplate = (tpl: WaPickerTemplate) =>
    ({
      id: tpl.id,
      name: tpl.name,
      body: tpl.body,
      shortcut: null,
      category: tpl.category,
      language: tpl.language,
    }) as unknown as MessageTemplate;

  const close = () => {
    onOpenChange(false);
    setSearch("");
  };

  // Any {{token}} left after context substitution needs the parameter editor
  const hasUnresolved = (rendered: string) => /\{\{\s*[^}]+\s*\}\}/.test(rendered);

  const pickWa = (tpl: WaPickerTemplate) => {
    const rendered = renderTemplate(tpl.body, contextVars ?? {});
    if (hasUnresolved(rendered)) {
      previewWa(tpl);
      return;
    }
    onPick(rendered, waAsTemplate(tpl));
    close();
  };

  const sendWa = (tpl: WaPickerTemplate) => {
    const rendered = renderTemplate(tpl.body, contextVars ?? {});
    if (hasUnresolved(rendered)) {
      previewWa(tpl);
      return;
    }
    const payload = buildTemplateSendPayload(
      { name: tpl.name, language: tpl.language, components: tpl.components },
      contextVars as Record<string, string>,
    );
    void onPickAndSend?.(rendered, waAsTemplate(tpl), payload);
    close();
  };

  const pick = (tpl: MessageTemplate) => {
    const rendered = renderTemplate(tpl.body, contextVars ?? {});
    if (hasUnresolved(rendered)) {
      previewLocal(tpl);
      return;
    }
    onPick(rendered, tpl);
    registerUsage.mutate(tpl);
    close();
  };

  const sendNow = (tpl: MessageTemplate) => {
    const rendered = renderTemplate(tpl.body, contextVars ?? {});
    if (hasUnresolved(rendered)) {
      previewLocal(tpl);
      return;
    }
    void onPickAndSend?.(rendered, tpl);
    registerUsage.mutate(tpl);
    close();
  };


  const [preview, setPreview] = useState<{
    target: TemplatePreviewTarget;
    template: MessageTemplate;
    isLocal: boolean;
  } | null>(null);

  const previewWa = (tpl: WaPickerTemplate) =>
    setPreview({
      target: {
        id: tpl.id,
        name: tpl.name,
        language: tpl.language,
        category: tpl.category,
        components: tpl.components,
        body: tpl.body,
      },
      template: waAsTemplate(tpl),
      isLocal: false,
    });

  const previewLocal = (tpl: MessageTemplate) =>
    setPreview({
      target: { id: tpl.id, name: tpl.name, body: tpl.body },
      template: tpl,
      isLocal: true,
    });




  const startCreate = () => {
    const term = search.trim();
    setName((n) => n || term);
    setCreating(true);
  };

  const saveTemplate = async () => {
    if (!name.trim() || !body.trim()) {
      toast.error(t("templatePicker.validationRequired"));
      return;
    }
    try {
      await createTemplate.mutateAsync({
        name: name.trim(),
        body: body.trim(),
        shortcut: shortcut.replace(/^\//, "").trim() || null,
      });
      toast.success(t("templatePicker.createdToast"));
      setCreating(false);
      setName("");
      setShortcut("");
      setBody("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("templatePicker.saveError"));
    }
  };

  if (creating) {
    return (
      <CommandDialog open={open} onOpenChange={onOpenChange}>
        <div className="p-4 space-y-3">
          <div className="text-base font-semibold">{t("templatePicker.newReplyTitle")}</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="tpl-name" className="text-xs">{t("templatePicker.nameLabel")}</Label>
              <Input
                id="tpl-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("templatePicker.namePlaceholder")}
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tpl-shortcut" className="text-xs">{t("templatePicker.shortcutLabel")}</Label>
              <Input
                id="tpl-shortcut"
                value={shortcut}
                onChange={(e) => setShortcut(e.target.value)}
                placeholder={t("templatePicker.shortcutPlaceholder")}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tpl-body" className="text-xs">{t("templatePicker.messageLabel")}</Label>
            <Textarea
              id="tpl-body"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={5}
              placeholder={t("templatePicker.bodyPlaceholder", { variable: "{{contact_name}}" })}
            />
            <p className="text-xs text-muted-foreground">
              {t("templatePicker.variableHint", { variable: "{{variable}}" })}
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={() => setCreating(false)}>
              {t("common:actions.cancel")}
            </Button>
            <Button onClick={saveTemplate} disabled={createTemplate.isPending}>
              {createTemplate.isPending ? t("common:actions.saving") : t("templatePicker.saveReply")}
            </Button>
          </div>
        </div>
      </CommandDialog>
    );
  }

  return (
    <>
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput
        placeholder={t("templatePicker.searchPlaceholder")}
        value={search}
        onValueChange={setSearch}
      />
      {syncBar}
      <CommandList>
        {isLoading || waLoading ? (
          <div className="p-6 text-center text-xs text-muted-foreground">
            {t("common:actions.loading")}
          </div>
        ) : templates.length === 0 && (waData?.templates?.length ?? 0) === 0 ? (
          <div className="p-6 text-center space-y-3">
            <p className="text-xs text-muted-foreground">
              {t("templatePicker.empty")}
            </p>
            <Button size="sm" onClick={startCreate}>
              <Plus className="h-4 w-4" /> {t("templatePicker.newSavedReply")}
            </Button>
          </div>
        ) : (
          <>
            {waTemplates.length > 0 && (
              <CommandGroup heading={t("templatePicker.groups.whatsappApproved")}>
                {waTemplates.map((tpl) => (
                  <CommandItem
                    key={`wa-${tpl.id}`}
                    value={`${tpl.name} ${tpl.body}`}
                    onSelect={() => pickWa(tpl)}
                    className="flex items-start gap-2 py-2"
                  >
                    <MessageSquare className="h-3.5 w-3.5 mt-0.5 text-emerald-500 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-base font-medium truncate">{tpl.name}</span>
                        <Badge variant="outline" className="h-4 px-1 text-xs">
                          {formatCategory(tpl.category)}
                        </Badge>
                        <Badge variant="outline" className="h-4 px-1 text-xs font-mono">
                          {tpl.language}
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground truncate">
                        {tpl.body.replace(/\s+/g, " ")}
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="icon"
                      className="shrink-0"
                      aria-label={t("templatePicker.previewAriaLabel", { name: tpl.name })}
                      title={t("templatePicker.previewTitle")}
                      onPointerDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.stopPropagation();
                        previewWa(tpl);
                      }}
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                    {onPickAndSend && (
                      <Button
                        variant="outline"
                        size="icon"
                        className="shrink-0"
                        aria-label={t("templatePicker.sendNowAriaLabel", { name: tpl.name })}
                        title={t("templatePicker.sendNowTitle")}
                        onPointerDown={(e) => e.preventDefault()}
                        onClick={(e) => {
                          e.stopPropagation();
                          sendWa(tpl);
                        }}
                      >
                        <Send className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </CommandItem>

                ))}
              </CommandGroup>
            )}
            {waTemplates.length > 0 && templates.length > 0 && <CommandSeparator />}

            <CommandEmpty>
              <div className="p-4 text-center space-y-3">
                <p className="text-xs text-muted-foreground">{t("templatePicker.noMatches")}</p>
                <Button size="sm" onClick={startCreate}>
                  <Plus className="h-4 w-4" /> {t("templatePicker.newSavedReply")}
                </Button>
              </div>
            </CommandEmpty>
            {favorites.length > 0 && (
              <CommandGroup heading={t("templatePicker.groups.favorites")}>
                {favorites.map((tpl) => (
                  <TemplateRow key={tpl.id} template={tpl} onSelect={() => pick(tpl)} onSend={onPickAndSend ? () => sendNow(tpl) : undefined} onPreview={() => previewLocal(tpl)} icon="star" />
                ))}
              </CommandGroup>
            )}
            {recent.length > 0 && (
              <>
                {favorites.length > 0 && <CommandSeparator />}
                <CommandGroup heading={t("templatePicker.groups.recentlyUsed")}>
                  {recent.map((tpl) => (
                    <TemplateRow key={tpl.id} template={tpl} onSelect={() => pick(tpl)} onSend={onPickAndSend ? () => sendNow(tpl) : undefined} onPreview={() => previewLocal(tpl)} icon="clock" />
                  ))}
                </CommandGroup>
              </>
            )}
            {others.length > 0 && (
              <>
                {(favorites.length > 0 || recent.length > 0) && <CommandSeparator />}
                <CommandGroup heading={t("templatePicker.groups.all")}>
                  {others.map((tpl) => (
                    <TemplateRow key={tpl.id} template={tpl} onSelect={() => pick(tpl)} onSend={onPickAndSend ? () => sendNow(tpl) : undefined} onPreview={() => previewLocal(tpl)} icon="file" />
                  ))}
                </CommandGroup>
              </>
            )}
          </>
        )}
      </CommandList>
      <div className="px-3 py-2 border-t border-border text-[8px] uppercase text-muted-foreground flex items-center gap-3">
        <span className="flex items-center gap-1">
          <CommandIcon className="h-3 w-3" />
          <Trans
            t={t}
            i18nKey="templatePicker.hints.navigate"
            components={{ kbd: <kbd className="px-1 rounded bg-muted" /> }}
          />
        </span>
        <span>
          <Trans
            t={t}
            i18nKey="templatePicker.hints.insert"
            components={{ kbd: <kbd className="px-1 rounded bg-muted" /> }}
          />
        </span>
        {onPickAndSend && (
          <span className="flex items-center gap-1">
            <Trans
              t={t}
              i18nKey="templatePicker.hints.sendNow"
              components={{ icon: <Send className="h-3 w-3" /> }}
            />
          </span>
        )}

        <span>
          <Trans
            t={t}
            i18nKey="templatePicker.hints.close"
            components={{ kbd: <kbd className="px-1 rounded bg-muted" /> }}
          />
        </span>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto text-xs"
          onClick={startCreate}
        >
          <Plus className="h-3 w-3" /> {t("templatePicker.newButton")}
        </Button>
      </div>
    </CommandDialog>
    <TemplatePreviewDialog
      open={!!preview}
      onOpenChange={(v) => { if (!v) setPreview(null); }}
      template={preview?.target ?? null}
      contextVars={contextVars}
      contact={contact}
      onInsert={(rendered) => {
        if (!preview) return;
        onPick(rendered, preview.template);
        if (preview.isLocal) registerUsage.mutate(preview.template);
        setPreview(null);
        close();
      }}
      onSend={onPickAndSend ? (rendered, _values, payload) => {
        if (!preview) return;
        void onPickAndSend(rendered, preview.template, payload ?? undefined);
        if (preview.isLocal) registerUsage.mutate(preview.template);
        setPreview(null);
        close();
      } : undefined}
    />
    </>
  );
}

function TemplateRow({
  template,
  onSelect,
  onSend,
  onPreview,
  icon,
}: {
  template: MessageTemplate;
  onSelect: () => void;
  onSend?: (() => void) | undefined;
  onPreview?: (() => void) | undefined;
  icon: "star" | "clock" | "file";
}) {
  const { t } = useTranslation("inbox");
  const Icon = icon === "star" ? Star : icon === "clock" ? Clock : FileText;
  return (
    <CommandItem
      value={`${template.name} ${template.shortcut ?? ""} ${template.body}`}
      onSelect={onSelect}
      className="flex items-start gap-2 py-2"
    >
      <Icon
        className={
          icon === "star"
            ? "h-3.5 w-3.5 mt-0.5 text-amber-500 shrink-0"
            : "h-3.5 w-3.5 mt-0.5 text-muted-foreground shrink-0"
        }
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-base font-medium truncate">{template.name}</span>
          {template.shortcut && (
            <Badge variant="outline" className="h-4 px-1 text-xs font-mono">
              /{template.shortcut}
            </Badge>
          )}
          {template.usage_count > 0 && (
            <span className="text-xs text-muted-foreground flex items-center gap-0.5">
              <Zap className="h-3 w-3" />
              {template.usage_count}
            </span>
          )}
        </div>
        <div className="text-xs text-muted-foreground truncate">
          {template.body.replace(/\s+/g, " ")}
        </div>
      </div>
      {onPreview && (
        <Button
          variant="outline"
          size="icon"
          className="shrink-0"
          aria-label={t("templatePicker.previewAriaLabel", { name: template.name })}
          title={t("templatePicker.previewTitle")}
          onPointerDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
            onPreview();
          }}
        >
          <Eye className="h-3.5 w-3.5" />
        </Button>
      )}
      {onSend && (
        <Button
          variant="outline"
          size="icon"
          className="shrink-0"
          aria-label={t("templatePicker.sendNowAriaLabel", { name: template.name })}
          title={t("templatePicker.sendNowTitle")}
          onPointerDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.stopPropagation();
            onSend();
          }}
        >
          <Send className="h-3.5 w-3.5" />
        </Button>
      )}
    </CommandItem>

  );
}
