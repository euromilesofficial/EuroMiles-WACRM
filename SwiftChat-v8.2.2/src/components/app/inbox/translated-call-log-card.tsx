import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { ArrowLeftRight, Download, FileText, PhoneCall, Video } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { callLanguage } from "@/lib/calls/translated-call";

const CALL_LANGUAGE_KEYS = {
  "bn-IN": "callLog.languages.bnIN",
  "hi-IN": "callLog.languages.hiIN",
  "en-US": "callLog.languages.enUS",
  "ar-SA": "callLog.languages.arSA",
  "he-IL": "callLog.languages.heIL",
  "es-ES": "callLog.languages.esES",
  "de-DE": "callLog.languages.deDE",
  "fr-FR": "callLog.languages.frFR",
  "pt-BR": "callLog.languages.ptBR",
  "id-ID": "callLog.languages.idID",
} as const;

function callLanguageKey(locale: string) {
  return locale in CALL_LANGUAGE_KEYS
    ? CALL_LANGUAGE_KEYS[locale as keyof typeof CALL_LANGUAGE_KEYS]
    : null;
}

function formatCallTimer(sec: number, locale: string): string {
  const nf = new Intl.NumberFormat(locale || "en", {
    minimumIntegerDigits: 2,
    useGrouping: false,
  });
  return `${nf.format(Math.floor(sec / 60))}:${nf.format(sec % 60)}`;
}

/** The structured call record saved in `metadata.translated_call`. */
export type TranslatedCallMeta = {
  contact_name?: string;
  call_type?: "voice" | "video";
  duration_sec?: number;
  agent_locale?: string;
  guest_locale?: string;
  summary?: string | null;
  lines?: Array<{ who?: "agent" | "guest"; original?: string; translated?: string | null }>;
  /** Set by the retention sweep once the spoken lines have been stripped. */
  transcript_purged_at?: string | null;
};

export function readTranslatedCallMeta(metadata: unknown): TranslatedCallMeta | null {
  const md = metadata as Record<string, unknown> | null | undefined;
  const tc = md?.translated_call;
  return tc && typeof tc === "object" ? (tc as TranslatedCallMeta) : null;
}

/** The invite details saved in `metadata.call_invite` when a link is sent. */
export type CallInviteMeta = {
  url?: string;
  call_type?: "voice" | "video";
  expires_at?: number | null;
};

export function readCallInviteMeta(metadata: unknown): CallInviteMeta | null {
  const md = metadata as Record<string, unknown> | null | undefined;
  const ci = md?.call_invite;
  return ci && typeof ci === "object" && (ci as CallInviteMeta).url ? (ci as CallInviteMeta) : null;
}

/** A call-room URL anywhere in a message body, with its advisory `?exp=`. */
const CALL_LINK_RE = /https?:\/\/[^\s<>()[\]]+\/call\/[0-9a-fA-F-]{8,}(?:\?[^\s<>()[\]]*)?/;

/**
 * Recovers the invite from the text when `metadata.call_invite` is missing.
 * An agent who copies the link out of the call canvas and pastes it into the
 * composer — the documented fallback whenever the 24-hour window is shut and
 * no approved template exists — sends an ordinary text message, and that
 * message would otherwise render as a bare URL with no way to join.
 */
export function callInviteFromBody(body: string | null | undefined): CallInviteMeta | null {
  const url = body?.match(CALL_LINK_RE)?.[0];
  if (!url) return null;
  let expiresAt: number | null = null;
  try {
    const exp = Number(new URL(url).searchParams.get("exp"));
    if (Number.isFinite(exp) && exp > 0) expiresAt = exp;
  } catch {
    // A malformed URL just means no expiry hint; the card still joins.
  }
  return { url, call_type: "voice", expires_at: expiresAt };
}

/**
 * A sent call invitation, rendered as a rich bubble: who invited, the
 * message itself, and a link-preview-style card that joins the call on
 * click — instead of a bare autolinked URL.
 */
