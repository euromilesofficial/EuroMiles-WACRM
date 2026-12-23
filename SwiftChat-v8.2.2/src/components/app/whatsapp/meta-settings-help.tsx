/**
 * In-dialog help panel for Meta WhatsApp settings.
 *
 * Concise, plain-language explanation of every field in the connect/edit
 * dialogs plus the token permissions, each with a "Where to find this" link
 * into the correct Meta surface.
 */

import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  HelpCircle,
  KeyRound,
  Target,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useTranslation } from "react-i18next";

/** Wizard step a help topic belongs to, plus the field to preselect. */
export type MetaHelpField =
  | "phoneNumberId"
  | "wabaId"
  | "businessId"
  | "accessTokenSecretName"
  | "appSecretName"
  | "verifyToken";

export interface MetaHelpTarget {
  /** Matching step in the setup wizard. */
  wizardStep: "prereq" | "webhook" | "ids" | "secrets";
  field: MetaHelpField;
}

export type MetaHelpJumpHandler = (target: MetaHelpTarget) => void;

interface HelpItem {
  field: string;
  what: string;
  where: string;
  href: string;
  target: MetaHelpTarget;
  jumpLabel?: string;
}

const FIELDS: HelpItem[] = [
  {
    field: "Phone number ID",
    what: "Meta's internal ID for the WhatsApp number that sends and receives messages. Not the phone number itself.",
    where: "Meta App Dashboard → WhatsApp → API Setup → 'Phone number ID'",
    href: "https://developers.facebook.com/apps/",
    target: { wizardStep: "ids", field: "phoneNumberId" },
  },
  {
    field: "WABA ID",
    what: "Your WhatsApp Business Account ID. It groups your numbers, templates and message limits.",
    where:
      "Meta App Dashboard → WhatsApp → API Setup, or Business Settings → Accounts → WhatsApp Accounts",
    href: "https://business.facebook.com/settings/whatsapp-business-accounts",
    target: { wizardStep: "ids", field: "wabaId" },
  },
  {
    field: "Business ID",
    what: "Optional. Your Meta Business portfolio ID — useful when you manage several businesses.",
    where: "Business Settings → Business Info → 'Business ID'",
    href: "https://business.facebook.com/settings/info",
    target: { wizardStep: "ids", field: "businessId" },
  },
  {
    field: "Access token name",
    what: "The name of the secret in Cloud → Secrets that stores your permanent System User token. Never the token itself.",
    where: "Business Settings → Users → System Users → Generate new token",
    href: "https://business.facebook.com/settings/system-users",
    target: { wizardStep: "secrets", field: "accessTokenSecretName" },
  },
  {
    field: "App secret name",
    what: "The name of the secret holding your Meta App Secret. Used to verify that incoming webhooks really come from Meta.",
    where: "Meta App Dashboard → Settings → Basic → 'App secret' → Show",
    href: "https://developers.facebook.com/apps/",
    target: { wizardStep: "secrets", field: "appSecretName" },
  },
  {
    field: "Verify token",
    what: "A random password you choose. Meta echoes it back once when it first calls your webhook URL — it must match on both sides.",
    where: "Meta App Dashboard → WhatsApp → Configuration → Webhook → Edit",
    href: "https://developers.facebook.com/apps/",
    target: { wizardStep: "webhook", field: "verifyToken" },
  },
];

const PERMISSIONS: HelpItem[] = [
  {
    field: "whatsapp_business_messaging",
    what: "Lets the platform send and receive messages and media on your number.",
    where: "Business Settings → System Users → Generate new token → permissions list",
    href: "https://business.facebook.com/settings/system-users",
    target: { wizardStep: "secrets", field: "accessTokenSecretName" },
    jumpLabel: "Go to token step",
  },
  {
    field: "whatsapp_business_management",
    what: "Lets the platform read and manage your WABA: templates, phone numbers, business profile and webhook subscriptions.",
    where: "Business Settings → System Users → Generate new token → permissions list",
    href: "https://business.facebook.com/settings/system-users",
    target: { wizardStep: "secrets", field: "accessTokenSecretName" },
    jumpLabel: "Go to token step",
  },
  {
    field: "business_management",
    what: "Optional. Only needed if you also want the platform to read your business portfolio assets.",
    where: "Business Settings → System Users → Generate new token → permissions list",
    href: "https://business.facebook.com/settings/system-users",
    target: { wizardStep: "secrets", field: "accessTokenSecretName" },
    jumpLabel: "Go to token step",
  },
];

