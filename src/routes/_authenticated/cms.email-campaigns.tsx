/**
 * Email/newsletter campaign list — converts Mailpurse's Customer\TemplateController
 * + CampaignController composer entry list. Sending/scheduling stays this
 * CRM's own automation layer — this screen is content-building only.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AppTopbar } from "@/components/app/app-topbar";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useEmailCampaigns, useCreateEmailCampaign, useDeleteEmailCampaign } from "@/features/cms/hooks/use-cms";

export const Route = createFileRoute("/_authenticated/cms/email-campaigns")({
  component: EmailCampaignsListPage,
});

function EmailCampaignsListPage() {
  const { data: workspace } = useCurrentWorkspace();
  const { data: campaigns, isLoading } = useEmailCampaigns(workspace?.id);
  const createCampaign = useCreateEmailCampaign();
  const deleteCampaign = useDeleteEmailCampaign();

  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("");

  return (
    <div className="flex h-full flex-col">
      <AppTopbar title="Email & newsletters" />
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mb-4 flex items-center justify-between">
          <Link to="/cms/templates" search={{ kind: "email" }} className="text-sm text-muted-foreground hover:underline">
            Browse templates
          </Link>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="mr-1.5 h-4 w-4" /> New campaign
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>New email campaign</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-2">
                <div className="space-y-1.5">
                  <Label>Internal name</Label>
                  <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. December newsletter" />
                </div>
                <div className="space-y-1.5">
                  <Label>Subject line</Label>
                  <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="What recipients see in their inbox" />
                </div>
              </div>
              <DialogFooter>
                <Button
                  disabled={!name.trim() || !subject.trim() || !workspace?.id}
                  onClick={async () => {
                    const campaign = await createCampaign.mutateAsync({
                      data: { workspaceId: workspace!.id, name: name.trim(), subject: subject.trim() },
                    });
                    toast.success("Campaign created");
                    setOpen(false);
                    window.location.assign(`/cms/email-campaigns/${campaign.id}`);
                  }}
                >
                  Create
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : !campaigns || campaigns.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">No email campaigns yet.</CardContent>
          </Card>
        ) : (
          <div className="divide-y rounded-md border">
            {campaigns.map((c: any) => (
              <div key={c.id} className="flex items-center justify-between px-4 py-3">
                <div>
                  <Link to="/cms/email-campaigns/$campaignId" params={{ campaignId: c.id }} className="text-sm font-medium hover:underline">
                    {c.name}
                  </Link>
                  <p className="text-xs text-muted-foreground">{c.subject}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={c.status === "sent" ? "default" : "secondary"}>{c.status}</Badge>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    onClick={async () => {
                      if (!confirm(`Delete campaign "${c.name}"?`)) return;
                      await deleteCampaign.mutateAsync({ data: { id: c.id } });
                      toast.success("Deleted");
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
