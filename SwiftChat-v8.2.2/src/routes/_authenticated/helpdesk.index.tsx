import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listTickets, listCategories, listAgents } from "@/lib/helpdesk/helpdesk.functions";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu";
import { useState, useMemo, useEffect } from "react";
import { createPortal } from "react-dom";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { formatDistanceToNow } from "date-fns";
import {
  AlertCircle,
  User2,
  Clock,
  Tag as TagIcon,
  ChevronRight,
  ChevronDown,
  SlidersHorizontal,
  CircleDot,
  Flag,
  RotateCcw,
} from "lucide-react";
import { useTranslation } from "react-i18next";

type FilterKey = "status" | "priority" | "assignee";
const FILTER_SECTIONS = [
  {
    key: "status" as FilterKey,
    label: "Status",
    icon: CircleDot,
    options: [
      { value: "all", label: "All statuses" },
      { value: "open", label: "Open" },
      { value: "pending", label: "Pending" },
      { value: "resolved", label: "Resolved" },
      { value: "snoozed", label: "Snoozed" },
    ],
  },
  {
    key: "priority" as FilterKey,
    label: "Priority",
    icon: Flag,
    options: [
      { value: "all", label: "All priorities" },
      { value: "urgent", label: "Urgent" },
      { value: "high", label: "High" },
      { value: "normal", label: "Normal" },
      { value: "low", label: "Low" },
    ],
  },
  {
    key: "assignee" as FilterKey,
    label: "Assignee",
    icon: User2,
    options: [
      { value: "all", label: "All assignees" },
      { value: "me", label: "Assigned to me" },
      { value: "unassigned", label: "Unassigned" },
    ],
  },
];

export const Route = createFileRoute("/_authenticated/helpdesk/")({
  component: HelpdeskQueue,
});

const PRIORITY_VARIANT: Record<string, "danger" | "warning" | "info" | "neutral"> = {
  urgent: "danger",
  high: "warning",
  normal: "info",
  low: "neutral",
};

