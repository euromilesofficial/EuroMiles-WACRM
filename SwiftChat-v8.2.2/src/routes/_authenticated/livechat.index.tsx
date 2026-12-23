import { createFileRoute, Link } from "@tanstack/react-router";
import { AppTopbar } from "@/components/app/app-topbar";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  listVisitors,
  listRoutingRules,
  upsertRoutingRule,
  deleteRoutingRule,
} from "@/lib/livechat/livechat.functions";
import {
  listAgentPresence,
  setMyPresence,
  listQueue,
  claimFromQueue,
  previewRouting,
} from "@/lib/livechat/routing.functions";
import {
  Users,
  Route as RouteIcon,
  Plus,
  Trash2,
  Loader2,
  Globe,
  Headphones,
  ListOrdered,
  Sparkles,
  Crown,
  CircleDot,
  Timer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { StatCard } from "@/shared/components/stat-card";
import { SegmentedControl } from "@/shared/components/segmented-control";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useState } from "react";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { formatDistanceToNow } from "date-fns";
import { SelectMenu } from "@/components/ui/select-menu";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/livechat/")({
  head: () => ({
    meta: [
      { title: "Live Chat" },
      {
        name: "description",
        content: "Visitors, intelligent routing, agent presence and the live-chat queue.",
      },
    ],
  }),
  component: LiveChatPage,
});

interface RuleRow {
  id: string;
  name: string;
  priority: number;
  enabled: boolean;
  route_to: string;
  strategy: string;
  match_pages: string[];
  match_keywords: string[];
  match_country: string[];
  match_language: string[];
  match_business_hours: boolean | null;
  match_vip: boolean | null;
  match_priority: string[];
  required_skills: string[];
  department_id: string | null;
  agent_id: string | null;
  auto_message: string | null;
}

interface VisitorRow {
  id: string;
  visitor_key: string;
  display_name: string | null;
  email: string | null;
  phone: string | null;
  country: string | null;
  city: string | null;
  device: string | null;
  browser: string | null;
  last_seen_at: string;
  visits_count: number;
  page_views: number;
  contact_id?: string | null;
  utm_source?: string | null;
}