export function CallInviteBubble({
  invite,
  body,
  senderName,
  senderAvatarUrl,
  isOwn,
}: {
  invite: CallInviteMeta;
  body: string | null;
  senderName: string;
  senderAvatarUrl?: string | null;
  isOwn: boolean;
}) {
  const { t } = useTranslation("inbox");
  const isVideo = invite.call_type === "video";
  const Icon = isVideo ? Video : PhoneCall;
  const expired = typeof invite.expires_at === "number" && invite.expires_at < Date.now();
  // The URL is repeated by the join card below — strip it from the text. Match
  // on the pattern rather than on `invite.url`: a template send records the
  // query-free button URL while the body carries the full one, so an exact
  // replace would leave the link stranded in the sentence.
  const text = (body ?? "")
    .replace(CALL_LINK_RE, "")
    .replace(invite.url ?? "\u0000", "")
    .trim()
    .replace(/[:—-]\s*$/, ".");
  let host = "";
  try {
    host = new URL(invite.url!).host;
  } catch {
    host = invite.url ?? "";
  }

  return (
    <div className="min-w-[240px] max-w-[340px] space-y-2">
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-full text-[10px] font-semibold",
            isOwn ? "bg-primary-foreground/20" : "bg-primary/10 text-primary",
          )}
        >
          {senderAvatarUrl ? (
            <img src={senderAvatarUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            senderName
              .split(" ")
              .map((w) => w[0])
              .filter(Boolean)
              .slice(0, 2)
              .join("")
              .toUpperCase() || "?"
          )}
        </span>
        <div className="min-w-0 leading-tight">
          <div className="truncate text-xs font-semibold">{senderName}</div>
          <div className="uppercase text-[11px] opacity-70">
            {isVideo ? t("callLog.invite.videoLabel") : t("callLog.invite.voiceLabel")}
          </div>
        </div>
      </div>

      {text && <p className="text-base leading-relaxed">{text}</p>}

      <a
        href={expired ? undefined : invite.url}
        target="_blank"
        rel="noopener noreferrer nofollow"
        onClick={(e) => {
          e.stopPropagation();
          if (expired) e.preventDefault();
        }}
        aria-disabled={expired}
        className={cn(
          "flex items-center gap-3 rounded-[8px] p-2.5 transition-opacity",
          isOwn ? "bg-primary-foreground/15" : "bg-primary/10",
          expired ? "cursor-default opacity-60" : "hover:opacity-85",
        )}
      >
        <span
          className={cn(
            "grid h-10 w-10 shrink-0 place-items-center rounded-full",
            isOwn ? "bg-primary-foreground/20" : "bg-background text-primary",
          )}
        >
          <Icon className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold">
            {expired
              ? t("callLog.invite.expiredTitle")
              : isVideo
                ? t("callLog.invite.joinVideo")
                : t("callLog.invite.joinVoice")}
          </span>
          <span className="block truncate text-xs opacity-75">
            {expired ? t("callLog.invite.expiredSubtitle") : t("callLog.invite.openSubtitle")}
          </span>
          <span className="mt-0.5 block truncate text-[10px] opacity-60">{host}</span>
        </span>
      </a>
    </div>
  );
}

/**
 * A finished translated call in the chat history. A long call can carry
 * hundreds of transcript lines — those stay behind a "View transcript"
 * dialog (with a .txt download) instead of flooding the thread; the bubble
 * itself is a compact card: icon, duration, languages, and the AI summary.
 */
