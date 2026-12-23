/**
 * The incoming-call modal.
 *
 * Mounted once in the authenticated layout, so a call rings wherever the agent
 * happens to be — dashboard, contacts, CRM — not only on the inbox page where
 * the old toast lived.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "@tanstack/react-router";
import { MessageSquare, Phone, PhoneOff, Volume2, VolumeX } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { supabase } from "@/integrations/supabase/client";
import {
  resolveContactDisplayName,
  resolveContactInitials,
  resolveContactPhoneSubtitle,
  type PartialContactLike,
} from "@/lib/inbox/contact-display";
import { useIncomingCalls, type IncomingCall } from "@/hooks/use-incoming-call-alert";

/** How long the caller has been waiting, as a live "0:07". */
function useElapsed(since: number, locale: string): string {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [since]);
  const seconds = Math.max(0, Math.floor((now - since) / 1000));
  const minFmt = new Intl.NumberFormat(locale || "en", { useGrouping: false });
  const secFmt = new Intl.NumberFormat(locale || "en", {
    minimumIntegerDigits: 2,
    useGrouping: false,
  });
  return `${minFmt.format(Math.floor(seconds / 60))}:${secFmt.format(seconds % 60)}`;
}

type CallerInfo = PartialContactLike & {
  avatar_url?: string | null;
};

/**
 * Who is calling. The alert carries a conversation id; we resolve the contact
 * linked to that conversation (via conversation -> contacts, or direct contact_id),
 * falling back to conversation metadata if no contact row is linked yet.
 */
function useCaller(conversationId: string): CallerInfo | null {
  const [caller, setCaller] = useState<CallerInfo | null>(null);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        // 1. Fetch conversation with joined contact
        const { data: conv } = await (supabase as any)
          .from("conversations")
          .select(`
            id,
            contact_id,
            channel,
            subject,
            metadata,
            contact:contacts(
              id,
              name,
              display_name,
              first_name,
              last_name,
              phone,
              whatsapp,
              email,
              avatar_url
            )
          `)
          .eq("id", conversationId)
          .maybeSingle();

        if (cancelled) return;

        let contactData: CallerInfo | null = null;

        if (conv?.contact) {
          const c = Array.isArray(conv.contact) ? conv.contact[0] : conv.contact;
          if (c) contactData = c as CallerInfo;
        }

        // 2. Fallback: if joined contact was null or failed, query contacts table directly by contact_id
        if (!contactData && conv?.contact_id) {
          const { data: directContact } = await (supabase as any)
            .from("contacts")
            .select("id, name, display_name, first_name, last_name, phone, whatsapp, email, avatar_url")
            .eq("id", conv.contact_id)
            .maybeSingle();

          if (!cancelled && directContact) {
            contactData = directContact as CallerInfo;
          }
        }

        // 3. Fallback: conversation metadata / channel info (e.g. WhatsApp sender name/phone)
        if (!contactData && conv) {
          const meta = (conv.metadata ?? {}) as Record<string, unknown>;
          const name = (meta.sender_name ?? meta.from_name ?? meta.name ?? conv.subject) as string | undefined;
          const phone = (meta.phone ?? meta.from ?? meta.sender_phone) as string | undefined;
          const avatarUrl = (meta.avatar_url ?? meta.avatar) as string | undefined;

          if (name || phone || avatarUrl) {
            contactData = {
              name,
              display_name: name,
              phone,
              avatar_url: avatarUrl,
            };
          }
        }

        if (!cancelled && contactData) {
          setCaller(contactData);
        }
      } catch (err) {
        console.error("Failed to resolve caller for conversation", conversationId, err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [conversationId]);

  return caller;
}

function IncomingCallBody({
  call,
  muted,
  onMutedChange,
  onAnswer,
  onDecline,
  onOpenConversation,
}: {
  call: IncomingCall;
  muted: boolean;
  onMutedChange: (muted: boolean) => void;
  onAnswer: () => void;
  onDecline: () => void;
  onOpenConversation: () => void;
}) {
  const { t, i18n } = useTranslation("inbox");
  const elapsed = useElapsed(call.startedAt, i18n.language || "en");
  const caller = useCaller(call.conversationId);
  const label = caller ? resolveContactDisplayName(caller) : t("incomingCall.customerFallback");
  const phoneSubtitle = caller ? resolveContactPhoneSubtitle(caller) : null;
  const initials = caller ? resolveContactInitials(caller) : "?";

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary/70" />
            <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
          </span>
          {t("incomingCall.title")}
        </DialogTitle>
        <DialogDescription>{t("incomingCall.description")}</DialogDescription>
      </DialogHeader>

      <div className="flex items-center gap-3.5 py-2">
        <Avatar className="size-14 border border-border/70 shrink-0">
          {caller?.avatar_url && (
            <AvatarImage
              src={caller.avatar_url}
              alt={label}
              className="object-cover"
            />
          )}
          <AvatarFallback className="text-base font-semibold">
            {initials}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate  font-semibold text-foreground leading-snug">{label}</p>
          <p className="text-xs text-muted-foreground mt-0.5 truncate">
            {phoneSubtitle
              ? t("incomingCall.ringingWithPhone", { phone: phoneSubtitle, elapsed })
              : t("incomingCall.ringing", { elapsed })}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="ml-auto shrink-0"
          aria-label={muted ? t("incomingCall.unmuteRingtone") : t("incomingCall.muteRingtone")}
          title={muted ? t("incomingCall.unmuteRingtone") : t("incomingCall.muteRingtone")}
          onClick={() => onMutedChange(!muted)}
        >
          {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
        </Button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="button" className="flex-1" onClick={onAnswer}>
          <Phone className="size-4" /> {t("incomingCall.answer")}
        </Button>
        <Button type="button" variant="destructive" className="flex-1" onClick={onDecline}>
          <PhoneOff className="size-4" /> {t("incomingCall.decline")}
        </Button>
      </div>
      <Button type="button" variant="outline" className="w-full" onClick={onOpenConversation}>
        <MessageSquare className="size-4" /> {t("incomingCall.openConversation")}
      </Button>
    </>
  );
}

export function IncomingCallDialog() {
  const { calls, answer, decline, dismiss, muted, setMuted } = useIncomingCalls();
  const navigate = useNavigate();
  // Two guests at once is possible; ring for the oldest and queue the rest.
  const call = calls[0];

  if (!call) return null;

  const goToInbox = (search: Record<string, string>) =>
    void navigate({ to: "/inbox", search: search as never });

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        // Closing with Escape or the backdrop is not a decline — the agent may
        // be walking to a quieter room. Stop the ring, keep the thread clean.
        if (!next) dismiss(call);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <IncomingCallBody
          call={call}
          muted={muted}
          onMutedChange={setMuted}
          onAnswer={() => {
            // The inbox answers in place when it is mounted; from any other
            // page, hand the call over through its deep link.
            if (!answer(call)) goToInbox({ call: call.conversationId });
          }}
          onDecline={() => decline(call)}
          onOpenConversation={() => {
            dismiss(call);
            goToInbox({ conversationId: call.conversationId });
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
