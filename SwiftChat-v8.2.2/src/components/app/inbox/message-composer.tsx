import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Paperclip,
  Send,
  Smile,
  Image as ImageIcon,
  FileText,
  ClipboardList,
  MapPin,
  User as UserIcon,
  Mic,
  AudioLines,
  Loader2,
  Square,
  X,
  Reply as ReplyIcon,
  Zap,
  Clock,
  CalendarClock,
  ChevronDown,
  Keyboard,
  BookOpen,
  Command as CommandIcon,
  UserCheck,
  Music,
  ShoppingBag,
  MoreHorizontal,
  Sticker as StickerIcon,
  ListChecks,
  CalendarPlus,
  Plus,
  Minus,
  MessageSquareText,
  FolderKanban,
  Save,
  Bold,
  Italic,
  Strikethrough,
  Code,
  Code2,
  Quote,
  List,
  Eye,
  Globe2,
  Lock,
  Sparkles,
} from "lucide-react";
import { usePermissions } from "@/hooks/use-permissions";
import { useActiveOrganization } from "@/hooks/use-organization";
import { Button } from "@/components/ui/button";
import { FilterChip } from "@/components/ui/filter-chip";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { menuItemClass } from "@/lib/menu-item-class";
import { toast } from "sonner";
import {
  useSendMessage,
  useBroadcastTyping,
  uploadAttachment,
  type MessageRow,
  type MessageMetadata,
} from "@/hooks/use-messages";
import type { InboxChannel } from "@/hooks/use-conversations";
import { channelCan, channelLabel, channelTextLimit } from "@/lib/inbox/channel-capabilities";
import { splitMessageText } from "@/lib/inbox/split-text";
import {
  acceptFor,
  channelAllows,
  checkAttachment,
  isAnimatedWebp,
  type AttachmentKind,
} from "@/lib/inbox/channel-attachments";
import { validatePoll, POLL_MAX_OPTIONS, POLL_MIN_OPTIONS } from "@/lib/inbox/poll";
import { buildEventIcs, icsFileName } from "@/lib/inbox/event-ics";
import { ProductPicker } from "@/components/app/inbox/product-picker";
import { ProjectUpdatePicker } from "@/components/app/inbox/project-update-picker";
import { QuickReplyPicker } from "@/components/app/inbox/quick-reply-picker";
import { listQuickReplies, bumpQuickReplyUsage } from "@/lib/inbox/quick-replies.functions";
import { insertAtCursor } from "@/lib/inbox/insert-at-cursor";
import {
  toggleWrap,
  togglePrefix,
  wrapCodeBlock,
  hasFormatting,
  extractFirstUrl,
  type FormatMarker,
} from "@/lib/inbox/rich-text";
import { FormattedText } from "@/components/app/inbox/formatted-text";
import type { TemplateSendPayload } from "@/lib/messaging/template-send-payload";

import {
  useMessageDraft,
  useSaveDraft,
  useMessageTemplates,
  useScheduledMessages,
  useRegisterTemplateUsage,
  renderTemplate,
  type MessageTemplate,
} from "@/hooks/use-productivity";
import { useAuth } from "@/hooks/use-auth";
import { TemplatePicker } from "@/components/app/inbox/template-picker";
import { WhatsAppFormPicker } from "@/components/app/inbox/whatsapp-form-picker";
import { useContact } from "@/hooks/use-contacts";
import { AIReplyAssistant } from "@/components/app/inbox/ai-reply-assistant";
import { TemplateManager } from "@/components/app/inbox/template-manager";
import { ScheduleDialog } from "@/components/app/inbox/schedule-dialog";
import { EmojiPicker } from "@/components/app/inbox/emoji-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useContactSearch,
  useCreateWorkspaceContact,
  type ContactSearchResult,
} from "@/hooks/use-contact-linking";
import { normalizePhone } from "@/lib/inbox/contact-display";
import { digitsOnly } from "@/lib/messaging/phone-matching";
import { SchedulePicker } from "@/components/app/social/schedule-picker";
import { webmOpusToOgg } from "@/lib/media/webm-opus-to-ogg";
import { claimMicrophone, releaseMicrophone, useAzureDictation } from "@/hooks/use-azure-dictation";

/**
 * Decode the blob to confirm the browser can actually play it. The remuxed
 * container is built by hand, so this is the check that it is not a dud.
 */
async function isPlayableAudio(blob: Blob): Promise<boolean> {
  const Ctx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return true; // cannot check — assume good rather than block the user
  const ctx = new Ctx();
  try {
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    return decoded.duration > 0;
  } catch {
    return false;
  } finally {
    void ctx.close();
  }
}

/** Length in seconds, or null when the browser will not tell us. */
async function audioDuration(blob: Blob): Promise<number | null> {
  const Ctx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  const ctx = new Ctx();
  try {
    return (await ctx.decodeAudioData(await blob.arrayBuffer())).duration;
  } catch {
    return null;
  } finally {
    void ctx.close();
  }
}

/** mm:ss for the live recording timer. */
const formatRecordingTime = (ms: number, locale: string): string => {
  const total = Math.floor(ms / 1000);
  const min = new Intl.NumberFormat(locale, { useGrouping: false }).format(Math.floor(total / 60));
  const sec = new Intl.NumberFormat(locale, {
    minimumIntegerDigits: 2,
    useGrouping: false,
  }).format(total % 60);
  return `${min}:${sec}`;
};

/** Longest voice note the composer will record before stopping itself. */
const MAX_RECORDING_MS = 5 * 60 * 1000;

/* -------------------------------------------------------------------------- */

type PrefillSource = "attachment" | "recipient";
type PendingAttachment = {
  file: File;
  messageType: "image" | "video" | "audio" | "document" | "sticker";
  previewUrl: string | null;
};

const WHATSAPP_STICKER_EDGE = 512;
const WHATSAPP_STATIC_STICKER_MAX = 100 * 1024;

async function loadStickerImage(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Convert a static WebP into WhatsApp's required transparent 512×512 sticker. */
async function normalizeWhatsAppSticker(
  file: File,
  t: TFunction<["inbox", "common"]>,
): Promise<File> {
  const image = await loadStickerImage(file);
  if (!image.naturalWidth || !image.naturalHeight) {
    throw new Error(t("composer.sticker.unreadable"));
  }
  if (
    image.naturalWidth === WHATSAPP_STICKER_EDGE &&
    image.naturalHeight === WHATSAPP_STICKER_EDGE &&
    file.size <= WHATSAPP_STATIC_STICKER_MAX
  ) {
    return file;
  }

  const canvas = document.createElement("canvas");
  canvas.width = WHATSAPP_STICKER_EDGE;
  canvas.height = WHATSAPP_STICKER_EDGE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(t("composer.sticker.browserUnsupported"));

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  ctx.drawImage(
    image,
    Math.round((canvas.width - width) / 2),
    Math.round((canvas.height - height) / 2),
    width,
    height,
  );

  const toWebp = (quality: number) =>
    new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) =>
          blob ? resolve(blob) : reject(new Error(t("composer.sticker.conversionFailed"))),
        "image/webp",
        quality,
      );
    });

  let output: Blob | null = null;
  for (const quality of [0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3]) {
    output = await toWebp(quality);
    if (output.size <= WHATSAPP_STATIC_STICKER_MAX) break;
  }
  if (!output || output.size > WHATSAPP_STATIC_STICKER_MAX) {
    throw new Error(t("composer.sticker.sizeLimitExceeded"));
  }

  const baseName = file.name.replace(/\.[^.]+$/, "") || "sticker";
  return new File([output], `${baseName}.webp`, { type: "image/webp" });
}

type ContactPrefill = {
  name?: string;
  phone?: string;
  email?: string;
  source?: PrefillSource;
  existingContactId?: string | null;
};

type Props = {
  conversationId: string;
  workspaceId: string;
  replyTo: MessageRow | null;
  onClearReply: () => void;
  disabled?: boolean;
  /** Channel of the conversation — gates unsupported composer affordances. */
  channel?: InboxChannel;
  /** Prefill candidates for the "Share contact" modal, highest priority first. */
  contactPrefill?: ContactPrefill[];
  /** CRM contact linked to the conversation — powers template auto-suggest. */
  contactId?: string | null;
  /** Customer's display name — fills {{name}} / {{first_name}} in templates and quick replies. */
  contactName?: string | null;
};

const IS_MAC = typeof navigator !== "undefined" && /Mac|iPod|iPhone|iPad/.test(navigator.platform);
const mod = IS_MAC ? "⌘" : "Ctrl";

const ATTACHMENT_TYPE_KEYS = {
  image: "composer.attachmentTypes.image",
  video: "composer.attachmentTypes.video",
  audio: "composer.attachmentTypes.audio",
  document: "composer.attachmentTypes.document",
  sticker: "composer.attachmentTypes.sticker",
} as const satisfies Record<PendingAttachment["messageType"], string>;

const MESSAGE_TYPE_KEYS = {
  text: "composer.messageTypes.text",
  image: "composer.messageTypes.image",
  video: "composer.messageTypes.video",
  audio: "composer.messageTypes.audio",
  document: "composer.messageTypes.document",
  location: "composer.messageTypes.location",
  contact: "composer.messageTypes.contact",
  template: "composer.messageTypes.template",
  sticker: "composer.messageTypes.sticker",
  system: "composer.messageTypes.system",
  interactive: "composer.messageTypes.interactive",
  poll: "composer.messageTypes.poll",
} as const satisfies Record<MessageRow["message_type"], string>;

const DOWNGRADED_UPLOAD_KEYS = {
  image: "composer.upload.downgraded.image",
  video: "composer.upload.downgraded.video",
  audio: "composer.upload.downgraded.audio",
  document: "composer.upload.downgraded.document",
  sticker: "composer.upload.downgraded.sticker",
} as const satisfies Record<PendingAttachment["messageType"], string>;

