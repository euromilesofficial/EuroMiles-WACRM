import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppTopbar } from "@/components/app/app-topbar";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { Loader2, Plus, Code2, Trash2, ExternalLink, Globe, CalendarClock } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { listChatbots } from "@/lib/chatbots/chatbots.functions";
import {
  listChatWidgets,
  createChatWidget,
  updateChatWidget,
  deleteChatWidget,
} from "@/lib/widgets/widgets.functions";
import { evaluateSchedule, mergeSchedule } from "@/lib/widgets/schedule";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import { EmptyState } from "@/shared/components/empty-state";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/widgets")({
  head: () => ({
    meta: [
      { title: "Chat Widgets — Embedded Systems" },
      {
        name: "description",
        content:
          "Manage embeddable chat widgets, install snippets, appearance, routing rules, and analytics.",
      },
    ],
  }),
  loader: () => ({
    breadcrumbs: [{ label: "Extensions" }, { label: "Chat Widgets" }],
  }),
  component: WidgetsListPage,
});

type WidgetRow = {
  id: string;
  name: string;
  chatbot_id: string | null;
  is_active: boolean;
  allowed_domains: string[];
  schedule: unknown;
  updated_at: string;
  created_at: string;
};

function WidgetsListPage() {
  const { t } = useTranslation("helpdesk");
  const { active } = useCurrentWorkspace();
  const workspaceId = active?.id;
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [chatbotId, setChatbotId] = useState<string>("");
  const [pending, setPending] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<WidgetRow | null>(null);

  const widgetsQ = useQuery({
    queryKey: ["chat-widgets", workspaceId],
    queryFn: () => listChatWidgets({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
  const botsQ = useQuery({
    queryKey: ["chatbots-min", workspaceId],
    queryFn: () => listChatbots({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });

  const createMut = useMutation({
    mutationFn: () =>
      createChatWidget({ data: { workspaceId: workspaceId!, name, chatbotId: chatbotId || null } }),
    onSuccess: ({ id }) => {
      toast.success(t("widgetsListPage.toastWidgetCreated"));
      setOpen(false);
      setName("");
      setChatbotId("");
      qc.invalidateQueries({ queryKey: ["chat-widgets", workspaceId] });
      navigate({ to: "/widgets/$widgetId", params: { widgetId: id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleMut = useMutation({
    mutationFn: (row: WidgetRow) =>
      updateChatWidget({ data: { widgetId: row.id, patch: { isActive: !row.is_active } } }),
    onSettled: () => qc.invalidateQueries({ queryKey: ["chat-widgets", workspaceId] }),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteChatWidget({ data: { widgetId: id } }),
    onSuccess: () => {
      toast.success(t("widgetsListPage.toastWidgetDeleted"));
      qc.invalidateQueries({ queryKey: ["chat-widgets", workspaceId] });
      setConfirmDelete(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = (widgetsQ.data ?? []) as WidgetRow[];
  const bots = botsQ.data ?? [];

  return (
    <div className="flex flex-col">
      <AppTopbar
        title={t("widgetsListPage.chatWidgets")}
        subtitle={t("widgetsListPage.embedAiChatOnAny")}
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="mr-2 size-4" /> {t("widgetsListPage.newWidget")}
          </Button>
        }
      />
      <main className="mx-auto w-full max-w-7xl px-4 py-6 md:px-6">
        <div className="mt-6 grid gap-3">
          {widgetsQ.isLoading && (
            <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
          )}
          {!widgetsQ.isLoading && rows.length === 0 && (
            <div className="layer-2">
              <EmptyState
                icon={Code2}
                title={t("widgetsListPage.noWidgetsYet")}
                description={t("widgetsListPage.createYourFirstEmbeddableChat")}
                action={
                  <Button size="sm" className="rounded-full" onClick={() => setOpen(true)}>
                    <Plus className="mr-2 size-4" /> {t("widgetsListPage.createWidget")}
                  </Button>
                }
                variant="compact"
              />
            </div>
          )}
          {rows.map((r) => {
            const sched = mergeSchedule(r.schedule);
            const evalResult = evaluateSchedule(sched);
            const liveNow = r.is_active && (!sched.enabled || evalResult.active);
            return (
              <Card key={r.id} className="flex items-center gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Link
                      to="/widgets/$widgetId"
                      params={{ widgetId: r.id }}
                      className="font-bold text-lg hover:underline"
                    >
                      {r.name}
                    </Link>
                    {!r.is_active ? (
                      <Badge variant="secondary">{t("widgetsListPage.off")}</Badge>
                    ) : liveNow ? (
                      <Badge variant="default">{t("widgetsListPage.live")}</Badge>
                    ) : (
                      <Badge variant="outline">{t("widgetsListPage.scheduledOff")}</Badge>
                    )}
                    {sched.enabled && (
                      <Badge variant="outline" className="gap-1">
                        <CalendarClock className="size-3" /> {sched.timezone}
                      </Badge>
                    )}
                    {r.allowed_domains.length > 0 && (
                      <Badge variant="outline" className="gap-1">
                        <Globe className="size-3" />{" "}
                        {t("widgetsListPage.domain", { length: r.allowed_domains.length })}
                        {r.allowed_domains.length === 1 ? "" : "s"}
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1 truncate text-muted-foreground text-xs">
                    ID: <code>{r.id}</code>
                  </p>
                </div>
                <Switch
                  checked={r.is_active}
                  disabled={pending === r.id}
                  onCheckedChange={() => {
                    setPending(r.id);
                    toggleMut.mutate(r, { onSettled: () => setPending(null) });
                  }}
                  aria-label={t("widgetsListPage.active")}
                />
                <Link to="/widgets/$widgetId" params={{ widgetId: r.id }}>
                  <Button variant="outline" size="sm" className="rounded-full">
                    <ExternalLink className="mr-2 size-4" /> {t("widgetsListPage.manage")}
                  </Button>
                </Link>
                <Button
                  variant="outline"
                  size="iconSM"
                  className="rounded-full"
                  aria-label={t("widgetsListPage.delete")}
                  onClick={() => setConfirmDelete(r)}
                >
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </Card>
            );
          })}
        </div>
      </main>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("widgetsListPage.createAChatWidget")}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <div>
              <label className="mb-1 block text-base font-medium">
                {t("widgetsListPage.widgetName")}
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("widgetsListPage.marketingSiteChat")}
              />
            </div>
            <div>
              <label className="mb-1 block text-base font-medium">
                {t("widgetsListPage.defaultChatbot")}
              </label>
              <Select value={chatbotId} onValueChange={setChatbotId}>
                <SelectTrigger>
                  <SelectValue placeholder={t("widgetsListPage.selectAChatbot")} />
                </SelectTrigger>
                <SelectContent>
                  {bots
                    .filter((b) => (b as { status: string }).status === "active")
                    .map((b) => (
                      <SelectItem key={(b as { id: string }).id} value={(b as { id: string }).id}>
                        {(b as { name: string }).name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("widgetsListPage.cancel")}
            </Button>
            <Button
              onClick={() => createMut.mutate()}
              disabled={!name.trim() || createMut.isPending}
            >
              {createMut.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
              {t("widgetsListPage.create")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(o: boolean) => {
          if (!o) setConfirmDelete(null);
        }}
        title={t("widgetsListPage.deleteWidget")}
        description={
          confirmDelete
            ? `This will permanently delete "${confirmDelete.name}" and stop any embeds using it.`
            : ""
        }
        confirmLabel={t("widgetsListPage.delete")}
        destructive
        onConfirm={() => {
          if (confirmDelete) deleteMut.mutate(confirmDelete.id);
        }}
      />
    </div>
  );
}