function HelpdeskQueue() {
  const { t: tx } = useTranslation("helpdesk");
  const [status, setStatus] = useState<string>("open");
  const [priority, setPriority] = useState<string>("all");
  const [assignee, setAssignee] = useState<string>("all");
  const [search, setSearch] = useState("");
  const listFn = useServerFn(listTickets);
  const catsFn = useServerFn(listCategories);
  const agentsFn = useServerFn(listAgents);

  const filters = useMemo(
    () => ({
      status: status === "all" ? undefined : status,
      priority: priority === "all" ? undefined : priority,
      assignee: assignee === "all" ? undefined : assignee,
      search: search.trim() || undefined,
      limit: 100,
    }),
    [status, priority, assignee, search],
  );

  const { data: tickets = [], isLoading } = useQuery({
    queryKey: ["helpdesk-tickets", filters],
    queryFn: () => listFn({ data: filters }),
  });
  const { data: cats = [] } = useQuery({ queryKey: ["helpdesk-cats"], queryFn: () => catsFn() });
  const { data: agents = [] } = useQuery({
    queryKey: ["helpdesk-agents"],
    queryFn: () => agentsFn(),
  });

  const catMap = useMemo(() => {
    const m = new Map<string, { name: string; color: string | null }>();
    for (const c of cats as Array<{ id: string; name: string; color: string | null }>)
      m.set(c.id, { name: c.name, color: c.color });
    return m;
  }, [cats]);
  const agentMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of agents as Array<{
      user_id: string;
      profiles?: { full_name?: string; email?: string } | null;
    }>) {
      m.set(a.user_id, a.profiles?.full_name || a.profiles?.email || "Agent");
    }
    return m;
  }, [agents]);

  // The filters live in the layout's tab row (right side) via a portal.
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setSlot(document.getElementById("helpdesk-toolbar-slot"));
  }, []);

  const values: Record<FilterKey, string> = { status, priority, assignee };
  const setters: Record<FilterKey, (v: string) => void> = {
    status: setStatus,
    priority: setPriority,
    assignee: setAssignee,
  };
  const activeCount = FILTER_SECTIONS.filter((s) => values[s.key] !== "all").length;

  const toolbar = (
    <>
      <ExpandableSearch
        value={search}
        onChange={setSearch}
        placeholder={tx("helpdeskQueue.searchTickets")}
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="h-9 gap-2 rounded-full">
            <SlidersHorizontal className="h-4 w-4" />
            {tx("helpdeskQueue.filters")}
            {activeCount > 0 && (
              <Badge variant="secondary" className="h-5 min-w-5 justify-center px-1.5">
                {activeCount}
              </Badge>
            )}
            <ChevronDown className="h-3.5 w-3.5 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {FILTER_SECTIONS.map((section) => {
            const current = section.options.find((o) => o.value === values[section.key]);
            return (
              <DropdownMenuSub key={section.key}>
                <DropdownMenuSubTrigger className="gap-2 cursor-pointer">
                  <section.icon className="h-4 w-4 text-muted-foreground" />
                  <span>{section.label}</span>
                  <span className="ml-auto truncate pr-1 text-xs text-muted-foreground">
                    {current?.label}
                  </span>
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent backLabel={section.label}>
                  <DropdownMenuRadioGroup
                    value={values[section.key]}
                    onValueChange={setters[section.key]}
                  >
                    {section.options.map((o) => (
                      <DropdownMenuRadioItem key={o.value} value={o.value}>
                        {o.label}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            );
          })}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="cursor-pointer"
            onSelect={() => {
              setStatus("open");
              setPriority("all");
              setAssignee("all");
            }}
          >
            <RotateCcw className="h-4 w-4" /> {tx("helpdeskQueue.resetFilters")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );

  return (
    <div className="space-y-4">
      {slot && createPortal(toolbar, slot)}

      {isLoading ? (
        <div className="text-base text-muted-foreground">{tx("helpdeskQueue.loadingTickets")}</div>
      ) : (tickets as unknown[]).length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-base text-muted-foreground">
            {tx("helpdeskQueue.noTicketsMatchTheseFilters")}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="divide-y">
            {(
              tickets as Array<{
                id: string;
                subject: string | null;
                status: string;
                priority: string;
                assigned_to: string | null;
                ticket_category_id: string | null;
                escalation_level: number | null;
                first_response_at: string | null;
                resolved_at: string | null;
                last_message_at: string | null;
                created_at: string;
                last_message_preview: string | null;
                ai_summary: string | null;
                channel: string;
              }>
            ).map((t) => {
              const cat = t.ticket_category_id ? catMap.get(t.ticket_category_id) : null;
              return (
                <Link
                  key={t.id}
                  to="/helpdesk/$id"
                  params={{ id: t.id }}
                  className="flex items-start gap-3 p-4 hover:bg-muted transition-colors"
                >
                  <div className="mt-1">
                    <AlertCircle
                      className={`h-4 w-4 ${t.priority === "urgent" ? "text-red-500" : "text-muted-foreground"}`}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="font-medium truncate">{t.subject || "(no subject)"}</div>
                      <Badge variant={PRIORITY_VARIANT[t.priority] ?? "outline"}>
                        {t.priority}
                      </Badge>
                      <Badge variant="secondary" className="text-xs">
                        {t.status}
                      </Badge>
                      {t.escalation_level && t.escalation_level > 0 ? (
                        <Badge variant="destructive" className="text-xs">
                          {tx("helpdeskQueue.escalatedL", { escalation_level: t.escalation_level })}
                        </Badge>
                      ) : null}
                      {cat ? (
                        <Badge
                          variant="outline"
                          className="text-xs"
                          style={{ borderColor: cat.color ?? undefined }}
                        >
                          <TagIcon className="h-3 w-3 " />
                          {cat.name}
                        </Badge>
                      ) : null}
                      <Badge variant="outline" className="uppercase text-[11px]">
                        {t.channel}
                      </Badge>
                    </div>
                    <div className="text-base text-muted-foreground truncate mt-1">
                      {t.last_message_preview || t.ai_summary || "—"}
                    </div>
                    <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <User2 className="h-3 w-3" />{" "}
                        {t.assigned_to ? (agentMap.get(t.assigned_to) ?? "Assigned") : "Unassigned"}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />{" "}
                        {formatDistanceToNow(new Date(t.last_message_at || t.created_at))}{" "}
                        {tx("helpdeskQueue.ago")}
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground mt-2" />
                </Link>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
