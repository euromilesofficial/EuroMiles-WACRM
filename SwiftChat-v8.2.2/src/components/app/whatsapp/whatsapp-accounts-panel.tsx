import { confirmDialog } from "@/components/ui/confirm-dialog-host";
/**
 * WhatsApp Business Account management panel.
 *
 * Multi-account, multi-tenant: lists every `channel_accounts` row in the
 * current workspace, plus quick actions to connect, verify, edit the
 * business profile, disconnect, or remove.
 */

import { useEffect, useMemo, useState } from "react";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import {
  BadgeCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Loader2,
  Phone,
  Plug,
  PlugZap,
  RefreshCw,
  Settings2,
  ShieldAlert,
  Sparkles,
  Star,
  Trash2,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  useChannelAccounts,
  useConnectChannelAccount,
  useUpdateChannelAccount,
  useDisconnectChannelAccount,
  useDeleteChannelAccount,
  useTestChannelAccount,
  useFetchBusinessProfile,
  useUpdateBusinessProfile,
  type ChannelAccountRow,
  type ConnectInput,
} from "@/hooks/use-channel-accounts";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { WhatsAppSetupWizard } from "@/components/app/whatsapp/whatsapp-setup-wizard";
import { toast } from "sonner";
import {
  MetaSettingsHelpPanel,
  focusMetaField,
  metaFieldId,
  type MetaHelpTarget,
} from "@/components/app/whatsapp/meta-settings-help";
import {
  useSecretNameValidation,
  SecretValidationAlert,
} from "@/components/app/whatsapp/secret-name-validation";
import { SelectMenu } from "@/components/ui/select-menu";
import { useTranslation } from "react-i18next";

const STATUS_STYLE: Record<
  ChannelAccountRow["status"],
  { label: string; className: string; icon: typeof CheckCircle2 }
> = {
  connected: {
    label: "Connected",
    className: "bg-(--brand-soft) text-success border-success/30",
    icon: CheckCircle2,
  },
  pending: {
    label: "Pending",
    className: "bg-warning/10 text-warning border-warning/30",
    icon: Loader2,
  },
  disconnected: {
    label: "Disconnected",
    className: "bg-muted text-muted-foreground border-border",
    icon: Plug,
  },
  error: {
    label: "Error",
    className: "bg-destructive/10 text-destructive border-destructive/30",
    icon: CircleAlert,
  },
  suspended: {
    label: "Suspended",
    className: "bg-destructive/10 text-destructive border-destructive/30",
    icon: ShieldAlert,
  },
};

const VERTICALS: Array<{ value: string; label: string }> = [
  { value: "OTHER", label: "Other" },
  { value: "UNDEFINED", label: "Not specified" },
  { value: "AUTO", label: "Automotive" },
  { value: "BEAUTY", label: "Beauty, spa & salon" },
  { value: "APPAREL", label: "Clothing & apparel" },
  { value: "EDU", label: "Education" },
  { value: "ENTERTAIN", label: "Entertainment" },
  { value: "EVENT_PLAN", label: "Event planning" },
  { value: "FINANCE", label: "Finance & banking" },
  { value: "GROCERY", label: "Food & grocery" },
  { value: "GOVT", label: "Public service" },
  { value: "HOTEL", label: "Hotel & lodging" },
  { value: "HEALTH", label: "Medical & health" },
  { value: "NONPROFIT", label: "Non-profit" },
  { value: "PROF_SERVICES", label: "Professional services" },
  { value: "RETAIL", label: "Shopping & retail" },
  { value: "TRAVEL", label: "Travel & transport" },
  { value: "RESTAURANT", label: "Restaurant" },
  { value: "NOT_A_BIZ", label: "Not a business" },
];

