import { createFileRoute } from "@tanstack/react-router";
import { AppTopbar } from "@/components/app/app-topbar";
import { FileText, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/shared/components/empty-state";
import {
  useCampaignTemplates,
  useUpsertCampaignTemplate,
  useDeleteCampaignTemplate,
  useMarketingExtrasRealtime,
} from "@/hooks/use-marketing-extras";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/campaign-templates")({
  component: CampaignTemplatesPage,
});

function CampaignTemplatesPage() {
  const { t: tx } = useTranslation("campaigns");
  useMarketingExtrasRealtime();
  const { data: templates, isLoading } = useCampaignTemplates();
  const upsert = useUpsertCampaignTemplate();
  const del = useDeleteCampaignTemplate();
  const [editing, setEditing] = useState<null | {
    id?: string;
    name: string;
    description: string;
    category: string;
    channel: string;
    message_body: string;
  }>(null);

  return (
    <>
      <AppTopbar
        title={tx("campaignTemplatesPage.campaignTemplates")}
        subtitle={tx("campaignTemplatesPage.reusablePresetsForBroadcastsDrips")}
        actions={
          <Button
            size="sm"
            onClick={() =>
              setEditing({
                name: "",
                description: "",
                category: "promotional",
                channel: "whatsapp",
                message_body: "",
              })
            }
          >
            <Plus className="w-4 h-4" /> {tx("campaignTemplatesPage.newTemplate")}
          </Button>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {editing && (
          <Card className="p-4 space-y-3">
            <div className="font-medium">{editing.id ? "Edit template" : "New template"}</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Input
                placeholder={tx("campaignTemplatesPage.templateName")}
                value={editing.name}
                onChange={(e) => setEditing((f) => (f ? { ...f, name: e.target.value } : f))}
              />
              <Input
                placeholder={tx("campaignTemplatesPage.categoryPromotionalTransactional")}
                value={editing.category}
                onChange={(e) => setEditing((f) => (f ? { ...f, category: e.target.value } : f))}
              />
              <Input
                className="md:col-span-2"
                placeholder={tx("campaignTemplatesPage.description")}
                value={editing.description}
                onChange={(e) => setEditing((f) => (f ? { ...f, description: e.target.value } : f))}
              />
              <Textarea
                className="md:col-span-2 min-h-[120px] font-mono"
                placeholder="Message body — use {{first_name}} for variables"
                value={editing.message_body}
                onChange={(e) =>
                  setEditing((f) => (f ? { ...f, message_body: e.target.value } : f))
                }
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setEditing(null)}>
                {tx("campaignTemplatesPage.cancel")}
              </Button>
              <Button
                size="sm"
                disabled={!editing.name || upsert.isPending}
                onClick={async () => {
                  await upsert.mutateAsync({
                    id: editing.id,
                    name: editing.name,
                    description: editing.description || null,
                    category: editing.category || null,
                    channel: editing.channel,
                    message_body: editing.message_body || null,
                  });
                  setEditing(null);
                }}
              >
                {tx("campaignTemplatesPage.saveTemplate")}
              </Button>
            </div>
          </Card>
        )}

        {isLoading ? (
          <div className="text-base text-muted-foreground">{tx("campaignTemplatesPage.loading")}</div>
        ) : !templates || templates.length === 0 ? (
          <Card>
            <EmptyState icon={FileText} title={tx("campaignTemplatesPage.noTemplatesYet")} />
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {templates.map((t) => (
              <Card key={t.id} className="p-4">
                <div className="flex items-start gap-2">
                  <div className="w-9 h-9 rounded-[12px] bg-[var(--brand-soft)] text-brand grid place-items-center">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{t.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {t.category ?? "general"}{" "}
                      {tx("campaignTemplatesPage.used", {
                        channel: t.channel,
                        usage_count: t.usage_count,
                      })}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() =>
                      setEditing({
                        id: t.id,
                        name: t.name,
                        description: t.description ?? "",
                        category: t.category ?? "",
                        channel: t.channel,
                        message_body: t.message_body ?? "",
                      })
                    }
                  >
                    {tx("campaignTemplatesPage.edit")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => del.mutate(t.id)}
                    className="text-muted-foreground hover:text-destructive"
                    aria-label={tx("campaignTemplatesPage.delete")}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
                {t.message_body && (
                  <div className="text-xs text-muted-foreground mt-2 line-clamp-3 whitespace-pre-wrap">
                    {t.message_body}
                  </div>
                )}
              </Card>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
