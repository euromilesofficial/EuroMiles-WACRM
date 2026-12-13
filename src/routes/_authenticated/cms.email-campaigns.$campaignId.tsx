/**
 * Email campaign composer — mounts the real page-builder in "email" mode
 * (same engine, 14-widget palette filter — see docs/cms/MAILPURSE_EMAIL_BUILDER_CATALOG.md §0),
 * plus subject/from/reply-to/preview-text fields and A/B variant management.
 * Converts Mailpurse's campaign composer screen + campaign_variants feature.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Sparkles, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useAuth } from "@/hooks/use-auth";
import { PageBuilderMount } from "@/features/cms/builder/PageBuilderMount";
import type { BuilderDocument } from "@/features/cms/builder/schema";
import {
  useSaveEmailCampaignDraft,
  useCreateEmailCampaignVariant,
  useSaveAsTemplate,
  useGenerateEmailText,
  usePreviewEmailCampaignPersonalized,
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

function useVariants(campaignId: string) {
  return useQuery({
    queryKey: ["cms", "email-campaign-variants", campaignId],
    queryFn: async () => {
      const { data, error } = await supabase.from("cms_email_campaign_variants").select("*").eq("campaign_id", campaignId);
      if (error) throw error;
      return data;
    },
  });
}

const MERGE_TAGS = ["first_name", "last_name", "email", "full_name", "unsubscribe_url"];

function EmailCampaignComposerPage() {
  const { campaignId } = Route.useParams();
  const { data: workspace } = useCurrentWorkspace();
  const { session } = useAuth();
  const { data: campaign, isLoading, refetch } = useCampaign(campaignId);
  const { data: variants, refetch: refetchVariants } = useVariants(campaignId);
  const saveDraft = useSaveEmailCampaignDraft();
  const createVariant = useCreateEmailCampaignVariant();
  const saveAsTemplate = useSaveAsTemplate();
  const generateEmailText = useGenerateEmailText();
  const previewPersonalized = usePreviewEmailCampaignPersonalized();

  const [pendingDoc, setPendingDoc] = useState<BuilderDocument | null>(null);
  const [subject, setSubject] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [variantDialogOpen, setVariantDialogOpen] = useState(false);
  const [variantName, setVariantName] = useState("Variant B");
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [aiDialogOpen, setAiDialogOpen] = useState(false);
  const [aiEmailType, setAiEmailType] = useState("");
  const [previewDialogOpen, setPreviewDialogOpen] = useState(false);
  const [previewResult, setPreviewResult] = useState<{ subject: string; html: string } | null>(null);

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
              <Input value={variantName} onChange={(e) => setVariantName(e.target.value)} placeholder="Variant name" />
              <DialogFooter>
                <Button
                  onClick={async () => {
                    await createVariant.mutateAsync({ data: { campaignId, name: variantName, splitPercentage: 50 } });
                    toast.success("Variant added");
                    setVariantDialogOpen(false);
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

          <Button size="sm" onClick={handleSave} disabled={saveDraft.isPending}>
            Save draft
          </Button>
        </div>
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
        {variants && variants.length > 0 && <Badge variant="outline">{variants.length} variant(s)</Badge>}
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
