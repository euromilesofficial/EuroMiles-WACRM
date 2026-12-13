/**
 * Self-hosted template gallery — replaces Mailpurse's vendor-proxied one
 * (not portable, docs/cms/MAILPURSE_CMS_CATALOG.md §3). Browse built-in +
 * workspace-saved templates for pages or email, apply to an existing
 * page/campaign.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AppTopbar } from "@/components/app/app-topbar";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTemplates, useApplyTemplateToPage, useApplyTemplateToCampaign, useDeleteTemplate } from "@/features/cms/hooks/use-cms";

export const Route = createFileRoute("/_authenticated/cms/templates")({
  validateSearch: z.object({ kind: z.enum(["page", "email"]).optional().default("page") }),
  component: TemplatesGalleryPage,
});

/** Groups a flat template list by its joined cms_template_categories.name — the gallery used to render every template in one flat grid even though listTemplates() already joins category data, which stopped scaling once the library grew past a couple of templates (final audit, round 5). */
function groupByCategory(templates: Array<{ cms_template_categories?: { name?: string } | null }>): Record<string, typeof templates> {
  const groups: Record<string, typeof templates> = {};
  for (const tpl of templates) {
    const name = tpl.cms_template_categories?.name ?? "Uncategorized";
    (groups[name] ??= []).push(tpl);
  }
  return groups;
}

function useTargetsForApply(workspaceId: string | undefined, kind: "page" | "email") {
  return useQuery({
    queryKey: ["cms", "apply-targets", workspaceId, kind],
    queryFn: async () => {
      const table = kind === "page" ? "cms_pages" : "cms_email_campaigns";
      const nameColumn = kind === "page" ? "title" : "name";
      const { data, error } = await supabase.from(table).select(`id, ${nameColumn}`).eq("workspace_id", workspaceId!);
      if (error) throw error;
      return data as Array<{ id: string; title?: string; name?: string }>;
    },
    enabled: !!workspaceId,
  });
}

function TemplatesGalleryPage() {
  const { kind } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: workspace } = useCurrentWorkspace();
  const { data: templates, isLoading } = useTemplates(workspace?.id, kind);
  const { data: targets } = useTargetsForApply(workspace?.id, kind);
  const applyToPage = useApplyTemplateToPage();
  const applyToCampaign = useApplyTemplateToCampaign();
  const deleteTemplate = useDeleteTemplate();

  const [applyDialogTemplateId, setApplyDialogTemplateId] = useState<string | null>(null);
  const [targetId, setTargetId] = useState<string>("");

  const handleApply = async () => {
    if (!applyDialogTemplateId || !targetId) return;
    if (kind === "page") {
      await applyToPage.mutateAsync({ data: { templateId: applyDialogTemplateId, pageId: targetId } });
    } else {
      await applyToCampaign.mutateAsync({ data: { templateId: applyDialogTemplateId, campaignId: targetId } });
    }
    toast.success("Template applied");
    setApplyDialogTemplateId(null);
    setTargetId("");
  };

  return (
    <div className="flex h-full flex-col">
      <AppTopbar title="Templates" />
      <div className="flex-1 overflow-y-auto p-6">
        <Tabs value={kind} onValueChange={(v) => navigate({ search: { kind: v as "page" | "email" } })}>
          <TabsList>
            <TabsTrigger value="page">Page templates</TabsTrigger>
            <TabsTrigger value="email">Email templates</TabsTrigger>
          </TabsList>
          <TabsContent value={kind} className="mt-4 space-y-6">
            {isLoading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : (
              Object.entries(groupByCategory(templates ?? [])).map(([categoryName, group]) => (
                <div key={categoryName}>
                  <h3 className="mb-2 text-sm font-medium text-muted-foreground">{categoryName}</h3>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {group.map((tpl: any) => (
                      <Card key={tpl.id}>
                    <CardHeader>
                      <CardTitle className="flex items-center justify-between text-base">
                        <span>{tpl.name}</span>
                        {tpl.is_built_in && (
                          <Badge variant="secondary">
                            <Sparkles className="mr-1 h-3 w-3" /> Built-in
                          </Badge>
                        )}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-xs text-muted-foreground">{tpl.description}</p>
                      <p className="mt-2 text-xs text-muted-foreground">Used {tpl.usage_count ?? 0} times</p>
                    </CardContent>
                    <CardFooter className="justify-between">
                      <Button size="sm" onClick={() => setApplyDialogTemplateId(tpl.id)}>
                        Use this template
                      </Button>
                      {!tpl.is_built_in && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          onClick={async () => {
                            await deleteTemplate.mutateAsync({ data: { id: tpl.id } });
                            toast.success("Deleted");
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </CardFooter>
                      </Card>
                    ))}
                  </div>
                </div>
              ))
            )}
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={!!applyDialogTemplateId} onOpenChange={(open) => !open && setApplyDialogTemplateId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Apply template to {kind === "page" ? "a page" : "an email campaign"}</DialogTitle>
          </DialogHeader>
          <Select value={targetId} onValueChange={setTargetId}>
            <SelectTrigger>
              <SelectValue placeholder={`Choose ${kind === "page" ? "a page" : "a campaign"}`} />
            </SelectTrigger>
            <SelectContent>
              {(targets ?? []).map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.title ?? t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            This replaces the target's current content — any unsaved edits there will be overwritten.
          </p>
          <DialogFooter>
            <Button onClick={handleApply} disabled={!targetId}>
              Apply
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