function HelpRow({ item, onJump }: { item: HelpItem; onJump?: MetaHelpJumpHandler }) {
  const { t } = useTranslation("whatsapp");
  return (
    <div className="py-2.5 first:pt-0 last:pb-0 space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium text-foreground text-xs">{item.field}</p>
        <div className="flex items-center gap-2 shrink-0">
          <a
            href={item.href}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1 text-[11.5px] font-medium text-primary hover:underline"
          >
            {t("helpRow.whereToFindThis")}
            <ExternalLink className="w-3 h-3" />
          </a>
          {onJump && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="gap-1 text-[11px]"
              onClick={() => onJump(item.target)}
            >
              <Target className="w-3 h-3" />
              {item.jumpLabel ?? "Take me to this field"}
            </Button>
          )}
        </div>
      </div>
      <p className="text-muted-foreground text-xs leading-relaxed">{item.what}</p>
      <p className="text-[11.5px] text-muted-foreground/85 font-mono leading-snug">{item.where}</p>
    </div>
  );
}

export function MetaSettingsHelpPanel({
  defaultOpen = false,
  onJump,
}: {
  defaultOpen?: boolean;
  /** When provided, each topic gets a one-click jump to the matching field/step. */
  onJump?: MetaHelpJumpHandler;
}) {
  const { t } = useTranslation("whatsapp");
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="overflow-hidden rounded-[10px] border border-[var(--hairline)] bg-[var(--bg-layer-1)]/35">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 px-3.5 py-2.5 text-base font-medium text-foreground hover:bg-[var(--bg-row-hover)] transition-colors"
      >
        {open ? (
          <ChevronDown className="w-4 h-4 shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 shrink-0" />
        )}
        <HelpCircle className="w-4 h-4 shrink-0 text-muted-foreground" />
        <span className="truncate">{t("metaSettingsHelpPanel.helpWhatEachMetaSetting")}</span>
        {!open && (
          <Badge variant="outline" size="xs" className="ml-auto shrink-0 text-[11px]">
            {FIELDS.length + PERMISSIONS.length} {t("metaSettingsHelpPanel.topics")}
          </Badge>
        )}
      </button>

      {open && (
        <div className="divide-y divide-[var(--hairline)] border-t border-[var(--hairline)] bg-[var(--bg-layer-2)]/50 px-3.5 py-3 text-xs">
          {FIELDS.map((item) => (
            <HelpRow key={item.field} item={item} onJump={onJump} />
          ))}

          <div className="pt-3 space-y-2.5">
            <p className="flex items-center gap-2 font-medium text-foreground">
              <KeyRound className="w-3.5 h-3.5 shrink-0" />
              {t("metaSettingsHelpPanel.tokenPermissions")}
            </p>
            <div className="divide-y divide-[var(--hairline)]">
              {PERMISSIONS.map((item) => (
                <HelpRow key={item.field} item={item} onJump={onJump} />
              ))}
            </div>
            <p className="text-[11.5px] text-muted-foreground pt-1">
              {t("metaSettingsHelpPanel.noPermissionsShownWhenGenerating")}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/** DOM id convention shared by the dialogs and the setup wizard. */
export const metaFieldId = (field: MetaHelpField) => `meta-field-${field}`;

/** Focus + highlight the input matching a help topic, if it is on screen. */
export function focusMetaField(field: MetaHelpField) {
  if (typeof document === "undefined") return false;
  const el = document.getElementById(metaFieldId(field)) as HTMLInputElement | null;
  if (!el) return false;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.focus();
  el.select?.();
  return true;
}
