import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AdminPagination, pageSlice } from "@/components/app/admin/admin-pagination";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import {
  Search,
  MoreHorizontal,
  Pause,
  Play,
  Trash2,
  UserCog,
  LogIn,
  Building2,
  Filter,
  RefreshCw,
  Plus,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from "@/components/ui/command";
import {
  listTenants,
  getTenantDetail,
  suspendTenant,
  activateTenant,
  deleteTenant,
  transferOwnership,
  impersonateTenant,
  bulkTenantAction,
  createTenant,
  searchTenantOwnerCandidates,
} from "@/lib/admin/tenants.functions";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/workspaces")({
  staticData: { breadcrumb: "Tenants" },
  head: () => ({
    meta: [{ title: "Super Admin — Tenants" }, { name: "robots", content: "noindex" }],
  }),
  component: TenantsPage,
});

type StatusFilter = "all" | "active" | "suspended";

function TenantsPage() {
  const { t: tx } = useTranslation("admin");
  const qc = useQueryClient();
  const listFn = useServerFn(listTenants);
  const bulkFn = useServerFn(bulkTenantAction);
  const createFn = useServerFn(createTenant);
  const searchOwnersFn = useServerFn(searchTenantOwnerCandidates);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [planId, setPlanId] = useState<string>("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [showCreate, setShowCreate] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createOwnerEmail, setCreateOwnerEmail] = useState("");
  const [createWorkspaceName, setCreateWorkspaceName] = useState("");
  const [createBillingEmail, setCreateBillingEmail] = useState("");
  const [ownerQuery, setOwnerQuery] = useState("");
  const [ownerQueryDebounced, setOwnerQueryDebounced] = useState("");
  const [ownerPickerOpen, setOwnerPickerOpen] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setOwnerQueryDebounced(ownerQuery.trim()), 250);
    return () => clearTimeout(t);
  }, [ownerQuery]);

  const ownerCandidates = useQuery({
    queryKey: ["admin", "tenant-owner-search", ownerQueryDebounced],
    queryFn: () => searchOwnersFn({ data: { search: ownerQueryDebounced } }),
    enabled: ownerPickerOpen && ownerQueryDebounced.length >= 2,
  });

  // A filter change renders a different list; staying on page 7 of it would
  // usually land on nothing.
  useEffect(() => setPage(1), [search, status, planId]);

  const query = useQuery({
    queryKey: ["admin", "tenants", { search, status, planId }],
    queryFn: () => listFn({ data: { search, status, planId } }),
  });

  // Realtime — refetch when organizations change
  useEffect(() => {
    const ch = supabase
      .channel("admin-tenants")
      .on("postgres_changes", { event: "*", schema: "public", table: "organizations" }, () => {
        qc.invalidateQueries({ queryKey: ["admin", "tenants"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "subscriptions" }, () => {
        qc.invalidateQueries({ queryKey: ["admin", "tenants"] });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [qc]);

  // Keep the table resilient to malformed or partially serialized server
  // responses. Only an actual array is valid table data.
  const rows = Array.isArray(query.data) ? query.data : [];
  const visible = pageSlice(rows, page, perPage);
  // Select-all applies to the page in view, which is the list the checkbox sits on.
  const allSelected = visible.length > 0 && visible.every((r) => selected.has(r.id));

  const bulk = useMutation({
    mutationFn: (action: "suspend" | "activate") =>
      bulkFn({ data: { orgIds: Array.from(selected), action } }),
    onSuccess: (_d, action) => {
      toast.success(`Bulk ${action} applied to ${selected.size} tenant(s)`);
      setSelected(new Set());
      qc.invalidateQueries({ queryKey: ["admin", "tenants"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const create = useMutation({
    mutationFn: () =>
      createFn({
        data: {
          name: createName.trim(),
          ownerEmail: createOwnerEmail.trim(),
          workspaceName: createWorkspaceName.trim() || undefined,
          billingEmail: createBillingEmail.trim() || undefined,
        },
      }),
    onSuccess: () => {
      toast.success(`${createName.trim()} created`);
      setShowCreate(false);
      setCreateName("");
      setCreateOwnerEmail("");
      setOwnerQuery("");
      setCreateWorkspaceName("");
      setCreateBillingEmail("");
      qc.invalidateQueries({ queryKey: ["admin", "tenants"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggle = (id: string) => {
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  };

  return (
    <AdminPageShell
      title={tx("tenantsPage.tenantManagement")}
      description={tx("tenantsPage.organizationsWorkspacesSubscriptions")}
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => query.refetch()}>
            <RefreshCw className="w-4 h-4" /> {tx("tenantsPage.refresh")}
          </Button>
          <Button size="sm" onClick={() => setShowCreate(true)}>
            <Plus className="w-4 h-4" /> {tx("tenantsPage.createTenant")}
          </Button>
        </div>
      }
    >
      {/* Filters */}
      <div className="layer-2 flex flex-wrap items-center gap-3 p-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder={tx("tenantsPage.searchNameSlugBillingEmail")}
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
          <SelectTrigger className="w-[160px]">
            <Filter className="w-3.5 h-3.5 mr-1.5" />
            <SelectValue placeholder={tx("tenantsPage.status")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{tx("tenantsPage.allStatuses")}</SelectItem>
            <SelectItem value="active">{tx("tenantsPage.active")}</SelectItem>
            <SelectItem value="suspended">{tx("tenantsPage.suspended")}</SelectItem>
          </SelectContent>
        </Select>
        <Select value={planId} onValueChange={setPlanId}>
          <SelectTrigger className="w-[160px]">
            <SelectValue placeholder={tx("tenantsPage.plan")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{tx("tenantsPage.allPlans")}</SelectItem>
            <SelectItem value="free">{tx("tenantsPage.free")}</SelectItem>
            <SelectItem value="starter">{tx("tenantsPage.starter")}</SelectItem>
            <SelectItem value="pro">{tx("tenantsPage.professional")}</SelectItem>
            <SelectItem value="business">{tx("tenantsPage.business")}</SelectItem>
            <SelectItem value="enterprise">{tx("tenantsPage.enterprise")}</SelectItem>
          </SelectContent>
        </Select>

        {selected.size > 0 && (
          <div className="ml-auto flex items-center gap-2 animate-in fade-in slide-in-from-right-2">
            <span className="text-base text-muted-foreground">
              {tx("tenantsPage.selected", { size: selected.size })}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={bulk.isPending}
              onClick={() => bulk.mutate("suspend")}
            >
              <Pause className="w-3.5 h-3.5 mr-1.5" /> {tx("tenantsPage.suspend")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={bulk.isPending}
              onClick={() => bulk.mutate("activate")}
            >
              <Play className="w-3.5 h-3.5 mr-1.5" /> {tx("tenantsPage.activate")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              {tx("tenantsPage.clear")}
            </Button>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="layer-2 overflow-hidden">
        <div className="grid grid-cols-[36px_2fr_1fr_1fr_120px_100px_120px_44px] px-4 py-3 bg-muted/40 text-xs  text-muted-foreground font-medium">
          <div className="flex items-center">
            <Checkbox
              checked={allSelected}
              onCheckedChange={(v) => {
                if (v) setSelected(new Set(visible.map((r) => r.id)));
                else setSelected(new Set());
              }}
            />
          </div>
          <div>{tx("tenantsPage.tenant")}</div>
          <div>{tx("tenantsPage.plan")}</div>
          <div>{tx("tenantsPage.subscription")}</div>
          <div className="text-right">{tx("tenantsPage.members")}</div>
          <div className="text-right">{tx("tenantsPage.seats")}</div>
          <div>{tx("tenantsPage.status")}</div>
          <div />
        </div>

        {query.isLoading && (
          <div className="p-8 text-center text-base text-muted-foreground">
            {tx("tenantsPage.loadingTenants")}
          </div>
        )}
        {query.isError && (
          <div className="p-12 text-center">
            <Building2 className="w-8 h-8 mx-auto text-destructive/60" />
            <p className="mt-3 text-base text-destructive">
              {(query.error as Error)?.message ?? "Could not load tenants."}
            </p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => query.refetch()}>
              <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> {tx("tenantsPage.retry")}
            </Button>
          </div>
        )}
        {!query.isLoading && !query.isError && rows.length === 0 && (
          <div className="p-12 text-center">
            <Building2 className="w-8 h-8 mx-auto text-muted-foreground" />
            <p className="mt-3 text-base text-muted-foreground">
              {tx("tenantsPage.noTenantsMatchYourFilters")}
            </p>
          </div>
        )}

        <div className="divide-y divide-[var(--hairline)]">
          {visible.map((r) => (
            <div
              key={r.id}
              className="grid grid-cols-[36px_2fr_1fr_1fr_120px_100px_120px_44px] px-4 py-3 items-center hover:bg-[var(--bg-row-hover)] transition-colors group cursor-pointer"
              onClick={() => setOpenId(r.id)}
            >
              <div onClick={(e) => e.stopPropagation()}>
                <Checkbox checked={selected.has(r.id)} onCheckedChange={() => toggle(r.id)} />
              </div>
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-[10px] bg-(--brand-soft) text-accent grid place-items-center font-semibold text-base shrink-0">
                  {r.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="font-medium truncate">{r.name}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {r.slug} · {r.billing_email ?? "no billing email"}
                  </div>
                </div>
              </div>
              <div className="text-base">{r.plan}</div>
              <div>
                <SubscriptionBadge status={r.subscription_status} />
              </div>
              <div className="text-right  text-base">{r.member_count}</div>
              <div className="text-right  text-base">{r.seats}</div>
              <div>
                <StatusBadge status={r.status} />
              </div>
              <div onClick={(e) => e.stopPropagation()}>
                <RowMenu tenantId={r.id} status={r.status} slug={r.slug} />
              </div>
            </div>
          ))}
        </div>
        {!query.isLoading && !query.isError && rows.length > 0 && (
          <AdminPagination
            page={page}
            perPage={perPage}
            total={rows.length}
            onPageChange={setPage}
            onPerPageChange={setPerPage}
            label={tx("tenantsPage.tenants")}
          />
        )}
      </div>

      <TenantDetailSheet openId={openId} onClose={() => setOpenId(null)} />

      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tx("tenantsPage.createTenant2")}</DialogTitle>
            <DialogDescription>{tx("tenantsPage.theOwnerMustAlreadyHave")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="tenant-name">{tx("tenantsPage.organizationName")}</Label>
              <Input
                id="tenant-name"
                placeholder={tx("tenantsPage.acmeInc")}
                value={createName}
                onChange={(e) => setCreateName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tenant-owner-email">{tx("tenantsPage.ownerEmail")}</Label>
              <Popover open={ownerPickerOpen} onOpenChange={setOwnerPickerOpen}>
                <PopoverTrigger asChild>
                  <Input
                    id="tenant-owner-email"
                    type="email"
                    placeholder={tx("tenantsPage.searchByNameOrEmail")}
                    value={createOwnerEmail}
                    onChange={(e) => {
                      setCreateOwnerEmail(e.target.value);
                      setOwnerQuery(e.target.value);
                      setOwnerPickerOpen(true);
                    }}
                    onFocus={() => {
                      if (createOwnerEmail.trim().length >= 2) setOwnerPickerOpen(true);
                    }}
                    autoComplete="off"
                  />
                </PopoverTrigger>
                <PopoverContent
                  className="w-[--radix-popover-trigger-width] p-0"
                  align="start"
                  onOpenAutoFocus={(e) => e.preventDefault()}
                >
                  <Command shouldFilter={false}>
                    <CommandList>
                      {ownerQueryDebounced.length < 2 ? (
                        <p className="px-4 py-2.5 text-center text-xs text-muted-foreground">
                          {tx("tenantsPage.typeAtLeast2Characters")}
                        </p>
                      ) : ownerCandidates.isFetching ? (
                        <p className="px-4 py-2.5 text-center text-xs text-muted-foreground">
                          {tx("tenantsPage.searching")}
                        </p>
                      ) : ownerCandidates.isError ? (
                        <p className="px-4 py-2.5 text-center text-xs text-destructive">
                          {ownerCandidates.error instanceof Error
                            ? ownerCandidates.error.message
                            : "Error searching users"}
                        </p>
                      ) : (
                        <>
                          <CommandEmpty>{tx("tenantsPage.noMatchingUserFound")}</CommandEmpty>
                          <CommandGroup>
                            {(Array.isArray(ownerCandidates.data) ? ownerCandidates.data : []).map(
                              (u) => (
                                <CommandItem
                                  key={u.id}
                                  value={`${u.name} ${u.email} ${u.id}`}
                                  onSelect={() => {
                                    setCreateOwnerEmail(u.email);
                                    setOwnerQuery(u.email);
                                    setOwnerPickerOpen(false);
                                  }}
                                >
                                  <div className="min-w-0">
                                    <div className="truncate text-base">{u.name}</div>
                                    <div className="truncate text-xs text-muted-foreground">
                                      {u.email}
                                    </div>
                                  </div>
                                </CommandItem>
                              ),
                            )}
                          </CommandGroup>
                        </>
                      )}
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              <p className="text-xs text-muted-foreground">
                {tx("tenantsPage.mustMatchAnExistingUser")}
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tenant-workspace-name">
                {tx("tenantsPage.firstWorkspaceNameOptional")}
              </Label>
              <Input
                id="tenant-workspace-name"
                placeholder={tx("tenantsPage.defaultsToOrganizationName")}
                value={createWorkspaceName}
                onChange={(e) => setCreateWorkspaceName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tenant-billing-email">{tx("tenantsPage.billingEmailOptional")}</Label>
              <Input
                id="tenant-billing-email"
                type="email"
                placeholder={tx("tenantsPage.defaultsToOwnerEmail")}
                value={createBillingEmail}
                onChange={(e) => setCreateBillingEmail(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreate(false)}>
              {tx("tenantsPage.cancel")}
            </Button>
            <Button
              disabled={!createName.trim() || !createOwnerEmail.trim() || create.isPending}
              onClick={() => create.mutate()}
            >
              {create.isPending ? "Creating…" : "Create tenant"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminPageShell>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles =
    status === "suspended"
      ? "bg-destructive/10 text-destructive"
      : "bg-(--brand-soft) text-success";
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-control text-xs font-medium ${styles}`}>
      {status}
    </span>
  );
}

function SubscriptionBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    active: "bg-(--brand-soft) text-success",
    trialing: "bg-(--brand-soft) text-accent",
    past_due: "bg-warning/10 text-warning",
    canceled: "bg-muted text-muted-foreground",
    none: "bg-muted text-muted-foreground",
  };
  return (
    <span
      className={`inline-flex px-2 py-0.5 rounded-control text-xs font-medium ${map[status] ?? "bg-muted"}`}
    >
      {status}
    </span>
  );
}

function RowMenu({ tenantId, status, slug }: { tenantId: string; status: string; slug: string }) {
  const { t: tx } = useTranslation("admin");
  const qc = useQueryClient();
  const suspend = useServerFn(suspendTenant);
  const activate = useServerFn(activateTenant);
  const del = useServerFn(deleteTenant);
  const transfer = useServerFn(transferOwnership);
  const impersonate = useServerFn(impersonateTenant);

  const [showDelete, setShowDelete] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const [showImpersonate, setShowImpersonate] = useState(false);
  const [confirmSlug, setConfirmSlug] = useState("");
  const [newOwner, setNewOwner] = useState("");
  const [reason, setReason] = useState("");

  const run = async (label: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
      toast.success(label);
      qc.invalidateQueries({ queryKey: ["admin", "tenants"] });
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="iconXS">
            <MoreHorizontal className="w-4 h-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuLabel>{tx("rowMenu.tenantActions")}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {status === "suspended" ? (
            <DropdownMenuItem
              onClick={() => run("Tenant activated", () => activate({ data: { orgId: tenantId } }))}
            >
              <Play className="w-4 h-4" /> {tx("rowMenu.activate")}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              onClick={() => run("Tenant suspended", () => suspend({ data: { orgId: tenantId } }))}
            >
              <Pause className="w-4 h-4" /> {tx("rowMenu.suspend")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => setShowTransfer(true)}>
            <UserCog className="w-4 h-4" /> {tx("rowMenu.transferOwnership")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setShowImpersonate(true)}>
            <LogIn className="w-4 h-4" /> {tx("rowMenu.impersonate")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-destructive focus:text-destructive"
            onClick={() => setShowDelete(true)}
          >
            <Trash2 className="w-4 h-4" /> {tx("rowMenu.deleteTenant")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={showDelete} onOpenChange={setShowDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tx("rowMenu.deleteTenantPermanently")}</AlertDialogTitle>
            <AlertDialogDescription>
              {tx("rowMenu.thisIsIrreversibleAllData")}{" "}
              <code className="text-foreground font-mono">{slug}</code> {tx("rowMenu.toConfirm")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Input
            value={confirmSlug}
            onChange={(e) => setConfirmSlug(e.target.value)}
            placeholder={slug}
          />
          <AlertDialogFooter>
            <AlertDialogCancel>{tx("rowMenu.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={confirmSlug !== slug}
              onClick={() =>
                run("Tenant deleted", () => del({ data: { orgId: tenantId, confirmSlug } }))
              }
            >
              {tx("rowMenu.deletePermanently")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={showTransfer} onOpenChange={setShowTransfer}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tx("rowMenu.transferOwnership")}</DialogTitle>
          </DialogHeader>
          <p className="text-base text-muted-foreground">{tx("rowMenu.enterTheEmailOfThe")}</p>
          <Input
            placeholder="user@example.com"
            value={newOwner}
            onChange={(e) => setNewOwner(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowTransfer(false)}>
              {tx("rowMenu.cancel")}
            </Button>
            <Button
              onClick={async () => {
                await run("Ownership transferred", () =>
                  transfer({ data: { orgId: tenantId, newOwnerEmail: newOwner } }),
                );
                setShowTransfer(false);
                setNewOwner("");
              }}
            >
              {tx("rowMenu.transfer")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showImpersonate} onOpenChange={setShowImpersonate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tx("rowMenu.impersonateTenant")}</DialogTitle>
          </DialogHeader>
          <p className="text-base text-muted-foreground">
            {tx("rowMenu.impersonationIsAuditedProvideA")}
          </p>
          <Input
            placeholder={tx("rowMenu.eGInvestigatingBillingIssue")}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowImpersonate(false)}>
              {tx("rowMenu.cancel")}
            </Button>
            <Button
              disabled={reason.length < 8}
              onClick={async () => {
                await run("Impersonation ticket issued", () =>
                  impersonate({ data: { orgId: tenantId, reason } }),
                );
                setShowImpersonate(false);
                setReason("");
              }}
            >
              {tx("rowMenu.startSession")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function TenantDetailSheet({ openId, onClose }: { openId: string | null; onClose: () => void }) {
  const { t: tx } = useTranslation("admin");
  const formatZoned = useZonedDateFormatter();
  const getDetail = useServerFn(getTenantDetail);
  const qc = useQueryClient();

  const detail = useQuery({
    queryKey: ["admin", "tenant-detail", openId],
    queryFn: () => getDetail({ data: { orgId: openId! } }),
    enabled: !!openId,
  });

  useEffect(() => {
    if (!openId) return;
    const ch = supabase
      .channel(`tenant-detail-${openId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "audit_logs",
          filter: `organization_id=eq.${openId}`,
        },
        () => {
          qc.invalidateQueries({ queryKey: ["admin", "tenant-detail", openId] });
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "subscriptions",
          filter: `organization_id=eq.${openId}`,
        },
        () => {
          qc.invalidateQueries({ queryKey: ["admin", "tenant-detail", openId] });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [openId, qc]);

  const d = detail.data;
  const usage = d?.usage ?? {};
  const meters = useMemo(
    () => [
      { code: "messages", label: "Messages" },
      { code: "ai_tokens", label: "AI tokens" },
      { code: "storage_mb", label: "Storage (MB)" },
      { code: "api_calls", label: "API calls" },
      { code: "workflow_runs", label: "Workflow runs" },
      { code: "active_users", label: "Active users" },
    ],
    [],
  );

  return (
    <Sheet
      open={!!openId}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <SheetContent className="sm:max-w-2xl w-full overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{d?.organization?.name ?? "Tenant"}</SheetTitle>
          <SheetDescription>{d?.organization?.slug}</SheetDescription>
        </SheetHeader>

        {detail.isLoading && (
          <div className="py-16 text-center text-base text-muted-foreground">
            {tx("tenantDetailSheet.loading")}
          </div>
        )}

        {d && d.organization && (
          <Tabs defaultValue="profile" className="mt-4">
            <TabsList className="w-full">
              <TabsTrigger value="profile" className="flex-1">
                {tx("tenantDetailSheet.profile")}
              </TabsTrigger>
              <TabsTrigger value="subscription" className="flex-1">
                {tx("tenantDetailSheet.subscriptionUsage")}
              </TabsTrigger>
              <TabsTrigger value="members" className="flex-1">
                {tx("tenantDetailSheet.members")}
              </TabsTrigger>
              <TabsTrigger value="timeline" className="flex-1">
                {tx("tenantDetailSheet.timeline")}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="profile" className="space-y-3">
              <ProfileRow label={tx("tenantDetailSheet.name")} value={d.organization.name} />
              <ProfileRow label={tx("tenantDetailSheet.slug")} value={d.organization.slug} />
              <ProfileRow
                label={tx("tenantDetailSheet.industry")}
                value={d.organization.industry ?? "—"}
              />
              <ProfileRow
                label={tx("tenantDetailSheet.billingEmail")}
                value={d.organization.billing_email ?? "—"}
              />
              <ProfileRow
                label={tx("tenantDetailSheet.contactEmail")}
                value={d.organization.contact_email ?? "—"}
              />
              <ProfileRow
                label={tx("tenantDetailSheet.phone")}
                value={d.organization.phone ?? "—"}
              />
              <ProfileRow
                label={tx("tenantDetailSheet.website")}
                value={d.organization.website ?? "—"}
              />
              <ProfileRow
                label={tx("tenantDetailSheet.timezone")}
                value={d.organization.timezone}
              />
              <ProfileRow
                label={tx("tenantDetailSheet.currency")}
                value={d.organization.currency}
              />
              <ProfileRow
                label={tx("tenantDetailSheet.created")}
                value={formatZoned(new Date(d.organization.created_at), {
                  dateStyle: "short",
                  timeStyle: "medium",
                })}
              />
            </TabsContent>

            <TabsContent value="subscription" className="space-y-4">
              <div className="layer-2 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs text-muted-foreground">
                      {tx("tenantDetailSheet.plan")}
                    </div>
                    <div className="font-bold text-xl">
                      {d.subscription?.plans?.name ?? "No subscription"}
                    </div>
                  </div>
                  <SubscriptionBadge status={d.subscription?.status ?? "none"} />
                </div>
                <div className="grid grid-cols-3 gap-3 text-base">
                  <Metric
                    label={tx("tenantDetailSheet.seats")}
                    value={d.subscription?.seats ?? 0}
                  />
                  <Metric
                    label={tx("tenantDetailSheet.trialEnds")}
                    value={
                      d.subscription?.trial_ends_at
                        ? formatZoned(new Date(d.subscription.trial_ends_at), {
                            dateStyle: "short",
                          })
                        : "—"
                    }
                  />
                  <Metric
                    label={tx("tenantDetailSheet.periodEnd")}
                    value={
                      d.subscription?.current_period_end
                        ? formatZoned(new Date(d.subscription.current_period_end), {
                            dateStyle: "short",
                          })
                        : "—"
                    }
                  />
                </div>
              </div>

              <div>
                <h4 className="text-md font-medium mb-2">
                  {tx("tenantDetailSheet.usageLast30Days")}
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  {meters.map((m) => (
                    <Metric
                      key={m.code}
                      label={m.label}
                      value={(usage[m.code] ?? 0).toLocaleString()}
                    />
                  ))}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="members">
              <ScrollArea className="h-[420px]">
                <div className="divide-y divide-[var(--hairline)]">
                  {d.members.map((m) => {
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    const p = (m as any).profiles;
                    return (
                      <div key={m.user_id} className="py-2 flex items-center justify-between">
                        <div>
                          <div className="text-base font-semibold">
                            {p?.display_name ?? p?.email ?? m.user_id.slice(0, 8)}
                          </div>
                          <div className="text-xs text-muted-foreground">{p?.email}</div>
                        </div>
                        <Badge variant="outline">{m.role}</Badge>
                      </div>
                    );
                  })}
                  {d.members.length === 0 && (
                    <p className="text-base text-muted-foreground py-8 text-center">
                      {tx("tenantDetailSheet.noMembers")}
                    </p>
                  )}
                </div>
              </ScrollArea>
            </TabsContent>

            <TabsContent value="timeline">
              <ScrollArea className="h-[420px]">
                <ol className="relative border-l border-[var(--hairline)] ml-2">
                  {d.audit.map((a) => (
                    <li key={a.id} className="mb-4 ml-4">
                      <div className="absolute w-2 h-2 bg-accent rounded-full -left-1 mt-2" />
                      <time className="text-xs text-muted-foreground">
                        {formatZoned(new Date(a.created_at), {
                          dateStyle: "short",
                          timeStyle: "medium",
                        })}
                      </time>
                      <div className="text-base font-semibold">
                        {a.action}{" "}
                        <span className="text-muted-foreground font-normal">
                          · {a.resource_type}
                        </span>
                      </div>
                      {a.changes && Object.keys(a.changes).length > 0 && (
                        <pre className="text-xs text-muted-foreground mt-1 bg-muted/40 rounded p-2 overflow-x-auto">
                          {JSON.stringify(a.changes, null, 2)}
                        </pre>
                      )}
                    </li>
                  ))}
                  {d.audit.length === 0 && (
                    <p className="text-base text-muted-foreground py-8 text-center">
                      {tx("tenantDetailSheet.noActivityYet")}
                    </p>
                  )}
                </ol>
              </ScrollArea>
            </TabsContent>
          </Tabs>
        )}
      </SheetContent>
    </Sheet>
  );
}

function ProfileRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 text-base py-1.5 border-b border-[var(--hairline)] last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-right truncate">{value}</span>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="layer-2 p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="font-bold text-xl  mt-0.5">{value}</div>
    </div>
  );
}
