import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { toast } from "sonner";
import {
  searchTickets,
  bulkUpdateTickets,
  bulkDeleteTickets,
  mergeTickets,
  createTicket,
} from "@/lib/helpdesk/ticket-management.functions";
import { Button } from "@/components/ui/button";
import { FilterChip } from "@/components/ui/filter-chip";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { DatePicker, fromDateString, toDateString } from "@/shared/components";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Plus,
  Filter,
  Trash2,
  Merge,
  ChevronDown,
  Tag as TagIcon,
  ExternalLink,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/helpdesk/manage")({
  head: () => ({ meta: [{ title: "Ticket Management" }] }),
  component: TicketManagementPage,
});

type Filters = {
  q: string;
  status: string[];
  priority: string[];
  channel: string[];
  tags_any: string[];
  created_from?: string;
  created_to?: string;
  include_deleted: boolean;
  parent_only: boolean;
};

const DEFAULT_FILTERS: Filters = {
  q: "",
  status: [],
  priority: [],
  channel: [],
  tags_any: [],
  include_deleted: false,
  parent_only: false,
};

const STATUSES = ["open", "pending", "on_hold", "resolved", "closed"];
const PRIORITIES = ["low", "normal", "high", "urgent"];
const CHANNELS = ["web", "email", "whatsapp", "sms", "chat", "instagram", "facebook", "telegram"];

const FILTER_GROUPS = [
  { key: "status" as const, label: "Status", values: STATUSES },
  { key: "priority" as const, label: "Priority", values: PRIORITIES },
  { key: "channel" as const, label: "Channel", values: CHANNELS },
];

function priorityVariant(p?: string | null) {
  switch (p) {
    case "urgent":
      return "danger" as const;
    case "high":
      return "warning" as const;
    case "low":
      return "neutral" as const;
    default:
      return "info" as const;
  }
}

function statusVariant(s?: string | null) {
  switch (s) {
    case "resolved":
    case "closed":
      return "success" as const;
    case "on_hold":
    case "pending":
      return "warning" as const;
    default:
      return "brand" as const;
  }
}

