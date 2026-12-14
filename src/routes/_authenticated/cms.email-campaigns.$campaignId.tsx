/**
 * Email campaign composer — mounts the real page-builder in "email" mode
 * (same engine, 14-widget palette filter — see docs/cms/MAILPURSE_EMAIL_BUILDER_CATALOG.md §0),
 * plus subject/from/reply-to/preview-text fields and A/B variant management.
 * Converts Mailpurse's campaign composer screen + campaign_variants feature.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Sparkles, Eye, Send, BarChart3, Trash2, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useAuth } from "@/hooks/use-auth";
import { PageBuilderMount } from "@/features/cms/builder/PageBuilderMount";
import type { BuilderDocument } from "@/features/cms/builder/schema";
import { listEmailAccounts } from "@/lib/email/accounts.functions";
import {
  useSaveEmailCampaignDraft,
  useCreateEmailCampaignVariant,
  useSaveAsTemplate,
  useGenerateEmailText,
  usePreviewEmailCampaignPersonalized,
  useUpdateCampaignAudience,
  useSendTestEmail,
  useSendEmailCampaign,
  useCampaignDeliveryReport,
  useEmailCampaignVariants,
  useUpdateEmailCampaignVariant,
  useDeleteEmailCampaignVariant,
  useSetWinningEmailCampaignVariant,
} from "@/features/cms/hooks/use-cms";

export const Route = createFileRoute("/_authenticated/cms/email-campaigns/$campaignId")({
  component: EmailCampaignComposerPage,
});

function useCampaign(id: string) {
  return useQuery({
    queryKey: ["cms", "email-campaign", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("cms_email_campaigns").select("*").eq("id", id).single();
      if (error) throw error;
      return data;
    },
  });
}

const MERGE_TAGS = ["first_name", "last_name", "email", "full_name", "unsubscribe_url"];

function useConnectedResendAccounts(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ["email-accounts", workspaceId, "resend-connected"],
    queryFn: async () => {
      const { accounts } = await listEmailAccounts({ data: { workspaceId: workspaceId! } });
      return accounts.filter((a) => a.provider === "resend" && a.status === "connected");
    },
    enabled: !!workspaceId,
  });
}

function EmailCampaignComposerPage() {
  const { campaignId } = Route.useParams();
  const { data: workspace } = useCurrentWorkspace();
  const { session } = useAuth();
  const { data: campaign, isLoading, refetch } = useCampaign(campaignId);
  const { data: variants, refetch: refetchVariants } = useEmailCampaignVariants(campaignId);
  const { data: resendAccounts } = useConnectedResendAccounts(workspace?.id);
  const saveDraft = useSaveEmailCampaignDraft();
  const createVariant = useCreateEmailCampaignVariant();
  const updateVariant = useUpdateEmailCampaignVariant();
  const deleteVariant = useDeleteEmailCampaignVariant();
  const setWinningVariant = useSetWinningEmailCampaignVariant();
  const saveAsTemplate = useSaveAsTemplate();
  const generateEmailText = useGenerateEmailText();
  const previewPersonalized = usePreviewEmailCampaignPersonalized();
  const updateAudience = useUpdateCampaignAudience();
  const sendTest = useSendTestEmail();
  const sendCampaign = useSendEmailCampaign();

  const [pendingDoc, setPendingDoc] = useState<BuilderDocument | null>(null);
  const [subject, setSubject] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [variantDialogOpen, setVariantDialogOpen] = useState(false);
  const [variantName, setVariantName] = useState("Variant B");
  const [variantSubject, setVariantSubject] = useState("");
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [aiDialogOpen, setAiDialogOpen] = useState(false);
  const [aiEmailType, setAiEmailType] = useState("");
  const [previewDialogOpen, setPreviewDialogOpen] = useState(false);
  const [previewResult, setPreviewResult] = useState<{ subject: string; html: string } | null>(null);
  const [testEmail, setTestEmail] = useState("");
  const [testDialogOpen, setTestDialogOpen] = useState(false);
  const [sendConfirmOpen, setSendConfirmOpen] = useState(false);
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
  const { data: report } = useCampaignDeliveryReport(reportDialogOpen ? campaignId : undefined);

  if (isLoading || !campaign) {
    return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;
  }

  const handleSave = async () => {
    await saveDraft.mutateAsync({
      data: {
        id: campaignId,
        subject: subject ?? undefined,
        previewText: previewText ?? undefined,
        builderData: pendingDoc ?? campaign.builder_data,
      },
    });
    toast.success("Draft saved");
    refetch();
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b px-4 py-2">
        <h1 className="text-sm font-medium">{campaign.name}</h1>
        <div className="flex items-center gap-2">
          <Dialog open={aiDialogOpen} onOpenChange={setAiDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <Sparkles className="mr-1.5 h-4 w-4" /> Write with AI
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Generate email text</DialogTitle>
              </DialogHeader>
              <Input value={aiEmailType} onChange={(e) => setAiEmailType(e.target.value)} placeholder="e.g. a Black Friday discount announcement" />
              <DialogFooter>
                <Button
                  disabled={!aiEmailType.trim() || generateEmailText.isPending}
                  onClick={async () => {
                    const result = await generateEmailText.mutateAsync({ data: { emailType: aiEmailType.trim() } });
                    if (result.subject) setSubject(result.subject);
                    toast.success("Generated — subject filled in, copy the body into the builder");
                    setAiDialogOpen(false);
                    setAiEmailType("");
                    if (result.body) navigator.clipboard.writeText(result.body);
                  }}
                >
                  {generateEmailText.isPending ? "Generating…" : "Generate"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog open={previewDialogOpen} onOpenChange={setPreviewDialogOpen}>
            <DialogTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  if (pendingDoc) await saveDraft.mutateAsync({ data: { id: campaignId, builderData: pendingDoc } });
                  const result = await previewPersonalized.mutateAsync({ data: { id: campaignId } });
                  setPreviewResult(result);
                  setPreviewDialogOpen(true);
                }}
              >
                <Eye className="mr-1.5 h-4 w-4" /> Preview as recipient
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-3xl">
              <DialogHeader>
                <DialogTitle>{previewResult?.subject}</DialogTitle>
              </DialogHeader>
              <iframe title="Personalized preview" srcDoc={previewResult?.html ?? ""} className="h-[70vh] w-full rounded-md border" />
            </DialogContent>
          </Dialog>

          <Dialog open={variantDialogOpen} onOpenChange={setVariantDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <Plus className="mr-1.5 h-4 w-4" /> A/B variant
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add an A/B subject-line variant</DialogTitle>
              </DialogHeader>
              <div className="space-y-2">
                <Input value={variantName} onChange={(e) => setVariantName(e.target.value)} placeholder="Variant name" />
                <Input value={variantSubject} onChange={(e) => setVariantSubject(e.target.value)} placeholder="Alternate subject line" />
              </div>
              <DialogFooter>
                <Button
                  onClick={async () => {
                    await createVariant.mutateAsync({
                      data: { campaignId, name: variantName, subject: variantSubject || undefined, splitPercentage: 50 },
                    });
                    toast.success("Variant added");
                    setVariantDialogOpen(false);
                    setVariantSubject("");
                    refetchVariants();
                  }}
                >
                  Add
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog open={templateDialogOpen} onOpenChange={setTemplateDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                Save as template
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Save as template</DialogTitle>
              </DialogHeader>
              <Input value={templateName} onChange={(e) => setTemplateName(e.target.value)} placeholder="Template name" />
              <DialogFooter>
                <Button
                  disabled={!templateName.trim() || !workspace?.id}
                  onClick={async () => {
                    await saveAsTemplate.mutateAsync({
                      data: {
                        workspaceId: workspace!.id,
                        kind: "email",
                        name: templateName.trim(),
                        builderData: pendingDoc ?? campaign.builder_data,
                      },
                    });
                    toast.success("Saved to template gallery");
                    setTemplateDialogOpen(false);
                    setTemplateName("");
                  }}
                >
                  Save
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog open={reportDialogOpen} onOpenChange={setReportDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <BarChart3 className="mr-1.5 h-4 w-4" /> Delivery report
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>Delivery report</DialogTitle>
              </DialogHeader>
              {report ? (
                <div className="space-y-3">
                  <div className="flex gap-4 text-sm">
                    <span>Total: {report.summary.total}</span>
                    <span className="text-green-600">Sent: {report.summary.sent}</span>
                    <span className="text-amber-600">Pending: {report.summary.pending}</span>
                    <span className="text-destructive">Failed: {report.summary.failed}</span>
                  </div>
                  <div className="max-h-96 overflow-y-auto">
                    {report.rows.map((r: { id: string; status: string; contacts?: { name?: string | null; email?: string | null } | null }) => (
                      <div key={r.id} className="flex items-center justify-between border-b py-1.5 text-xs">
                        <span>{r.contacts?.name ?? r.contacts?.email ?? "—"}</span>
                        <Badge variant={r.status === "sent" ? "secondary" : r.status === "failed" ? "destructive" : "outline"}>{r.status}</Badge>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Loading…</p>
              )}
            </DialogContent>
          </Dialog>

          <Dialog open={testDialogOpen} onOpenChange={setTestDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                Send test
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Send a test email</DialogTitle>
              </DialogHeader>
              <Input value={testEmail} onChange={(e) => setTestEmail(e.target.value)} placeholder="you@example.com" type="email" />
              <DialogFooter>
                <Button
                  disabled={!testEmail.trim() || sendTest.isPending}
                  onClick={async () => {
                    if (pendingDoc) await saveDraft.mutateAsync({ data: { id: campaignId, builderData: pendingDoc } });
                    try {
                      await sendTest.mutateAsync({ data: { id: campaignId, testEmail: testEmail.trim() } });
                      toast.success("Test email sent");
                      setTestDialogOpen(false);
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : "Could not send test email");
                    }
                  }}
                >
                  {sendTest.isPending ? "Sending…" : "Send test"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog open={sendConfirmOpen} onOpenChange={setSendConfirmOpen}>
            <DialogTrigger asChild>
              <Button size="sm" disabled={campaign.status === "sent" || campaign.status === "sending"}>
                <Send className="mr-1.5 h-4 w-4" /> {campaign.status === "sent" ? "Sent" : campaign.status === "sending" ? "Sending…" : "Send"}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Send this campaign now?</DialogTitle>
              </DialogHeader>
              <p className="text-sm text-muted-foreground">
                This sends the current draft to every contact in this workspace with an email address
                {campaign.audience_tags?.length ? ` tagged ${campaign.audience_tags.join(", ")}` : ""}, who hasn't
                unsubscribed. This cannot be undone.
              </p>
              <DialogFooter>
                <Button
                  disabled={sendCampaign.isPending}
                  onClick={async () => {
                    if (pendingDoc) await saveDraft.mutateAsync({ data: { id: campaignId, builderData: pendingDoc } });
                    try {
                      const result = await sendCampaign.mutateAsync({ data: { id: campaignId } });
                      toast.success(`Sent to ${result.sent} of ${result.total} contacts`);
                      setSendConfirmOpen(false);
                      refetch();
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : "Send failed");
                    }
                  }}
                >
                  {sendCampaign.isPending ? "Sending…" : "Send now"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Button size="sm" onClick={handleSave} disabled={saveDraft.isPending}>
            Save draft
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-4 border-b px-4 py-3">
        <div className="flex min-w-[220px] flex-col gap-1">
          <Label className="text-xs">Send from</Label>
          <Select
            value={campaign.email_account_id ?? undefined}
            onValueChange={(value) => updateAudience.mutate({ data: { id: campaignId, emailAccountId: value, audienceTags: campaign.audience_tags ?? undefined } })}
          >
            <SelectTrigger>
              <SelectValue placeholder={resendAccounts?.length ? "Choose a connected account" : "No connected Resend account"} />
            </SelectTrigger>
            <SelectContent>
              {(resendAccounts ?? []).map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.display_name} ({a.from_email})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex min-w-[220px] flex-1 flex-col gap-1">
          <Label className="text-xs">Audience tags (optional — blank sends to every contact with an email)</Label>
          <Input
            defaultValue={campaign.audience_tags?.join(", ") ?? ""}
            placeholder="e.g. newsletter, vip"
            onBlur={(e) => {
              const tags = e.target.value.split(",").map((t) => t.trim()).filter(Boolean);
              updateAudience.mutate({ data: { id: campaignId, emailAccountId: campaign.email_account_id ?? null, audienceTags: tags.length ? tags : undefined } });
            }}
          />
        </div>
        <Badge variant={campaign.status === "sent" ? "secondary" : "outline"} className="capitalize">
          {campaign.status}
        </Badge>
      </div>

      <div className="flex items-center gap-4 border-b px-4 py-3">
        <div className="flex min-w-[260px] flex-1 flex-col gap-1">
          <Label className="text-xs">Subject line</Label>
          <Input
            defaultValue={campaign.subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject recipients see"
          />
        </div>
        <div className="flex min-w-[260px] flex-1 flex-col gap-1">
          <Label className="text-xs">Preview text</Label>
          <Input
            defaultValue={campaign.preview_text ?? ""}
            onChange={(e) => setPreviewText(e.target.value)}
            placeholder="Shown after the subject in most inboxes"
          />
        </div>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm">
              Merge tags
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-64">
            <p className="mb-2 text-xs text-muted-foreground">Use these anywhere in the email content or subject:</p>
            <div className="flex flex-wrap gap-1.5">
              {MERGE_TAGS.map((tag) => (
                <Badge key={tag} variant="secondary" className="cursor-pointer" onClick={() => navigator.clipboard.writeText(`{{${tag}}}`)}>
                  {`{{${tag}}}`}
                </Badge>
              ))}
            </div>
          </PopoverContent>
        </Popover>
        {variants && variants.length > 0 && (
          <Popover>
            <PopoverTrigger asChild>
              <Badge variant="outline" className="cursor-pointer">
                {variants.length} variant(s)
              </Badge>
            </PopoverTrigger>
            <PopoverContent className="w-96 space-y-3">
              <p className="text-xs font-medium text-muted-foreground">A/B subject-line variants</p>
              {variants.map((v: any) => (
                <div key={v.id} className="space-y-1.5 rounded-md border p-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium">{v.name}</span>
                    <div className="flex items-center gap-1">
                      <Button
                        size="icon"
                        variant={v.is_winner ? "default" : "ghost"}
                        className="h-6 w-6"
                        title="Mark as winner"
                        onClick={async () => {
                          await setWinningVariant.mutateAsync({ data: { campaignId, variantId: v.is_winner ? null : v.id } });
                          refetchVariants();
                        }}
                      >
                        <Trophy className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6 text-destructive"
                        onClick={async () => {
                          await deleteVariant.mutateAsync({ data: { id: v.id } });
                          refetchVariants();
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                  <Input
                    defaultValue={v.subject ?? ""}
                    placeholder="Alternate subject line"
                    onBlur={async (e) => {
                      if (e.target.value === (v.subject ?? "")) return;
                      await updateVariant.mutateAsync({ data: { id: v.id, subject: e.target.value } });
                      refetchVariants();
                    }}
                  />
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>Split %</span>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      defaultValue={v.split_percentage ?? 0}
                      className="h-7 w-20"
                      onBlur={async (e) => {
                        const next = Number(e.target.value);
                        if (next === (v.split_percentage ?? 0)) return;
                        await updateVariant.mutateAsync({ data: { id: v.id, splitPercentage: next } });
                        refetchVariants();
                      }}
                    />
                  </div>
                </div>
              ))}
              <p className="text-[11px] text-muted-foreground">
                Each send randomly assigns a contact to a variant by its split %, or the main subject/content otherwise. Mark a winner once
                results are in — it&apos;s a record only, not an automatic re-send.
              </p>
            </PopoverContent>
          </Popover>
        )}
      </div>

      <div className="flex-1 overflow-hidden">
        <PageBuilderMount
          initialData={campaign.builder_data as BuilderDocument}
          onChange={setPendingDoc}
          mode="email"
          pageTitle={campaign.name}
          workspaceId={workspace?.id ?? ""}
          accessToken={session?.access_token ?? ""}
        />
      </div>
    </div>
  );
}
