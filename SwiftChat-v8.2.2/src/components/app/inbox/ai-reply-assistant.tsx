import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Lightbulb,
  Sparkles,
  Wand2,
  Languages,
  Scissors,
  Maximize2,
  SpellCheck,
  MessageSquarePlus,
  ArrowRight,
  RefreshCw,
  Loader2,
  Copy,
  Check,
  X,
  Info,
  Pencil,
  ChevronDown,
  Square,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger, PopoverAnchor } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { toWhatsAppBold } from "@/lib/ai/whatsapp-format";
import { menuItemClass } from "@/lib/menu-item-class";
import { toast } from "sonner";
import {
  aiReplyAssistant,
  GENERATE_EDIT_MODES,
  GENERATE_TONES,
  type GenerateEditMode,
  type GenerateTone,
  type ReplyAction,
} from "@/lib/ai/reply-assistant.functions";
import { replyAssistantErrorMessage } from "@/lib/ai/reply-error";
import { supabase } from "@/integrations/supabase/client";
import { streamReply } from "@/lib/ai/stream-reply";
import { DictationButton } from "@/components/app/inbox/dictation-button";
import { FormattedText } from "@/components/app/inbox/formatted-text";
import { buildReplyHints, GENERAL_HINTS } from "@/lib/inbox/reply-hints";
import { useMessages } from "@/hooks/use-messages";

interface Props {
  conversationId: string;
  draft: string;
  onApply: (text: string) => void;
  disabled?: boolean;
  /** When set, the trigger renders as a labelled row (for overflow menus) instead of an icon button. */
  triggerLabel?: string;
  /** Controlled open state. Omit for the self-managed (trigger-driven) mode. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /**
   * Render a zero-size anchor instead of a visible trigger. Use with the
   * controlled props when the button that opens this lives somewhere else
   * (e.g. inside an overflow menu that unmounts on open).
   */
  hideTrigger?: boolean;
  /** When wrapping a composer or container, anchors the popover to match its full width. */
  children?: React.ReactNode;
}

const EDIT_ACTIONS = [
  { id: "shorten", labelKey: "aiAssistant.edits.shorten", icon: Scissors },
  { id: "expand", labelKey: "aiAssistant.edits.detailed", icon: Maximize2 },
  { id: "improve", labelKey: "aiAssistant.edits.improveWriting", icon: Wand2 },
  { id: "grammar", labelKey: "aiAssistant.edits.fixGrammar", icon: SpellCheck },
  { id: "rewrite", labelKey: "aiAssistant.edits.rewrite", icon: RefreshCw },
  { id: "continue", labelKey: "aiAssistant.edits.continueWriting", icon: ArrowRight },
] as const satisfies ReadonlyArray<{ id: ReplyAction; labelKey: string; icon: React.ElementType }>;

/** Edit presets that double as one-shot draft actions (the rest live under "More edits"). */
const EDIT_PRESET_ACTION: Record<GenerateEditMode, ReplyAction> = {
  shorten: "shorten",
  detailed: "expand",
  improve: "improve",
};
const EDIT_PRESET_ACTIONS = new Set<ReplyAction>(Object.values(EDIT_PRESET_ACTION));

const PRESET_TONE_KEY = "swiftchat:ai-reply-preset-tone";
const PRESET_EDIT_KEY = "swiftchat:ai-reply-preset-edit";

type PresetExtra = {
  id: string;
  label: string;
  icon: React.ElementType;
  disabled?: boolean;
  onSelect: () => void;
};

/**
 * Compact inline dropdown for the Tone and Style controls inside the Generate
 * reply card. The radio group is the sticky preset; `extras` are one-shot draft actions.
 */
