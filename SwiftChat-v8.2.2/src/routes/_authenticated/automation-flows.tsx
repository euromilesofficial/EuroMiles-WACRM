import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppTopbar } from "@/components/app/app-topbar";
import {
  Workflow,
  Plus,
  Play,
  Pause,
  Zap,
  MessageSquare,
  Users,
  ShoppingCart,
  CalendarClock,
  Bot,
  Sparkles,
  Clock,
  CheckCircle2,
  XCircle,
  ArrowRight,
} from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RichTextarea } from "@/shared/components/rich-textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { KpiTile, SectionHeader } from "@/components/ui/pro-patterns";
import { sbAny } from "@/lib/supabase/untyped";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/automation-flows")({
  component: AutomationFlowsPage,
});

type FlowRow = {
  id: string;
  name: string;
  description: string | null;
  status: "draft" | "active" | "paused";
  trigger_type: string;
  runs_count: number;
  last_run_at: string | null;
  last_run_status: string | null;
  updated_at: string;
};

const TEMPLATES = [
  {
    id: "welcome",
    title: "New Contact Welcome",
    desc: "Greet fresh leads on WhatsApp with a branded intro.",
    icon: MessageSquare,
    tint: "text-success",
    trigger: "contact.created",
  },
  {
    id: "abandoned-cart",
    title: "Abandoned Cart Recovery",
    desc: "Nudge shoppers who leave items behind.",
    icon: ShoppingCart,
    tint: "text-primary",
    trigger: "cart.abandoned",
  },
  {
    id: "lead-qualify",
    title: "AI Lead Qualification",
    desc: "Score, tag and route inbound leads.",
    icon: Sparkles,
    tint: "text-accent",
    trigger: "lead.created",
  },
  {
    id: "reminder",
    title: "Appointment Reminder",
    desc: "Send a 24h reminder before every booking.",
    icon: CalendarClock,
    tint: "text-warning",
    trigger: "appointment.upcoming",
  },
  {
    id: "handoff",
    title: "Bot to Human Handoff",
    desc: "Escalate to an agent when confidence drops.",
    icon: Bot,
    tint: "text-primary",
    trigger: "chatbot.handoff",
  },
  {
    id: "reengage",
    title: "Customer Re-engagement",
    desc: "Win back contacts idle for 30 days.",
    icon: Users,
    tint: "text-accent",
    trigger: "contact.idle",
  },
];