export function MessageComposer({
  conversationId,
  workspaceId,
  replyTo,
  onClearReply,
  disabled: disabledProp,
  channel,
  contactPrefill,
  contactId,
  contactName,
}: Props) {
  const { t, i18n } = useTranslation(["inbox", "common"]);
  const locale = i18n.language || "en";
  // RBAC: `inbox.reply` gates every outbound action in this composer.
  // `my_permissions()` resolves the org owner/admin fallback only when an
  // organization id is supplied, so an unresolved active org yields an empty
  // set — treat that as "still loading" rather than locking the user out.
  const { active: activeOrg } = useActiveOrganization();
  const { can: hasPermission, loading: permissionsLoading } = usePermissions();
  const permissionsPending = permissionsLoading || !activeOrg?.id;
  const canReply = permissionsPending ? true : hasPermission("inbox.reply");
  const disabled = disabledProp || !canReply;

  const can = (cap: Parameters<typeof channelCan>[1]) => channelCan(channel, cap);
  // Attachment options come from the shared per-channel map (also enforced
  // server-side in outbound.server.ts). Unknown channel = do not restrict.
  const allow = (kind: AttachmentKind) => !channel || channelAllows(channel, kind);

  const [text, setText] = useState("");
  const draftUrl = useMemo(() => extractFirstUrl(text), [text]);
  const [isRecording, setIsRecording] = useState(false);
  const [recordMs, setRecordMs] = useState(0);
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);
  const [aiAssistOpen, setAiAssistOpen] = useState(false);
  // When the overflow menu closes it returns focus to its trigger; that focus
  // move lands outside the AI panel and dismisses it. Skip the restore when
  // the menu is closing *because* the AI panel is opening.
  const skipMoreActionsRefocus = useRef(false);
  const [uploading, setUploading] = useState(false);
  const [pendingAttachment, setPendingAttachment] = useState<PendingAttachment | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [formPickerOpen, setFormPickerOpen] = useState(false);
  const [productPickerOpen, setProductPickerOpen] = useState(false);
  const [projectUpdatePickerOpen, setProjectUpdatePickerOpen] = useState(false);
  const [quickReplyPickerOpen, setQuickReplyPickerOpen] = useState(false);
  const [quickReplyDraftToSave, setQuickReplyDraftToSave] = useState<string | undefined>(undefined);
  const [pickerSeed, setPickerSeed] = useState("");
  const [manageOpen, setManageOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [contactForm, setContactForm] = useState({ name: "", phone: "", email: "" });
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [dupeQuery, setDupeQuery] = useState("");
  const [linkedContactId, setLinkedContactId] = useState<string | null>(null);
  const [dupeDismissed, setDupeDismissed] = useState(false);
  const [prefillIdx, setPrefillIdx] = useState<number>(-1);
  const [slashActiveIndex, setSlashActiveIndex] = useState(0);
  const [slashDismissedKey, setSlashDismissedKey] = useState<string | null>(null);
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState<string[]>(["", ""]);
  const [pollSubmitting, setPollSubmitting] = useState(false);
  const [eventOpen, setEventOpen] = useState(false);
  const [eventForm, setEventForm] = useState({
    title: "",
    start: "",
    end: "",
    location: "",
    description: "",
  });
  const [eventSubmitting, setEventSubmitting] = useState(false);

  const send = useSendMessage();
  const createContact = useCreateWorkspaceContact(workspaceId);
  const broadcastTyping = useBroadcastTyping(conversationId);
  const { user } = useAuth();
  const { data: draft } = useMessageDraft(conversationId);
  const saveDraft = useSaveDraft();
  const { data: templates = [] } = useMessageTemplates();
  const { data: scheduledPending = [] } = useScheduledMessages(conversationId);
  const registerUsage = useRegisterTemplateUsage();
  // Same query key the quick-reply picker uses (search: "") so both share one cache
  // entry, and /shortcut expansion works without opening the picker first.
  const fnListQuickReplies = useServerFn(listQuickReplies);
  const fnBumpQuickReplyUsage = useServerFn(bumpQuickReplyUsage);
  const { data: quickReplies = [] } = useQuery({
    queryKey: ["quick-replies", workspaceId, ""],
    enabled: !!workspaceId,
    queryFn: () => fnListQuickReplies({ data: { workspaceId: workspaceId! } }),
  });
  const { data: crmContact } = useContact(contactId ?? undefined);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const stickerInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordCancelledRef = useRef(false);
  const draftLoadedRef = useRef<string | null>(null);
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Object URLs are local previews only. Revoke them when a file is replaced,
  // removed, sent, or the composer switches to another conversation.
  useEffect(() => {
    const previewUrl = pendingAttachment?.previewUrl;
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [pendingAttachment?.previewUrl]);

  useEffect(() => {
    setPendingAttachment(null);
  }, [conversationId]);

  /* --------------------------- Focus / autosize --------------------------- */

  useEffect(() => {
    textareaRef.current?.focus();
  }, [conversationId, replyTo?.id]);

  // External focus request (keyboard shortcut "r")
  useEffect(() => {
    const onFocus = () => {
      requestAnimationFrame(() => textareaRef.current?.focus());
    };
    window.addEventListener("inbox:focus-composer", onFocus);
    return () => window.removeEventListener("inbox:focus-composer", onFocus);
  }, []);

  // External insert text request (e.g. from AI Intelligence panel picking a task or note)
  useEffect(() => {
    const onInsert = (e: Event) => {
      const custom = e as CustomEvent<{ text: string }>;
      if (!custom.detail?.text) return;
      setText((prev) => {
        if (!prev.trim()) return custom.detail.text;
        return `${prev}\n${custom.detail.text}`;
      });
      requestAnimationFrame(() => textareaRef.current?.focus());
    };
    window.addEventListener("inbox:insert-text", onInsert);
    return () => window.removeEventListener("inbox:insert-text", onInsert);
  }, []);

  // Auto-grow with the content (typed, dictated, pasted, AI-applied, draft
  // restored) up to ~10 lines, then scroll. Re-measured on width changes too,
  // since a narrower field wraps into more lines.
  const fitComposerHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const max = 240;
    el.style.height = `${Math.min(el.scrollHeight, max)}px`;
    el.style.overflowY = el.scrollHeight > max ? "auto" : "hidden";
  }, []);
  useLayoutEffect(() => {
    fitComposerHeight();
  }, [text, fitComposerHeight]);
  useEffect(() => {
    const el = textareaRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let w = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === w) return;
      w = el.clientWidth;
      fitComposerHeight();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitComposerHeight]);

  /* ------------------------------ Formatting ------------------------------ */

  // Messages go out as plain text with WhatsApp's markers (*bold*, _italic_,
  // ~strike~, `mono`, ``` blocks). The toolbar only types those markers for
  // you, so the wire format is unchanged on every channel.
  const [showPreview, setShowPreview] = useState(false);
  const [composerFocused, setComposerFocused] = useState(false);

  const applyFormat = useCallback(
    (
      transform: (
        value: string,
        selectionStart: number,
        selectionEnd: number,
      ) => { text: string; selectionStart: number; selectionEnd: number },
    ) => {
      const el = textareaRef.current;
      if (!el) return;
      const next = transform(text, el.selectionStart, el.selectionEnd);
      setText(next.text);
      // The value lands on the next render — restore the caret after it.
      requestAnimationFrame(() => {
        const node = textareaRef.current;
        if (!node) return;
        node.focus();
        node.setSelectionRange(next.selectionStart, next.selectionEnd);
      });
    },
    [text],
  );

  const wrapWith = useCallback(
    (marker: FormatMarker) => applyFormat((v, a, b) => toggleWrap(v, a, b, marker)),
    [applyFormat],
  );

  /* -------------------------------- Drafts -------------------------------- */

  // Load draft when switching conversations
  useEffect(() => {
    if (draftLoadedRef.current === conversationId) return;
    if (draft === undefined) return; // still loading
    draftLoadedRef.current = conversationId;
    setText(draft?.body ?? "");
  }, [conversationId, draft]);

  // Debounced autosave
  useEffect(() => {
    if (draftLoadedRef.current !== conversationId) return;
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(() => {
      saveDraft.mutate({ conversation_id: conversationId, body: text });
    }, 700);
    return () => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, conversationId]);

  /* --------------------------- Template resolution ------------------------ */

  // Variables available to templates and quick replies: {{agent_name}},
  // {{first_name}} and {{name}} (the customer). Prefer the agent's profile name
  // over the e-mail prefix so customers never see an address fragment.
  const agentFullName =
    (typeof user?.user_metadata?.full_name === "string" && user.user_metadata.full_name.trim()) ||
    (typeof user?.user_metadata?.name === "string" && user.user_metadata.name.trim()) ||
    "";
  const customerName = contactName?.trim() || "";
  const contextVars = {
    agent_name: agentFullName || user?.email?.split("@")[0] || "there",
    name: customerName || "there",
    first_name: customerName.split(/\s+/)[0] || "there",
  };

  const applyTemplate = useCallback(
    (rendered: string, template?: MessageTemplate) => {
      setText((t) => (t.trim().length === 0 ? rendered : `${t.trim()} ${rendered}`));
      if (template) registerUsage.mutate(template);
      requestAnimationFrame(() => textareaRef.current?.focus());
    },
    [registerUsage],
  );

  /** Insert a quick reply's body at the current caret position (or append). */
  const insertQuickReply = useCallback(
    (body: string) => {
      const el = textareaRef.current;
      const selStart = el?.selectionStart ?? text.length;
      const selEnd = el?.selectionEnd ?? text.length;
      setText((t) => {
        const { text: next } = insertAtCursor(t, selStart, selEnd, body);
        return next;
      });
      requestAnimationFrame(() => textareaRef.current?.focus());
    },
    [text],
  );

  /** One-click: send a template straight to the conversation. */
  const sendTemplateNow = useCallback(
    async (rendered: string, template: MessageTemplate, payload?: TemplateSendPayload) => {
      const body = rendered.trim();
      if (!body) return;
      onClearReply();
      try {
        const metadata: MessageMetadata = payload
          ? {
              template_name: payload.name,
              template_language: payload.language,
              template_components: payload.components,
            }
          : {};
        await send.mutateAsync({
          conversationId,
          body,
          messageType: payload ? "template" : "text",
          replyToId: replyTo?.id ?? null,
          metadata,
        });
        saveDraft.mutate({ conversation_id: conversationId, body: "" });
      } catch (e) {
        toast.error(t("composer.errors.sendTemplate"), {
          description: String((e as Error).message),
        });
        applyTemplate(rendered);
      }
    },

    [conversationId, replyTo?.id, send, saveDraft, onClearReply, applyTemplate, t],
  );

  // Slash-command inline: if the user types /shortcut and hits space or enter, expand.
  // Checks message templates first (existing behaviour), then quick replies.
  const tryExpandShortcut = useCallback((): boolean => {
    const match = text.match(/(^|\s)\/([a-z0-9_-]{1,32})$/i);
    if (!match) return false;
    const shortcut = match[2].toLowerCase();
    const before = text.slice(0, match.index! + match[1].length);

    const template = templates.find((t) => t.shortcut && t.shortcut.toLowerCase() === shortcut);
    if (template) {
      const rendered = renderTemplate(template.body, contextVars);
      setText(before + rendered);
      registerUsage.mutate(template);
      return true;
    }

    const quickReply = quickReplies.find(
      (q) => q.shortcut && q.shortcut.toLowerCase() === shortcut,
    );
    if (quickReply) {
      setText(before + renderTemplate(quickReply.body, contextVars));
      void fnBumpQuickReplyUsage({ data: { id: quickReply.id } }).catch(() => {
        /* usage count is a nice-to-have, never block the expand on it */
      });
      return true;
    }

    return false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, templates, quickReplies]);

  /* ----------------------- "/" suggestion dropdown ------------------------ */

  // Matches a live, unconfirmed /shortcut at the end of the text — e.g. "/th"
  // while the user is still typing it, before they press space/Enter/Tab.
  const slashMatch = useMemo(() => text.match(/(^|\s)\/([a-z0-9_-]{0,32})$/i), [text]);
  const slashKey = slashMatch ? slashMatch[0] : null;
  const slashQuery = slashMatch ? slashMatch[2].toLowerCase() : null;

  type SlashSuggestion = {
    key: string;
    shortcut: string;
    title: string;
    preview: string;
    badgeKey: "composer.slash.badgeTemplate" | "composer.slash.badgeQuickReply";
    apply: (before: string) => void;
  };

  const slashSuggestions = useMemo<SlashSuggestion[]>(() => {
    if (slashQuery === null) return [];
    const seen = new Set<string>();
    const out: SlashSuggestion[] = [];
    for (const tpl of templates) {
      const sc = tpl.shortcut?.toLowerCase();
      if (!sc || !sc.startsWith(slashQuery) || seen.has(sc)) continue;
      seen.add(sc);
      out.push({
        key: `t:${tpl.id}`,
        shortcut: sc,
        title: tpl.name || sc,
        preview: tpl.body,
        badgeKey: "composer.slash.badgeTemplate",
        apply: (before) => {
          setText(before + renderTemplate(tpl.body, contextVars));
          registerUsage.mutate(tpl);
        },
      });
    }
    for (const q of quickReplies) {
      const sc = q.shortcut?.toLowerCase();
      if (!sc || !sc.startsWith(slashQuery) || seen.has(sc)) continue;
      seen.add(sc);
      out.push({
        key: `q:${q.id}`,
        shortcut: sc,
        title: q.title || sc,
        preview: q.body,
        badgeKey: "composer.slash.badgeQuickReply",
        apply: (before) => {
          setText(before + renderTemplate(q.body, contextVars));
          void fnBumpQuickReplyUsage({ data: { id: q.id } }).catch(() => {
            /* usage count is a nice-to-have, never block the insert on it */
          });
        },
      });
    }
    // The list scrolls, so show every match (a hard cap of 8 hid most
    // quick replies and made the dropdown look unscrollable).
    return out.slice(0, 50);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slashQuery, templates, quickReplies, contextVars]);

  const slashOpen =
    slashKey !== null && slashKey !== slashDismissedKey && slashSuggestions.length > 0;

  // Keep the highlighted row in range as the candidate list changes while typing.
  useEffect(() => {
    if (slashActiveIndex >= slashSuggestions.length) setSlashActiveIndex(0);
  }, [slashSuggestions.length, slashActiveIndex]);

  // Arrow-key navigation: keep the highlighted row visible inside the scroll area.
  const slashListRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!slashOpen) return;
    slashListRef.current
      ?.querySelector<HTMLElement>(`[data-slash-index="${slashActiveIndex}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [slashOpen, slashActiveIndex]);

  const pickSlashSuggestion = useCallback(
    (s: SlashSuggestion) => {
      if (!slashMatch) return;
      const before = text.slice(0, slashMatch.index! + slashMatch[1].length);
      s.apply(before);
      setSlashDismissedKey(null);
      textareaRef.current?.focus();
    },
    [slashMatch, text],
  );

  /* -------------------------------- Submit -------------------------------- */

  const submit = async () => {
    if (!canReply) return;
    const body = text.trim();
    if (!body && !pendingAttachment) return;

    if (pendingAttachment) {
      setUploading(true);
      try {
        const { file, messageType } = pendingAttachment;
        const { url, size, type, path } = await uploadAttachment(
          workspaceId,
          conversationId,
          file,
          file.name,
        );
        await send.mutateAsync({
          conversationId,
          body: messageType === "document" ? file.name : body || undefined,
          messageType,
          mediaUrl: url,
          mediaType: type || file.type || null,
          mediaSize: size,
          replyToId: replyTo?.id ?? null,
          metadata: { media_path: path, media_name: file.name },
        });
        setText("");
        setPendingAttachment(null);
        void broadcastTyping.stop();
        onClearReply();
        saveDraft.mutate({ conversation_id: conversationId, body: "" });
      } catch (e) {
        toast.error(t("composer.errors.sendAttachment"), {
          description: String((e as Error).message),
        });
      } finally {
        setUploading(false);
        resetFileInputs();
      }
      return;
    }

    // Plain text only: an attachment's caption is handled above with its own
    // (shorter) provider limit. A body over the channel's per-message limit is
    // split into consecutive messages rather than being rejected by the provider.
    const textLimit = channelTextLimit(channel);
    const parts = textLimit ? splitMessageText(body, textLimit) : [body];

    setText("");
    void broadcastTyping.stop();
    onClearReply();
    let sent = 0;
    try {
      for (const part of parts) {
        await send.mutateAsync({
          conversationId,
          body: part,
          messageType: "text",
          // Only the first part quotes the message being replied to.
          replyToId: sent === 0 ? (replyTo?.id ?? null) : null,
        });
        sent += 1;
      }
      // Clear draft after send
      saveDraft.mutate({ conversation_id: conversationId, body: "" });
      if (parts.length > 1) {
        toast.info(t("composer.splitSent.title", { count: parts.length }), {
          description: t("composer.splitSent.description", {
            channel: channelLabel(channel),
            limit: textLimit != null ? new Intl.NumberFormat(locale).format(textLimit) : "",
            count: textLimit ?? 0,
          }),
        });
      }
    } catch (e) {
      // Put the unsent remainder back so nothing the agent typed is lost.
      if (parts.length > 1) setText(parts.slice(sent).join("\n\n"));
      toast.error(
        parts.length > 1
          ? t("composer.errors.sendPart", { current: sent + 1, total: parts.length })
          : t("composer.errors.send"),
        { description: String((e as Error).message) },
      );
    }
  };

  /* --------------------------- Keyboard shortcuts ------------------------- */

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const meta = e.metaKey || e.ctrlKey;

    // "/" suggestion dropdown is open — it owns navigation and selection keys
    // until the user picks a row, dismisses it, or the query stops matching.
    if (slashOpen && !meta) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSlashActiveIndex((i) => (i + 1) % slashSuggestions.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSlashActiveIndex((i) => (i - 1 + slashSuggestions.length) % slashSuggestions.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        pickSlashSuggestion(slashSuggestions[slashActiveIndex]);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setSlashDismissedKey(slashKey);
        return;
      }
    }

    // Cmd/Ctrl + B / I / E / Shift+X → formatting, as in any editor.
    if (meta && !e.altKey) {
      const key = e.key.toLowerCase();
      if (key === "b") {
        e.preventDefault();
        wrapWith("*");
        return;
      }
      if (key === "i") {
        e.preventDefault();
        wrapWith("_");
        return;
      }
      if (key === "e") {
        e.preventDefault();
        wrapWith("`");
        return;
      }
      if (e.shiftKey && key === "x") {
        e.preventDefault();
        wrapWith("~");
        return;
      }
    }

    // Cmd/Ctrl + K → open template picker. Composer owns this shortcut while
    // the textarea is focused: stopPropagation keeps it from also reaching the
    // inbox's advanced-search listener and the app-wide command palette, both
    // of which listen on `window` and would otherwise open at the same time.
    if (meta && (e.key === "k" || e.key === "K")) {
      e.preventDefault();
      e.stopPropagation();
      setPickerSeed("");
      setPickerOpen(true);
      return;
    }
    // Cmd/Ctrl + Shift + S → schedule
    if (meta && e.shiftKey && (e.key === "s" || e.key === "S")) {
      e.preventDefault();
      if (text.trim() || pendingAttachment) setScheduleOpen(true);
      return;
    }
    // Cmd/Ctrl + / → help
    if (meta && e.key === "/") {
      e.preventDefault();
      setHelpOpen(true);
      return;
    }
    // Escape → clear reply
    if (e.key === "Escape" && pendingAttachment) {
      e.preventDefault();
      setPendingAttachment(null);
      return;
    }
    if (e.key === "Escape" && replyTo) {
      e.preventDefault();
      onClearReply();
      return;
    }
    // Space or Enter — try to expand /shortcut
    if (e.key === " " || (e.key === "Enter" && !e.shiftKey)) {
      if (tryExpandShortcut()) {
        e.preventDefault();
        return;
      }
    }
    // Enter (no shift) → send. Shift+Enter → newline. Cmd/Ctrl+Enter → send.
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  // Watch text for the slash marker to open picker as user types "/"
  useEffect(() => {
    const m = text.match(/(^|\s)\/([a-z0-9_-]{0,32})$/i);
    if (m && m[2].length === 0) {
      // User just typed a bare "/" — show hint via inline suggestion; opening dialog is aggressive.
      // Only auto-open on explicit shortcut command via Cmd+K. So do nothing here.
    }
  }, [text]);

  /* -------------------------------- Uploads ------------------------------- */

  const handleUpload = async (
    filesOrFile: FileList | File | null,
    kind: "image" | "video" | "audio" | "document" | "sticker",
  ) => {
    let file: File | null = null;
    if (filesOrFile instanceof File) file = filesOrFile;
    else if (filesOrFile && filesOrFile.length > 0) file = filesOrFile[0];
    if (!file) return;

    // Validate against the channel before uploading anything.
    let sendKind: "image" | "video" | "audio" | "document" | "sticker" = kind;
    if (channel) {
      if (kind === "sticker") {
        let animated = false;
        try {
          animated = isAnimatedWebp(new Uint8Array(await file.slice(0, 32).arrayBuffer()));
        } catch {
          /* best-effort; fall back to the static limit */
        }

        if (file.type.toLowerCase().split(";")[0] !== "image/webp") {
          toast.error(t("composer.sticker.cantAttach"), {
            description: t("composer.sticker.mustBeWebp"),
          });
          resetFileInputs();
          return;
        }

        if (channel === "whatsapp") {
          try {
            if (animated) {
              const image = await loadStickerImage(file);
              if (
                image.naturalWidth !== WHATSAPP_STICKER_EDGE ||
                image.naturalHeight !== WHATSAPP_STICKER_EDGE
              ) {
                throw new Error(t("composer.sticker.animatedDimensions"));
              }
            } else {
              const original = file;
              file = await normalizeWhatsAppSticker(file, t);
              if (file !== original) {
                toast.info(t("composer.sticker.preparedTitle"), {
                  description: t("composer.sticker.preparedDescription"),
                });
              }
            }
          } catch (error) {
            toast.error(t("composer.sticker.cantPrepare"), {
              description: error instanceof Error ? error.message : t("composer.sticker.invalid"),
            });
            resetFileInputs();
            return;
          }
        }

        const check = checkAttachment(channel, { mime: file.type, size: file.size }, "sticker", {
          animated,
        });
        if (!check.ok) {
          toast.error(t("composer.sticker.cantAttach"), { description: check.reason });
          resetFileInputs();
          return;
        }
      } else {
        const check = checkAttachment(channel, { mime: file.type, size: file.size });
        if (!check.ok) {
          toast.error(t("composer.errors.cantAttachFile"), { description: check.reason });
          resetFileInputs();
          return;
        }
        sendKind = check.kind;
        if (check.downgraded) {
          toast.info(t(DOWNGRADED_UPLOAD_KEYS[kind], { channel: channelLabel(channel) }));
        }
      }
    }

    const messageType = channel
      ? sendKind
      : kind === "image" && file.type.startsWith("image/")
        ? "image"
        : kind === "video" || file.type.startsWith("video/")
          ? "video"
          : kind === "audio" || file.type.startsWith("audio/")
            ? "audio"
            : kind === "sticker"
              ? "sticker"
              : "document";
    const canPreview = ["image", "video", "audio", "sticker"].includes(messageType);
    setPendingAttachment({
      file,
      messageType,
      previewUrl: canPreview ? URL.createObjectURL(file) : null,
    });
    resetFileInputs();
  };

  function resetFileInputs() {
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (imageInputRef.current) imageInputRef.current.value = "";
    if (audioInputRef.current) audioInputRef.current.value = "";
    if (stickerInputRef.current) stickerInputRef.current.value = "";
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const kind = file.type.startsWith("image/")
      ? "image"
      : file.type.startsWith("video/")
        ? "video"
        : file.type.startsWith("audio/")
          ? "audio"
          : "document";
    void handleUpload(file, kind);
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const file = e.clipboardData.files?.[0];
    if (file) {
      e.preventDefault();
      const kind = file.type.startsWith("image/") ? "image" : "document";
      void handleUpload(file, kind);
    }
  };

  /* ------------------------------- Recording ------------------------------ */

  /** Shuts the microphone off and clears the timer, whatever happened. */
  // One-mic-at-a-time: identity for the shared microphone registry (see
  // use-azure-dictation.ts). If dictation starts while a voice note is
  // recording, the registry calls this, which stops and attaches the note.
  const stopRecordingRef = useRef<() => void>(() => {});
  const voiceMicReleaseRef = useRef<(() => void) | null>(null);
  if (!voiceMicReleaseRef.current) voiceMicReleaseRef.current = () => stopRecordingRef.current();

  const releaseRecorder = () => {
    releaseMicrophone(voiceMicReleaseRef.current!);
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    recordStreamRef.current?.getTracks().forEach((t) => t.stop());
    recordStreamRef.current = null;
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setRecordMs(0);
  };

  const startRecording = async () => {
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      toast.error(t("composer.recording.unsupportedTitle"), {
        description: t("composer.recording.unsupportedDescription"),
      });
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      // Distinguish "blocked" from "no microphone" — the fixes are different.
      const name = (err as DOMException)?.name;
      toast.error(
        name === "NotFoundError" || name === "OverconstrainedError"
          ? t("composer.recording.noMicTitle")
          : t("composer.recording.micDeniedTitle"),
        {
          description:
            name === "NotFoundError" || name === "OverconstrainedError"
              ? t("composer.recording.noMicDescription")
              : t("composer.recording.micDeniedDescription"),
        },
      );
      return;
    }

    // Stops any live dictation session before the voice note starts.
    claimMicrophone(voiceMicReleaseRef.current!);

    try {
      // Chromium cannot produce Ogg, only WebM — and WhatsApp refuses WebM. The
      // audio inside is already Opus either way, so a WebM recording is
      // repackaged as Ogg on stop (see webm-opus-to-ogg.ts). Ask for Opus
      // explicitly so there is something to repackage.
      const preferred = ["audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/mp4"].find((m) =>
        MediaRecorder.isTypeSupported?.(m),
      );
      const rec = preferred
        ? new MediaRecorder(stream, { mimeType: preferred })
        : new MediaRecorder(stream);
      const recMime = (rec.mimeType || preferred || "audio/webm").split(";")[0]!;

      audioChunksRef.current = [];
      recordCancelledRef.current = false;
      // A timeslice means data keeps arriving during the recording, so a stop
      // can never find the buffer empty — the old code relied on one final
      // blob and produced a 0-byte file if anything interrupted it.
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      rec.onerror = () => {
        releaseRecorder();
        toast.error(t("composer.recording.failedTitle"), {
          description: t("composer.recording.failedDescription"),
        });
      };
      rec.onstop = async () => {
        const chunks = audioChunksRef.current;
        audioChunksRef.current = [];
        const cancelled = recordCancelledRef.current;
        releaseRecorder();
        if (cancelled) return;

        let blob = new Blob(chunks, { type: recMime });
        if (blob.size === 0) {
          toast.error(t("composer.recording.emptyTitle"), {
            description: t("composer.recording.emptyDescription"),
          });
          return;
        }

        let mime = recMime;
        let ext = mime.includes("ogg") ? "ogg" : mime.includes("mp4") ? "m4a" : "webm";
        if (mime.includes("webm")) {
          const original = blob;
          const remuxed = webmOpusToOgg(new Uint8Array(await blob.arrayBuffer()));
          // Only swap in the repackaged file if it really decodes. A container
          // the browser cannot read would upload as a silent 0:00 clip, which
          // is worse than sending the original.
          if (remuxed && (await isPlayableAudio(remuxed.blob))) {
            blob = remuxed.blob;
            mime = "audio/ogg";
            ext = "ogg";
          } else {
            blob = original;
          }
        }

        const seconds = await audioDuration(blob);
        if (seconds !== null && seconds < 0.3) {
          toast.error(t("composer.recording.tooShortTitle"), {
            description: t("composer.recording.tooShortDescription"),
          });
          return;
        }

        if (channel) {
          const check = checkAttachment(channel, { mime, size: blob.size });
          if (!check.ok || check.kind !== "audio") {
            toast.error(t("composer.recording.notSupportedTitle"), {
              description: check.ok
                ? t("composer.recording.notSupportedFormat", {
                    channel: channelLabel(channel),
                    mime,
                  })
                : check.reason,
            });
            return;
          }
        }
        const file = new File([blob], `voice-note.${ext}`, { type: mime });
        setPendingAttachment({
          file,
          messageType: "audio",
          previewUrl: URL.createObjectURL(file),
        });
      };

      rec.start(1000);
      mediaRecorderRef.current = rec;
      recordStreamRef.current = stream;
      setIsRecording(true);
      setRecordMs(0);
      const startedAt = Date.now();
      recordTimerRef.current = setInterval(() => {
        const elapsed = Date.now() - startedAt;
        setRecordMs(elapsed);
        // WhatsApp caps voice notes at 16 MB; five minutes is well inside that
        // and stops a forgotten recording from running all day.
        if (elapsed >= MAX_RECORDING_MS) {
          toast.info(t("composer.recording.maxLengthStopped"));
          mediaRecorderRef.current?.stop();
        }
      }, 200);
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      toast.error(t("composer.recording.startFailed"));
    }
  };

  const stopRecording = () => {
    recordCancelledRef.current = false;
    const rec = mediaRecorderRef.current;
    if (!rec || rec.state === "inactive") {
      releaseRecorder();
      return;
    }
    rec.stop(); // `onstop` releases the microphone and builds the file
  };
  stopRecordingRef.current = stopRecording;

  /** Throw the recording away — the microphone is still released. */
  const cancelRecording = () => {
    recordCancelledRef.current = true;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== "inactive") rec.stop();
    else releaseRecorder();
  };

  // A conversation switch, a route change or a tab close must not leave the
  // microphone live. Browsers keep the recording indicator on until the track
  // is stopped, which looks (rightly) alarming.
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      const rec = mediaRecorderRef.current;
      if (rec && rec.state !== "inactive") {
        recordCancelledRef.current = true;
        try {
          rec.stop();
        } catch {
          /* already gone */
        }
      }
      recordStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  /* ------------------------------ Dictation ------------------------------ */

  // Speech-to-text into the message box via Azure AI Speech — see the hook
  // for why (real streaming recognition, not a batch-call simulation).
  const {
    active: isDictating,
    connecting: isTranscribing,
    toggle: toggleDictation,
  } = useAzureDictation({
    value: text,
    onChange: setText,
    onError: (message) => toast.error(message),
    onNoSpeech: () => toast.info(t("composer.dictation.noSpeech")),
  });

  /* ------------------------------- Actions -------------------------------- */

  const shareLocation = () => {
    if (!navigator.geolocation) {
      toast.error(t("composer.location.unsupported"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const meta: MessageMetadata = {
          location: {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            label: t("composer.location.currentLabel"),
          },
        };
        await send.mutateAsync({
          conversationId,
          messageType: "location",
          metadata: meta,
          replyToId: replyTo?.id ?? null,
        });
        onClearReply();
      },
      () => toast.error(t("composer.location.failed")),
    );
  };

  /* --------------------------------- Poll ---------------------------------- */

  const openPollDialog = () => {
    setPollQuestion("");
    setPollOptions(["", ""]);
    setPollOpen(true);
  };

  const submitPoll = async () => {
    const validated = validatePoll({ question: pollQuestion, options: pollOptions });
    if (!validated.ok) {
      toast.error(t("composer.poll.cantSend"), { description: validated.reason });
      return;
    }
    setPollSubmitting(true);
    try {
      await send.mutateAsync({
        conversationId,
        body: validated.data.question,
        messageType: "poll",
        metadata: { poll: validated.data },
        replyToId: replyTo?.id ?? null,
      });
      onClearReply();
      setPollOpen(false);
    } catch (e) {
      toast.error(t("composer.poll.sendFailed"), { description: String((e as Error).message) });
    } finally {
      setPollSubmitting(false);
    }
  };

  /* --------------------------------- Event --------------------------------- */

  const openEventDialog = () => {
    setEventForm({ title: "", start: "", end: "", location: "", description: "" });
    setEventOpen(true);
  };

  const submitEvent = async () => {
    const title = eventForm.title.trim();
    if (!title) {
      toast.error(t("composer.event.titleRequired"));
      return;
    }
    if (!eventForm.start) {
      toast.error(t("composer.event.startRequired"));
      return;
    }
    const start = new Date(eventForm.start);
    const end = eventForm.end ? new Date(eventForm.end) : undefined;
    if (Number.isNaN(start.getTime()) || (end && Number.isNaN(end.getTime()))) {
      toast.error(t("composer.event.invalidDateTime"));
      return;
    }
    if (end && end.getTime() <= start.getTime()) {
      toast.error(t("composer.event.endBeforeStart"));
      return;
    }
    setEventSubmitting(true);
    try {
      const ics = buildEventIcs({
        title,
        start,
        end,
        location: eventForm.location.trim() || undefined,
        description: eventForm.description.trim() || undefined,
      });
      const fileName = icsFileName(title);
      const file = new File([ics], fileName, { type: "text/calendar" });
      if (channel) {
        const check = checkAttachment(channel, { mime: file.type, size: file.size });
        if (!check.ok) {
          toast.error(t("composer.event.cantAttach"), { description: check.reason });
          return;
        }
      }
      const { url, size, type, path } = await uploadAttachment(
        workspaceId,
        conversationId,
        file,
        fileName,
      );
      await send.mutateAsync({
        conversationId,
        body: fileName,
        messageType: "document",
        mediaUrl: url,
        mediaType: type || "text/calendar",
        mediaSize: size,
        replyToId: replyTo?.id ?? null,
        metadata: {
          media_path: path,
          media_name: fileName,
          event: {
            title,
            start: start.toISOString(),
            end: end?.toISOString(),
            location: eventForm.location.trim() || undefined,
            description: eventForm.description.trim() || undefined,
          },
        },
      });
      onClearReply();
      setEventOpen(false);
    } catch (e) {
      toast.error(t("composer.event.sendFailed"), { description: String((e as Error).message) });
    } finally {
      setEventSubmitting(false);
    }
  };

  const prefillCandidates = (contactPrefill ?? []).filter(
    (c): c is NonNullable<typeof c> => !!(c && (c.name || c.phone || c.email)),
  );

  const normalizePhoneInput = (raw: string | null | undefined): string => {
    if (!raw) return "";
    const trimmed = String(raw).trim();
    if (!trimmed) return "";
    return normalizePhone(trimmed) ?? trimmed;
  };

  const applyPrefill = (idx: number) => {
    const c = prefillCandidates[idx];
    if (!c) return;
    setPrefillIdx(idx);
    setContactForm({
      name: c.name ?? "",
      phone: normalizePhoneInput(c.phone),
      email: c.email ?? "",
    });
    // If this candidate references an existing CRM contact, auto-link to it
    // so the user sees exactly which record will be reused.
    setLinkedContactId(c.existingContactId ?? null);
    setDupeDismissed(false);
  };

  const contactDraftKey = `swiftchat:contact-draft:${conversationId}`;

  const readContactDraft = (): {
    name: string;
    phone: string;
    email: string;
    linkedContactId?: string | null;
  } | null => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(contactDraftKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      const name = typeof parsed.name === "string" ? parsed.name : "";
      const phone = typeof parsed.phone === "string" ? parsed.phone : "";
      const email = typeof parsed.email === "string" ? parsed.email : "";
      if (!name && !phone && !email) return null;
      return {
        name,
        phone,
        email,
        linkedContactId: typeof parsed.linkedContactId === "string" ? parsed.linkedContactId : null,
      };
    } catch {
      return null;
    }
  };

  const clearContactDraft = () => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(contactDraftKey);
    } catch {
      /* ignore */
    }
  };

  const shareContact = () => {
    const draft = readContactDraft();
    if (draft) {
      setPrefillIdx(-1);
      setContactForm({
        name: draft.name,
        phone: draft.phone,
        email: draft.email,
      });
      setLinkedContactId(draft.linkedContactId ?? null);
      setDupeDismissed(false);
      setContactOpen(true);
      return;
    }
    const idx = prefillCandidates.length > 0 ? 0 : -1;
    const best = prefillCandidates[0];
    setPrefillIdx(idx);
    setContactForm({
      name: best?.name ?? "",
      phone: normalizePhoneInput(best?.phone),
      email: best?.email ?? "",
    });
    setLinkedContactId(null);
    setDupeDismissed(false);
    setContactOpen(true);
  };

  // Persist draft while modal is open so closing/reopening keeps values.
  useEffect(() => {
    if (!contactOpen) return;
    if (typeof window === "undefined") return;
    const { name, phone, email } = contactForm;
    if (!name && !phone && !email) {
      clearContactDraft();
      return;
    }
    try {
      window.localStorage.setItem(
        contactDraftKey,
        JSON.stringify({ name, phone, email, linkedContactId }),
      );
    } catch {
      /* quota / disabled — ignore */
    }
    // contactDraftKey/clearContactDraft are derived from conversationId
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contactOpen, contactForm, linkedContactId, conversationId]);

  // Debounce dupe query from phone/email
  useEffect(() => {
    if (!contactOpen) return;
    const phone = contactForm.phone.trim();
    const email = contactForm.email.trim();
    const key = email || phone;
    const t = setTimeout(() => setDupeQuery(key), 300);
    return () => clearTimeout(t);
  }, [contactForm.phone, contactForm.email, contactOpen]);

  // Reset debounced query + dismissed flag when the modal closes
  useEffect(() => {
    if (!contactOpen) {
      setDupeQuery("");
      setDupeDismissed(false);
      setLinkedContactId(null);
      setPrefillIdx(-1);
    }
  }, [contactOpen]);

  const dupeSearchEnabled = contactOpen && dupeQuery.length >= 3;
  const dupeSearch = useContactSearch(workspaceId, dupeQuery, dupeSearchEnabled);

  const dupeMatches: ContactSearchResult[] = (() => {
    if (!dupeSearchEnabled || !dupeSearch.data) return [];
    const phoneDigits = digitsOnly(contactForm.phone);
    const emailLower = contactForm.email.trim().toLowerCase();
    return dupeSearch.data
      .filter((c) => {
        if (c.id === linkedContactId) return false;
        if (emailLower && c.email && c.email.toLowerCase() === emailLower) return true;
        if (phoneDigits && phoneDigits.length >= 6) {
          const cp = digitsOnly(c.phone ?? "");
          const cw = digitsOnly(c.whatsapp ?? "");
          if (cp && (cp.endsWith(phoneDigits) || phoneDigits.endsWith(cp))) return true;
          if (cw && (cw.endsWith(phoneDigits) || phoneDigits.endsWith(cw))) return true;
        }
        return false;
      })
      .slice(0, 3);
  })();

  const useExistingContact = (c: ContactSearchResult) => {
    const displayName =
      c.display_name ||
      c.name ||
      [c.first_name, c.last_name].filter(Boolean).join(" ").trim() ||
      "";
    setContactForm({
      name: displayName || contactForm.name,
      phone: c.phone || c.whatsapp || contactForm.phone,
      email: c.email || contactForm.email,
    });
    setLinkedContactId(c.id);
    setDupeDismissed(true);
  };

  const submitContact = async () => {
    const name = contactForm.name.trim();
    if (!name) {
      toast.error(t("composer.contact.nameRequired"));
      return;
    }
    const phone = contactForm.phone.trim() || undefined;
    const email = contactForm.email.trim() || undefined;
    setContactSubmitting(true);
    try {
      // Persist a new contact to the workspace when not linked to an existing one.
      let contactId = linkedContactId;
      if (!contactId) {
        try {
          const [first_name, ...rest] = name.split(/\s+/);
          const last_name = rest.join(" ").trim() || null;
          const created = await createContact.mutateAsync({
            first_name: first_name || null,
            last_name,
            display_name: name,
            phone: phone ?? null,
            email: email ?? null,
          });
          contactId = created.id;
        } catch (persistErr) {
          // Non-fatal: still send the card even if persistence fails.
          console.warn("Failed to persist shared contact", persistErr);
        }
      }

      await send.mutateAsync({
        conversationId,
        messageType: "contact",
        body: name,
        metadata: {
          contact_card: { name, phone, email },
          ...(contactId ? { existing_contact_id: contactId } : {}),
        },
        replyToId: replyTo?.id ?? null,
      });
      onClearReply();
      clearContactDraft();
      setContactOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("composer.contact.shareFailed"));
    } finally {
      setContactSubmitting(false);
    }
  };

  /* ---------------------------------- UI ---------------------------------- */

  // Only the "nothing matched yet" fallback hint — the dropdown (slashOpen)
  // takes over as soon as there is at least one matching shortcut.
  const showSlashHint = slashKey !== null && !slashOpen;
  const favorites = templates.filter((t) => t.is_favorite).slice(0, 5);

  if (!canReply) {
    return (
      <div className="border-t border-border bg-surface px-4 py-3">
        <div className="flex items-center gap-2 text-base text-muted-foreground">
          <Lock className="h-4 w-4 shrink-0" />
          <span>{t("composer.readOnlyNotice")}</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "border-t border-border relative",
        dragOver && "ring-2 ring-primary ring-inset",
      )}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
    >
      {dragOver && (
        <div className="absolute inset-0 z-20 bg-primary/5 backdrop-blur-sm flex items-center justify-center pointer-events-none">
          <div className="rounded-[12px] border-2 border-dashed border-primary bg-[var(--bg-float)] px-6 py-4 text-center">
            <Paperclip className="h-6 w-6 mx-auto mb-1 text-primary" />
            <p className="text-base font-semibold">{t("composer.dropToUpload")}</p>
          </div>
        </div>
      )}

      {/* Reply-to preview */}
      {replyTo && (
        <div className="px-4 pt-2 flex items-start gap-2">
          <div className="flex-1 rounded-control border-l-2 border-primary bg-muted px-3 py-2 min-w-0">
            <div className="text-xs font-medium text-primary flex items-center gap-1">
              <ReplyIcon className="h-3 w-3" />
              {replyTo.direction === "outbound"
                ? t("composer.replyingToSelf")
                : t("composer.replyingToContact")}
            </div>
            <div className="text-xs text-muted-foreground truncate">
              {replyTo.body ??
                (MESSAGE_TYPE_KEYS[replyTo.message_type]
                  ? t(MESSAGE_TYPE_KEYS[replyTo.message_type])
                  : replyTo.message_type)}
            </div>
          </div>
          <Button variant="outline" size="icon" onClick={onClearReply}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Attachment review — files are uploaded and delivered only after Send. */}
      {pendingAttachment && (
        <div className="px-4 pt-2">
          <div className="layer-2 flex items-start gap-3 p-3">
            {pendingAttachment.previewUrl &&
            (pendingAttachment.messageType === "image" ||
              pendingAttachment.messageType === "sticker") ? (
              <img
                src={pendingAttachment.previewUrl}
                alt={t("composer.attachment.previewAlt")}
                className="h-16 w-16 shrink-0 rounded-control object-cover"
              />
            ) : pendingAttachment.previewUrl && pendingAttachment.messageType === "video" ? (
              <video
                src={pendingAttachment.previewUrl}
                className="h-16 w-24 shrink-0 rounded-control bg-black object-cover"
                muted
              />
            ) : pendingAttachment.previewUrl && pendingAttachment.messageType === "audio" ? (
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                <Music className="h-5 w-5" />
              </div>
            ) : (
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-control bg-primary/10 text-primary">
                <FileText className="h-5 w-5" />
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-1.5 py-0.5">
              <div>
                <div className="truncate text-base font-medium">{pendingAttachment.file.name}</div>
                <div className="mt-0.5 text-xs capitalize text-muted-foreground">
                  {t(ATTACHMENT_TYPE_KEYS[pendingAttachment.messageType])} ·{" "}
                  {pendingAttachment.file.size < 1024 * 1024
                    ? t("composer.units.kilobytes", {
                        value: new Intl.NumberFormat(locale).format(
                          Math.max(1, Math.round(pendingAttachment.file.size / 1024)),
                        ),
                      })
                    : t("composer.units.megabytes", {
                        value: new Intl.NumberFormat(locale, {
                          minimumFractionDigits: 1,
                          maximumFractionDigits: 1,
                        }).format(pendingAttachment.file.size / 1024 / 1024),
                      })}
                </div>
              </div>
              {pendingAttachment.messageType === "audio" && pendingAttachment.previewUrl && (
                <audio
                  controls
                  preload="metadata"
                  src={pendingAttachment.previewUrl}
                  className="h-8 w-full"
                />
              )}
              <div className="text-xs text-muted-foreground">
                {t("composer.attachment.reviewHint")}
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="icon"
              className="shrink-0"
              onClick={() => setPendingAttachment(null)}
              disabled={uploading}
              aria-label={t("composer.attachment.removeAria")}
              title={t("composer.attachment.removeAria")}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Status ribbon: draft + scheduled */}
      {(draft?.body || scheduledPending.length > 0) && (
        <div className="px-4 pt-2 flex items-center gap-3 text-xs text-muted-foreground">
          {draft?.body && (
            <span className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              {t("composer.draftAutoSaved")}
            </span>
          )}
          {scheduledPending.length > 0 && (
            <button
              type="button"
              className="flex items-center gap-1 hover:text-foreground transition-colors"
              onClick={() => setScheduleOpen(true)}
            >
              <CalendarClock className="h-3 w-3" />
              {t("composer.scheduledCount", { count: scheduledPending.length })}
            </button>
          )}
        </div>
      )}

      {/* Quick favorites strip */}
      {favorites.length > 0 && (
        <div className="px-3 pt-2 flex items-center gap-1 overflow-x-auto no-scrollbar">
          <Zap className="h-3 w-3 text-muted-foreground shrink-0" />
          {favorites.map((tpl) => (
            <FilterChip
              key={tpl.id}
              type="button"
              onClick={() => applyTemplate(renderTemplate(tpl.body, contextVars), tpl)}
              className="shrink-0 whitespace-nowrap"
              title={tpl.body}
            >
              {tpl.name}
            </FilterChip>
          ))}
          <TemplateManager
            trigger={
              <FilterChip
                type="button"
                className="shrink-0 whitespace-nowrap text-muted-foreground"
              >
                {t("composer.manageTemplates")}
              </FilterChip>
            }
          />
        </div>
      )}

      {/* "/" suggestion dropdown — matching templates and quick replies */}
      {slashOpen && (
        // Floating popover above the composer (no layout shift), capped at 560px wide.
        <div className="elevated-float absolute bottom-full left-4 z-30 mb-2 flex w-[min(560px,calc(100%-2rem))] flex-col overflow-hidden animate-in fade-in-0 slide-in-from-bottom-1 duration-150">
          <div
            ref={slashListRef}
            role="listbox"
            aria-label={t("composer.slash.listboxAria")}
            className="max-h-72 overflow-y-auto overscroll-contain p-1"
          >
            {slashSuggestions.map((s, i) => {
              const active = i === slashActiveIndex;
              const isTemplate = s.badgeKey === "composer.slash.badgeTemplate";
              const TypeIcon = isTemplate ? MessageSquareText : Zap;
              return (
                <button
                  key={s.key}
                  type="button"
                  role="option"
                  data-slash-index={i}
                  aria-selected={active}
                  onMouseEnter={() => setSlashActiveIndex(i)}
                  onClick={() => pickSlashSuggestion(s)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left transition-colors",
                    active ? "bg-primary/10" : "hover:bg-muted/60",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "grid h-8 w-8 shrink-0 place-items-center rounded-md",
                      active ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground",
                    )}
                  >
                    <TypeIcon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-sm font-medium">{s.title}</span>
                      <span
                        className={cn(
                          "shrink-0 rounded px-1.5 py-px font-mono text-[11px]",
                          active ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground",
                        )}
                      >
                        /{s.shortcut}
                      </span>
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                      {s.preview}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] text-muted-foreground">
                    {t(s.badgeKey)}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="border-t border-[var(--hairline)] px-3 py-1.5 text-xs text-muted-foreground">
            <Trans
              t={t}
              i18nKey="composer.slash.footerHint"
              components={{
                navKey: (
                  <kbd className="rounded border border-[var(--hairline)] bg-background px-1 font-mono" />
                ),
                pickKey: (
                  <kbd className="rounded border border-[var(--hairline)] bg-background px-1 font-mono" />
                ),
                escKey: (
                  <kbd className="rounded border border-[var(--hairline)] bg-background px-1 font-mono" />
                ),
              }}
            />
          </div>
        </div>
      )}

      {/* Slash hint — shown when "/" is typed but nothing matches yet */}
      {showSlashHint && (
        <div className="px-4 pt-2 text-xs text-muted-foreground flex items-center gap-1">
          <CommandIcon className="h-3 w-3" />
          <Trans
            t={t}
            i18nKey="composer.slash.hint"
            values={{ shortcut: `${mod}+K` }}
            components={{ kbd: <kbd className="px-1 rounded bg-muted font-mono" /> }}
          />
        </div>
      )}

      <div className="p-2 sm:p-3">
        <input
          ref={imageInputRef}
          type="file"
          accept={channel ? acceptFor(channel, ["image", "video"]) : "image/*,video/*"}
          className="hidden"
          onChange={(e) =>
            handleUpload(
              e.target.files,
              e.target.files?.[0]?.type.startsWith("video/") ? "video" : "image",
            )
          }
        />
        <input
          ref={audioInputRef}
          type="file"
          accept={channel ? acceptFor(channel, ["audio"]) : "audio/*"}
          className="hidden"
          onChange={(e) => handleUpload(e.target.files, "audio")}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept={channel ? acceptFor(channel, ["document"]) || undefined : undefined}
          className="hidden"
          onChange={(e) => handleUpload(e.target.files, "document")}
        />
        <input
          ref={stickerInputRef}
          type="file"
          accept={channel ? acceptFor(channel, ["sticker"]) || "image/webp" : "image/webp"}
          className="hidden"
          onChange={(e) => handleUpload(e.target.files, "sticker")}
        />

        {/*
          The whole composer — formatting toolbar, textarea, and the
          attach/emoji/more/voice/send row — lives inside one bordered field
          now, instead of the textarea having its own border with the attach
          and send clusters floating beside it as separate controls.
        */}
        <div
          className={cn(
            // Pro UI composer: input surface, 60px min, pill-like radius (multi-row
            // content keeps it from being fully rounded), brand focus halo.
            "pro-input pro-composer flex flex-col !rounded-[16px] !px-0",
            (composerFocused || !!text.trim()) && "is-active",
          )}
        >
          <FormattingToolbar
            visible={composerFocused || !!text.trim()}
            disabled={disabled || isRecording || uploading}
            showPreview={showPreview}
            canPreview={hasFormatting(text)}
            onTogglePreview={() => setShowPreview((v) => !v)}
            onWrap={wrapWith}
            onCodeBlock={() => applyFormat(wrapCodeBlock)}
            onQuote={() => applyFormat((v, a, b) => togglePrefix(v, a, b, "> "))}
            onBullet={() => applyFormat((v, a, b) => togglePrefix(v, a, b, "- "))}
          />
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => {
              const next = e.target.value;
              setText(next);
              if (next.trim()) void broadcastTyping();
              else void broadcastTyping.stop();
            }}
            onFocus={() => setComposerFocused(true)}
            onBlur={() => {
              setComposerFocused(false);
              void broadcastTyping.stop();
            }}
            onKeyDown={onKeyDown}
            onPaste={handlePaste}
            placeholder={
              isRecording
                ? t("composer.placeholder.recording")
                : pendingAttachment
                  ? t("composer.placeholder.caption")
                  : t("composer.placeholder.default", { shortcut: `${mod}+K` })
            }
            rows={1}
            disabled={disabled || isRecording || uploading}
            className={cn(
              "block w-full resize-none border-0 bg-transparent px-4 py-3.5 text-base text-foreground",
              "min-h-11 sm:min-h-10 max-h-60 placeholder:text-muted-foreground",
              "focus:outline-none focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
            )}
          />

          {/* Bottom action row — attach/emoji/more on the left, voice/send on
              the right — inside the same field. */}
          {draftUrl && !pendingAttachment && (
            <a
              href={draftUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="pro-control mx-2 mb-2 flex min-w-0 items-center gap-2 rounded-control bg-[var(--bg-recessed)] bg-card border px-3 py-2 text-xs hover:bg-[var(--bg-row-hover)]"
              aria-label={t("composer.linkPreview.openAria", {
                host: new URL(draftUrl).hostname,
              })}
            >
              <Globe2 className="h-4 w-4 shrink-0 text-primary" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{new URL(draftUrl).hostname}</span>
                <span className="block truncate text-muted-foreground">{draftUrl}</span>
              </span>
              <span className="shrink-0 text-muted-foreground">
                {t("composer.linkPreview.label")}
              </span>
            </a>
          )}
          <div className="flex items-center justify-between gap-1 border-t border-[var(--hairline)] px-2 py-1.5">
            <div className="flex items-center gap-0.5 md:gap-1 shrink-0">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="iconSM"
                    className="shrink-0"
                    disabled={disabled || uploading}
                    aria-label={t("composer.attach.aria")}
                  >
                    <Paperclip className="h-5 w-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {(allow("image") || allow("video")) && (
                    <DropdownMenuItem onClick={() => imageInputRef.current?.click()}>
                      <ImageIcon className="h-4 w-4" />{" "}
                      {allow("image") && allow("video")
                        ? t("composer.attach.photoVideo")
                        : allow("image")
                          ? t("composer.attach.photo")
                          : t("composer.attach.video")}
                    </DropdownMenuItem>
                  )}
                  {allow("audio") && (
                    <DropdownMenuItem onClick={() => audioInputRef.current?.click()}>
                      <Music className="h-4 w-4" /> {t("composer.attach.audio")}
                    </DropdownMenuItem>
                  )}
                  {allow("document") && (
                    <DropdownMenuItem onClick={() => fileInputRef.current?.click()}>
                      <FileText className="h-4 w-4" /> {t("composer.attach.document")}
                    </DropdownMenuItem>
                  )}
                  {allow("location") && (
                    <DropdownMenuItem onClick={shareLocation}>
                      <MapPin className="h-4 w-4" /> {t("composer.attach.location")}
                    </DropdownMenuItem>
                  )}
                  {allow("contact") && (
                    <DropdownMenuItem onClick={shareContact}>
                      <UserIcon className="h-4 w-4" /> {t("composer.attach.contact")}
                    </DropdownMenuItem>
                  )}
                  {allow("product") && (
                    <DropdownMenuItem onClick={() => setProductPickerOpen(true)}>
                      <ShoppingBag className="h-4 w-4" />{" "}
                      {channel === "whatsapp"
                        ? t("composer.attach.catalogProduct")
                        : t("composer.attach.product")}
                    </DropdownMenuItem>
                  )}
                  {allow("sticker") && (
                    <DropdownMenuItem onClick={() => stickerInputRef.current?.click()}>
                      <StickerIcon className="h-4 w-4" /> {t("composer.attach.sticker")}
                    </DropdownMenuItem>
                  )}
                  {allow("poll") && (
                    <DropdownMenuItem onClick={openPollDialog}>
                      <ListChecks className="h-4 w-4" /> {t("composer.attach.poll")}
                    </DropdownMenuItem>
                  )}
                  {allow("event") && (
                    <DropdownMenuItem onClick={openEventDialog}>
                      <CalendarPlus className="h-4 w-4" /> {t("composer.attach.event")}
                    </DropdownMenuItem>
                  )}
                  {!allow("image") &&
                    !allow("video") &&
                    !allow("audio") &&
                    !allow("document") &&
                    !allow("location") &&
                    !allow("contact") &&
                    !allow("product") &&
                    !allow("sticker") &&
                    !allow("poll") &&
                    !allow("event") && (
                      <DropdownMenuItem disabled>
                        {t("composer.attach.textOnly", { channel: channelLabel(channel) })}
                      </DropdownMenuItem>
                    )}
                </DropdownMenuContent>
              </DropdownMenu>

              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="ghost"
                    size="iconSM"
                    className="shrink-0"
                    disabled={disabled}
                    aria-label={t("composer.emojiAria")}
                  >
                    <Smile className="h-5 w-5" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="p-0 w-auto" align="start">
                  <EmojiPicker
                    onSelect={(e) => {
                      setText((prev) => prev + e);
                      textareaRef.current?.focus();
                    }}
                  />
                </PopoverContent>
              </Popover>

              {/* Dictation / Sound recording: speak Bengali, Hindi or English and it's typed
               * live as you talk. Distinct from the microphone on the right,
               * which records audio to send as a voice note. */}
              <Button
                type="button"
                variant="outline"
                size="iconSM"
                className={cn(
                  "shrink-0 rounded-full transition-all duration-200 relative group",
                  "border-border/80 bg-card hover:bg-emerald-500/10 hover:border-emerald-500/40",
                  "text-muted-foreground hover:text-emerald-600 dark:hover:text-emerald-400",
                  isDictating &&
                    "w-auto px-3 bg-rose-500/10 border-rose-500/40 text-rose-600 dark:text-rose-400 ring-2 ring-rose-500/20 hover:bg-rose-500/15 hover:border-rose-500/50",
                  isTranscribing &&
                    "w-auto px-3 border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 disabled:opacity-90 animate-pulse",
                )}
                disabled={disabled || isRecording || isTranscribing}
                onClick={toggleDictation}
                aria-label={
                  isDictating ? t("composer.dictation.stopAria") : t("composer.dictation.startAria")
                }
                aria-pressed={isDictating}
                title={
                  isTranscribing
                    ? t("composer.dictation.connectingTitle")
                    : isDictating
                      ? t("composer.dictation.stopTitle")
                      : t("composer.dictation.idleTitle")
                }
              >
                {isTranscribing ? (
                  <div className="flex items-center gap-1.5 whitespace-nowrap">
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-emerald-600 dark:text-emerald-400" />
                    <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      {t("composer.dictation.connectingLabel")}
                    </span>
                  </div>
                ) : isDictating ? (
                  <div className="flex items-center gap-1.5">
                    <span className="relative flex h-2 w-2 shrink-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
                    </span>
                    <div className="flex items-center gap-0.5 h-3.5">
                      <span className="w-0.5 h-3 bg-rose-500 rounded-full animate-pulse" />
                      <span className="w-0.5 h-1.5 bg-rose-500 rounded-full animate-pulse [animation-delay:150ms]" />
                      <span className="w-0.5 h-3.5 bg-rose-500 rounded-full animate-pulse [animation-delay:300ms]" />
                      <span className="w-0.5 h-2 bg-rose-500 rounded-full animate-pulse [animation-delay:450ms]" />
                    </div>
                    <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 ml-0.5">
                      {t("composer.dictation.listeningLabel")}
                    </span>
                  </div>
                ) : (
                  <div className="relative flex items-center justify-center">
                    <Mic className="h-4 w-4 text-emerald-600 dark:text-emerald-400 transition-transform duration-200 group-hover:scale-110" />
                    <span className="absolute -top-1 -right-1 h-1.5 w-1.5 rounded-full bg-emerald-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                )}
              </Button>

              {/* AI Reply Assistant: individual direct trigger button on the composer toolbar */}
              <AIReplyAssistant
                open={aiAssistOpen}
                onOpenChange={setAiAssistOpen}
                conversationId={conversationId}
                draft={text}
                onApply={(val) => {
                  setText(val);
                  setTimeout(() => textareaRef.current?.focus(), 0);
                }}
                disabled={disabled}
              />

              {/* Overflow: secondary actions that don't fit the toolbar */}
              <Popover open={moreActionsOpen} onOpenChange={setMoreActionsOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="ghost"
                    size="iconSM"
                    className="shrink-0"
                    disabled={disabled}
                    aria-label={t("composer.moreActions.aria")}
                    title={t("composer.moreActions.aria")}
                  >
                    <MoreHorizontal className="h-5 w-5" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  className="w-auto px-2 py-2.5"
                  align="start"
                  onCloseAutoFocus={(e) => {
                    if (skipMoreActionsRefocus.current) {
                      skipMoreActionsRefocus.current = false;
                      e.preventDefault();
                    }
                  }}
                >
                  <div className="flex flex-col gap-0.5">
                    {can("templates") && (
                      <button
                        type="button"
                        className={menuItemClass("default", "w-full")}
                        disabled={disabled}
                        data-disabled={disabled || undefined}
                        onClick={() => {
                          setMoreActionsOpen(false);
                          setPickerSeed("");
                          setPickerOpen(true);
                        }}
                      >
                        <BookOpen /> {t("composer.moreActions.templates")}
                        <span className="ml-auto text-xs text-muted-foreground">{mod}+K</span>
                      </button>
                    )}
                    {channel === "whatsapp" && (
                      <button
                        type="button"
                        className={menuItemClass("default", "w-full")}
                        disabled={disabled}
                        data-disabled={disabled || undefined}
                        onClick={() => {
                          setMoreActionsOpen(false);
                          setFormPickerOpen(true);
                        }}
                      >
                        <ClipboardList /> {t("composer.moreActions.whatsappForm")}
                      </button>
                    )}
                    <button
                      type="button"
                      className={menuItemClass("default", "w-full")}
                      disabled={disabled}
                      data-disabled={disabled || undefined}
                      onClick={() => {
                        setMoreActionsOpen(false);
                        setQuickReplyDraftToSave(undefined);
                        setQuickReplyPickerOpen(true);
                      }}
                    >
                      <MessageSquareText /> {t("composer.moreActions.quickReplies")}
                    </button>
                    <button
                      type="button"
                      className={menuItemClass("default", "w-full")}
                      disabled={disabled}
                      data-disabled={disabled || undefined}
                      onClick={() => {
                        setMoreActionsOpen(false);
                        setProjectUpdatePickerOpen(true);
                      }}
                    >
                      <FolderKanban /> {t("composer.moreActions.projectUpdate")}
                    </button>
                    <button
                      type="button"
                      className={menuItemClass("default", "w-full")}
                      disabled={disabled || !text.trim()}
                      data-disabled={disabled || !text.trim() || undefined}
                      onClick={() => {
                        setMoreActionsOpen(false);
                        setQuickReplyDraftToSave(text.trim());
                        setQuickReplyPickerOpen(true);
                      }}
                    >
                      <Save /> {t("composer.moreActions.saveQuickReply")}
                    </button>
                    <button
                      type="button"
                      className={menuItemClass("default", "w-full")}
                      disabled={disabled}
                      data-disabled={disabled || undefined}
                      onClick={() => {
                        skipMoreActionsRefocus.current = true;
                        setMoreActionsOpen(false);
                        setAiAssistOpen(true);
                      }}
                    >
                      <Sparkles className="text-violet-500" />{" "}
                      {t("composer.moreActions.aiAssistant")}
                    </button>
                  </div>
                </PopoverContent>
              </Popover>
            </div>

            {/* Send / Record — always rightmost */}
            <div className="shrink-0">
              {text.trim() || pendingAttachment || uploading ? (
                <div className="flex h-8 items-stretch overflow-hidden rounded-full bg-primary shadow-sm">
                  <Button
                    type="button"
                    size="iconSM"
                    className="h-8 w-9 rounded-none border-0 shadow-none ring-0"
                    onClick={submit}
                    disabled={disabled || uploading || (!text.trim() && !pendingAttachment)}
                    aria-label={t("composer.send.label")}
                    title={IS_MAC ? t("composer.send.titleMac") : t("composer.send.titlePc")}
                  >
                    <Send className="h-4 w-4" />
                  </Button>
                  {/* Frosted glass divider seam between Send and the chevron */}
                  <span className="btn-brand-divider shrink-0" aria-hidden="true" />
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        size="iconSM"
                        className="h-8 w-7 rounded-none border-0 shadow-none ring-0"
                        disabled={disabled || uploading || (!text.trim() && !pendingAttachment)}
                        aria-label={t("composer.send.optionsAria")}
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {/* <DropdownMenuLabel className="text-muted-foreground">
                        Send
                      </DropdownMenuLabel> */}
                      <DropdownMenuItem onClick={submit}>
                        <Send className="h-3.5 w-3.5" />
                        {t("composer.send.sendNow")}
                        <span className="ml-auto text-muted-foreground">↵</span>
                      </DropdownMenuItem>
                      {can("schedule") && (!!text.trim() || !!pendingAttachment) && (
                        <DropdownMenuItem onClick={() => setScheduleOpen(true)}>
                          <Clock className="h-3.5 w-3.5" />
                          {t("composer.send.schedule")}
                          <span className="ml-auto text-xs text-muted-foreground">{mod}+⇧S</span>
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => setHelpOpen(true)}>
                        <Keyboard className="h-3.5 w-3.5" />
                        {t("composer.send.shortcuts")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              ) : isRecording ? (
                <div className="flex items-center gap-1.5 animate-in fade-in duration-150">
                  <span className="flex items-center gap-1.5 rounded-full bg-rose-500/10 border border-rose-500/20 px-2.5 py-1 text-xs font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
                    </span>
                    {formatRecordingTime(recordMs, locale)}
                  </span>
                  <Button
                    type="button"
                    size="iconSM"
                    variant="outline"
                    className="h-8 w-8 rounded-full border-border/70 hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30"
                    onClick={cancelRecording}
                    aria-label={t("composer.recording.discardAria")}
                    title={t("composer.recording.discardTitle")}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="iconSM"
                    className="h-8 w-8 rounded-full bg-rose-500 hover:bg-rose-600 text-white shadow-sm"
                    onClick={stopRecording}
                    aria-label={t("composer.recording.stopAria")}
                    title={t("composer.recording.stopTitle")}
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                  </Button>
                </div>
              ) : allow("voice_note") ? (
                <Button
                  type="button"
                  size="iconSM"
                  variant="outline"
                  className="rounded-full border-border/80 bg-card hover:bg-emerald-500/10 hover:border-emerald-500/40 text-muted-foreground hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors group"
                  onClick={startRecording}
                  disabled={disabled}
                  aria-label={t("composer.recording.startAria")}
                  title={t("composer.recording.startTitle")}
                >
                  <Mic className="h-4 w-4 text-emerald-600 dark:text-emerald-400 transition-transform group-hover:scale-110" />
                </Button>
              ) : (
                <Button
                  type="button"
                  size="iconSM"
                  onClick={submit}
                  disabled
                  aria-label={t("composer.send.label")}
                >
                  <Send className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        </div>
        {showPreview && text.trim() && (
          <div className="mt-1.5 rounded-control bg-[var(--bg-recessed)] bg-card border px-3 py-2">
            <div className="mb-1 flex items-center gap-1 font-medium uppercase text-[11px] text-muted-foreground">
              <Eye className="h-3 w-3" />
              {t("composer.formatting.preview")}
            </div>
            <FormattedText text={text} className="text-base text-foreground" />
          </div>
        )}
      </div>

      {/* Overlays */}
      <TemplatePicker
        contact={crmContact ?? undefined}
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onPick={(rendered, tpl) => applyTemplate(rendered, tpl)}
        onPickAndSend={(rendered, tpl, payload) => sendTemplateNow(rendered, tpl, payload)}
        contextVars={contextVars}
        initialSearch={pickerSeed}
      />
      <ProductPicker
        open={productPickerOpen}
        onOpenChange={setProductPickerOpen}
        workspaceId={workspaceId}
        conversationId={conversationId}
        channel={channel}
        replyToId={replyTo?.id ?? null}
        onSent={onClearReply}
      />
      {projectUpdatePickerOpen && (
        <ProjectUpdatePicker
          open={projectUpdatePickerOpen}
          onOpenChange={setProjectUpdatePickerOpen}
          workspaceId={workspaceId}
          onInsert={(message) => {
            setText((current) => (current.trim() ? `${current.trimEnd()}\n\n${message}` : message));
            requestAnimationFrame(() => textareaRef.current?.focus());
          }}
        />
      )}
      <QuickReplyPicker
        open={quickReplyPickerOpen}
        onOpenChange={setQuickReplyPickerOpen}
        workspaceId={workspaceId}
        onInsert={(body) => insertQuickReply(renderTemplate(body, contextVars))}
        draftToSave={quickReplyDraftToSave}
      />
      <WhatsAppFormPicker
        conversationId={conversationId}
        open={formPickerOpen}
        onOpenChange={setFormPickerOpen}
      />
      <TemplateManager open={manageOpen} onOpenChange={setManageOpen} />
      <ScheduleDialog
        open={scheduleOpen}
        onOpenChange={setScheduleOpen}
        conversationId={conversationId}
        workspaceId={workspaceId}
        recipientPhone={crmContact?.phone || crmContact?.whatsapp || null}
        body={text.trim()}
        attachment={pendingAttachment}
        onScheduled={() => {
          setText("");
          setPendingAttachment(null);
          resetFileInputs();
        }}
      />
      <ShortcutHelpDialog open={helpOpen} onOpenChange={setHelpOpen} />
      <Dialog open={contactOpen} onOpenChange={(o) => !contactSubmitting && setContactOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("composer.contactDialog.title")}</DialogTitle>
            <DialogDescription>{t("composer.contactDialog.description")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {(() => {
              const activeSource =
                prefillIdx >= 0 ? prefillCandidates[prefillIdx]?.source : undefined;
              if (!activeSource || linkedContactId) return null;
              const isAttachment = activeSource === "attachment";
              return (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span>{t("composer.contactDialog.prefilledFrom")}</span>
                  <Badge variant="secondary" className="h-5 px-2 gap-1">
                    {isAttachment ? (
                      <Paperclip className="h-3 w-3" />
                    ) : (
                      <UserCheck className="h-3 w-3" />
                    )}
                    {isAttachment
                      ? t("composer.contactDialog.sourceSharedAttachment")
                      : t("composer.contactDialog.sourceCurrentRecipient")}
                  </Badge>
                </div>
              );
            })()}
            {prefillCandidates.length > 1 && (
              <div className="space-y-1.5">
                <Label htmlFor="contact-prefill">{t("composer.contactDialog.prefilledFrom")}</Label>
                <Select
                  value={prefillIdx >= 0 ? String(prefillIdx) : ""}
                  onValueChange={(v) => applyPrefill(Number(v))}
                >
                  <SelectTrigger id="contact-prefill">
                    <SelectValue placeholder={t("composer.contactDialog.prefillPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {prefillCandidates.map((c, i) => {
                      const label =
                        c.name ||
                        c.phone ||
                        c.email ||
                        t("composer.contactDialog.numberedFallback", { number: i + 1 });
                      const sub = [c.phone, c.email].filter(Boolean).join(" · ");
                      const srcLabel =
                        c.source === "recipient"
                          ? t("composer.contactDialog.sourceRecipient")
                          : t("composer.contactDialog.sourceAttachment");
                      return (
                        <SelectItem key={i} value={String(i)}>
                          <span className="flex items-center gap-2 truncate">
                            <Badge
                              variant="outline"
                              className="h-4 px-1.5 text-xs font-normal shrink-0"
                            >
                              {srcLabel}
                            </Badge>
                            <span className="truncate">
                              {label}
                              {sub && sub !== label && (
                                <span className="text-muted-foreground"> — {sub}</span>
                              )}
                            </span>
                          </span>
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="contact-name">{t("composer.contactDialog.nameLabel")}</Label>
              <Input
                id="contact-name"
                autoFocus
                value={contactForm.name}
                onChange={(e) => setContactForm((f) => ({ ...f, name: e.target.value }))}
                placeholder={t("composer.contactDialog.namePlaceholder")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="contact-phone">
                {t("composer.contactDialog.phoneLabel")}{" "}
                <span className="text-muted-foreground font-normal">{t("composer.optional")}</span>
              </Label>
              <Input
                id="contact-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={contactForm.phone}
                onChange={(e) => {
                  setContactForm((f) => ({ ...f, phone: e.target.value }));
                  setLinkedContactId(null);
                  setDupeDismissed(false);
                }}
                onBlur={(e) => {
                  const normalized = normalizePhoneInput(e.target.value);
                  if (normalized !== e.target.value) {
                    setContactForm((f) => ({ ...f, phone: normalized }));
                  }
                }}
                placeholder="+1 555 123 4567"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="contact-email">
                {t("composer.contactDialog.emailLabel")}{" "}
                <span className="text-muted-foreground font-normal">{t("composer.optional")}</span>
              </Label>
              <Input
                id="contact-email"
                type="email"
                value={contactForm.email}
                onChange={(e) => {
                  setContactForm((f) => ({ ...f, email: e.target.value }));
                  setLinkedContactId(null);
                  setDupeDismissed(false);
                }}
                placeholder={t("composer.contactDialog.emailPlaceholder")}
              />
            </div>
            {linkedContactId && (
              <div className="flex items-start gap-2 rounded-control border border-primary/30 bg-primary/5 p-2.5 text-xs">
                <UserCheck className="h-4 w-4 mt-0.5 text-primary shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-foreground">
                    {t("composer.contactDialog.linkedTitle")}
                  </div>
                  <div className="text-muted-foreground truncate">
                    {contactForm.name || t("composer.contactDialog.unnamed")}
                    {contactForm.phone ? ` · ${contactForm.phone}` : ""}
                  </div>
                  <div
                    className="mt-0.5 font-mono text-xs text-muted-foreground/80 truncate"
                    title={linkedContactId}
                  >
                    {t("composer.contactDialog.linkedId", { id: linkedContactId })}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-xs"
                  onClick={() => {
                    setLinkedContactId(null);
                    setDupeDismissed(false);
                  }}
                >
                  {t("composer.contactDialog.unlink")}
                </Button>
              </div>
            )}
            {!linkedContactId && !dupeDismissed && dupeMatches.length > 0 && (
              <div className="rounded-control border border-amber-500/30 bg-amber-500/5 p-2.5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                  <UserCheck className="h-4 w-4 text-amber-600" />
                  {t("composer.contactDialog.duplicateMatch", { count: dupeMatches.length })}
                </div>
                <div className="space-y-1.5">
                  {dupeMatches.map((c) => {
                    const label =
                      c.display_name ||
                      c.name ||
                      [c.first_name, c.last_name].filter(Boolean).join(" ").trim() ||
                      c.phone ||
                      c.email ||
                      t("composer.contactDialog.fallbackContact");
                    const sub = [normalizePhone(c.phone) || c.phone, c.email]
                      .filter(Boolean)
                      .join(" · ");
                    return (
                      <div
                        key={c.id}
                        className="flex items-center gap-2 rounded-control bg-background px-2 py-1.5"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-medium truncate">{label}</div>
                          {sub && (
                            <div className="text-xs text-muted-foreground truncate">{sub}</div>
                          )}
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          className="text-xs"
                          onClick={() => useExistingContact(c)}
                        >
                          {t("composer.contactDialog.link")}
                        </Button>
                      </div>
                    );
                  })}
                </div>
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-xs"
                    onClick={() => setDupeDismissed(true)}
                  >
                    {t("composer.contactDialog.createNewInstead")}
                  </Button>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setContactOpen(false)}
              disabled={contactSubmitting}
            >
              {t("common:actions.cancel")}
            </Button>
            <Button
              onClick={submitContact}
              disabled={contactSubmitting || !contactForm.name.trim()}
            >
              {contactSubmitting ? t("composer.sending") : t("composer.contactDialog.submit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Poll (Telegram only) */}
      <Dialog open={pollOpen} onOpenChange={(o) => !pollSubmitting && setPollOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("composer.pollDialog.title")}</DialogTitle>
            <DialogDescription>{t("composer.pollDialog.description")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="poll-question">{t("composer.pollDialog.questionLabel")}</Label>
              <Input
                id="poll-question"
                autoFocus
                value={pollQuestion}
                maxLength={300}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder={t("composer.pollDialog.questionPlaceholder")}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("composer.pollDialog.optionsLabel")}</Label>
              <div className="space-y-2">
                {pollOptions.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <Input
                      value={opt}
                      maxLength={100}
                      onChange={(e) =>
                        setPollOptions((prev) =>
                          prev.map((o, i) => (i === idx ? e.target.value : o)),
                        )
                      }
                      placeholder={t("composer.pollDialog.optionPlaceholder", {
                        number: idx + 1,
                      })}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="shrink-0"
                      disabled={pollOptions.length <= POLL_MIN_OPTIONS}
                      onClick={() => setPollOptions((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={t("composer.pollDialog.removeOptionAria")}
                    >
                      <Minus className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1"
                disabled={pollOptions.length >= POLL_MAX_OPTIONS}
                onClick={() => setPollOptions((prev) => [...prev, ""])}
              >
                <Plus className="h-3.5 w-3.5" /> {t("composer.pollDialog.addOption")}
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setPollOpen(false)} disabled={pollSubmitting}>
              {t("common:actions.cancel")}
            </Button>
            <Button onClick={submitPoll} disabled={pollSubmitting || !pollQuestion.trim()}>
              {pollSubmitting ? t("composer.sending") : t("composer.pollDialog.submit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Event → sent as a real .ics calendar-invite document */}
      <Dialog open={eventOpen} onOpenChange={(o) => !eventSubmitting && setEventOpen(o)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("composer.eventDialog.title")}</DialogTitle>
            <DialogDescription>{t("composer.eventDialog.description")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="event-title">{t("composer.eventDialog.titleLabel")}</Label>
              <Input
                id="event-title"
                autoFocus
                value={eventForm.title}
                onChange={(e) => setEventForm((f) => ({ ...f, title: e.target.value }))}
                placeholder={t("composer.eventDialog.titlePlaceholder")}
              />
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex h-6 items-center">
                  <Label>{t("composer.eventDialog.startsLabel")}</Label>
                </div>
                <SchedulePicker
                  value={eventForm.start}
                  onChange={(start) => setEventForm((f) => ({ ...f, start }))}
                  disabled={eventSubmitting}
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex h-6 items-center justify-between gap-2">
                  <Label>
                    {t("composer.eventDialog.endsLabel")}{" "}
                    <span className="font-normal text-muted-foreground">
                      {t("composer.optional")}
                    </span>
                  </Label>
                  {eventForm.end && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      className="h-6 text-xs"
                      onClick={() => setEventForm((f) => ({ ...f, end: "" }))}
                      disabled={eventSubmitting}
                    >
                      {t("composer.eventDialog.clearEnd")}
                    </Button>
                  )}
                </div>
                <SchedulePicker
                  value={eventForm.end}
                  onChange={(end) => setEventForm((f) => ({ ...f, end }))}
                  disabled={eventSubmitting}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="event-location">
                {t("composer.eventDialog.locationLabel")}{" "}
                <span className="text-muted-foreground font-normal">{t("composer.optional")}</span>
              </Label>
              <Input
                id="event-location"
                value={eventForm.location}
                onChange={(e) => setEventForm((f) => ({ ...f, location: e.target.value }))}
                placeholder={t("composer.eventDialog.locationPlaceholder")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="event-description">
                {t("composer.eventDialog.descriptionLabel")}{" "}
                <span className="text-muted-foreground font-normal">{t("composer.optional")}</span>
              </Label>
              <Textarea
                id="event-description"
                value={eventForm.description}
                onChange={(e) => setEventForm((f) => ({ ...f, description: e.target.value }))}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEventOpen(false)} disabled={eventSubmitting}>
              {t("common:actions.cancel")}
            </Button>
            <Button onClick={submitEvent} disabled={eventSubmitting || !eventForm.title.trim()}>
              {eventSubmitting ? t("composer.sending") : t("composer.eventDialog.submit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                             Keyboard shortcuts                             */
/* -------------------------------------------------------------------------- */

function ShortcutHelpDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { t } = useTranslation("inbox");
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <span aria-hidden className="sr-only" />
      </PopoverTrigger>
      <PopoverContent className="w-80" align="end" side="top">
        <div className="text-base font-semibold mb-2 flex items-center gap-1.5">
          <Keyboard className="h-4 w-4" />
          {t("composer.shortcuts.title")}
        </div>
        <ul className="space-y-1.5 text-xs">
          <ShortcutRow keys={["↵"]} label={t("composer.shortcuts.send")} />
          <ShortcutRow keys={["Shift", "↵"]} label={t("composer.shortcuts.newLine")} />
          <ShortcutRow keys={[mod, "K"]} label={t("composer.shortcuts.templates")} />
          <ShortcutRow
            keys={["/", t("composer.shortcuts.shortcutToken"), t("composer.shortcuts.spaceKey")]}
            label={t("composer.shortcuts.slashCommand")}
          />
          <ShortcutRow keys={[mod, "⇧", "S"]} label={t("composer.shortcuts.schedule")} />
          <ShortcutRow keys={["Esc"]} label={t("composer.shortcuts.cancelReply")} />
          <ShortcutRow keys={[mod, "/"]} label={t("composer.shortcuts.help")} />
        </ul>
        <div className="mt-3 pt-2 border-t border-border text-xs text-muted-foreground">
          {t("composer.shortcuts.footer")}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function ShortcutRow({ keys, label }: { keys: string[]; label: string }) {
  return (
    <li className="flex items-center justify-between gap-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex items-center gap-0.5">
        {keys.map((k, i) => (
          <Badge key={i} variant="outline" className="h-4 px-1 text-xs font-mono">
            {k}
          </Badge>
        ))}
      </span>
    </li>
  );
}

/**
 * Formatting strip above the composer: a segmented pill that slides in with
 * the composer, so it stays out of the way until you're actually writing.
 * Every button types WhatsApp's own markers around the selection, which is
 * why the preview matches what the recipient's client renders.
 */
function FormattingToolbar({
  visible,
  disabled,
  showPreview,
  canPreview,
  onTogglePreview,
  onWrap,
  onCodeBlock,
  onQuote,
  onBullet,
}: {
  visible: boolean;
  disabled: boolean;
  showPreview: boolean;
  canPreview: boolean;
  onTogglePreview: () => void;
  onWrap: (marker: FormatMarker) => void;
  onCodeBlock: () => void;
  onQuote: () => void;
  onBullet: () => void;
}) {
  const { t } = useTranslation("inbox");

  type FormatAction = {
    key: string;
    icon: typeof Bold;
    labelKey:
      | "composer.formatting.bold"
      | "composer.formatting.italic"
      | "composer.formatting.strikethrough"
      | "composer.formatting.monospace"
      | "composer.formatting.codeBlock"
      | "composer.formatting.quote"
      | "composer.formatting.bulletedList";
    hint?: string;
    run: () => void;
  };

  const groups: FormatAction[][] = [
    [
      {
        key: "bold",
        icon: Bold,
        labelKey: "composer.formatting.bold",
        hint: `${mod}+B`,
        run: () => onWrap("*"),
      },
      {
        key: "italic",
        icon: Italic,
        labelKey: "composer.formatting.italic",
        hint: `${mod}+I`,
        run: () => onWrap("_"),
      },
      {
        key: "strike",
        icon: Strikethrough,
        labelKey: "composer.formatting.strikethrough",
        hint: `${mod}+Shift+X`,
        run: () => onWrap("~"),
      },
    ],
    [
      {
        key: "mono",
        icon: Code,
        labelKey: "composer.formatting.monospace",
        hint: `${mod}+E`,
        run: () => onWrap("`"),
      },
      {
        key: "block",
        icon: Code2,
        labelKey: "composer.formatting.codeBlock",
        run: onCodeBlock,
      },
    ],
    [
      { key: "quote", icon: Quote, labelKey: "composer.formatting.quote", run: onQuote },
      { key: "list", icon: List, labelKey: "composer.formatting.bulletedList", run: onBullet },
    ],
  ];

  // A header row inside the composer's own border, not a separate floating
  // pill — it collapses to zero height when hidden so the field reads as one
  // control either way.
  return (
    <div
      aria-hidden={!visible}
      className={cn(
        "flex items-center justify-between gap-2 overflow-hidden px-2 transition-all duration-150 ease-out",
        visible
          ? "max-h-10 border-b border-border py-1 opacity-100"
          : "pointer-events-none max-h-0 py-0 opacity-0",
      )}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-0.5">
        {groups.map((group, gi) => (
          <div key={gi} className="flex items-center">
            {gi > 0 && <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-border" />}
            {group.map(({ key, icon: Icon, labelKey, hint, run }) => {
              const label = t(labelKey);
              return (
                <button
                  key={key}
                  type="button"
                  // Keep the textarea's selection — losing focus on mousedown
                  // would collapse it before the click handler runs.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={run}
                  disabled={disabled}
                  tabIndex={visible ? 0 : -1}
                  title={hint ? t("composer.formatting.titleWithHint", { label, hint }) : label}
                  aria-label={label}
                  className={cn(
                    "flex h-6 w-6 items-center justify-center rounded-[3px] text-muted-foreground",
                    "transition-colors hover:bg-muted hover:text-foreground",
                    "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary",
                    "disabled:pointer-events-none disabled:opacity-40",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onTogglePreview}
        disabled={disabled || !canPreview}
        tabIndex={visible ? 0 : -1}
        title={t("composer.formatting.previewTitle")}
        aria-pressed={showPreview}
        className={cn(
          "flex h-6 shrink-0 items-center gap-1 rounded-[3px] px-2",
          "text-xs font-medium text-muted-foreground transition-colors",
          "hover:bg-muted hover:text-foreground",
          "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary",
          "disabled:pointer-events-none disabled:opacity-40",
          showPreview && "bg-muted text-foreground",
        )}
      >
        <Eye className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{t("composer.formatting.preview")}</span>
      </button>
    </div>
  );
}
