/**
 * Guided WhatsApp Business (Meta Cloud API) connection wizard.
 *
 * Walks an admin through the Meta-side setup (Business Portfolio → WABA →
 * Meta app → webhook) and then persists the resulting IDs through the
 * existing `connectChannelAccount` server function, finishing with a live
 * verification call against the Graph API.
 *
 * Security notes:
 *  - The access token itself is never entered here or stored in the database.
 *    The wizard only captures the NAME of the server-side secret holding it.
 *  - The verify token is generated client-side with the Web Crypto API and is
 *    only meaningful as a shared handshake value with Meta.
 */

import { useMemo, useState } from "react";
import { WhatsAppSecretsChecklist } from "@/components/app/whatsapp/whatsapp-secrets-checklist";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Info,
  KeyRound,
  Loader2,
  PartyPopper,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Webhook,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useConnectChannelAccount,
  useTestChannelAccount,
  type ConnectInput,
} from "@/hooks/use-channel-accounts";
import { registerWebhookVerifyToken } from "@/lib/messaging/verify-tokens.functions";
import {
  MetaSettingsHelpPanel,
  focusMetaField,
  metaFieldId,
  type MetaHelpTarget,
} from "@/components/app/whatsapp/meta-settings-help";
import { useTranslation } from "react-i18next";

const STEPS = [
  { id: "prereq", label: "Meta setup" },
  { id: "webhook", label: "Webhook" },
  { id: "ids", label: "Identifiers" },
  { id: "secrets", label: "Token secret" },
  { id: "finish", label: "Verify" },
] as const;

const SECRET_NAME_RE = /^[A-Z_][A-Z0-9_]*$/;

function generateVerifyToken() {
  if (typeof crypto !== "undefined" && "getRandomValues" in crypto) {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return `wa_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`;
}

function CopyField({ label, value, hint }: { label: string; value: string; hint?: string }) {
  const { t: tx } = useTranslation("whatsapp");
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      <div className="flex items-center gap-2">
        <code className="flex-1 min-w-0 truncate rounded border border-border bg-muted/40 px-2.5 py-2 text-xs font-mono">
          {value}
        </code>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="gap-1.5 shrink-0"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            } catch {
              toast.error(tx("copyField.toastCouldNotCopySelectThe"));
            }
          }}
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function StepLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 font-medium text-primary underline underline-offset-2"
    >
      {children} <ExternalLink className="w-3 h-3" />
    </a>
  );
}

interface WizardProps {
  workspaceId: string | undefined;
  onDone: () => void;
}