export function WhatsAppAccountsPanel() {
  const { t: tx } = useTranslation("whatsapp");
  const { data: workspace } = useCurrentWorkspace();
  const workspaceId = workspace?.id;
  const { data, isLoading } = useChannelAccounts(workspaceId);
  const [connectOpen, setConnectOpen] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);

  const accounts = useMemo(
    () => (data?.accounts ?? []) as unknown as ChannelAccountRow[],
    [data?.accounts],
  );

  return (
    <div className="space-y-5">
      <header className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-bold text-xl">
            {tx("whatsAppAccountsPanel.whatsappBusinessAccounts")}
          </h2>
          <p className="text-base text-muted-foreground mt-0.5">
            {tx("whatsAppAccountsPanel.connectMetaWhatsappCloudApi")}
          </p>
        </div>
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          <Dialog open={wizardOpen} onOpenChange={setWizardOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="gap-1.5 rounded-full" disabled={!workspaceId}>
                <Sparkles className="w-4 h-4" /> {tx("whatsAppAccountsPanel.setupWizard")}
              </Button>
            </DialogTrigger>
            <WhatsAppSetupWizard workspaceId={workspaceId} onDone={() => setWizardOpen(false)} />
          </Dialog>
          <Dialog open={connectOpen} onOpenChange={setConnectOpen}>
            <DialogTrigger asChild>
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 rounded-full"
                disabled={!workspaceId}
              >
                <PlugZap className="w-4 h-4" /> {tx("whatsAppAccountsPanel.manualConnect")}
              </Button>
            </DialogTrigger>
            <ConnectDialog workspaceId={workspaceId} onDone={() => setConnectOpen(false)} />
          </Dialog>
        </div>
      </header>

      <Alert className="py-2.5 px-3.5">
        <ShieldAlert className="w-4 h-4" />
        <AlertTitle className="text-xs font-semibold">
          {tx("whatsAppAccountsPanel.secureTokenHandling")}
        </AlertTitle>
        <AlertDescription className="text-xs">
          {tx("whatsAppAccountsPanel.accessTokensAreNeverStored")}{" "}
          <span className="font-mono">{tx("whatsAppAccountsPanel.cloudSecrets")}</span>{" "}
          {tx("whatsAppAccountsPanel.beforeVerifying")}
        </AlertDescription>
      </Alert>

      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : accounts.length === 0 ? (
        <div className="rounded-control border border-dashed border-border p-10 text-center">
          <Plug className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
          <p className="text-base font-semibold">
            {tx("whatsAppAccountsPanel.noWhatsappAccountsConnected")}
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            {tx("whatsAppAccountsPanel.connectYourFirstMetaBusiness")}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {accounts.map((a) => (
            <AccountCard key={a.id} account={a} workspaceId={workspaceId} />
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function AccountCard({
  account,
  workspaceId,
}: {
  account: ChannelAccountRow;
  workspaceId: string | undefined;
}) {
  const { t: tx } = useTranslation("whatsapp");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const formatZoned = useZonedDateFormatter();

  const test = useTestChannelAccount(workspaceId);
  const disconnect = useDisconnectChannelAccount(workspaceId);
  const remove = useDeleteChannelAccount(workspaceId);
  const style = STATUS_STYLE[account.status];
  const StatusIcon = style.icon;

  const meta = account.metadata ?? {};
  const verifiedName = (meta as { verified_name?: string }).verified_name;
  const codeVerification = (meta as { code_verification_status?: string }).code_verification_status;
  const qualityRating = (meta as { quality_rating?: string }).quality_rating;
  const throughput = (meta as { throughput?: { level?: string } }).throughput?.level;
  const tokenExpiresAt = (meta as { token_expires_at?: string | null }).token_expires_at;
  const tokenScopes = (meta as { token_scopes?: string[] | null }).token_scopes;

  const publicOrigin =
    typeof window !== "undefined" ? window.location.origin : "https://your-domain.com";
  const webhookUrl = `${publicOrigin}/api/public/webhooks/whatsapp`;

  return (
    <div className="layer-2">
      <div className="p-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-medium text-base truncate">{account.display_name}</span>
            {account.is_default && <Star className="w-3.5 h-3.5 text-warning fill-warning/40" />}
            <Badge variant="outline" className={`text-xs gap-1 ${style.className}`}>
              <StatusIcon
                className={`w-3 h-3 ${account.status === "pending" ? "animate-spin" : ""}`}
              />
              {style.label}
            </Badge>
            {verifiedName && (
              <Badge variant="outline" className="text-xs gap-1">
                <BadgeCheck className="w-3 h-3" /> {verifiedName}
              </Badge>
            )}
          </div>
          <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Phone className="w-3 h-3" /> {account.phone_number ?? "—"}
            </span>
            <span>
              {tx("accountCard.waba")}{" "}
              <span className="font-mono">{truncate(account.waba_id, 14)}</span>
            </span>
            <span>
              {tx("accountCard.phoneId")}{" "}
              <span className="font-mono">{truncate(account.phone_number_id, 14)}</span>
            </span>
            <span>
              {tx("accountCard.tokenSecret")}{" "}
              <span className="font-mono">{account.access_token_secret_name ?? "—"}</span>
            </span>
          </div>
          {account.status_reason && (
            <p className="mt-2 text-xs text-destructive">{account.status_reason}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 rounded-full"
            onClick={() => test.mutate(account.id)}
            disabled={test.isPending}
          >
            {test.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            {tx("accountCard.verify")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 rounded-full"
            onClick={() => setProfileOpen(true)}
          >
            <Zap className="w-3.5 h-3.5" /> {tx("accountCard.profile")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 rounded-full"
            onClick={() => setEditing(true)}
          >
            <Settings2 className="w-3.5 h-3.5" /> {tx("accountCard.edit")}
          </Button>
          <Button
            size="iconSM"
            variant="ghost"
            onClick={() => setOpen((v) => !v)}
            className="rounded-full"
          >
            {open ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
          </Button>
        </div>
      </div>

      {open && (
        <div className="border-t border-border p-4 grid gap-3 md:grid-cols-2 text-xs">
          <DetailRow label={tx("accountCard.codeVerification")} value={codeVerification ?? "—"} />
          <DetailRow label={tx("accountCard.qualityRating")} value={qualityRating ?? "—"} />
          <DetailRow label={tx("accountCard.throughput")} value={throughput ?? "—"} />
          <DetailRow
            label={tx("accountCard.tokenExpires")}
            value={
              tokenExpiresAt
                ? formatZoned(new Date(tokenExpiresAt), { dateStyle: "medium", timeStyle: "short" })
                : "System user (long-lived)"
            }
          />
          <DetailRow label={tx("accountCard.tokenScopes")} value={tokenScopes?.join(", ") ?? "—"} />
          <DetailRow
            label={tx("accountCard.lastVerified")}
            value={
              account.last_verified_at
                ? formatZoned(new Date(account.last_verified_at), {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })
                : "Never"
            }
          />
          <div className="md:col-span-2">
            <Label className="text-xs">{tx("accountCard.webhookUrlPasteIntoMeta")}</Label>
            <Input readOnly value={webhookUrl} className="mt-1 font-mono text-xs" />
            <Label className="text-xs mt-3 block">{tx("accountCard.verifyToken")}</Label>
            <Input readOnly value={account.verify_token ?? ""} className="mt-1 font-mono text-xs" />
          </div>
          <Separator className="md:col-span-2" />
          <div className="md:col-span-2 flex items-center justify-between">
            <div className="text-muted-foreground">
              {tx("accountCard.created")}{" "}
              {formatZoned(new Date(account.created_at), { dateStyle: "medium" })}
            </div>
            <div className="flex gap-2">
              {account.status !== "disconnected" && (
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-full"
                  onClick={() => disconnect.mutate(account.id)}
                  disabled={disconnect.isPending}
                >
                  {tx("accountCard.disconnect")}
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                className="rounded-full text-destructive hover:text-destructive"
                onClick={async () => {
                  if (
                    await confirmDialog(
                      "Permanently remove this WhatsApp account? Message history stays intact.",
                    )
                  ) {
                    remove.mutate(account.id);
                  }
                }}
                disabled={remove.isPending}
              >
                <Trash2 className="w-3.5 h-3.5 " /> {tx("accountCard.remove")}
              </Button>
            </div>
          </div>
        </div>
      )}

      {editing && (
        <EditDialog account={account} workspaceId={workspaceId} onClose={() => setEditing(false)} />
      )}
      {profileOpen && (
        <BusinessProfileDialog
          account={account}
          workspaceId={workspaceId}
          onClose={() => setProfileOpen(false)}
        />
      )}
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-muted-foreground  text-xs">{label}</div>
      <div className="mt-0.5 font-medium text-foreground break-words">{value}</div>
    </div>
  );
}

function truncate(v: string | null, n = 14): string {
  if (!v) return "—";
  return v.length <= n ? v : `${v.slice(0, n - 2)}`;
}

// ---------------------------------------------------------------------------
// Connect dialog
// ---------------------------------------------------------------------------

function ConnectDialog({
  workspaceId,
  onDone,
}: {
  workspaceId: string | undefined;
  onDone: () => void;
}) {
  const { t: tx } = useTranslation("whatsapp");
  const connect = useConnectChannelAccount(workspaceId);
  const [form, setForm] = useState<Omit<ConnectInput, "workspaceId">>({
    displayName: "",
    phoneNumber: "",
    phoneNumberId: "",
    wabaId: "",
    businessId: "",
    accessTokenSecretName: "WHATSAPP_ACCESS_TOKEN",
    appSecretName: "WHATSAPP_APP_SECRET",
    verifyToken: generateVerifyToken(),
    isDefault: false,
  });

  const secretValidation = useSecretNameValidation(workspaceId, [
    { name: form.accessTokenSecretName, severity: "required" as const },
    ...(form.appSecretName ? [{ name: form.appSecretName, severity: "recommended" as const }] : []),
  ]);

  const submit = () => {
    if (!workspaceId) return;
    if (secretValidation.missingRequired.length > 0) return;
    connect.mutate({ ...form, workspaceId }, { onSuccess: onDone });
  };

  return (
    <DialogContent className="w-[calc(100vw-2rem)] max-w-xl min-w-0 max-h-[85vh] flex flex-col gap-0 overflow-hidden p-0 sm:p-0">
      <DialogHeader className="shrink-0 border-b border-[var(--hairline)] px-6 pt-5 pb-4">
        <DialogTitle>{tx("connectDialog.connectWhatsappBusinessAccount")}</DialogTitle>
        <DialogDescription>{tx("connectDialog.enterYourMetaPhoneNumber")}</DialogDescription>
      </DialogHeader>
      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4">
        <div className="grid min-w-0 gap-3.5">
          <FormField label={tx("connectDialog.displayName")} required>
            <Input
              value={form.displayName}
              onChange={(e) => setForm({ ...form, displayName: e.target.value })}
              placeholder={tx("connectDialog.supportEu")}
            />
          </FormField>
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField
              label={tx("connectDialog.phoneNumber")}
              hint={tx("connectDialog.withCountryCode")}
            >
              <Input
                value={form.phoneNumber ?? ""}
                onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                placeholder="+14155551234"
              />
            </FormField>
            <FormField
              label={tx("connectDialog.phoneNumberId")}
              required
              hint={tx("connectDialog.fromMetaPhoneNumberId")}
            >
              <Input
                id={metaFieldId("phoneNumberId")}
                value={form.phoneNumberId}
                onChange={(e) => setForm({ ...form, phoneNumberId: e.target.value })}
                placeholder="102290129340398"
              />
            </FormField>
          </div>
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label={tx("connectDialog.wabaId")} required>
              <Input
                id={metaFieldId("wabaId")}
                value={form.wabaId}
                onChange={(e) => setForm({ ...form, wabaId: e.target.value })}
                placeholder="105954999999999"
              />
            </FormField>
            <FormField label={tx("connectDialog.businessId")}>
              <Input
                id={metaFieldId("businessId")}
                value={form.businessId ?? ""}
                onChange={(e) => setForm({ ...form, businessId: e.target.value })}
                placeholder={tx("connectDialog.optional")}
              />
            </FormField>
          </div>
          <Separator />
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField
              label={tx("connectDialog.accessTokenSecretName")}
              required
              hint={tx("connectDialog.uppercaseUnderscores")}
            >
              <Input
                id={metaFieldId("accessTokenSecretName")}
                value={form.accessTokenSecretName}
                onChange={(e) =>
                  setForm({ ...form, accessTokenSecretName: e.target.value.toUpperCase() })
                }
                className="font-mono"
              />
            </FormField>
            <FormField
              label={tx("connectDialog.appSecretName")}
              hint={tx("connectDialog.forWebhookSignature")}
            >
              <Input
                id={metaFieldId("appSecretName")}
                value={form.appSecretName ?? ""}
                onChange={(e) => setForm({ ...form, appSecretName: e.target.value.toUpperCase() })}
                className="font-mono"
              />
            </FormField>
          </div>
          <SecretValidationAlert validation={secretValidation} />
          <MetaSettingsHelpPanel onJump={(t: MetaHelpTarget) => focusMetaField(t.field)} />
          <FormField
            label={tx("connectDialog.verifyToken")}
            hint={tx("connectDialog.pasteIntoMetaAppWebhooks")}
          >
            <div className="flex min-w-0 items-center gap-2">
              <Input
                id={metaFieldId("verifyToken")}
                value={form.verifyToken}
                onChange={(e) => setForm({ ...form, verifyToken: e.target.value })}
                className="min-w-0 flex-1 font-mono"
              />
              <Button
                type="button"
                variant="outline"
                size="default"
                className="shrink-0 gap-1.5"
                aria-label={tx("whatsAppSetupWizard.regenerate")}
                title={tx("whatsAppSetupWizard.regenerate")}
                onClick={() => setForm({ ...form, verifyToken: generateVerifyToken() })}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {tx("whatsAppSetupWizard.regenerate")}
              </Button>
            </div>
          </FormField>
          <label className="flex items-center gap-2 text-base">
            <Switch
              checked={form.isDefault ?? false}
              onCheckedChange={(v) => setForm({ ...form, isDefault: v })}
            />
            {tx("connectDialog.setAsDefaultAccountFor")}
          </label>
        </div>
      </div>
      <DialogFooter className="shrink-0 border-t border-[var(--hairline)] bg-[var(--bg-layer-2)]/40 px-6 py-4">
        <Button variant="ghost" onClick={onDone}>
          {tx("connectDialog.cancel")}
        </Button>
        <Button
          onClick={submit}
          disabled={
            connect.isPending ||
            !form.displayName ||
            !form.phoneNumberId ||
            !form.wabaId ||
            !form.verifyToken ||
            secretValidation.isChecking ||
            secretValidation.missingRequired.length > 0
          }
        >
          {connect.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
          {tx("connectDialog.connect")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function generateVerifyToken() {
  const bytes = new Uint8Array(24);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// ---------------------------------------------------------------------------
// Edit dialog
// ---------------------------------------------------------------------------

function EditDialog({
  account,
  workspaceId,
  onClose,
}: {
  account: ChannelAccountRow;
  workspaceId: string | undefined;
  onClose: () => void;
}) {
  const { t: tx } = useTranslation("whatsapp");
  const update = useUpdateChannelAccount(workspaceId);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [displayName, setDisplayName] = useState(account.display_name);
  const [tokenName, setTokenName] = useState(
    account.access_token_secret_name ?? "WHATSAPP_ACCESS_TOKEN",
  );
  const [appSecretName, setAppSecretName] = useState(
    account.app_secret_name ?? "WHATSAPP_APP_SECRET",
  );
  const [verifyToken, setVerifyToken] = useState(account.verify_token ?? "");
  const [isDefault, setIsDefault] = useState(account.is_default);

  const secretValidation = useSecretNameValidation(workspaceId, [
    { name: tokenName, severity: "required" as const },
    ...(appSecretName ? [{ name: appSecretName, severity: "recommended" as const }] : []),
  ]);

  const submit = () => {
    if (secretValidation.missingRequired.length > 0) {
      setShowAdvanced(true);
      return;
    }
    update.mutate(
      {
        id: account.id,
        displayName,
        accessTokenSecretName: tokenName.toUpperCase(),
        appSecretName: appSecretName.toUpperCase() || null,
        verifyToken,
        isDefault,
      },
      { onSuccess: onClose },
    );
  };

  const usingDefaults =
    tokenName === "WHATSAPP_ACCESS_TOKEN" &&
    (appSecretName === "WHATSAPP_APP_SECRET" || !appSecretName);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[calc(100vw-2rem)] max-w-xl min-w-0 max-h-[85vh] flex flex-col gap-0 overflow-hidden p-0 sm:p-0">
        <DialogHeader className="shrink-0 border-b border-[var(--hairline)] px-6 pt-5 pb-4">
          <DialogTitle>{tx("editDialog.editWhatsappAccount")}</DialogTitle>
          <DialogDescription>{tx("editDialog.giveThisPhoneNumberA")}</DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4">
          <div className="grid min-w-0 gap-4">
            <FormField
              label={tx("editDialog.displayName")}
              hint={tx("editDialog.onlyShownInsideThePlatform")}
            >
              <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </FormField>

            <label className="flex items-center gap-2 text-base">
              <Switch checked={isDefault} onCheckedChange={setIsDefault} />
              {tx("editDialog.defaultAccountForThisWorkspace")}
            </label>

            <Separator />

            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex items-center gap-2 text-base font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              {showAdvanced ? (
                <ChevronDown className="w-4 h-4 shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 shrink-0" />
              )}
              <span>{tx("editDialog.advancedMetaConnectionSettings")}</span>
              {usingDefaults && !showAdvanced && (
                <Badge variant="outline" size="xs" className="ml-1 text-[11px]">
                  {tx("editDialog.usingDefaults")}
                </Badge>
              )}
            </button>

            {showAdvanced && (
              <div className="grid min-w-0 gap-3.5 rounded-[10px] border border-[var(--hairline)] bg-[var(--bg-layer-1)]/45 p-3.5">
                <div className="flex items-start gap-2.5 rounded-[8px] border border-[var(--hairline)] bg-[var(--bg-layer-2)] px-3 py-2.5 text-xs">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--brand-primary)]" />
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-semibold text-foreground">{tx("editDialog.whatAreThese")}</p>
                    <p className="text-muted-foreground leading-relaxed">
                      {tx("editDialog.theseAre")} <strong>{tx("editDialog.not")}</strong>{" "}
                      {tx("editDialog.yourActualPasswordsTheFirst")}{" "}
                      <em>{tx("editDialog.names")}</em> {tx("editDialog.ofSecretsStoredSafelyIn")}
                    </p>
                  </div>
                </div>

                <FormField
                  label={tx("editDialog.text1AccessTokenName")}
                  hint={tx("editDialog.nameOfTheSecretHolding")}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Input
                      id={metaFieldId("accessTokenSecretName")}
                      value={tokenName}
                      onChange={(e) => setTokenName(e.target.value.toUpperCase())}
                      className="min-w-0 flex-1 font-mono"
                      placeholder="WHATSAPP_ACCESS_TOKEN"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="default"
                      className="shrink-0"
                      onClick={() => setTokenName("WHATSAPP_ACCESS_TOKEN")}
                    >
                      {tx("editDialog.default")}
                    </Button>
                  </div>
                </FormField>

                <FormField
                  label={tx("editDialog.text2AppSecretName")}
                  hint={tx("editDialog.nameOfTheSecretHolding2")}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Input
                      id={metaFieldId("appSecretName")}
                      value={appSecretName}
                      onChange={(e) => setAppSecretName(e.target.value.toUpperCase())}
                      className="min-w-0 flex-1 font-mono"
                      placeholder="WHATSAPP_APP_SECRET"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="default"
                      className="shrink-0"
                      onClick={() => setAppSecretName("WHATSAPP_APP_SECRET")}
                    >
                      {tx("editDialog.default")}
                    </Button>
                  </div>
                </FormField>

                <FormField
                  label={tx("editDialog.text3VerifyToken")}
                  hint={tx("editDialog.aRandomPasswordYouPaste")}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Input
                      id={metaFieldId("verifyToken")}
                      value={verifyToken}
                      onChange={(e) => setVerifyToken(e.target.value)}
                      className="min-w-0 flex-1 font-mono"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="default"
                      className="shrink-0 gap-1.5"
                      aria-label={tx("whatsAppSetupWizard.regenerate")}
                      title={tx("whatsAppSetupWizard.regenerate")}
                      onClick={() => setVerifyToken(generateVerifyToken())}
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      {tx("whatsAppSetupWizard.regenerate")}
                    </Button>
                  </div>
                </FormField>
              </div>
            )}

            <SecretValidationAlert validation={secretValidation} />
            <MetaSettingsHelpPanel
              onJump={(t: MetaHelpTarget) => {
                setShowAdvanced(true);
                requestAnimationFrame(() => {
                  if (!focusMetaField(t.field)) {
                    toast.info(
                      "That field is set up in the connection wizard's step: " + t.wizardStep,
                    );
                  }
                });
              }}
            />
          </div>
        </div>

        <DialogFooter className="shrink-0 border-t border-[var(--hairline)] bg-[var(--bg-layer-2)]/40 px-6 py-4">
          <Button variant="ghost" onClick={onClose}>
            {tx("editDialog.cancel")}
          </Button>
          <Button
            onClick={submit}
            disabled={
              update.isPending ||
              secretValidation.isChecking ||
              secretValidation.missingRequired.length > 0
            }
          >
            {update.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
            {tx("editDialog.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Business profile dialog
// ---------------------------------------------------------------------------

function BusinessProfileDialog({
  account,
  workspaceId,
  onClose,
}: {
  account: ChannelAccountRow;
  workspaceId: string | undefined;
  onClose: () => void;
}) {
  const { t: tx } = useTranslation("whatsapp");
  const fetchProfile = useFetchBusinessProfile();
  const update = useUpdateBusinessProfile(workspaceId);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<{
    fieldLabel: string;
    fix: string;
    raw: string;
  } | null>(null);
  const [saveDiagnosis, setSaveDiagnosis] = useState<{
    fieldLabel: string;
    where: string;
    fix: string;
    raw: string;
  } | null>(null);
  const [platformType, setPlatformType] = useState<string | null>(
    (account.metadata?.platform_type as string | undefined) ?? null,
  );
  const [about, setAbout] = useState("");
  const [description, setDescription] = useState("");
  const [address, setAddress] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [vertical, setVertical] = useState("OTHER");
  const [pictureUrl, setPictureUrl] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const load = async () => {
    setLoadError(null);
    setSaveDiagnosis(null);
    try {
      const res = await fetchProfile.mutateAsync(account.id);
      if (res.platformType) setPlatformType(res.platformType);
      if ("ok" in res && !res.ok && res.diagnosis) {
        setLoadError(res.diagnosis);
      }
      const p = res.profile;
      if (p) {
        setAbout(p.about ?? "");
        setDescription(p.description ?? "");
        setAddress(p.address ?? "");
        setEmail(p.email ?? "");
        setWebsite(p.websites?.[0] ?? "");
        setVertical(p.vertical ?? "OTHER");
        setPictureUrl(p.profile_picture_url ?? null);
      }
      setLoaded(true);
    } catch (err) {
      setLoadError({
        fieldLabel: "Profile fetch failed",
        fix: "Check your Meta token secret and phone number ID.",
        raw: err instanceof Error ? err.message : String(err),
      });
      setLoaded(true);
    }
  };

  useEffect(() => {
    void load();
    // Auto-load current Meta Business profile when opening dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.id]);

  const submit = () => {
    setValidationError(null);
    setSaveDiagnosis(null);

    const trimmedEmail = email.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setValidationError("Enter a valid email address.");
      return;
    }

    const rawWeb = website.trim();
    const normalizedWebsite =
      rawWeb && !/^https?:\/\//i.test(rawWeb) ? `https://${rawWeb}` : rawWeb;
    if (normalizedWebsite) {
      try {
        new URL(normalizedWebsite);
      } catch {
        setValidationError("Enter a valid website URL (e.g. https://example.com).");
        return;
      }
    }

    update.mutate(
      {
        id: account.id,
        about: about.trim(),
        description: description.trim(),
        address: address.trim(),
        email: trimmedEmail,
        websites: normalizedWebsite ? [normalizedWebsite] : [],
        vertical,
      },
      {
        onSuccess: (res) => {
          if (res && "ok" in res && res.ok) {
            onClose();
            return;
          }
          if (res && "platformType" in res && res.platformType) {
            setPlatformType(res.platformType);
          }
          if (res && "diagnosis" in res && res.diagnosis) {
            setSaveDiagnosis(res.diagnosis);
          }
        },
      },
    );
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg max-h-[85vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>{tx("businessProfileDialog.businessProfile")}</DialogTitle>
          <DialogDescription>
            {tx("businessProfileDialog.editingTheWhatsappBusinessProfile")}
          </DialogDescription>
        </DialogHeader>
        {!loaded ? (
          <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
            <span>Loading current Meta profile…</span>
          </div>
        ) : (
          <div className="grid gap-3 py-2 flex-1 min-h-0 overflow-y-auto pr-1">
            {platformType?.toUpperCase() === "SMB" && (
              <Alert>
                <ShieldAlert className="w-4 h-4" />
                <AlertTitle className="text-xs font-semibold">
                  WhatsApp Business App Coexistence detected
                </AlertTitle>
                <AlertDescription className="text-xs">
                  Numbers linked from the mobile WhatsApp Business app (platform_type: SMB) may
                  restrict profile writes via Cloud API. If saving returns (#200), update your
                  profile in the WhatsApp Business app or Meta WhatsApp Manager.
                </AlertDescription>
              </Alert>
            )}

            {loadError && (
              <Alert variant="destructive">
                <CircleAlert className="w-4 h-4" />
                <AlertTitle className="text-xs font-semibold">{loadError.fieldLabel}</AlertTitle>
                <AlertDescription className="text-xs space-y-1">
                  <p>{loadError.fix}</p>
                  <p className="font-mono text-[11px] opacity-80">{loadError.raw}</p>
                </AlertDescription>
              </Alert>
            )}

            {saveDiagnosis && (
              <Alert variant="destructive">
                <ShieldAlert className="w-4 h-4" />
                <AlertTitle className="text-xs font-semibold">
                  {saveDiagnosis.fieldLabel}
                </AlertTitle>
                <AlertDescription className="text-xs space-y-1.5">
                  <p>{saveDiagnosis.fix}</p>
                  <div className="flex flex-wrap gap-3 pt-0.5">
                    <a
                      href="https://business.facebook.com/settings/system-users"
                      target="_blank"
                      rel="noreferrer noopener"
                      className="underline font-medium"
                    >
                      Open Meta System Users
                    </a>
                    <a
                      href="https://business.facebook.com/wa/manage/phone-numbers/"
                      target="_blank"
                      rel="noreferrer noopener"
                      className="underline font-medium"
                    >
                      Open WhatsApp Manager
                    </a>
                  </div>
                  <p className="font-mono text-[11px] opacity-80">{saveDiagnosis.raw}</p>
                </AlertDescription>
              </Alert>
            )}

            {validationError && (
              <Alert variant="destructive">
                <CircleAlert className="w-4 h-4" />
                <AlertDescription className="text-xs">{validationError}</AlertDescription>
              </Alert>
            )}

            {pictureUrl && (
              <div className="flex items-center gap-3">
                <img
                  src={pictureUrl}
                  alt={tx("businessProfileDialog.profile")}
                  className="w-16 h-16 rounded-full border border-border object-cover shrink-0"
                />
                <span className="text-xs text-muted-foreground">
                  {tx("businessProfileDialog.profilePictureIsManagedBy")}
                </span>
              </div>
            )}
            <FormField label={tx("businessProfileDialog.aboutMax139Chars")}>
              <Input value={about} onChange={(e) => setAbout(e.target.value)} maxLength={139} />
            </FormField>
            <FormField label={tx("businessProfileDialog.description")}>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={512}
                rows={3}
              />
            </FormField>
            <FormField label={tx("businessProfileDialog.address")}>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={256} />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label={tx("businessProfileDialog.email")}>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </FormField>
              <FormField label={tx("businessProfileDialog.website")}>
                <Input
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://"
                />
              </FormField>
            </div>
            <FormField label={tx("businessProfileDialog.category")}>
              <SelectMenu
                value={vertical}
                contentClassName="max-h-52"
                onChange={(e) => setVertical(e.target.value)}
                className="h-9 text-base w-full"
              >
                {VERTICALS.map((v) => (
                  <option key={v.value} value={v.value}>
                    {v.label}
                  </option>
                ))}
              </SelectMenu>
            </FormField>
          </div>
        )}
        <DialogFooter className="pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            {tx("businessProfileDialog.close")}
          </Button>
          {loaded && (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={load}
                disabled={fetchProfile.isPending}
              >
                {fetchProfile.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Refresh
              </Button>
              <Button type="button" onClick={submit} disabled={update.isPending}>
                {update.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                {tx("businessProfileDialog.saveProfile")}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------

function FormField({
  label,
  hint,
  required,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <Label className="text-xs ">
        {label} {required && <span className="text-destructive">*</span>}
      </Label>
      <div className="mt-1 min-w-0">{children}</div>
      {hint && (
        <p className="mt-1 min-w-0 break-words text-xs text-muted-foreground [overflow-wrap:anywhere]">
          {hint}
        </p>
      )}
    </div>
  );
}