function AutomationFlowsPage() {
  const { t: tx } = useTranslation("automations");
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [dlg, setDlg] = useState(false);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [tpl, setTpl] = useState<string | null>(null);

  const { data: flows = [], isLoading } = useQuery({
    queryKey: ["automation-flows"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("automations")
        .select(
          "id, name, description, status, trigger_type, runs_count, last_run_at, last_run_status, updated_at",
        )
        .order("updated_at", { ascending: false })
        .limit(60);
      if (error) throw error;
      return (data ?? []) as FlowRow[];
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      const { data: sess } = await supabase.auth.getUser();
      const { data: mem } = await supabase
        .from("workspace_members")
        .select("workspace_id")
        .eq("user_id", sess.user?.id ?? "")
        .limit(1)
        .single();
      if (!mem?.workspace_id) throw new Error("No workspace");
      const template = TEMPLATES.find((t) => t.id === tpl);
      const { data, error } = await sbAny(supabase)
        .from("automations")
        .insert({
          workspace_id: mem.workspace_id,
          name: name || template?.title || "Untitled Flow",
          description: desc || template?.desc || null,
          trigger_type: template?.trigger ?? "manual",
          status: "draft",
          graph: { nodes: [], edges: [] } as unknown as never,
          created_by: sess.user?.id,
        })
        .select("id")
        .single();
      if (error) throw error;
      return data.id as string;
    },
    onSuccess: (id) => {
      toast.success(tx("automationFlowsPage.toastFlowCreated"));
      setDlg(false);
      setName("");
      setDesc("");
      setTpl(null);
      qc.invalidateQueries({ queryKey: ["automation-flows"] });
      navigate({ to: "/automations/$workflowId", params: { workflowId: id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggle = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: FlowRow["status"] }) => {
      const next = status === "active" ? "paused" : "active";
      const { error } = await sbAny(supabase)
        .from("automations")
        .update({ status: next })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["automation-flows"] }),
  });

  const stats = {
    total: flows.length,
    active: flows.filter((f) => f.status === "active").length,
    draft: flows.filter((f) => f.status === "draft").length,
    runs: flows.reduce((a, b) => a + (b.runs_count ?? 0), 0),
  };

  const openTemplate = (id: string) => {
    const t = TEMPLATES.find((x) => x.id === id);
    setTpl(id);
    setName(t?.title ?? "");
    setDesc(t?.desc ?? "");
    setDlg(true);
  };

  return (
    <>
      <AppTopbar
        title={tx("automationFlowsPage.automationFlows")}
        subtitle={tx("automationFlowsPage.designRunAndMonitorNo")}
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: "Total Flows", value: stats.total, icon: Workflow },
            { label: "Active", value: stats.active, icon: CheckCircle2 },
            { label: "Drafts", value: stats.draft, icon: Clock },
            { label: "Total Runs", value: stats.runs, icon: Zap },
          ].map((s) => (
            <KpiTile
              key={s.label}
              className="p-4"
              label={s.label}
              value={s.value}
              icon={<s.icon />}
            />
          ))}
        </div>

        {/* Templates */}
        <section>
          <SectionHeader
            className="mb-3"
            title={tx("automationFlowsPage.startFromATemplate")}
            subtitle={tx("automationFlowsPage.battleTestedFlowsYouCan")}
            actions={
              <Button
                size="sm"
                className="rounded-full"
                onClick={() => {
                  setTpl(null);
                  setName("");
                  setDesc("");
                  setDlg(true);
                }}
              >
                <Plus className="w-4 h-4 " /> {tx("automationFlowsPage.blankFlow")}
              </Button>
            }
          />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {TEMPLATES.map((t) => (
              <button
                key={t.id}
                onClick={() => openTemplate(t.id)}
                className="layer-2 text-left p-4 transition-colors hover:bg-[var(--bg-row-hover)] group"
              >
                <div
                  className={`w-9 h-9 rounded-[12px] bg-card border flex items-center justify-center ${t.tint}`}
                >
                  <t.icon className="w-4.5 h-4.5" />
                </div>
                <div className="mt-3 font-medium text-base">{t.title}</div>
                <div className="text-xs text-muted-foreground mt-1 line-clamp-2">{t.desc}</div>
                <div className="mt-3 flex items-center justify-between text-xs">
                  <span className="text-muted-foreground font-mono">{t.trigger}</span>
                  <span className="text-primary inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    {tx("automationFlowsPage.use")} <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Existing Flows */}
        <section>
          <SectionHeader
            className="mb-3"
            title={tx("automationFlowsPage.yourFlows")}
            subtitle={tx("automationFlowsPage.openTheVisualBuilderTo")}
            actions={
              <Link to="/automations" className="text-xs text-primary hover:underline">
                {tx("automationFlowsPage.advancedView")}
              </Link>
            }
          />
          {isLoading ? (
            <div className="layer-2 p-8 text-center text-base text-muted-foreground">
              {tx("automationFlowsPage.loadingFlows")}
            </div>
          ) : flows.length === 0 ? (
            <div className="layer-2 p-10 text-center">
              <Workflow className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
              <div className="font-semibold text-base">{tx("automationFlowsPage.noFlowsYet")}</div>
              <div className="text-xs text-muted-foreground mt-1">
                {tx("automationFlowsPage.pickATemplateAboveOr")}
              </div>
            </div>
          ) : (
            <div className="layer-2 divide-y divide-[var(--hairline)]">
              {flows.map((f) => (
                <div key={f.id} className="p-4 flex items-center gap-4">
                  <div className="w-9 h-9 rounded-[12px] bg-card border flex items-center justify-center shrink-0">
                    <Workflow className="w-4 h-4 text-muted-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <Link
                      to="/automations/$workflowId"
                      params={{ workflowId: f.id }}
                      className="font-medium text-base hover:text-primary truncate block"
                    >
                      {f.name}
                    </Link>
                    <div className="text-xs text-muted-foreground flex items-center gap-3 mt-0.5">
                      <span className="font-mono">{f.trigger_type}</span>
                      <span>
                        · {f.runs_count ?? 0} {tx("automationFlowsPage.runs")}
                      </span>
                      {f.last_run_status && (
                        <span className="inline-flex items-center gap-1">
                          {f.last_run_status === "success" ? (
                            <CheckCircle2 className="w-3 h-3 text-success" />
                          ) : (
                            <XCircle className="w-3 h-3 text-destructive" />
                          )}
                          {f.last_run_status}
                        </span>
                      )}
                    </div>
                  </div>
                  <Badge
                    variant={
                      f.status === "active"
                        ? "success"
                        : f.status === "paused"
                          ? "warning"
                          : "neutral"
                    }
                    className="capitalize"
                  >
                    {f.status}
                  </Badge>
                  <Button
                    variant="tactile"
                    size="iconSM"
                    onClick={() => toggle.mutate({ id: f.id, status: f.status })}
                    title={f.status === "active" ? "Pause" : "Activate"}
                  >
                    {f.status === "active" ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                  </Button>
                  <Button asChild size="sm" className="rounded-full">
                    <Link to="/automations/$workflowId" params={{ workflowId: f.id }}>
                      {tx("automationFlowsPage.openBuilder")} <ArrowRight className="w-3 h-3" />
                    </Link>
                  </Button>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <Dialog open={dlg} onOpenChange={setDlg}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tpl ? "Use template" : "New blank flow"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">
                {tx("automationFlowsPage.name")}
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={tx("automationFlowsPage.eGWelcomeNewLeads")}
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">
                {tx("automationFlowsPage.description")}
              </label>
              <RichTextarea
                value={desc}
                onChange={(v) => setDesc(v)}
                rows={3}
                placeholder={tx("automationFlowsPage.whatDoesThisFlowDo")}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDlg(false)}>
              {tx("automationFlowsPage.cancel")}
            </Button>
            <Button onClick={() => create.mutate()} disabled={create.isPending}>
              {create.isPending ? "Creating" : "Create & open builder"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