export function WhatsAppSetupWizard({ workspaceId, onDone }: WizardProps) {
  const { t: tx } = useTranslation("whatsapp");
  const [step, setStep] = useState(0);

  // Step 0 — Meta prerequisites
  const [hasPortfolio, setHasPortfolio] = useState(false);
  const [hasWaba, setHasWaba] = useState(false);
  const [hasApp, setHasApp] = useState(false);

  // Step 1 — webhook
  const [verifyToken, setVerifyToken] = useState(generateVerifyToken);
  const [webhookSaved, setWebhookSaved] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [tokenRegistered, setTokenRegistered] = useState(false);

  // Step 2 — identifiers
  const [displayName, setDisplayName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [wabaId, setWabaId] = useState("");
  const [businessId, setBusinessId] = useState("");

  // Step 3 — secrets
  const [accessTokenSecretName, setAccessTokenSecretName] = useState("WHATSAPP_ACCESS_TOKEN");
  const [appSecretName, setAppSecretName] = useState("");
  const [secretSaved, setSecretSaved] = useState(false);
  const [isDefault, setIsDefault] = useState(true);

  // Step 4 — result
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<{ ok: boolean; message: string } | null>(null);

  const connect = useConnectChannelAccount(workspaceId);
  const test = useTestChannelAccount(workspaceId);

  const webhookUrl = useMemo(() => {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "https://your-domain.com";
    return `${origin}/api/public/webhooks/whatsapp`;
  }, []);

  const canAdvance = useMemo(() => {
    switch (step) {
      case 0:
        return hasPortfolio && hasWaba && hasApp;
      case 1:
        return webhookSaved && verifyToken.trim().length >= 8;
      case 2:
        return (
          displayName.trim().length > 0 &&
          phoneNumberId.trim().length > 0 &&
          wabaId.trim().length > 0
        );
      case 3:
        return (
          secretSaved &&
          SECRET_NAME_RE.test(accessTokenSecretName.trim()) &&
          (appSecretName.trim() === "" || SECRET_NAME_RE.test(appSecretName.trim()))
        );
      default:
        return false;
    }
  }, [
    step,
    hasPortfolio,
    hasWaba,
    hasApp,
    webhookSaved,
    verifyToken,
    displayName,
    phoneNumberId,
    wabaId,
    accessTokenSecretName,
    appSecretName,
    secretSaved,
  ]);

  const busy = connect.isPending || test.isPending;

  async function handleFinish() {
    if (!workspaceId) {
      toast.error(tx("whatsAppSetupWizard.toastNoActiveWorkspaceSelected"));
      return;
    }
    const payload: ConnectInput = {
      workspaceId,
      displayName: displayName.trim(),
      phoneNumber: phoneNumber.trim() || undefined,
      phoneNumberId: phoneNumberId.trim(),
      wabaId: wabaId.trim(),
      businessId: businessId.trim() || undefined,
      accessTokenSecretName: accessTokenSecretName.trim(),
      appSecretName: appSecretName.trim() || undefined,
      verifyToken: verifyToken.trim(),
      isDefault,
    };

    try {
      const created = await connect.mutateAsync(payload);
      const id = (created as { account?: { id?: string } })?.account?.id ?? null;
      setCreatedId(id);
      setStep(4);

      if (id) {
        const result = (await test.mutateAsync(id)) as {
          ok?: boolean;
          error?: string;
          phone?: { display_phone_number?: string; verified_name?: string };
        };
        setVerifyResult({
          ok: !!result?.ok,
          message: result?.ok
            ? `Live connection confirmed for ${result.phone?.display_phone_number ?? "your number"}${
                result.phone?.verified_name ? ` (${result.phone.verified_name})` : ""
              }.`
            : (result?.error ?? "Verification failed. Check the token secret and IDs."),
        });
      }
    } catch {
      // mutation hooks already surface a toast
    }
  }

  return (
    <DialogContent className="w-[calc(100vw-2rem)] max-w-2xl max-h-[88vh] flex flex-col gap-0 overflow-hidden p-0 sm:p-0">
      <div className="shrink-0 border-b border-[var(--hairline)] px-6 pt-5 pb-4 space-y-3">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />{" "}
            {tx("whatsAppSetupWizard.whatsappBusinessSetupWizard")}
          </DialogTitle>
          <DialogDescription>
            {tx("whatsAppSetupWizard.fiveGuidedStepsPrepareMeta")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-medium text-foreground">
              {tx("whatsAppSetupWizard.step")} {Math.min(step + 1, STEPS.length)}{" "}
              {tx("whatsAppSetupWizard.of", { length: STEPS.length })} {STEPS[step].label}
            </span>
            <span>{Math.round(((step + (step === 4 ? 1 : 0)) / STEPS.length) * 100)}%</span>
          </div>
          <Progress
            value={((step + (step === 4 ? 1 : 0)) / STEPS.length) * 100}
            className="h-1.5"
          />
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {STEPS.map((s, i) => (
              <Badge
                key={s.id}
                variant="outline"
                className={
                  i < step
                    ? "text-xs gap-1 bg-(--brand-soft) text-success border-success/30"
                    : i === step
                      ? "text-xs gap-1 bg-primary/10 text-primary border-primary/30"
                      : "text-xs gap-1 text-muted-foreground"
                }
              >
                {i < step && <Check className="w-3 h-3" />}
                {s.label}
              </Badge>
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 space-y-4">
        {/* ---------------------------------------------------------------- */}
        {step === 0 && (
          <div className="space-y-4">
            <p className="text-base text-muted-foreground">
              {tx("whatsAppSetupWizard.theseAreDoneOnMeta")}{" "}
              <em>{tx("whatsAppSetupWizard.not")}</em> {tx("whatsAppSetupWizard.whereThisHappens")}
            </p>

            <ChecklistItem
              checked={hasPortfolio}
              onChange={setHasPortfolio}
              title={tx("whatsAppSetupWizard.text1BusinessPortfolio")}
              body={
                <>
                  {tx("whatsAppSetupWizard.open")}{" "}
                  <StepLink href="https://business.facebook.com">business.facebook.com</StepLink>{" "}
                  {tx("whatsAppSetupWizard.andCreateOrSelectA")}
                </>
              }
            />
            <ChecklistItem
              checked={hasWaba}
              onChange={setHasWaba}
              title={tx("whatsAppSetupWizard.text2WhatsappBusinessAccountWaba")}
              body={
                <>
                  {tx("whatsAppSetupWizard.inThePortfolioGoTo")}{" "}
                  <span className="font-medium">{tx("whatsAppSetupWizard.whatsappAccounts")}</span>{" "}
                  {tx("whatsAppSetupWizard.andCreateAWabaThen")}
                </>
              }
            />
            <ChecklistItem
              checked={hasApp}
              onChange={setHasApp}
              title={tx("whatsAppSetupWizard.text3MetaAppWithThe")}
              body={
                <>
                  {tx("whatsAppSetupWizard.at")}{" "}
                  <StepLink href="https://developers.facebook.com/apps">
                    developers.facebook.com
                  </StepLink>{" "}
                  {tx("whatsAppSetupWizard.createA")}{" "}
                  <span className="font-medium">{tx("whatsAppSetupWizard.business")}</span>{" "}
                  {tx("whatsAppSetupWizard.typeAppAddThe")}{" "}
                  <span className="font-medium">WhatsApp</span>{" "}
                  {tx("whatsAppSetupWizard.productAndLinkTheWaba")}
                </>
              }
            />

            <Alert>
              <Info className="w-4 h-4" />
              <AlertTitle>{tx("whatsAppSetupWizard.beforeYouCanMessageReal")}</AlertTitle>
              <AlertDescription className="text-xs">
                {tx("whatsAppSetupWizard.metaRequiresBusinessVerificationOn")}
              </AlertDescription>
            </Alert>
          </div>
        )}

        {/* ---------------------------------------------------------------- */}
        {step === 1 && (
          <div className="space-y-4">
            <p className="text-base text-muted-foreground">
              {tx("whatsAppSetupWizard.inYourMetaAppOpen")}{" "}
              <span className="font-medium">
                {tx("whatsAppSetupWizard.whatsappConfigurationWebhooks")}
              </span>{" "}
              {tx("whatsAppSetupWizard.andClick")}{" "}
              <span className="font-medium">{tx("whatsAppSetupWizard.edit")}</span>
              {tx("whatsAppSetupWizard.pasteTheseTwoValues")}
            </p>

            <CopyField
              label={tx("whatsAppSetupWizard.callbackUrl")}
              value={webhookUrl}
              hint={tx("whatsAppSetupWizard.metaCallsThisEndpointIt")}
            />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label className="text-xs">{tx("whatsAppSetupWizard.verifyToken")}</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="gap-1.5 text-xs"
                  onClick={() => {
                    setVerifyToken(generateVerifyToken());
                    setTokenRegistered(false);
                  }}
                >
                  <RefreshCw className="w-3 h-3" /> {tx("whatsAppSetupWizard.regenerate")}
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Input
                  id={metaFieldId("verifyToken")}
                  value={verifyToken}
                  onChange={(e) => setVerifyToken(e.target.value)}
                  className="font-mono text-xs"
                  maxLength={128}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="gap-1.5 shrink-0"
                  onClick={async () => {
                    await navigator.clipboard.writeText(verifyToken);
                    toast.success(tx("whatsAppSetupWizard.toastVerifyTokenCopied"));
                  }}
                >
                  <Copy className="w-3.5 h-3.5" /> {tx("whatsAppSetupWizard.copy")}
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="gap-1.5"
                  disabled={!workspaceId || registering || verifyToken.trim().length < 8}
                  onClick={async () => {
                    if (!workspaceId) return;
                    setRegistering(true);
                    try {
                      await registerWebhookVerifyToken({
                        data: { workspaceId, token: verifyToken.trim() },
                      });
                      setTokenRegistered(true);
                      toast.success(tx("whatsAppSetupWizard.toastVerifyTokenRegisteredMetaCan"));
                    } catch (e) {
                      toast.error(e instanceof Error ? e.message : "Could not register the token");
                    } finally {
                      setRegistering(false);
                    }
                  }}
                >
                  {registering ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ShieldAlert className="w-3.5 h-3.5" />
                  )}
                  {tokenRegistered ? "Registered" : "Register token"}
                </Button>
                {tokenRegistered && (
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />{" "}
                    {tx("whatsAppSetupWizard.readyForMetaSVerify")}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {tx("whatsAppSetupWizard.registerTheTokenHere")}{" "}
                <span className="font-medium">{tx("whatsAppSetupWizard.before")}</span>{" "}
                {tx("whatsAppSetupWizard.clickingVerifyAndSaveIn")}
              </p>
            </div>

            <div className="p-4 layer-2">
              <p className="text-xs font-medium flex items-center gap-1.5">
                <Webhook className="w-3.5 h-3.5" />{" "}
                {tx("whatsAppSetupWizard.subscribeToTheseWebhookFields")}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[
                  "messages",
                  "message_template_status_update",
                  "phone_number_quality_update",
                  "account_update",
                  "smb_message_echoes",
                ].map((f) => (
                  <code
                    key={f}
                    className="rounded bg-background border border-border px-1.5 py-0.5 text-xs font-mono"
                  >
                    {f}
                  </code>
                ))}
              </div>
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <Checkbox
                checked={webhookSaved}
                onCheckedChange={(v) => setWebhookSaved(v === true)}
                className="mt-0.5"
              />
              <span className="text-base">{tx("whatsAppSetupWizard.iSavedTheCallbackUrl")}</span>
            </label>
          </div>
        )}

        {/* ---------------------------------------------------------------- */}
        {step === 2 && (
          <div className="space-y-4">
            <p className="text-base text-muted-foreground">
              {tx("whatsAppSetupWizard.findTheseInYourMeta")}{" "}
              <span className="font-medium">{tx("whatsAppSetupWizard.whatsappApiSetup")}</span>.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label={tx("whatsAppSetupWizard.accountName")}
                required
                value={displayName}
                onChange={setDisplayName}
                placeholder={tx("whatsAppSetupWizard.wrapcodersSupport")}
                hint={tx("whatsAppSetupWizard.internalLabelShownAcrossThe")}
              />
              <Field
                label={tx("whatsAppSetupWizard.displayPhoneNumber")}
                value={phoneNumber}
                onChange={setPhoneNumber}
                placeholder="+880 1850 348685"
                hint={tx("whatsAppSetupWizard.optionalRefreshedAutomaticallyOnVeri")}
              />
              <Field
                label={tx("whatsAppSetupWizard.phoneNumberId")}
                required
                mono
                id={metaFieldId("phoneNumberId")}
                value={phoneNumberId}
                onChange={setPhoneNumberId}
                placeholder="123456789012345"
                hint={tx("whatsAppSetupWizard.numericIdNextToYour")}
              />
              <Field
                label={tx("whatsAppSetupWizard.whatsappBusinessAccountId")}
                required
                mono
                id={metaFieldId("wabaId")}
                value={wabaId}
                onChange={setWabaId}
                placeholder="987654321098765"
                hint={tx("whatsAppSetupWizard.alsoShownInApiSetup")}
              />
              <Field
                label={tx("whatsAppSetupWizard.businessPortfolioId")}
                mono
                id={metaFieldId("businessId")}
                value={businessId}
                onChange={setBusinessId}
                placeholder={tx("whatsAppSetupWizard.optional")}
                hint={tx("whatsAppSetupWizard.optionalUsedForCatalogAnd")}
              />
            </div>
          </div>
        )}

        {/* ---------------------------------------------------------------- */}
        {step === 3 && (
          <div className="space-y-4">
            <Alert>
              <ShieldAlert className="w-4 h-4" />
              <AlertTitle>{tx("whatsAppSetupWizard.theTokenItselfNeverTouches")}</AlertTitle>
              <AlertDescription className="text-xs">
                {tx("whatsAppSetupWizard.youCreateTheTokenIn")}{" "}
                <span className="font-medium">{tx("whatsAppSetupWizard.cloudSecrets")}</span>
                {tx("whatsAppSetupWizard.andTypeOnlyTheSecret")}{" "}
                <em>{tx("whatsAppSetupWizard.name")}</em>{" "}
                {tx("whatsAppSetupWizard.belowTheValueStaysServer")}
              </AlertDescription>
            </Alert>

            <div className=" layer-2 space-y-3">
              <p className="text-xs font-medium flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />{" "}
                {tx("whatsAppSetupWizard.howToCreateThePermanent")}
              </p>

              <NumberedStep n={1} title={tx("whatsAppSetupWizard.openBusinessSettingsSystemUsers")}>
                {tx("whatsAppSetupWizard.goTo")}{" "}
                <StepLink href="https://business.facebook.com/settings/system-users">
                  {tx("whatsAppSetupWizard.businessFacebookComUsersSystem")}
                </StepLink>{" "}
                {tx("whatsAppSetupWizard.andClick")}{" "}
                <span className="font-medium">{tx("whatsAppSetupWizard.add")}</span>
                {tx("whatsAppSetupWizard.nameItEG")}{" "}
                <code className="font-mono">{tx("whatsAppSetupWizard.whatsappApi")}</code>{" "}
                {tx("whatsAppSetupWizard.andGiveItThe")}{" "}
                <span className="font-medium">{tx("whatsAppSetupWizard.admin")}</span> role.
              </NumberedStep>

              <NumberedStep n={2} title={tx("whatsAppSetupWizard.assignTheAppAndThe")}>
                {tx("whatsAppSetupWizard.withTheSystemUserSelected")}{" "}
                <span className="font-medium">{tx("whatsAppSetupWizard.addAssets")}</span>
                {tx("whatsAppSetupWizard.under")}{" "}
                <span className="font-medium">{tx("whatsAppSetupWizard.apps")}</span>{" "}
                {tx("whatsAppSetupWizard.pickYourMetaAppAnd")}{" "}
                <span className="font-medium">
                  {tx("whatsAppSetupWizard.fullControlManageApp")}
                </span>
                {tx("whatsAppSetupWizard.repeatUnder")}{" "}
                <span className="font-medium">{tx("whatsAppSetupWizard.whatsappAccounts2")}</span>{" "}
                {tx("whatsAppSetupWizard.forYourWabaWith")}{" "}
                <span className="font-medium">{tx("whatsAppSetupWizard.fullControl")}</span>.
                <span className="mt-1 block text-xs italic">
                  {tx("whatsAppSetupWizard.skippingThisIsWhyThe")}
                </span>
              </NumberedStep>

              <NumberedStep n={3} title={tx("whatsAppSetupWizard.generateTheToken")}>
                {tx("whatsAppSetupWizard.click")}{" "}
                <span className="font-medium">{tx("whatsAppSetupWizard.generateNewToken")}</span>
                {tx("whatsAppSetupWizard.chooseYourAppSet")}{" "}
                <span className="font-medium">
                  {tx("whatsAppSetupWizard.tokenExpirationNever")}
                </span>
                {tx("whatsAppSetupWizard.andTickBoth")}{" "}
                <code className="font-mono">whatsapp_business_messaging</code>{" "}
                {tx("whatsAppSetupWizard.and")}{" "}
                <code className="font-mono">whatsapp_business_management</code>
                {tx("whatsAppSetupWizard.copyTheTokenMetaShows")}
              </NumberedStep>

              <NumberedStep n={4} title={tx("whatsAppSetupWizard.saveItInCloudSecrets")}>
                {tx("whatsAppSetupWizard.inThisAppOpen")}{" "}
                <span className="font-medium">{tx("whatsAppSetupWizard.cloudSecrets")}</span>
                {tx("whatsAppSetupWizard.addASecretNamed")}{" "}
                <code className="font-mono">
                  {accessTokenSecretName || "WHATSAPP_ACCESS_TOKEN"}
                </code>{" "}
                {tx("whatsAppSetupWizard.andPasteTheTokenAs")}
              </NumberedStep>

              <NumberedStep n={5} title={tx("whatsAppSetupWizard.optionalAppSecretForWebhook")}>
                {tx("whatsAppSetupWizard.in")}{" "}
                <StepLink href="https://developers.facebook.com/apps">
                  {tx("whatsAppSetupWizard.yourMetaApp")}
                </StepLink>{" "}
                {tx("whatsAppSetupWizard.under2")}{" "}
                <span className="font-medium">{tx("whatsAppSetupWizard.settingsBasic")}</span>
                {tx("whatsAppSetupWizard.revealThe")}{" "}
                <span className="font-medium">{tx("whatsAppSetupWizard.appSecret")}</span>{" "}
                {tx("whatsAppSetupWizard.andStoreItAsA")}{" "}
                <code className="font-mono">WHATSAPP_APP_SECRET</code>
                {tx("whatsAppSetupWizard.soInboundWebhooksAreSignature")}
              </NumberedStep>
            </div>

            <Field
              label={tx("whatsAppSetupWizard.accessTokenSecretName")}
              required
              mono
              id={metaFieldId("accessTokenSecretName")}
              value={accessTokenSecretName}
              onChange={(v) => setAccessTokenSecretName(v.toUpperCase())}
              placeholder="WHATSAPP_ACCESS_TOKEN"
              hint={tx("whatsAppSetupWizard.upperSnakeCaseMustMatch")}
              invalid={!SECRET_NAME_RE.test(accessTokenSecretName.trim())}
            />
            <Field
              label={tx("whatsAppSetupWizard.appSecretName")}
              mono
              id={metaFieldId("appSecretName")}
              value={appSecretName}
              onChange={(v) => setAppSecretName(v.toUpperCase())}
              placeholder="WHATSAPP_APP_SECRET"
              hint={tx("whatsAppSetupWizard.optionalEnablesSignatureValidationOn")}
              invalid={appSecretName.trim() !== "" && !SECRET_NAME_RE.test(appSecretName.trim())}
            />

            <label className="flex items-start gap-2.5 cursor-pointer">
              <Checkbox
                checked={secretSaved}
                onCheckedChange={(v) => setSecretSaved(v === true)}
                className="mt-0.5"
              />
              <span className="text-base">{tx("whatsAppSetupWizard.iSavedTheTokenIn")}</span>
            </label>

            <WhatsAppSecretsChecklist
              autoRun={false}
              secretNames={[
                { name: accessTokenSecretName.trim(), severity: "required" as const },
                ...(appSecretName.trim()
                  ? [{ name: appSecretName.trim(), severity: "recommended" as const }]
                  : []),
              ]}
            />

            <div className="flex items-center justify-between rounded-control border border-border p-3">
              <div>
                <p className="text-base font-semibold">
                  {tx("whatsAppSetupWizard.makeThisTheDefaultAccount")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {tx("whatsAppSetupWizard.usedWhenASendDoesn")}
                </p>
              </div>
              <Switch checked={isDefault} onCheckedChange={setIsDefault} />
            </div>
          </div>
        )}

        {/* ---------------------------------------------------------------- */}
        {step === 4 && (
          <div className="space-y-4">
            {busy && !verifyResult ? (
              <div className="flex flex-col items-center gap-3 py-8 text-center">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
                <p className="text-base text-muted-foreground">
                  {tx("whatsAppSetupWizard.savingTheAccountAndCalling")}
                </p>
              </div>
            ) : verifyResult?.ok ? (
              <div className="flex flex-col items-center gap-2 py-6 text-center">
                <PartyPopper className="w-8 h-8 text-success" />
                <p className="font-medium">{tx("whatsAppSetupWizard.whatsappIsConnected")}</p>
                <p className="text-base text-muted-foreground max-w-sm">{verifyResult.message}</p>
              </div>
            ) : (
              <div className="space-y-3">
                <Alert variant="destructive">
                  <ShieldAlert className="w-4 h-4" />
                  <AlertTitle>{tx("whatsAppSetupWizard.savedButVerificationDidNot")}</AlertTitle>
                  <AlertDescription className="text-xs">
                    {verifyResult?.message ??
                      "The account was created but Meta could not be reached."}
                  </AlertDescription>
                </Alert>
                <p className="text-xs text-muted-foreground">
                  {tx("whatsAppSetupWizard.theAccountIsSavedAs")}{" "}
                  <span className="font-medium">{tx("whatsAppSetupWizard.verify")}</span>{" "}
                  {tx("whatsAppSetupWizard.onTheAccountCardNothing")}
                </p>
                {createdId && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    disabled={test.isPending}
                    onClick={async () => {
                      const r = (await test.mutateAsync(createdId)) as {
                        ok?: boolean;
                        error?: string;
                      };
                      setVerifyResult({
                        ok: !!r?.ok,
                        message: r?.ok
                          ? "Live connection confirmed."
                          : (r?.error ?? "Verification failed."),
                      });
                    }}
                  >
                    {test.isPending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    {tx("whatsAppSetupWizard.retryVerification")}
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        {step !== 4 && (
          <MetaSettingsHelpPanel
            onJump={(t: MetaHelpTarget) => {
              const next = STEPS.findIndex((x) => x.id === t.wizardStep);
              if (next >= 0) setStep(next);
              setTimeout(() => focusMetaField(t.field), 60);
            }}
          />
        )}
      </div>

      <div className="shrink-0 border-t border-[var(--hairline)] bg-[var(--bg-layer-2)]/40 px-6 py-4 flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="gap-1.5"
          disabled={step === 0 || step === 4 || busy}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
        >
          <ArrowLeft className="w-3.5 h-3.5" /> {tx("whatsAppSetupWizard.back")}
        </Button>

        {step === 4 ? (
          <Button type="button" size="sm" onClick={onDone} disabled={busy} className="gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" /> {tx("whatsAppSetupWizard.done")}
          </Button>
        ) : step === 3 ? (
          <Button
            type="button"
            size="sm"
            disabled={!canAdvance || busy}
            onClick={handleFinish}
            className="gap-1.5"
          >
            {busy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <KeyRound className="w-3.5 h-3.5" />
            )}
            {tx("whatsAppSetupWizard.saveVerify")}
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            disabled={!canAdvance}
            onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
            className="gap-1.5"
          >
            {tx("whatsAppSetupWizard.continue")} <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        )}
      </div>
    </DialogContent>
  );
}

// ---------------------------------------------------------------------------

function ChecklistItem({
  checked,
  onChange,
  title,
  body,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  title: string;
  body: React.ReactNode;
}) {
  return (
    <label
      className={`flex items-start gap-3 rounded-control border p-3 cursor-pointer transition-colors ${
        checked ? "border-success/40 bg-success/5" : "border-border hover:bg-muted/40"
      }`}
    >
      <Checkbox
        checked={checked}
        onCheckedChange={(v) => onChange(v === true)}
        className="mt-0.5"
      />
      <div className="min-w-0">
        <p className="text-base font-semibold">{title}</p>
        <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{body}</p>
      </div>
    </label>
  );
}

function Field({
  id,
  label,
  value,
  onChange,
  placeholder,
  hint,
  required,
  mono,
  invalid,
}: {
  id?: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: string;
  required?: boolean;
  mono?: boolean;
  invalid?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">
        {label} {required && <span className="text-destructive">*</span>}
      </Label>
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`${mono ? "font-mono text-xs" : ""} ${invalid ? "border-destructive" : ""}`}
      />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function NumberedStep({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
        {n}
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{children}</p>
      </div>
    </div>
  );
}