function PresetMenu<T extends string>({
  label,
  noneLabel,
  value,
  options,
  disabled,
  onSelect,
  extras,
  extrasLabel,
}: {
  label: string;
  noneLabel: string;
  value: T | null;
  options: ReadonlyArray<{ id: T; label: string }>;
  disabled?: boolean;
  onSelect: (value: T | null) => void;
  extras?: ReadonlyArray<PresetExtra>;
  extrasLabel?: string;
}) {
  const current = options.find((o) => o.id === value);
  return (
    <div className="min-w-0">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            aria-label={`${label}: ${current ? current.label : noneLabel}`}
            className={cn(
              "flex h-8 w-full min-w-0 items-center justify-between gap-1.5 rounded-lg px-2.5 text-xs transition-colors disabled:opacity-75",
              current
                ? "border-violet-500/40 bg-violet-500/[0.06]"
                : "border-border/80 bg-muted/30 hover:bg-muted/50",
            )}
          >
            <span className="flex min-w-0 items-center gap-1 truncate">
              <span className="shrink-0 text-[11px] font-medium text-muted-foreground">
                {label}:
              </span>
              <span className="truncate font-medium text-foreground">
                {current ? current.label : noneLabel}
              </span>
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-52">
          <DropdownMenuRadioGroup
            value={value ?? "__none"}
            onValueChange={(v) => onSelect(v === "__none" ? null : (v as T))}
          >
            <DropdownMenuRadioItem value="__none">{noneLabel}</DropdownMenuRadioItem>
            {options.map((o) => (
              <DropdownMenuRadioItem key={o.id} value={o.id}>
                {o.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          {extras && extras.length > 0 && (
            <>
              <DropdownMenuSeparator />
              {extrasLabel && (
                <DropdownMenuLabel className="font-normal text-muted-foreground">
                  {extrasLabel}
                </DropdownMenuLabel>
              )}
              {extras.map((x) => {
                const Icon = x.icon;
                return (
                  <DropdownMenuItem
                    key={x.id}
                    disabled={x.disabled}
                    onSelect={x.onSelect}
                    className="cursor-pointer"
                  >
                    <Icon className="h-4 w-4" /> {x.label}
                  </DropdownMenuItem>
                );
              })}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

const TONE_PRESET_CHIPS = [
  { id: "professional", labelKey: "aiAssistant.tones.professional" },
  { id: "friendly", labelKey: "aiAssistant.tones.friendly" },
  { id: "formal", labelKey: "aiAssistant.tones.formal" },
  { id: "casual", labelKey: "aiAssistant.tones.casual" },
] as const satisfies ReadonlyArray<{ id: GenerateTone; labelKey: string }>;

const EDIT_PRESET_CHIPS = [
  { id: "shorten", labelKey: "aiAssistant.edits.shorten" },
  { id: "detailed", labelKey: "aiAssistant.edits.detailed" },
  { id: "improve", labelKey: "aiAssistant.edits.improve" },
] as const satisfies ReadonlyArray<{ id: GenerateEditMode; labelKey: string }>;

const HINT_GROUP_KEYS = {
  Answer: "aiAssistant.suggested.groups.answer",
  "Move it forward": "aiAssistant.suggested.groups.moveItForward",
  "Difficult moments": "aiAssistant.suggested.groups.difficultMoments",
  "Follow up": "aiAssistant.suggested.groups.followUp",
  Style: "aiAssistant.suggested.groups.style",
} as const;

const HINT_LABEL_KEYS = {
  "Open the conversation": "aiAssistant.suggested.items.openConversation",
  "Follow up politely": "aiAssistant.suggested.items.followUpPolitely",
  "Acknowledge the problem": "aiAssistant.suggested.items.acknowledgeProblem",
  "Ask for details": "aiAssistant.suggested.items.askForDetails",
  "Give a status update": "aiAssistant.suggested.items.giveStatusUpdate",
  "Answer on price": "aiAssistant.suggested.items.answerOnPrice",
  "Carry out what they agreed": "aiAssistant.suggested.items.carryOutAgreed",
  "Answer their question": "aiAssistant.suggested.items.answerTheirQuestion",
  "Close warmly": "aiAssistant.suggested.items.closeWarmly",
  "Greet and ask": "aiAssistant.suggested.items.greetAndAsk",
  "Nudge for a reply": "aiAssistant.suggested.items.nudgeForReply",
  "Ask when they're available": "aiAssistant.suggested.items.askAvailability",
  "Confirm and summarise": "aiAssistant.suggested.items.confirmAndSummarise",
  "Answer directly": "aiAssistant.suggested.items.answerDirectly",
  "Answer in detail": "aiAssistant.suggested.items.answerInDetail",
  "Say what we can't do": "aiAssistant.suggested.items.sayWhatWeCantDo",
  "Admit we don't know yet": "aiAssistant.suggested.items.admitDontKnow",
  "Give the next step": "aiAssistant.suggested.items.giveNextStep",
  "Ask for what we need": "aiAssistant.suggested.items.askForWhatWeNeed",
  "Send credentials safely": "aiAssistant.suggested.items.sendCredentialsSafely",
  "Apologise and fix": "aiAssistant.suggested.items.apologiseAndFix",
  "Push back politely": "aiAssistant.suggested.items.pushBackPolitely",
  "Explain a delay": "aiAssistant.suggested.items.explainDelay",
  "Decline a discount": "aiAssistant.suggested.items.declineDiscount",
  "De-escalate": "aiAssistant.suggested.items.deEscalate",
  "Check in after delivery": "aiAssistant.suggested.items.checkInAfterDelivery",
  "Close the conversation": "aiAssistant.suggested.items.closeConversation",
  "Offer the next step": "aiAssistant.suggested.items.offerNextStep",
  "Keep it very short": "aiAssistant.suggested.items.keepItVeryShort",
  "Reply in their language": "aiAssistant.suggested.items.replyInTheirLanguage",
  "Make it warmer": "aiAssistant.suggested.items.makeItWarmer",
  "Make it more formal": "aiAssistant.suggested.items.makeItMoreFormal",
} as const;

function readSavedPreset<T extends string>(key: string, allowed: readonly T[]): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw && (allowed as readonly string[]).includes(raw) ? (raw as T) : null;
  } catch {
    return null;
  }
}

function writeSavedPreset(key: string, value: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (value) window.localStorage.setItem(key, value);
    else window.localStorage.removeItem(key);
  } catch {
    /* ignore storage failures */
  }
}

const LANGUAGES: ReadonlyArray<{ value: string; code: string }> = [
  { value: "Afrikaans", code: "af" },
  { value: "Albanian", code: "sq" },
  { value: "Amharic", code: "am" },
  { value: "Arabic", code: "ar" },
  { value: "Armenian", code: "hy" },
  { value: "Azerbaijani", code: "az" },
  { value: "Basque", code: "eu" },
  { value: "Belarusian", code: "be" },
  { value: "Bengali", code: "bn" },
  { value: "Bosnian", code: "bs" },
  { value: "Bulgarian", code: "bg" },
  { value: "Burmese", code: "my" },
  { value: "Catalan", code: "ca" },
  { value: "Cebuano", code: "ceb" },
  { value: "Chinese (Simplified)", code: "zh-Hans" },
  { value: "Chinese (Traditional)", code: "zh-Hant" },
  { value: "Croatian", code: "hr" },
  { value: "Czech", code: "cs" },
  { value: "Danish", code: "da" },
  { value: "Dutch", code: "nl" },
  { value: "English", code: "en" },
  { value: "Esperanto", code: "eo" },
  { value: "Estonian", code: "et" },
  { value: "Filipino", code: "fil" },
  { value: "Finnish", code: "fi" },
  { value: "French", code: "fr" },
  { value: "Galician", code: "gl" },
  { value: "Georgian", code: "ka" },
  { value: "German", code: "de" },
  { value: "Greek", code: "el" },
  { value: "Gujarati", code: "gu" },
  { value: "Haitian Creole", code: "ht" },
  { value: "Hausa", code: "ha" },
  { value: "Hawaiian", code: "haw" },
  { value: "Hebrew", code: "he" },
  { value: "Hindi", code: "hi" },
  { value: "Hmong", code: "hmn" },
  { value: "Hungarian", code: "hu" },
  { value: "Icelandic", code: "is" },
  { value: "Igbo", code: "ig" },
  { value: "Indonesian", code: "id" },
  { value: "Irish", code: "ga" },
  { value: "Italian", code: "it" },
  { value: "Japanese", code: "ja" },
  { value: "Javanese", code: "jv" },
  { value: "Kannada", code: "kn" },
  { value: "Kazakh", code: "kk" },
  { value: "Khmer", code: "km" },
  { value: "Korean", code: "ko" },
  { value: "Kurdish", code: "ku" },
  { value: "Kyrgyz", code: "ky" },
  { value: "Lao", code: "lo" },
  { value: "Latin", code: "la" },
  { value: "Latvian", code: "lv" },
  { value: "Lithuanian", code: "lt" },
  { value: "Luxembourgish", code: "lb" },
  { value: "Macedonian", code: "mk" },
  { value: "Malagasy", code: "mg" },
  { value: "Malay", code: "ms" },
  { value: "Malayalam", code: "ml" },
  { value: "Maltese", code: "mt" },
  { value: "Maori", code: "mi" },
  { value: "Marathi", code: "mr" },
  { value: "Mongolian", code: "mn" },
  { value: "Nepali", code: "ne" },
  { value: "Norwegian", code: "no" },
  { value: "Odia", code: "or" },
  { value: "Pashto", code: "ps" },
  { value: "Persian", code: "fa" },
  { value: "Polish", code: "pl" },
  { value: "Portuguese", code: "pt" },
  { value: "Punjabi", code: "pa" },
  { value: "Romanian", code: "ro" },
  { value: "Russian", code: "ru" },
  { value: "Samoan", code: "sm" },
  { value: "Scottish Gaelic", code: "gd" },
  { value: "Serbian", code: "sr" },
  { value: "Shona", code: "sn" },
  { value: "Sindhi", code: "sd" },
  { value: "Sinhala", code: "si" },
  { value: "Slovak", code: "sk" },
  { value: "Slovenian", code: "sl" },
  { value: "Somali", code: "so" },
  { value: "Spanish", code: "es" },
  { value: "Sundanese", code: "su" },
  { value: "Swahili", code: "sw" },
  { value: "Swedish", code: "sv" },
  { value: "Tajik", code: "tg" },
  { value: "Tamil", code: "ta" },
  { value: "Tatar", code: "tt" },
  { value: "Telugu", code: "te" },
  { value: "Thai", code: "th" },
  { value: "Turkish", code: "tr" },
  { value: "Turkmen", code: "tk" },
  { value: "Ukrainian", code: "uk" },
  { value: "Urdu", code: "ur" },
  { value: "Uyghur", code: "ug" },
  { value: "Uzbek", code: "uz" },
  { value: "Vietnamese", code: "vi" },
  { value: "Welsh", code: "cy" },
  { value: "Xhosa", code: "xh" },
  { value: "Yiddish", code: "yi" },
  { value: "Yoruba", code: "yo" },
  { value: "Zulu", code: "zu" },
];

function AiSpinner({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg
      className={cn("animate-spin shrink-0", className)}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle
        className="opacity-20"
        cx="12"
        cy="12"
        r="9.5"
        stroke="currentColor"
        strokeWidth="2.5"
      />
      <path
        d="M12 2.5C17.2467 2.5 21.5 6.75329 21.5 12"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Renders a Sparkles icon normally, or a clean AiSpinner while busy. */
function AiSparkleIcon({
  busy,
  iconClassName = "h-4 w-4 text-violet-500",
  spinnerClassName = "h-4 w-4 text-violet-500",
}: {
  busy: boolean;
  iconClassName?: string;
  spinnerClassName?: string;
  sparkleSizeClassName?: string;
}) {
  if (!busy) return <Sparkles className={iconClassName} />;
  return <AiSpinner className={spinnerClassName} />;
}

export function AIReplyAssistant({
  conversationId,
  draft,
  onApply,
  disabled,
  triggerLabel,
  open: controlledOpen,
  onOpenChange,
  hideTrigger,
  children,
}: Props) {
  const { t, i18n } = useTranslation(["inbox", "common"]);
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const [customInfoOpen, setCustomInfoOpen] = useState(false);
  const [customPopoverOpen, setCustomPopoverOpen] = useState(false);
  const [voiceState, setVoiceState] = useState({ active: false, connecting: false });
  const [voiceResetSignal, setVoiceResetSignal] = useState(0);
  const openedByVoiceRef = useRef(false);
  const customTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [suggestion, setSuggestion] = useState<string>("");
  const [lastAction, setLastAction] = useState<ReplyAction | null>(null);
  const [pendingAction, setPendingAction] = useState<ReplyAction | null>(null);
  const [lastLanguage, setLastLanguage] = useState<string | undefined>();
  const [customPrompt, setCustomPrompt] = useState("");
  const customPromptRef = useRef(customPrompt);
  customPromptRef.current = customPrompt;
  const stopVoiceListening = () => {
    openedByVoiceRef.current = false;
    if (voiceState.active || voiceState.connecting) {
      setVoiceResetSignal((n) => n + 1);
    }
  };
  const handleOpenChange = (next: boolean) => {
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
    if (!next) {
      setCustomInfoOpen(false);
      setCustomPopoverOpen(false);
      stopVoiceListening();
    }
  };
  const handleVoiceStateChange = (next: { active: boolean; connecting: boolean }) => {
    setVoiceState(next);
    if (next.connecting || next.active) {
      openedByVoiceRef.current = true;
      setCustomPopoverOpen(true);
    } else if (openedByVoiceRef.current) {
      openedByVoiceRef.current = false;
      if (!customPromptRef.current.trim()) {
        setCustomPopoverOpen(false);
      }
    }
  };
  const [langOpen, setLangOpen] = useState(false);
  const [langSearch, setLangSearch] = useState("");
  const [copied, setCopied] = useState(false);
  const [presetTone, setPresetTone] = useState<GenerateTone | null>(() =>
    readSavedPreset(PRESET_TONE_KEY, GENERATE_TONES),
  );
  const [presetEdit, setPresetEdit] = useState<GenerateEditMode | null>(() =>
    readSavedPreset(PRESET_EDIT_KEY, GENERATE_EDIT_MODES),
  );
  const togglePresetTone = (tone: GenerateTone) => {
    setPresetTone((prev) => {
      const next = prev === tone ? null : tone;
      writeSavedPreset(PRESET_TONE_KEY, next);
      return next;
    });
  };
  const togglePresetEdit = (editMode: GenerateEditMode) => {
    setPresetEdit((prev) => {
      const next = prev === editMode ? null : editMode;
      writeSavedPreset(PRESET_EDIT_KEY, next);
      return next;
    });
  };

  const languageOptions = useMemo(() => {
    const uiLocale = i18n.language || "en";
    if (uiLocale.toLowerCase().startsWith("en")) {
      return LANGUAGES.map((l) => ({ value: l.value, label: l.value }));
    }
    let dn: Intl.DisplayNames | null = null;
    try {
      dn = new Intl.DisplayNames([uiLocale], { type: "language" });
    } catch {
      dn = null;
    }
    return LANGUAGES.map((l) => {
      let label = l.value;
      if (dn) {
        try {
          const localized = dn.of(l.code);
          if (localized && localized !== l.code) {
            label = localized.charAt(0).toLocaleUpperCase(uiLocale) + localized.slice(1);
          }
        } catch {
          /* fall back to English name */
        }
      }
      return { value: l.value, label };
    });
  }, [i18n.language]);
  const filteredLanguages = useMemo(() => {
    const q = langSearch.trim().toLowerCase();
    if (!q) return languageOptions;
    return languageOptions.filter(
      (l) => l.label.toLowerCase().includes(q) || l.value.toLowerCase().includes(q),
    );
  }, [languageOptions, langSearch]);

  // Only loaded while the popover is open — the inbox already holds this
  // query, so in practice it is served from the cache.
  const { data: recentMessages } = useMessages(open ? conversationId : undefined);
  const hints = useMemo(() => {
    // The hook paginates; flatten the pages into one oldest-first tail.
    const pages = (recentMessages as { pages?: unknown[][] } | undefined)?.pages;
    const flat = Array.isArray(pages)
      ? (pages.flat() as Array<{
          direction: string | null;
          body: string | null;
          created_at?: string | null;
        }>)
      : ((recentMessages ?? []) as Array<{
          direction: string | null;
          body: string | null;
          created_at?: string | null;
        }>);
    return buildReplyHints(flat.slice(-12));
  }, [recentMessages]);

  const fn = useServerFn(aiReplyAssistant);

  // Streaming is what makes this feel responsive: the old path waited for the
  // whole reply before painting a single character. The server function is
  // kept as the fallback for when the stream cannot be opened at all.
  const abortRef = useRef<AbortController | null>(null);
  const genSeqRef = useRef(0);
  useEffect(
    () => () => {
      genSeqRef.current++;
      abortRef.current?.abort();
    },
    [],
  );

  const mut = useMutation({
    mutationFn: async (v: {
      action: ReplyAction;
      seq: number;
      regenerate?: boolean;
      targetLanguage?: string;
      customPrompt?: string;
      tone?: GenerateTone;
      editStyle?: GenerateEditMode;
    }) => {
      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;
      const payload = {
        conversationId,
        action: v.action,
        draft,
        regenerate: v.regenerate ?? false,
        targetLanguage: v.targetLanguage,
        customPrompt: v.customPrompt,
        tone: v.tone,
        editStyle: v.editStyle,
      };

      const { data: session } = await supabase.auth.getSession();
      if (v.seq !== genSeqRef.current) throw new DOMException("Aborted", "AbortError");
      const token = session.session?.access_token;
      if (token) {
        // Clear the previous suggestion only once we are about to replace it,
        // so a failure leaves the old text on screen instead of a blank panel.
        let started = false;
        const text = await streamReply({
          payload,
          token,
          signal: ac.signal,
          onDelta: (full) => {
            if (v.seq !== genSeqRef.current) return;
            if (!started) {
              started = true;
              setLastAction(v.action);
              setLastLanguage(v.targetLanguage);
            }
            setSuggestion(toWhatsAppBold(full));
          },
        });
        if (v.seq !== genSeqRef.current) throw new DOMException("Aborted", "AbortError");
        return { reply: toWhatsAppBold(text) };
      }

      const r = await fn({ data: payload });
      if (v.seq !== genSeqRef.current) throw new DOMException("Aborted", "AbortError");
      return { reply: toWhatsAppBold(r.reply) };
    },
    onSuccess: (r, vars) => {
      if (vars.seq !== genSeqRef.current) return;
      setSuggestion(r.reply);
      setLastAction(vars.action);
      setLastLanguage(vars.targetLanguage);
    },
    onError: (e: Error) => {
      if (e.name === "AbortError") return;
      toast.error(replyAssistantErrorMessage(e));
    },
    onSettled: (_data, _err, vars) => {
      if (vars.seq === genSeqRef.current) setPendingAction(null);
    },
  });

  const cancelGeneration = () => {
    genSeqRef.current++;
    abortRef.current?.abort();
    abortRef.current = null;
    setPendingAction(null);
    mut.reset();
  };

  const run = (
    action: ReplyAction,
    extra?: {
      targetLanguage?: string;
      customPrompt?: string;
      regenerate?: boolean;
      tone?: GenerateTone;
      editStyle?: GenerateEditMode;
    },
  ) => {
    if (action === "custom") {
      stopVoiceListening();
      setCustomPopoverOpen(false);
    }
    const seq = ++genSeqRef.current;
    setPendingAction(action);
    const applyPresets = action === "generate" || action === "custom";
    mut.mutate({
      action,
      seq,
      ...extra,
      tone: applyPresets ? (extra?.tone ?? presetTone ?? undefined) : undefined,
      editStyle: applyPresets ? (extra?.editStyle ?? presetEdit ?? undefined) : undefined,
    });
  };

  const apply = () => {
    if (!suggestion) return;
    onApply(suggestion);
    handleOpenChange(false);
    setSuggestion("");
    setLastAction(null);
    setLastLanguage(undefined);
    setCustomPrompt("");
    toast.success(t("aiAssistant.appliedToast"));
  };

  const copy = async () => {
    if (!suggestion) return;
    await navigator.clipboard.writeText(suggestion);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  const regenerate = () => {
    if (!lastAction) return;
    run(lastAction, {
      targetLanguage: lastLanguage,
      customPrompt: lastAction === "custom" ? customPrompt : undefined,
      regenerate: true,
    });
  };

  const isBusy = mut.isPending || pendingAction !== null;
  const canEdit = draft.trim().length > 0;

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      {children ? (
        <PopoverAnchor asChild>{children}</PopoverAnchor>
      ) : (
        <PopoverTrigger asChild>
          {hideTrigger ? (
            <span aria-hidden className="block h-0 w-0" />
          ) : triggerLabel ? (
            <Button
              type="button"
              variant="ghost"
              size="iconSM"
              className="justify-start gap-2 font-normal"
              disabled={disabled}
              aria-label={t("aiAssistant.triggerLabel")}
            >
              <AiSparkleIcon busy={isBusy} />
              {triggerLabel}
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="iconSM"
              className={cn(
                "shrink-0 relative rounded-full border-border/80 bg-card hover:bg-violet-500/15 hover:border-violet-500/40 transition-colors",
                isBusy && "border-violet-500/45 bg-violet-500/10 ring-2 ring-violet-500/15",
              )}
              disabled={disabled}
              aria-label={t("aiAssistant.triggerLabel")}
              title={isBusy ? t("aiAssistant.generatingReply") : t("aiAssistant.triggerLabel")}
            >
              <AiSparkleIcon busy={isBusy} />
            </Button>
          )}
        </PopoverTrigger>
      )}
      <PopoverContent
        align={children ? "center" : "start"}
        side="top"
        sideOffset={8}
        collisionPadding={12}
        onOpenAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => {
          const target = e.target as HTMLElement | null;
          if (
            target?.closest?.("[data-custom-instruction-popover]") ||
            target?.closest?.("[data-custom-instruction-control]") ||
            target?.closest?.("[data-ai-assistant-subpopover]")
          ) {
            e.preventDefault();
          }
        }}
        className={cn(
          "w-[432px] max-w-[calc(100vw-24px)] max-h-[560px] p-0 flex flex-col overflow-hidden",
          "shadow-2xl border-0 bg-card rounded-2xl z-50",
        )}
      >
        {/* Header with animated aurora background */}
        <div className="shrink-0 relative ai-aurora flex items-center gap-2.5 border-b border-[var(--hairline)] bg-gradient-to-r from-violet-500/15 via-fuchsia-500/15 to-violet-500/5 px-4 py-3.5">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 shadow-sm">
            <AiSparkleIcon
              busy={isBusy}
              iconClassName="ai-twinkle h-4 w-4 text-white"
              spinnerClassName="h-4.5 w-4.5 text-white"
              sparkleSizeClassName="h-2 w-2 text-white"
            />
          </span>
          <span className="text-base font-semibold text-foreground">{t("aiAssistant.title")}</span>
          <div className="ml-auto flex items-center gap-1.5">
            {isBusy && (
              <div className="flex items-center gap-1.5 pl-2.5 pr-1 py-0.5 rounded-full bg-white dark:bg-card border border-violet-500/20 animate-in fade-in zoom-in-95 duration-200">
                <AiSpinner className="h-3 w-3 text-violet-600 dark:text-violet-400" />
                <span className="text-xs font-medium bg-gradient-to-r from-violet-600 to-fuchsia-600 bg-clip-text text-transparent">
                  {t("aiAssistant.generating")}
                </span>
                <button
                  type="button"
                  onClick={cancelGeneration}
                  aria-label={t("aiAssistant.cancelGeneration")}
                  title={t("aiAssistant.cancelGeneration")}
                  className="ml-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full text-muted-foreground hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}
            {/* Translate draft */}
            <Popover
              open={langOpen}
              onOpenChange={(v) => {
                setLangOpen(v);
                if (!v) setLangSearch("");
              }}
            >
              <TooltipProvider delayDuration={150}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    {/* span keeps the tooltip working while the button is disabled */}
                    <span className="inline-flex">
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          disabled={isBusy || !canEdit}
                          aria-label={t("aiAssistant.translateTo")}
                          className={cn(
                            "h-7 w-7 rounded-full bg-white dark:bg-card transition-colors flex items-center justify-center focus:outline-none",
                            canEdit && !isBusy
                              ? "text-foreground hover:bg-violet-500/10 hover:text-violet-600 dark:hover:text-violet-400 cursor-pointer"
                              : "text-muted-foreground/55 cursor-not-allowed",
                          )}
                        >
                          <Languages className="h-3.5 w-3.5" />
                        </button>
                      </PopoverTrigger>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" align="end" className="text-xs max-w-[240px]">
                    {canEdit
                      ? t("aiAssistant.translateTip", {
                          defaultValue: "Translate your draft to another language",
                        })
                      : t("aiAssistant.translateTipNoDraft", {
                          defaultValue: "Type a draft to translate it",
                        })}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
              <PopoverContent
                data-ai-assistant-subpopover=""
                side="bottom"
                align="end"
                className="w-56 p-1.5 bg-card border border-border rounded-xl z-[60]"
              >
                <div className="p-1 pb-0">
                  <Input
                    autoFocus
                    placeholder={t("aiAssistant.searchLanguage")}
                    value={langSearch}
                    onChange={(e) => setLangSearch(e.target.value)}
                    className="text-xs bg-card h-8"
                  />
                </div>
                <div className="max-h-56 overflow-y-auto mt-1">
                  {filteredLanguages.map((lang) => (
                    <button
                      key={lang.value}
                      type="button"
                      className={menuItemClass("default", "w-full text-left text-xs py-1.5")}
                      onClick={() => {
                        setLangOpen(false);
                        setLangSearch("");
                        run("translate", { targetLanguage: lang.value });
                      }}
                    >
                      {lang.label}
                    </button>
                  ))}
                  {filteredLanguages.length === 0 && (
                    <p className="px-2 py-3 text-xs text-muted-foreground text-center">
                      {t("aiAssistant.noLanguageFound")}
                    </p>
                  )}
                </div>
              </PopoverContent>
            </Popover>
            <button
              type="button"
              onClick={() => handleOpenChange(false)}
              className="h-7 w-7 rounded-full bg-white dark:bg-card transition-colors flex items-center justify-center text-muted-foreground hover:text-foreground focus:outline-none cursor-pointer"
              aria-label={t("common:actions.close")}
            >
              <X className="h-3.5 w-3.5 text-danger" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto min-h-0 divide-y divide-border/60">
          {/* Suggestion preview */}
          {suggestion && (
            <div className="p-4 border-b border-border animate-in fade-in slide-in-from-top-1 duration-200 bg-card">
              <div className="relative rounded-lg border border-border bg-muted/20 p-3.5 max-h-56 min-h-[96px] overflow-y-auto">
                <FormattedText text={suggestion} className="text-base leading-relaxed" />
              </div>
              <div className="flex items-center gap-2 mt-2.5">
                <Button
                  size="sm"
                  className="flex-1 rounded-full border-0 bg-gradient-to-br from-violet-500 to-fuchsia-500 text-xs text-white shadow-sm hover:from-violet-500/90 hover:to-fuchsia-500/90 h-8.5 font-medium"
                  onClick={apply}
                >
                  <Check className="h-3.5 w-3.5 mr-1" /> {t("aiAssistant.useReply")}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className={cn(
                    "rounded-full bg-card h-8.5 px-4 text-xs font-medium",
                    isBusy
                      ? "border-rose-500/35 text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                      : "border-violet-500/30 text-violet-600 hover:bg-violet-500/15 dark:text-violet-400",
                  )}
                  onClick={isBusy ? cancelGeneration : regenerate}
                >
                  {isBusy ? (
                    <>
                      <Square className="h-2.5 w-2.5 mr-1.5 fill-current" />
                      {t("aiAssistant.stopGenerating")}
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 mr-1" />
                      {t("aiAssistant.regenerate")}
                    </>
                  )}
                </Button>
                <Button
                  size="iconSM"
                  variant="outline"
                  className="rounded-full h-8.5 w-8.5 border-violet-500/30 text-violet-600 hover:bg-violet-500/15 dark:text-violet-400 bg-card shrink-0"
                  onClick={copy}
                  title={t("common:actions.copy")}
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </Button>
                <Button
                  size="iconSM"
                  variant="outline"
                  className="rounded-full h-8.5 w-8.5 border-violet-500/30 text-violet-600 hover:bg-violet-500/15 dark:text-violet-400 bg-card shrink-0"
                  onClick={() => setSuggestion("")}
                  title={t("aiAssistant.dismiss")}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="p-3.5 bg-card">
            {/* Generate — card-style with animated 2px multicolor rotating border + integrated Tone & Style */}
            <div
              className={cn(
                "w-full rounded-xl p-3 transition-all duration-150 relative space-y-2.5",
                "ai-animated-border",
                "bg-card",
                isBusy && pendingAction === "generate" && "is-busy",
              )}
            >
              <div className="w-full flex items-center gap-3 relative z-10 rounded-lg p-1">
                <button
                  type="button"
                  className={cn(
                    "flex-1 min-w-0 text-left flex items-center gap-3 group cursor-pointer rounded-lg",
                    "active:scale-[0.99] transition-transform duration-150 focus:outline-none disabled:cursor-default",
                  )}
                  disabled={isBusy}
                  onClick={() => run("generate")}
                >
                  <div className="shrink-0 h-10 w-10 rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 flex items-center justify-center shadow-xs">
                    <AiSparkleIcon
                      busy={isBusy && pendingAction === "generate"}
                      iconClassName="h-4 w-4 text-white"
                      spinnerClassName="h-4.5 w-4.5 text-white"
                      sparkleSizeClassName="h-2 w-2 text-white"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[15px] font-semibold text-foreground leading-tight">
                        {isBusy && pendingAction === "generate"
                          ? t("aiAssistant.generatingReply")
                          : t("aiAssistant.generateReply")}
                      </span>
                      <span className="text-[10px] px-1.5 py-px rounded-full bg-violet-500/20 text-violet-600 dark:text-violet-400 font-medium leading-tight">
                        {t("aiAssistant.aiBadge")}
                      </span>
                    </div>
                    <span className="mt-0.5 text-[11px] text-muted-foreground leading-snug block line-clamp-2">
                      {canEdit
                        ? t("aiAssistant.generateHintWithDraft")
                        : t("aiAssistant.generateHintNoDraft")}
                    </span>
                  </div>
                </button>
                {isBusy && pendingAction === "generate" ? (
                  <button
                    type="button"
                    onClick={cancelGeneration}
                    aria-label={t("aiAssistant.cancelGeneration")}
                    title={t("aiAssistant.cancelGeneration")}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-rose-500/12 dark:bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white transition-colors cursor-pointer"
                  >
                    <Square className="h-2.5 w-2.5 fill-current" />
                    <span>{t("aiAssistant.stopGenerating")}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => run("generate")}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-violet-500/12 dark:bg-violet-500/20 px-3 py-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-500 hover:text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed group"
                  >
                    <span>{t("aiAssistant.generateCta")}</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </button>
                )}
              </div>

              {/* Integrated Tone & Style presets inside Generate reply card */}
              <div className="relative z-10 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 border-t border-[var(--hairline)] pt-2.5">
                <PresetMenu
                  label={t("aiAssistant.toneSection")}
                  noneLabel={t("aiAssistant.presetDefault", { defaultValue: "Default" })}
                  value={presetTone}
                  disabled={isBusy}
                  options={TONE_PRESET_CHIPS.map((c) => ({ id: c.id, label: t(c.labelKey) }))}
                  onSelect={(v) => {
                    if (v === null) {
                      if (presetTone) togglePresetTone(presetTone);
                      return;
                    }
                    if (v !== presetTone) togglePresetTone(v);
                    if (canEdit) run(`tone_${v}` as ReplyAction);
                  }}
                />
                <PresetMenu
                  label={t("aiAssistant.styleShort", { defaultValue: "Style" })}
                  noneLabel={t("aiAssistant.presetDefault", { defaultValue: "Default" })}
                  value={presetEdit}
                  disabled={isBusy}
                  options={EDIT_PRESET_CHIPS.map((c) => ({ id: c.id, label: t(c.labelKey) }))}
                  onSelect={(v) => {
                    if (v === null) {
                      if (presetEdit) togglePresetEdit(presetEdit);
                      return;
                    }
                    if (v !== presetEdit) togglePresetEdit(v);
                    if (canEdit) run(EDIT_PRESET_ACTION[v]);
                  }}
                  extrasLabel={t("aiAssistant.moreEdits", {
                    defaultValue: "More edits to your draft",
                  })}
                  extras={EDIT_ACTIONS.filter((a) => !EDIT_PRESET_ACTIONS.has(a.id)).map((a) => ({
                    id: a.id,
                    label: t(a.labelKey),
                    icon: a.icon,
                    disabled: isBusy || !canEdit,
                    onSelect: () => run(a.id),
                  }))}
                />
                {(presetTone || presetEdit) && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setPresetTone(null);
                      setPresetEdit(null);
                      writeSavedPreset(PRESET_TONE_KEY, null);
                      writeSavedPreset(PRESET_EDIT_KEY, null);
                    }}
                    className="inline-flex h-8 items-center rounded-lg px-2 text-[11px] font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground cursor-pointer transition-colors disabled:opacity-50"
                  >
                    {t("aiAssistant.reset")}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer: Custom instruction pinned at bottom */}
        <Popover
          open={customPopoverOpen}
          onOpenChange={(next) => {
            if (!next && (voiceState.active || voiceState.connecting)) return;
            setCustomPopoverOpen(next);
            if (!next) openedByVoiceRef.current = false;
          }}
        >
          <PopoverAnchor asChild>
            <div
              data-custom-instruction-control=""
              className="shrink-0 px-4 py-3.5 bg-muted/25 border-t border-[var(--hairline)] space-y-2.5 rounded-b-2xl"
            >
              {/* Header row: Custom instruction + (i) tooltip on left, manual Type/Edit trigger on right */}
              <div className="px-0.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t("aiAssistant.custom.label")}
                  </span>
                  <TooltipProvider delayDuration={150}>
                    <Tooltip open={customInfoOpen} onOpenChange={setCustomInfoOpen}>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onMouseEnter={() => setCustomInfoOpen(true)}
                          onMouseLeave={() => setCustomInfoOpen(false)}
                          onClick={(e) => {
                            e.preventDefault();
                            setCustomInfoOpen((v) => !v);
                          }}
                          className="h-4 w-4 rounded-full inline-flex items-center justify-center text-muted-foreground/80 hover:text-foreground hover:bg-muted/60 transition-colors focus:outline-none cursor-pointer"
                          aria-label={t("aiAssistant.custom.helpAriaLabel")}
                        >
                          <Info className="h-3.5 w-3.5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="top" align="start" className="text-xs max-w-[260px]">
                        {t("aiAssistant.custom.helpTooltip")}
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </div>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    openedByVoiceRef.current = false;
                    setCustomPopoverOpen((v) => !v);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
                    customPopoverOpen
                      ? "bg-violet-500/15 text-violet-600 dark:text-violet-400"
                      : customPrompt.trim()
                        ? "bg-violet-500/15 text-violet-600 dark:text-violet-400 hover:bg-violet-500/15"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/60",
                  )}
                  title={
                    customPopoverOpen
                      ? t("aiAssistant.custom.hideBoxTitle")
                      : t("aiAssistant.custom.typeTitle")
                  }
                >
                  <Pencil className="h-3 w-3" />
                  <span>
                    {customPrompt.trim()
                      ? t("common:actions.edit")
                      : t("aiAssistant.custom.typeButton")}
                  </span>
                </button>
              </div>

              {/* Action row: [Mic (icon)] [Suggested instructions (full width)] [Send (icon)] */}
              <div className="flex items-center gap-2 w-full">
                <span data-custom-instruction-control="" className="shrink-0">
                  <DictationButton
                    variant="outline"
                    size="icon"
                    className="h-10 w-10 rounded-full shrink-0 bg-card border-border hover:bg-muted/40"
                    disabled={isBusy}
                    title={t("aiAssistant.custom.speakTitle")}
                    value={customPrompt}
                    onText={setCustomPrompt}
                    onStateChange={handleVoiceStateChange}
                    resetSignal={voiceResetSignal}
                  />
                </span>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="flex-1 min-w-0 h-10 rounded-full bg-card border-border hover:bg-muted/40 px-3.5 justify-between gap-2 text-xs font-medium text-foreground"
                      disabled={isBusy}
                      aria-label={t("aiAssistant.suggested.label")}
                      title={t("aiAssistant.suggested.label")}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Lightbulb className="h-4 w-4 text-amber-500 shrink-0" />
                        <span className="truncate">{t("aiAssistant.suggested.label")}</span>
                      </span>
                      <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="center"
                    className="max-h-80 w-72 overflow-y-auto bg-card border border-border rounded-xl"
                  >
                    {hints.length > 0 && (
                      <>
                        <DropdownMenuLabel className="text-muted-foreground">
                          {t("aiAssistant.suggested.forConversation")}
                        </DropdownMenuLabel>
                        {hints.map((h) => {
                          const labelKey =
                            h.label in HINT_LABEL_KEYS
                              ? HINT_LABEL_KEYS[h.label as keyof typeof HINT_LABEL_KEYS]
                              : null;
                          return (
                            <DropdownMenuItem
                              key={`ctx-${h.label}`}
                              className="text-xs"
                              onSelect={() => {
                                setCustomPrompt(h.instruction);
                                run("custom", { customPrompt: h.instruction });
                              }}
                            >
                              {labelKey ? t(labelKey) : h.label}
                            </DropdownMenuItem>
                          );
                        })}
                        <DropdownMenuSeparator />
                      </>
                    )}
                    {GENERAL_HINTS.map((group) => {
                      const groupKey =
                        group.group in HINT_GROUP_KEYS
                          ? HINT_GROUP_KEYS[group.group as keyof typeof HINT_GROUP_KEYS]
                          : null;
                      return (
                        <div key={group.group}>
                          <DropdownMenuLabel className="text-muted-foreground">
                            {groupKey ? t(groupKey) : group.group}
                          </DropdownMenuLabel>
                          {group.hints.map((h) => {
                            const labelKey =
                              h.label in HINT_LABEL_KEYS
                                ? HINT_LABEL_KEYS[h.label as keyof typeof HINT_LABEL_KEYS]
                                : null;
                            return (
                              <DropdownMenuItem
                                key={h.label}
                                className="text-xs"
                                onSelect={() => {
                                  setCustomPrompt(h.instruction);
                                  run("custom", { customPrompt: h.instruction });
                                }}
                              >
                                {labelKey ? t(labelKey) : h.label}
                              </DropdownMenuItem>
                            );
                          })}
                        </div>
                      );
                    })}
                  </DropdownMenuContent>
                </DropdownMenu>

                <Button
                  type="button"
                  size="icon"
                  className={cn(
                    "h-10 w-10 rounded-full shrink-0",
                    isBusy && pendingAction === "custom"
                      ? "bg-rose-500 text-white hover:bg-rose-600"
                      : "bg-primary text-primary-foreground hover:bg-primary/90",
                  )}
                  disabled={
                    !(isBusy && pendingAction === "custom") && (isBusy || !customPrompt.trim())
                  }
                  onClick={
                    isBusy && pendingAction === "custom"
                      ? cancelGeneration
                      : () => run("custom", { customPrompt })
                  }
                  aria-label={
                    isBusy && pendingAction === "custom"
                      ? t("aiAssistant.cancelGeneration")
                      : t("aiAssistant.custom.runAriaLabel")
                  }
                  title={
                    isBusy && pendingAction === "custom"
                      ? t("aiAssistant.cancelGeneration")
                      : t("aiAssistant.custom.sendTitle")
                  }
                >
                  {isBusy && pendingAction === "custom" ? (
                    <Square className="h-3.5 w-3.5 fill-current" />
                  ) : (
                    <ArrowRight className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>
          </PopoverAnchor>

          {/* Popover displaying larger Textarea during voice dictation or manual typing */}
          <PopoverContent
            data-custom-instruction-popover=""
            side="top"
            align="center"
            sideOffset={8}
            collisionPadding={12}
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              requestAnimationFrame(() => customTextareaRef.current?.focus());
            }}
            onInteractOutside={(e) => {
              const target = e.target as HTMLElement | null;
              if (
                voiceState.active ||
                voiceState.connecting ||
                target?.closest?.("[data-custom-instruction-control]")
              ) {
                e.preventDefault();
              }
            }}
            className="w-[376px] max-w-[calc(100vw-32px)] p-3 rounded-xl bg-card border border-border shadow-xl z-50 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {voiceState.connecting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      {t("aiAssistant.custom.connectingMic")}
                    </span>
                  </>
                ) : voiceState.active ? (
                  <>
                    <span className="relative flex h-2 w-2 shrink-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500" />
                    </span>
                    <span className="text-xs font-medium text-rose-600 dark:text-rose-400">
                      {t("aiAssistant.custom.listening")}
                    </span>
                  </>
                ) : (
                  <span className="text-xs font-semibold text-foreground">
                    {t("aiAssistant.custom.label")}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {customPrompt.length > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground"
                    disabled={isBusy}
                    onClick={() => {
                      setCustomPrompt("");
                      customTextareaRef.current?.focus();
                    }}
                  >
                    {t("aiAssistant.custom.clear")}
                  </Button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    stopVoiceListening();
                    setCustomPopoverOpen(false);
                  }}
                  className="h-6 w-6 rounded-full hover:bg-muted/60 transition-colors flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                  aria-label={t("aiAssistant.custom.hideAriaLabel")}
                  title={t("common:actions.close")}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <Textarea
              ref={customTextareaRef}
              placeholder={t("aiAssistant.custom.placeholder")}
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && customPrompt.trim() && !isBusy) {
                  e.preventDefault();
                  run("custom", { customPrompt });
                }
              }}
              rows={4}
              className="min-h-[112px] max-h-[190px] w-full resize-none rounded-control px-3 py-2.5 text-base text-foreground leading-relaxed bg-background/60 border border-border focus-visible:ring-1 focus-visible:ring-violet-500/50"
              disabled={isBusy}
            />

            <div className="flex items-center justify-between gap-2 px-0.5 pt-0.5">
              <span className="text-[10px] leading-snug text-muted-foreground/85 min-w-0">
                {t("aiAssistant.custom.keyboardHint")}
              </span>
              <Button
                type="button"
                size="xs"
                className="h-6 shrink-0 gap-1 rounded-full px-2.5 text-[11px] font-medium bg-primary text-primary-foreground hover:bg-primary/90"
                disabled={isBusy || !customPrompt.trim()}
                onClick={() => run("custom", { customPrompt })}
              >
                <Sparkles className="h-3 w-3" />
                <span>{t("aiAssistant.custom.insertToGenerate")}</span>
              </Button>
            </div>
          </PopoverContent>
        </Popover>
      </PopoverContent>
    </Popover>
  );
}