export function TranslatedCallLogCard({
  call,
  contactName,
  isOwn,
  recordingUrl,
  recordingPurged,
}: {
  call: TranslatedCallMeta;
  contactName: string;
  isOwn: boolean;
  /** Signed URL of the saved call recording, when one was made. */
  recordingUrl?: string | null;
  /** True when the retention sweep has deleted the audio file. */
  recordingPurged?: boolean;
}) {
  const { t, i18n } = useTranslation(["inbox", "common"]);
  const locale = i18n.language || "en";
  const [open, setOpen] = useState(false);
  const transcriptPurged = Boolean(call.transcript_purged_at);
  const isVideo = call.call_type === "video";
  const Icon = isVideo ? Video : PhoneCall;
  const agentLang = callLanguage(call.agent_locale ?? "");
  const guestLang = callLanguage(call.guest_locale ?? "");
  const agentLangKey = callLanguageKey(agentLang.locale);
  const guestLangKey = callLanguageKey(guestLang.locale);
  const agentLangLabel = agentLangKey ? t(agentLangKey) : agentLang.label;
  const guestLangLabel = guestLangKey ? t(guestLangKey) : guestLang.label;
  const durationLabel = formatCallTimer(call.duration_sec ?? 0, locale);
  const lines = (call.lines ?? []).filter((l) => l.original);

  const transcriptText = () =>
    [
      isVideo
        ? t("callLog.card.videoTitleWithContact", { name: contactName })
        : t("callLog.card.voiceTitleWithContact", { name: contactName }),
      t("callLog.txt.meta", {
        duration: durationLabel,
        agentLanguage: agentLangLabel,
        name: contactName,
        guestLanguage: guestLangLabel,
      }),
      ...(call.summary ? ["", t("callLog.txt.summary", { summary: call.summary })] : []),
      "",
      t("callLog.txt.transcriptHeading"),
      ...(lines.length
        ? lines.map((l) => {
            const speaker = l.who === "agent" ? t("callLog.agent") : contactName;
            const tr = l.translated && l.translated !== l.original ? ` ⇄ ${l.translated}` : "";
            return `${speaker}: ${l.original}${tr}`;
          })
        : [t("callLog.txt.noSpeech")]),
    ].join("\n");

  const download = () => {
    const blob = new Blob([transcriptText()], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `call-transcript-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, "-")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-w-[240px] max-w-[320px]">
      <div className="flex items-start gap-3">
        <div
          className={cn(
            "grid h-10 w-10 shrink-0 place-items-center rounded-full",
            isOwn ? "bg-primary-foreground/20" : "bg-primary/10 text-primary",
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-base font-semibold leading-tight">
            {isVideo ? t("callLog.card.videoTitle") : t("callLog.card.voiceTitle")}
          </div>
          <div className="mt-0.5 flex items-center gap-1 text-xs opacity-80">
            <span>{durationLabel}</span>
            <span aria-hidden>·</span>
            <span className="inline-flex items-center gap-0.5 truncate">
              {agentLangLabel} <ArrowLeftRight className="h-2.5 w-2.5 shrink-0" /> {guestLangLabel}
            </span>
          </div>
        </div>
      </div>

      {call.summary && <p className="mt-2 line-clamp-3 text-xs leading-relaxed ">{call.summary}</p>}

      {recordingUrl && (
        <audio
          controls
          src={recordingUrl}
          preload="metadata"
          className="mt-2 h-9 w-full"
          aria-label={t("callLog.card.recordingAriaLabel")}
        />
      )}

      {lines.length > 0 && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn(
            "mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-medium transition-colors",
            isOwn
              ? "bg-primary-foreground/15 hover:bg-primary-foreground/25"
              : "bg-primary/10 text-primary hover:bg-primary/15",
          )}
        >
          <FileText className="h-3.5 w-3.5" />
          {t("callLog.card.viewTranscript", { count: lines.length })}
        </button>
      )}

      {/* Retention has removed the content. Say so plainly rather than
          rendering an empty card that looks like the call failed to save. */}
      {(recordingPurged || transcriptPurged) && (
        <p className="mt-2 text-xs italic opacity-60">
          {recordingPurged && transcriptPurged
            ? t("callLog.card.purgedBoth")
            : recordingPurged
              ? t("callLog.card.purgedRecording")
              : t("callLog.card.purgedTranscript")}
        </p>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Icon className="h-4 w-4" />
              {isVideo
                ? t("callLog.card.videoTitleWithContact", { name: contactName })
                : t("callLog.card.voiceTitleWithContact", { name: contactName })}
            </DialogTitle>
            <DialogDescription>
              {t("callLog.dialog.meta", {
                duration: durationLabel,
                agentLanguage: agentLangLabel,
                name: contactName,
                guestLanguage: guestLangLabel,
              })}
            </DialogDescription>
          </DialogHeader>
          {call.summary && (
            <div className="rounded-control bg-muted px-3 py-2 text-base">
              <Trans
                t={t}
                i18nKey="callLog.dialog.summary"
                values={{ summary: call.summary }}
                components={{ label: <span className="font-medium" /> }}
              />
            </div>
          )}
          <div className="max-h-[50vh] space-y-2 overflow-y-auto pr-1">
            {lines.map((l, i) => {
              const fromAgent = l.who === "agent";
              return (
                <div key={i} className={cn("flex", fromAgent ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-[85%] rounded-control px-3 py-1.5 text-base",
                      fromAgent ? "bg-primary/10" : "bg-muted",
                    )}
                  >
                    <div className="font-medium uppercase text-[11px] opacity-60">
                      {fromAgent ? t("callLog.agent") : contactName}
                    </div>
                    <div>{l.original}</div>
                    {l.translated && l.translated !== l.original && (
                      <div className="mt-0.5 text-xs text-muted-foreground">{l.translated}</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={download}>
              <Download className="h-4 w-4" /> {t("callLog.dialog.downloadTxt")}
            </Button>
            <Button size="sm" onClick={() => setOpen(false)}>
              {t("common:actions.close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