function LiveChatPage() {
  const { t } = useTranslation("helpdesk");
  const ws = useCurrentWorkspace();
  const workspaceId = ws.data?.id;

  return (
    <div>
      <AppTopbar
        title={t("liveChatPage.liveChat")}
        subtitle={t("liveChatPage.widgetVisitorsRoutingQueue")}
      />
      <div className="p-6 max-w-7xl mx-auto w-full">
        <Tabs defaultValue="visitors">
          <TabsList>
            <TabsTrigger value="visitors">
              <Users className="mr-2 h-4 w-4" />
              {t("liveChatPage.visitors")}
            </TabsTrigger>
            <TabsTrigger value="agents">
              <Headphones className="mr-2 h-4 w-4" />
              {t("liveChatPage.agents")}
            </TabsTrigger>
            <TabsTrigger value="queue">
              <ListOrdered className="mr-2 h-4 w-4" />
              {t("liveChatPage.queue")}
            </TabsTrigger>
            <TabsTrigger value="routing">
              <RouteIcon className="mr-2 h-4 w-4" />
              {t("liveChatPage.routingRules")}
            </TabsTrigger>
            <TabsTrigger value="simulator">
              <Sparkles className="mr-2 h-4 w-4" />
              {t("liveChatPage.simulator")}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="visitors" className="mt-4">
            {workspaceId ? <VisitorsTab workspaceId={workspaceId} /> : <Loader />}
          </TabsContent>
          <TabsContent value="agents" className="mt-4">
            {workspaceId ? <AgentsTab workspaceId={workspaceId} /> : <Loader />}
          </TabsContent>
          <TabsContent value="queue" className="mt-4">
            {workspaceId ? <QueueTab workspaceId={workspaceId} /> : <Loader />}
          </TabsContent>
          <TabsContent value="routing" className="mt-4">
            {workspaceId ? <RulesTab workspaceId={workspaceId} /> : <Loader />}
          </TabsContent>
          <TabsContent value="simulator" className="mt-4">
            {workspaceId ? <SimulatorTab workspaceId={workspaceId} /> : <Loader />}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function Loader() {
  return (
    <div className="flex items-center justify-center py-12">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  );
}

function VisitorsTab({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation("helpdesk");
  const q = useQuery({
    queryKey: ["livechat-visitors", workspaceId],
    queryFn: () => listVisitors({ data: { workspaceId } }),
    refetchInterval: 15_000,
  });
  const rows = (q.data ?? []) as VisitorRow[];
  if (q.isLoading) return <Loader />;
  if (!rows.length) {
    return (
      <div className="layer-2 p-12 text-center">
        <Globe className="mx-auto h-8 w-8 text-muted-foreground" />
        <h3 className="mt-4 text-lg font-medium">{t("visitorsTab.noVisitorsYet")}</h3>
        <p className="mt-1 text-base text-muted-foreground">
          {t("visitorsTab.installTheWidgetOnYour")}
        </p>
      </div>
    );
  }
  return (
    <div className="overflow-hidden layer-2">
      <table className="w-full text-base">
        <thead className="bg-muted/50 text-left uppercase text-[11px] text-muted-foreground">
          <tr>
            <th className="px-4 py-2">{t("visitorsTab.visitor")}</th>
            <th className="px-4 py-2">{t("visitorsTab.contact")}</th>
            <th className="px-4 py-2">{t("visitorsTab.location")}</th>
            <th className="px-4 py-2">{t("visitorsTab.device")}</th>
            <th className="px-4 py-2">{t("visitorsTab.source")}</th>
            <th className="px-4 py-2">{t("visitorsTab.visits")}</th>
            <th className="px-4 py-2">{t("visitorsTab.lastSeen")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((v) => {
            const returning = v.visits_count > 1;
            return (
              <tr key={v.id} className="border-t border-border hover:bg-muted/30">
                <td className="px-4 py-2 font-medium">
                  <Link
                    to="/livechat/visitors/$visitorId"
                    params={{ visitorId: v.id }}
                    className="hover:underline"
                  >
                    {v.display_name ?? `Visitor ${v.visitor_key.slice(0, 6)}`}
                  </Link>
                  {returning && (
                    <Badge variant="secondary" className="ml-2">
                      {t("visitorsTab.returning")}
                    </Badge>
                  )}
                  {v.contact_id && <Badge className="ml-2">{t("visitorsTab.known")}</Badge>}
                </td>
                <td className="px-4 py-2 text-muted-foreground">{v.email ?? v.phone ?? "—"}</td>
                <td className="px-4 py-2 text-muted-foreground">
                  {[v.city, v.country].filter(Boolean).join(", ") || "—"}
                </td>
                <td className="px-4 py-2 text-muted-foreground">
                  {[v.browser, v.device].filter(Boolean).join(" · ") || "—"}
                </td>
                <td className="px-4 py-2 text-muted-foreground">
                  {(v as VisitorRow & { utm_source?: string | null }).utm_source ?? "—"}
                </td>
                <td className="px-4 py-2">{v.visits_count}</td>
                <td className="px-4 py-2 text-muted-foreground">
                  {formatDistanceToNow(new Date(v.last_seen_at), { addSuffix: true })}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

interface AgentRow {
  user_id: string;
  presence: "online" | "away" | "busy" | "offline" | string;
  status_message: string | null;
  skills: string[];
  languages: string[];
  departments: string[];
  max_concurrent: number;
  current_load: number;
  last_active_at: string | null;
  last_assigned_at: string | null;
  display_name: string;
  avatar_url: string | null;
}

const PRESENCE_STYLES: Record<string, string> = {
  online: "bg-emerald-500",
  away: "bg-amber-500",
  busy: "bg-destructive",
  offline: "bg-muted-foreground/40",
};

function AgentsTab({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation("helpdesk");
  const qc = useQueryClient();
  const [myStatus, setMyStatus] = useState<"online" | "away" | "busy" | "offline">("online");
  const q = useQuery({
    queryKey: ["livechat-agents", workspaceId],
    queryFn: () => listAgentPresence({ data: { workspaceId } }),
    refetchInterval: 10_000,
  });
  const agents = (q.data ?? []) as AgentRow[];

  const setPresence = useMutation({
    mutationFn: (presence: "online" | "away" | "busy" | "offline") =>
      setMyPresence({ data: { workspaceId, presence } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["livechat-agents", workspaceId] }),
    onError: (e: Error) => toast.error(e.message),
  });

  if (q.isLoading) return <Loader />;

  const total = agents.length;
  const online = agents.filter((a) => a.presence === "online").length;
  const busy = agents.filter((a) => a.presence === "busy").length;
  const away = agents.filter((a) => a.presence === "away").length;
  const totalLoad = agents.reduce((s, a) => s + (a.current_load ?? 0), 0);
  const capacity = agents.reduce((s, a) => s + (a.max_concurrent ?? 0), 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label={t("agentsTab.agents")} value={String(total)} timeframe="" />
        <StatCard
          label={t("agentsTab.online")}
          value={String(online)}
          tone="success"
          timeframe=""
        />
        <StatCard label={t("agentsTab.busyAway")} value={`${busy} / ${away}`} timeframe="" />
        <StatCard
          label={t("agentsTab.load")}
          value={`${totalLoad} / ${capacity || "∞"}`}
          timeframe=""
        />
      </div>

      <div className="flex flex-wrap items-center gap-3 layer-2 p-3">
        <span className="text-base font-semibold">{t("agentsTab.myStatus")}</span>
        <SegmentedControl
          value={myStatus}
          onChange={(p) => {
            setMyStatus(p);
            setPresence.mutate(p);
          }}
          size="sm"
          ariaLabel="My status"
          options={(["online", "away", "busy", "offline"] as const).map((p) => ({
            value: p,
            label: <span className="capitalize">{p}</span>,
            icon: <span className={`h-2 w-2 rounded-full ${PRESENCE_STYLES[p]}`} />,
          }))}
        />
      </div>

      <div className="overflow-hidden layer-2">
        <table className="w-full text-base">
          <thead className="bg-muted/50 text-left uppercase text-[11px] text-muted-foreground">
            <tr>
              <th className="px-4 py-2">{t("agentsTab.agent")}</th>
              <th className="px-4 py-2">{t("agentsTab.presence")}</th>
              <th className="px-4 py-2">{t("agentsTab.load")}</th>
              <th className="px-4 py-2">{t("agentsTab.skills")}</th>
              <th className="px-4 py-2">{t("agentsTab.languages")}</th>
              <th className="px-4 py-2">{t("agentsTab.lastActive")}</th>
            </tr>
          </thead>
          <tbody>
            {agents.map((a) => (
              <tr key={a.user_id} className="border-t border-border">
                <td className="px-4 py-2 font-medium">{a.display_name}</td>
                <td className="px-4 py-2 capitalize">
                  <span
                    className={`mr-2 inline-block h-2 w-2 rounded-full ${PRESENCE_STYLES[a.presence] ?? PRESENCE_STYLES.offline}`}
                  />
                  {a.presence}
                </td>
                <td className="px-4 py-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs">
                      {a.current_load}/{a.max_concurrent || "∞"}
                    </span>
                    <div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full bg-primary"
                        style={{
                          width: `${Math.min(100, (a.current_load / Math.max(1, a.max_concurrent)) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                </td>
                <td className="px-4 py-2">
                  <div className="flex flex-wrap gap-1">
                    {(a.skills ?? []).slice(0, 4).map((s) => (
                      <Badge key={s} variant="secondary">
                        {s}
                      </Badge>
                    ))}
                    {a.skills?.includes("vip") && <Crown className="h-3.5 w-3.5 text-amber-500" />}
                  </div>
                </td>
                <td className="px-4 py-2 text-muted-foreground">
                  {a.languages?.join(", ") || "—"}
                </td>
                <td className="px-4 py-2 text-muted-foreground">
                  {a.last_active_at
                    ? formatDistanceToNow(new Date(a.last_active_at), { addSuffix: true })
                    : "—"}
                </td>
              </tr>
            ))}
            {agents.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-base text-muted-foreground">
                  {t("agentsTab.noAgentsYetSetYour")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface QueueRow {
  id: string;
  conversation_id: string;
  target_department_id: string | null;
  priority: string;
  required_skills: string[];
  reason: string | null;
  status: string;
  entered_at: string;
  assigned_to: string | null;
}

function QueueTab({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation("helpdesk");
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["livechat-queue", workspaceId],
    queryFn: () => listQueue({ data: { workspaceId } }),
    refetchInterval: 5_000,
  });
  const rows = (q.data ?? []) as QueueRow[];

  const claim = useMutation({
    mutationFn: (queueId: string) => claimFromQueue({ data: { workspaceId, queueId } }),
    onSuccess: () => {
      toast.success(t("queueTab.toastConversationClaimed"));
      qc.invalidateQueries({ queryKey: ["livechat-queue", workspaceId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (q.isLoading) return <Loader />;
  if (!rows.length) {
    return (
      <div className="layer-2 p-8 text-center text-base text-muted-foreground">
        {t("queueTab.theQueueIsEmptyNew")}
      </div>
    );
  }
  return (
    <div className="overflow-hidden layer-2">
      <table className="w-full text-base">
        <thead className="bg-muted/50 text-left uppercase text-[11px] text-muted-foreground">
          <tr>
            <th className="px-4 py-2">#</th>
            <th className="px-4 py-2">{t("queueTab.priority")}</th>
            <th className="px-4 py-2">{t("queueTab.skills")}</th>
            <th className="px-4 py-2">{t("queueTab.reason")}</th>
            <th className="px-4 py-2">{t("queueTab.waiting")}</th>
            <th className="px-4 py-2">{t("queueTab.status")}</th>
            <th className="px-4 py-2"></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, idx) => (
            <tr key={r.id} className="border-t border-border">
              <td className="px-4 py-2 font-mono text-xs">{idx + 1}</td>
              <td className="px-4 py-2 capitalize">
                <PriorityBadge value={r.priority} />
              </td>
              <td className="px-4 py-2">
                <div className="flex flex-wrap gap-1">
                  {(r.required_skills ?? []).map((s) => (
                    <Badge key={s} variant="secondary">
                      {s}
                    </Badge>
                  ))}
                </div>
              </td>
              <td className="px-4 py-2 text-muted-foreground">{r.reason ?? "—"}</td>
              <td className="px-4 py-2 text-muted-foreground">
                <Timer className="mr-1 inline h-3 w-3" />
                {formatDistanceToNow(new Date(r.entered_at), { addSuffix: false })}
              </td>
              <td className="px-4 py-2">
                <Badge variant={r.status === "waiting" ? "outline" : "default"}>{r.status}</Badge>
              </td>
              <td className="px-4 py-2 text-right">
                {r.status === "waiting" && (
                  <Button size="sm" onClick={() => claim.mutate(r.id)} disabled={claim.isPending}>
                    {t("queueTab.claim")}
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PriorityBadge({ value }: { value: string }) {
  const variants: Record<string, "danger" | "warning" | "outline" | "neutral"> = {
    urgent: "danger",
    high: "warning",
    normal: "outline",
    low: "neutral",
  };
  return (
    <Badge variant={variants[value] ?? variants.normal} className="capitalize">
      {value}
    </Badge>
  );
}

function RulesTab({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation("helpdesk");
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["livechat-rules", workspaceId],
    queryFn: () => listRoutingRules({ data: { workspaceId } }),
  });
  const rules = (q.data ?? []) as RuleRow[];

  const create = useMutation({
    mutationFn: () =>
      upsertRoutingRule({
        data: {
          workspaceId,
          name: "New rule",
          priority: 100,
          enabled: true,
          matchPages: [],
          matchKeywords: [],
          matchCountry: [],
          matchLanguage: [],
          matchBusinessHours: null,
          matchVip: null,
          matchPriority: [],
          requiredSkills: [],
          strategy: "auto",
          customConditions: {},
          routeTo: "ai",
        },
      }),
    onSuccess: () => {
      toast.success(t("rulesTab.toastRuleCreated"));
      qc.invalidateQueries({ queryKey: ["livechat-rules", workspaceId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteRoutingRule({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["livechat-rules", workspaceId] }),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-base text-muted-foreground">{t("rulesTab.rulesRunInAscendingPriority")}</p>
        <Button
          size="sm"
          className="rounded-full"
          onClick={() => create.mutate()}
          disabled={create.isPending}
        >
          <Plus className="h-4 w-4" />
          {t("rulesTab.newRule")}
        </Button>
      </div>
      {q.isLoading ? (
        <Loader />
      ) : rules.length === 0 ? (
        <div className="layer-2 p-8 text-center text-base text-muted-foreground">
          {t("rulesTab.noRoutingRulesYetAll")}
        </div>
      ) : (
        <div className="space-y-2">
          {rules.map((r) => (
            <RuleCard
              key={r.id}
              rule={r}
              workspaceId={workspaceId}
              onDelete={() => remove.mutate(r.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function joinList(v: string[]): string {
  return v.join(", ");
}
function splitList(v: string): string[] {
  return v
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function RuleCard({
  rule,
  workspaceId,
  onDelete,
}: {
  rule: RuleRow;
  workspaceId: string;
  onDelete: () => void;
}) {
  const { t } = useTranslation("helpdesk");
  const qc = useQueryClient();
  const [local, setLocal] = useState({
    name: rule.name,
    priority: rule.priority,
    enabled: rule.enabled,
    routeTo: rule.route_to as "ai" | "department" | "agent" | "queue",
    strategy: (rule.strategy ?? "auto") as
      "auto" | "round_robin" | "least_busy" | "department" | "skill",
    pages: joinList(rule.match_pages ?? []),
    keywords: joinList(rule.match_keywords ?? []),
    country: joinList(rule.match_country ?? []),
    language: joinList(rule.match_language ?? []),
    priorityMatch: joinList(rule.match_priority ?? []),
    skills: joinList(rule.required_skills ?? []),
    hours: rule.match_business_hours,
    vip: rule.match_vip,
    autoMessage: rule.auto_message ?? "",
  });

  const save = useMutation({
    mutationFn: () =>
      upsertRoutingRule({
        data: {
          id: rule.id,
          workspaceId,
          name: local.name,
          priority: Number(local.priority) || 100,
          enabled: local.enabled,
          routeTo: local.routeTo,
          strategy: local.strategy,
          matchPages: splitList(local.pages),
          matchKeywords: splitList(local.keywords),
          matchCountry: splitList(local.country).map((x) => x.toUpperCase()),
          matchLanguage: splitList(local.language).map((x) => x.toLowerCase()),
          matchPriority: splitList(local.priorityMatch)
            .filter((x) => ["low", "normal", "high", "urgent"].includes(x.toLowerCase()))
            .map((x) => x.toLowerCase()) as ("low" | "normal" | "high" | "urgent")[],
          requiredSkills: splitList(local.skills),
          matchBusinessHours: local.hours,
          matchVip: local.vip,
          customConditions: {},
          autoMessage: local.autoMessage || null,
        },
      }),
    onSuccess: () => {
      toast.success(t("ruleCard.toastRuleSaved"));
      qc.invalidateQueries({ queryKey: ["livechat-rules", workspaceId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const isDirty =
    local.name !== rule.name ||
    Number(local.priority) !== rule.priority ||
    local.enabled !== rule.enabled ||
    local.routeTo !== rule.route_to ||
    local.strategy !== (rule.strategy ?? "auto") ||
    local.pages !== joinList(rule.match_pages ?? []) ||
    local.keywords !== joinList(rule.match_keywords ?? []) ||
    local.country !== joinList(rule.match_country ?? []) ||
    local.language !== joinList(rule.match_language ?? []) ||
    local.priorityMatch !== joinList(rule.match_priority ?? []) ||
    local.skills !== joinList(rule.required_skills ?? []) ||
    local.hours !== rule.match_business_hours ||
    local.vip !== rule.match_vip ||
    local.autoMessage !== (rule.auto_message ?? "");

  return (
    <div className="layer-2 p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <Input
            className="h-10 w-60 font-medium"
            placeholder={t("ruleCard.ruleName")}
            value={local.name}
            onChange={(e) => setLocal({ ...local, name: e.target.value })}
          />
          <Badge variant="outline" className="gap-1.5 font-normal text-muted-foreground">
            <span className="font-medium uppercase text-[11px] text-foreground">{rule.route_to}</span>
            <span aria-hidden>·</span>
            <span className="capitalize">{(rule.strategy ?? "auto").replace(/_/g, " ")}</span>
          </Badge>
        </div>
        <div className="flex items-center gap-2.5">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-muted-foreground select-none">
            <Switch
              checked={local.enabled}
              onCheckedChange={(v) => setLocal({ ...local, enabled: v })}
            />
            <span>{t("ruleCard.enabled")}</span>
          </label>
          <span className="h-5 w-px bg-border" aria-hidden />
          <Button
            size="sm"
            variant={isDirty ? "default" : "light"}
            className="rounded-full"
            onClick={() => save.mutate()}
            disabled={save.isPending || !isDirty}
          >
            {save.isPending ? "Saving..." : isDirty ? "Save" : "Saved"}
          </Button>
          <Button
            size="iconSM"
            variant="ghost"
            aria-label={t("ruleCard.deleteRule")}
            className="text-muted-foreground hover:text-destructive"
            onClick={onDelete}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <FieldNum
          label={t("ruleCard.priority")}
          value={local.priority}
          onChange={(v) => setLocal({ ...local, priority: v })}
        />
        <FieldSelect
          label={t("ruleCard.routeTo")}
          value={local.routeTo}
          onChange={(v) => setLocal({ ...local, routeTo: v as typeof local.routeTo })}
          options={[
            { v: "ai", l: "AI" },
            { v: "department", l: "Department" },
            { v: "agent", l: "Agent" },
            { v: "queue", l: "Queue" },
          ]}
        />
        <FieldSelect
          label={t("ruleCard.strategy")}
          value={local.strategy}
          onChange={(v) => setLocal({ ...local, strategy: v as typeof local.strategy })}
          options={[
            { v: "auto", l: "Auto (skill → least busy)" },
            { v: "round_robin", l: "Round Robin" },
            { v: "least_busy", l: "Least Busy Agent" },
            { v: "department", l: "Department Only" },
            { v: "skill", l: "Agent Skills" },
          ]}
        />
        <FieldTri
          label={t("ruleCard.businessHours")}
          value={local.hours}
          onChange={(v) => setLocal({ ...local, hours: v })}
          labels={["Any", "Open only", "Closed only"]}
        />

        <FieldText
          label={t("ruleCard.pagesSubstrings")}
          value={local.pages}
          onChange={(v) => setLocal({ ...local, pages: v })}
          placeholder={t("ruleCard.pricingCheckout")}
        />
        <FieldText
          label={t("ruleCard.keywords")}
          value={local.keywords}
          onChange={(v) => setLocal({ ...local, keywords: v })}
          placeholder={t("ruleCard.refundCancelHuman")}
        />
        <FieldText
          label={t("ruleCard.countriesIso")}
          value={local.country}
          onChange={(v) => setLocal({ ...local, country: v })}
          placeholder={t("ruleCard.usGb")}
        />
        <FieldText
          label={t("ruleCard.languages")}
          value={local.language}
          onChange={(v) => setLocal({ ...local, language: v })}
          placeholder={t("ruleCard.enEsFr")}
        />

        <FieldText
          label={t("ruleCard.requiredSkills")}
          value={local.skills}
          onChange={(v) => setLocal({ ...local, skills: v })}
          placeholder={t("ruleCard.billingTier2Vip")}
        />
        <FieldText
          label={t("ruleCard.customerPriority")}
          value={local.priorityMatch}
          onChange={(v) => setLocal({ ...local, priorityMatch: v })}
          placeholder={t("ruleCard.highUrgent")}
        />
        <FieldTri
          label={t("ruleCard.vipVisitors")}
          value={local.vip}
          onChange={(v) => setLocal({ ...local, vip: v })}
          labels={["Any", "VIP only", "Non-VIP only"]}
        />
        <div className="md:col-span-1">
          <Label className="text-xs">{t("ruleCard.autoMessage")}</Label>
          <Textarea
            rows={2}
            value={local.autoMessage}
            onChange={(e) => setLocal({ ...local, autoMessage: e.target.value })}
            placeholder={t("ruleCard.youReBeingConnectedTo")}
          />
        </div>
      </div>
    </div>
  );
}

function FieldNum({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <Input type="number" value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}
function FieldText({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </div>
  );
}
function FieldSelect<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { v: string; l: string }[];
}) {
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <SelectMenu className="w-full" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.v} value={o.v}>
            {o.l}
          </option>
        ))}
      </SelectMenu>
    </div>
  );
}
function FieldTri({
  label,
  value,
  onChange,
  labels,
}: {
  label: string;
  value: boolean | null;
  onChange: (v: boolean | null) => void;
  labels: [string, string, string];
}) {
  const current = value === null ? "any" : value ? "yes" : "no";
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <SelectMenu
        className="w-full"
        value={current}
        onChange={(e) => {
          const v = e.target.value;
          onChange(v === "any" ? null : v === "yes");
        }}
      >
        <option value="any">{labels[0]}</option>
        <option value="yes">{labels[1]}</option>
        <option value="no">{labels[2]}</option>
      </SelectMenu>
    </div>
  );
}

// --- Simulator ---------------------------------------------------------------

function SimulatorTab({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation("helpdesk");
  const fmtZoned = useZonedDateFormatter();
  const [form, setForm] = useState({
    page: "/pricing",
    message: "I want a refund",
    country: "US",
    language: "en",
    isVip: false,
    priority: "normal" as "low" | "normal" | "high" | "urgent",
  });
  const preview = useMutation({
    mutationFn: () => previewRouting({ data: { workspaceId, ...form } }),
    onSuccess: () => toast.success(t("simulatorTab.toastRoutingSimulated")),
    onError: (e: Error) => toast.error(e.message),
  });
  const d = preview.data;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div className="space-y-3 layer-2 p-4">
        <FieldText
          label={t("simulatorTab.page")}
          value={form.page}
          onChange={(v) => setForm({ ...form, page: v })}
        />
        <div>
          <Label className="text-xs">{t("simulatorTab.firstMessage")}</Label>
          <Textarea
            rows={3}
            value={form.message}
            onChange={(e) => setForm({ ...form, message: e.target.value })}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <FieldText
            label={t("simulatorTab.country")}
            value={form.country}
            onChange={(v) => setForm({ ...form, country: v })}
          />
          <FieldText
            label={t("simulatorTab.language")}
            value={form.language}
            onChange={(v) => setForm({ ...form, language: v })}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <FieldSelect
            label={t("simulatorTab.customerPriority")}
            value={form.priority}
            onChange={(v) => setForm({ ...form, priority: v as typeof form.priority })}
            options={[
              { v: "low", l: "Low" },
              { v: "normal", l: "Normal" },
              { v: "high", l: "High" },
              { v: "urgent", l: "Urgent" },
            ]}
          />
          <div className="flex items-end gap-2">
            <Switch checked={form.isVip} onCheckedChange={(v) => setForm({ ...form, isVip: v })} />
            <span className="text-base">{t("simulatorTab.vipVisitor")}</span>
          </div>
        </div>
        <Button onClick={() => preview.mutate()} disabled={preview.isPending} className="w-full">
          <Sparkles className="mr-2 h-4 w-4" />
          {preview.isPending ? "Simulating" : "Simulate routing"}
        </Button>
      </div>

      <div className="layer-2 p-4">
        <h3 className="mb-2 flex items-center gap-2 text-base font-medium">
          <CircleDot className="h-4 w-4 text-primary" /> {t("simulatorTab.decision")}
        </h3>
        {preview.isPending && <Loader />}
        {preview.isError && !preview.isPending && (
          <div className="space-y-3">
            <p className="text-base text-destructive">
              {(preview.error as Error)?.message || "Simulation failed."}
            </p>
            <Button size="sm" variant="outline" onClick={() => preview.mutate()}>
              {t("simulatorTab.retry")}
            </Button>
          </div>
        )}
        {d && !preview.isPending && (
          <dl className="space-y-2 text-base">
            <Row k="Route" v={<Badge>{d.route_to}</Badge>} />
            <Row k="Strategy" v={<Badge variant="secondary">{d.strategy}</Badge>} />
            <Row
              k="Rule"
              v={
                d.ruleId ? (
                  <span title={d.ruleId}>{d.ruleName ?? "Unnamed rule"}</span>
                ) : (
                  <span className="text-muted-foreground">{t("simulatorTab.noneDefault")}</span>
                )
              }
            />
            <Row
              k="Agent"
              v={
                d.agentId ? (
                  <span title={d.agentId}>{d.agentName ?? "Agent"}</span>
                ) : (
                  <span className="text-muted-foreground">n/a</span>
                )
              }
            />
            <Row
              k="Department"
              v={
                d.departmentId ? (
                  <span title={d.departmentId}>{d.departmentName ?? "Department"}</span>
                ) : (
                  <span className="text-muted-foreground">n/a</span>
                )
              }
            />
            <Row k="Reason" v={<span className="text-muted-foreground">{d.reason}</span>} />
            {d.queuePosition !== null && (
              <Row
                k="Queue"
                v={
                  <span>
                    #{d.queuePosition} · ~{Math.round((d.estimatedWaitSeconds ?? 0) / 60)}
                    {t("simulatorTab.mWait")}
                  </span>
                }
              />
            )}
            {d.autoMessage && (
              <div className="mt-3 rounded-control bg-muted/40 p-3 text-xs italic">
                "{d.autoMessage}"
              </div>
            )}
            {d.simulatedAt && (
              <p className="pt-2 text-xs text-muted-foreground">
                {t("simulatorTab.simulatedAt")}{" "}
                {fmtZoned(new Date(d.simulatedAt), { timeStyle: "short" })}
              </p>
            )}
          </dl>
        )}
        {!d && !preview.isPending && !preview.isError && (
          <p className="text-base text-muted-foreground">{t("simulatorTab.runASimulationToSee")}</p>
        )}
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border/60 pb-1">
      <dt className="uppercase text-[11px] text-muted-foreground">{k}</dt>
      <dd className="text-base">{v}</dd>
    </div>
  );
}