function TicketManagementPage() {
  const { t: tx } = useTranslation("helpdesk");
  const qc = useQueryClient();
  const navigate = useNavigate();
  const searchFn = useServerFn(searchTickets);
  const bulkUpdate = useServerFn(bulkUpdateTickets);
  const bulkDelete = useServerFn(bulkDeleteTickets);
  const mergeFn = useServerFn(mergeTickets);
  const createFn = useServerFn(createTicket);

  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showFilters, setShowFilters] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [showMerge, setShowMerge] = useState(false);
  const [mergePrimary, setMergePrimary] = useState<string>("");
  const [tagsInput, setTagsInput] = useState("");

  const queryKey = useMemo(() => ["ticket-manage", filters, page] as const, [filters, page]);

  const { data, isLoading, isFetching } = useQuery({
    queryKey,
    queryFn: () =>
      searchFn({
        data: {
          q: filters.q || undefined,
          status: filters.status.length ? filters.status : undefined,
          priority: filters.priority.length ? filters.priority : undefined,
          channel: filters.channel.length ? filters.channel : undefined,
          tags_any: filters.tags_any.length ? filters.tags_any : undefined,
          created_from: filters.created_from || undefined,
          created_to: filters.created_to || undefined,
          include_deleted: filters.include_deleted,
          parent_only: filters.parent_only,
          page,
          page_size: 25,
        },
      }),
  });

  const rows = (data?.rows ?? []) as Array<
    Record<string, string | number | boolean | null | string[]>
  >;
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 25));

  const toggleMulti = (key: keyof Filters, value: string) =>
    setFilters((f) => {
      const arr = new Set(f[key] as string[]);
      arr.has(value) ? arr.delete(value) : arr.add(value);
      setPage(1);
      return { ...f, [key]: Array.from(arr) };
    });

  const allSelected = rows.length > 0 && rows.every((r) => selected.has(String(r.id)));
  const toggleAll = () => {
    if (allSelected) setSelected(new Set());
    else setSelected(new Set(rows.map((r) => String(r.id))));
  };
  const toggleOne = (id: string) => {
    setSelected((prev) => {
      const s = new Set(prev);
      s.has(id) ? s.delete(id) : s.add(id);
      return s;
    });
  };

  const runBulk = useMutation({
    mutationFn: async (patch: Record<string, unknown>) =>
      bulkUpdate({ data: { ids: Array.from(selected), patch: patch as never } }),
    onSuccess: (r) => {
      toast.success(`Updated ${r.count} tickets`);
      setSelected(new Set());
      qc.invalidateQueries({ queryKey: ["ticket-manage"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const runDelete = useMutation({
    mutationFn: async () => bulkDelete({ data: { ids: Array.from(selected) } }),
    onSuccess: (r) => {
      toast.success(`Deleted ${r.count} tickets`);
      setSelected(new Set());
      qc.invalidateQueries({ queryKey: ["ticket-manage"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const runMerge = useMutation({
    mutationFn: async () => {
      const merge_ids = Array.from(selected).filter((id) => id !== mergePrimary);
      return mergeFn({ data: { primary_id: mergePrimary, merge_ids } });
    },
    onSuccess: () => {
      toast.success(tx("ticketManagementPage.toastTicketsMerged"));
      setShowMerge(false);
      setSelected(new Set());
      setMergePrimary("");
      qc.invalidateQueries({ queryKey: ["ticket-manage"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const resetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setPage(1);
  };
  const activeFilterCount =
    filters.status.length +
    filters.priority.length +
    filters.channel.length +
    filters.tags_any.length +
    (filters.q ? 1 : 0) +
    (filters.created_from ? 1 : 0) +
    (filters.created_to ? 1 : 0) +
    (filters.include_deleted ? 1 : 0) +
    (filters.parent_only ? 1 : 0);

  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setSlot(document.getElementById("helpdesk-toolbar-slot"));
  }, []);

  const activeChips = [
    ...FILTER_GROUPS.flatMap((g) =>
      filters[g.key].map((v) => ({
        id: g.key + ":" + v,
        label: g.label,
        text: v.replace("_", " "),
        remove: () => toggleMulti(g.key, v),
      })),
    ),
    ...filters.tags_any.map((t) => ({
      id: "tag:" + t,
      label: "Tag",
      text: t,
      remove: () => {
        const next = filters.tags_any.filter((x) => x !== t);
        setTagsInput(next.join(", "));
        setFilters((f) => ({ ...f, tags_any: next }));
        setPage(1);
      },
    })),
  ];

  const toolbar = (
    <>
      <ExpandableSearch
        placeholder={tx("ticketManagementPage.searchBySubject")}
        value={filters.q}
        onChange={(q) => {
          setFilters((f) => ({ ...f, q }));
          setPage(1);
        }}
      />
      {activeFilterCount > 0 && (
        <Button variant="ghost" size="sm" className="h-9 rounded-full" onClick={resetFilters}>
          <X className="h-3.5 w-3.5 " /> {tx("ticketManagementPage.clear")}
        </Button>
      )}
      <Button
        variant="outline"
        size="sm"
        className="h-9 gap-2 rounded-full"
        onClick={() => setShowFilters(true)}
      >
        <Filter className="h-4 w-4" /> {tx("ticketManagementPage.filters")}
        {activeFilterCount > 0 && (
          <Badge variant="secondary" className="h-5 min-w-5 justify-center px-1.5">
            {activeFilterCount}
          </Badge>
        )}
      </Button>
    </>
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold">{tx("ticketManagementPage.ticketManagement")}</h1>
          <p className="text-base text-muted-foreground">
            {tx("ticketManagementPage.searchFilterBulkUpdateMerge")}
          </p>
        </div>
        <Button size="default" onClick={() => setShowCreate(true)}>
          <Plus className="h-4 w-4" />
          {tx("ticketManagementPage.newTicket")}
        </Button>
      </div>

      {/* Search + filters render in the layout's tab row (right side). */}
      {slot && createPortal(toolbar, slot)}

      {/* Active filters — removable summary chips */}
      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {activeChips.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={c.remove}
              className="control-focus inline-flex h-7 items-center gap-1.5 rounded-full border bg-background px-2.5 text-xs capitalize hover:bg-muted"
            >
              <span className="text-muted-foreground">{c.label}:</span>
              {c.text}
              <X className="h-3 w-3 opacity-60" />
            </button>
          ))}
        </div>
      )}

      {/* Filters sheet */}
      <Sheet open={showFilters} onOpenChange={setShowFilters}>
        <SheetContent showClose className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
          <SheetHeader className="border-b p-5">
            <SheetTitle>{tx("ticketManagementPage.filters")}</SheetTitle>
            <SheetDescription>{tx("ticketManagementPage.resultsUpdateAsYouPick")}</SheetDescription>
          </SheetHeader>
          <div className="flex-1 space-y-6 overflow-y-auto p-5">
            {FILTER_GROUPS.map((g) => (
              <FilterGroup
                key={g.key}
                title={g.label}
                values={g.values}
                selected={filters[g.key]}
                onToggle={(v) => toggleMulti(g.key, v)}
              />
            ))}
            <div className="space-y-1.5">
              <label className="text-xs font-medium">
                {tx("ticketManagementPage.tagsAnyOfCommaSeparated")}
              </label>
              <Input
                placeholder={tx("ticketManagementPage.billingRefund")}
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                onBlur={() => {
                  const tags = tagsInput
                    .split(",")
                    .map((t) => t.trim())
                    .filter(Boolean);
                  setFilters((f) => ({ ...f, tags_any: tags }));
                  setPage(1);
                }}
                className="h-10"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium">
                  {tx("ticketManagementPage.createdFrom")}
                </label>
                <DatePicker
                  value={fromDateString(filters.created_from ?? "")}
                  onChange={(d) => {
                    setFilters((f) => ({ ...f, created_from: toDateString(d) }));
                    setPage(1);
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium">
                  {tx("ticketManagementPage.createdTo")}
                </label>
                <DatePicker
                  value={fromDateString(filters.created_to ?? "")}
                  onChange={(d) => {
                    setFilters((f) => ({ ...f, created_to: toDateString(d) }));
                    setPage(1);
                  }}
                />
              </div>
            </div>
            <div className="space-y-3">
              <label className="flex items-center gap-2 text-base">
                <Checkbox
                  checked={filters.include_deleted}
                  onCheckedChange={(c) => setFilters((f) => ({ ...f, include_deleted: !!c }))}
                />
                {tx("ticketManagementPage.includeDeleted")}
              </label>
              <label className="flex items-center gap-2 text-base">
                <Checkbox
                  checked={filters.parent_only}
                  onCheckedChange={(c) => setFilters((f) => ({ ...f, parent_only: !!c }))}
                />
                {tx("ticketManagementPage.parentTicketsOnly")}
              </label>
            </div>
          </div>
          <SheetFooter className="border-t p-4">
            <Button variant="outline" onClick={resetFilters} disabled={activeFilterCount === 0}>
              {tx("ticketManagementPage.clearAll")}
            </Button>
            <Button onClick={() => setShowFilters(false)}>
              {tx("ticketManagementPage.showResults")}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Bulk toolbar */}
      {selected.size > 0 && (
        <Card className="p-3 flex items-center gap-3 flex-wrap">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="atlas-select-trigger control-focus inline-flex h-9 items-center gap-1 rounded-[12px] px-3.5 text-[13px] font-medium"
              >
                {tx("ticketManagementPage.status")}{" "}
                <ChevronDown className="select-chevron h-3.5 w-3.5 opacity-60" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {STATUSES.map((s) => (
                <DropdownMenuItem key={s} onClick={() => runBulk.mutate({ status: s })}>
                  {s.replace("_", " ")}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="atlas-select-trigger control-focus inline-flex h-9 items-center gap-1 rounded-[12px] px-3.5 text-[13px] font-medium"
              >
                {tx("ticketManagementPage.priority")}{" "}
                <ChevronDown className="select-chevron h-3.5 w-3.5 opacity-60" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {PRIORITIES.map((p) => (
                <DropdownMenuItem key={p} onClick={() => runBulk.mutate({ priority: p })}>
                  {p}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <TagBulkAction onApply={(tags) => runBulk.mutate({ add_tags: tags })} />
          <Button
            variant="white"
            size="sm"
            onClick={() => {
              if (selected.size < 2)
                return toast.error(tx("ticketManagementPage.toastSelect2TicketsToMerge"));
              setMergePrimary(Array.from(selected)[0]);
              setShowMerge(true);
            }}
          >
            <Merge className="h-4 w-4 " /> {tx("ticketManagementPage.merge")}
          </Button>
          <Button variant="destructive" size="sm" onClick={() => runDelete.mutate()}>
            <Trash2 className="h-4 w-4 " /> {tx("ticketManagementPage.delete")}
          </Button>
          <div className="ml-auto flex items-center gap-1">
            <span className="text-base font-semibold">
              {tx("ticketManagementPage.selected", { size: selected.size })}
            </span>
            <span className="text-muted-foreground">·</span>
            <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
              {tx("ticketManagementPage.clear")}
            </Button>
          </div>
        </Card>
      )}

      {/* Table */}
      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox checked={allSelected} onCheckedChange={toggleAll} />
              </TableHead>
              <TableHead className="w-24">#</TableHead>
              <TableHead>{tx("ticketManagementPage.subject")}</TableHead>
              <TableHead>{tx("ticketManagementPage.status")}</TableHead>
              <TableHead>{tx("ticketManagementPage.priority")}</TableHead>
              <TableHead>{tx("ticketManagementPage.channel")}</TableHead>
              <TableHead>{tx("ticketManagementPage.tags")}</TableHead>
              <TableHead className="w-16"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-10 text-muted-foreground">
                  {tx("ticketManagementPage.loading")}
                </TableCell>
              </TableRow>
            )}
            {!isLoading && rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-10 text-muted-foreground">
                  {tx("ticketManagementPage.noTicketsMatchYourFilters")}
                </TableCell>
              </TableRow>
            )}
            {rows.map((r) => {
              const id = String(r.id);
              const num = r.ticket_number ? `#${r.ticket_number}` : "—";
              const tags = Array.isArray(r.tags) ? (r.tags as string[]) : [];
              return (
                <TableRow key={id} data-state={selected.has(id) ? "selected" : undefined}>
                  <TableCell>
                    <Checkbox checked={selected.has(id)} onCheckedChange={() => toggleOne(id)} />
                  </TableCell>
                  <TableCell className="font-mono text-xs">{num}</TableCell>
                  <TableCell>
                    <Link
                      to="/helpdesk/$id"
                      params={{ id }}
                      className="hover:underline font-medium"
                    >
                      {String(r.subject ?? "(no subject)")}
                    </Link>
                    {r.parent_ticket_id && (
                      <Badge variant="outline" className="ml-2 text-xs">
                        {tx("ticketManagementPage.child")}
                      </Badge>
                    )}
                    {r.merged_into_id && (
                      <Badge variant="outline" className="ml-2 text-xs">
                        {tx("ticketManagementPage.merged")}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusVariant(String(r.status ?? ""))}>
                      {String(r.status ?? "")}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={priorityVariant(String(r.priority ?? ""))}>
                      {String(r.priority ?? "")}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {String(r.channel ?? "")}
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1 flex-wrap">
                      {tags.slice(0, 3).map((t) => (
                        <Badge key={t} variant="secondary" className="text-xs">
                          {t}
                        </Badge>
                      ))}
                      {tags.length > 3 && (
                        <span className="text-xs text-muted-foreground">+{tags.length - 3}</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Button
                      size="icon"
                      variant="outline"
                      onClick={() => navigate({ to: "/helpdesk/$id", params: { id } })}
                    >
                      <ExternalLink className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      {/* Pagination */}
      <div className="flex items-center justify-between text-base">
        <div className="text-muted-foreground">
          {tx("ticketManagementPage.totalPage", { total, page, totalPages })} {isFetching && ""}
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            {tx("ticketManagementPage.prev")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            {tx("ticketManagementPage.next")}
          </Button>
        </div>
      </div>

      <CreateTicketDialog
        open={showCreate}
        onOpenChange={setShowCreate}
        onCreate={async (payload) => {
          try {
            const r = await createFn({ data: payload });
            toast.success(
              `Ticket #${(r as { ticket_number?: number })?.ticket_number ?? ""} created`,
            );
            setShowCreate(false);
            qc.invalidateQueries({ queryKey: ["ticket-manage"] });
          } catch (e) {
            toast.error((e as Error).message);
          }
        }}
      />

      {/* Merge dialog */}
      <Dialog open={showMerge} onOpenChange={setShowMerge}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {tx("ticketManagementPage.mergeTickets", { size: selected.size })}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-base">
            <p className="text-muted-foreground">
              {tx("ticketManagementPage.chooseTheTicketThatShould")}
            </p>
            <Select value={mergePrimary} onValueChange={setMergePrimary}>
              <SelectTrigger>
                <SelectValue placeholder={tx("ticketManagementPage.selectPrimaryTicket")} />
              </SelectTrigger>
              <SelectContent>
                {Array.from(selected).map((id) => {
                  const r = rows.find((x) => String(x.id) === id);
                  return (
                    <SelectItem key={id} value={id}>
                      #{String(r?.ticket_number ?? "?")} — {String(r?.subject ?? "").slice(0, 60)}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowMerge(false)}>
              {tx("ticketManagementPage.cancel")}
            </Button>
            <Button
              onClick={() => runMerge.mutate()}
              disabled={!mergePrimary || runMerge.isPending}
            >
              {runMerge.isPending ? "Merging" : "Merge tickets"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function FilterGroup({
  title,
  values,
  selected,
  onToggle,
}: {
  title: string;
  values: string[];
  selected: string[];
  onToggle: (v: string) => void;
}) {
  return (
    <div className="space-y-2">
      <label className="text-xs font-medium">{title}</label>
      <div className="flex max-w-md flex-wrap gap-1.5">
        {values.map((v) => {
          const on = selected.includes(v);
          return (
            <FilterChip key={v} onClick={() => onToggle(v)} active={on} variant="solid">
              {v.replace("_", " ")}
            </FilterChip>
          );
        })}
      </div>
    </div>
  );
}

function TagBulkAction({ onApply }: { onApply: (tags: string[]) => void }) {
  const { t: tx } = useTranslation("helpdesk");
  const [open, setOpen] = useState(false);
  const [val, setVal] = useState("");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <TagIcon className="h-4 w-4 " /> {tx("tagBulkAction.tag")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tx("tagBulkAction.addTags")}</DialogTitle>
        </DialogHeader>
        <Input
          placeholder={tx("tagBulkAction.tag1Tag2")}
          value={val}
          onChange={(e) => setVal(e.target.value)}
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {tx("tagBulkAction.cancel")}
          </Button>
          <Button
            onClick={() => {
              const tags = val
                .split(",")
                .map((t) => t.trim())
                .filter(Boolean);
              if (!tags.length) return;
              onApply(tags);
              setOpen(false);
              setVal("");
            }}
          >
            {tx("tagBulkAction.apply")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CreateTicketDialog({
  open,
  onOpenChange,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCreate: (p: {
    subject: string;
    description?: string;
    priority: string;
    status: string;
    channel: string;
    ticket_type: string;
    tags: string[];
  }) => void | Promise<void>;
}) {
  const { t: tx } = useTranslation("helpdesk");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("normal");
  const [channel, setChannel] = useState("web");
  const [ticketType, setTicketType] = useState("question");
  const [tags, setTags] = useState("");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{tx("createTicketDialog.newTicket")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium">{tx("createTicketDialog.subject")}</label>
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={300} />
          </div>
          <div>
            <label className="text-xs font-medium">{tx("createTicketDialog.description")}</label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-xs font-medium">{tx("createTicketDialog.priority")}</label>
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium">{tx("createTicketDialog.type")}</label>
              <Select value={ticketType} onValueChange={setTicketType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["question", "incident", "problem", "task"].map((t) => (
                    <SelectItem key={t} value={t}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs font-medium">{tx("createTicketDialog.channel")}</label>
              <Select value={channel} onValueChange={setChannel}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CHANNELS.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <label className="text-xs font-medium">
              {tx("createTicketDialog.tagsCommaSeparated")}
            </label>
            <Input value={tags} onChange={(e) => setTags(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {tx("createTicketDialog.cancel")}
          </Button>
          <Button
            disabled={!subject.trim()}
            onClick={() =>
              onCreate({
                subject: subject.trim(),
                description: description.trim() || undefined,
                priority,
                status: "open",
                channel,
                ticket_type: ticketType,
                tags: tags
                  .split(",")
                  .map((t) => t.trim())
                  .filter(Boolean),
              })
            }
          >
            {tx("createTicketDialog.create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
