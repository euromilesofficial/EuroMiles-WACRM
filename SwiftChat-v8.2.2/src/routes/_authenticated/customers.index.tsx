import { createFileRoute, Link, useLocation } from "@tanstack/react-router";
import { KpiTile } from "@/components/ui/pro-patterns";
import { useMemo, useState } from "react";
import { AppTopbar } from "@/components/app/app-topbar";
import { Button } from "@/components/ui/button";
import { BulkActionBar } from "@/components/ui/bulk-action-bar";
import { Input } from "@/components/ui/input";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  MoreHorizontal,
  Pencil,
  Filter,
  Users,
  Heart,
  DollarSign,
  Activity,
  Tag,
  ArrowRight,
} from "lucide-react";
import { toast } from "sonner";
import { useCurrencyFormatter } from "@/hooks/use-currency";
import {
  useCustomers,
  useActiveCustomerCount,
  useCustomersRealtime,
  useBulkUpdateCustomers,
  customerDisplayName,
  customerInitials,
  CUSTOMER_STATUSES,
  type CustomerRow,
  type CustomerFilters,
} from "@/hooks/use-customers";
import { useWorkspaceMembers, useCurrentWorkspace } from "@/hooks/use-workspace";
import { useTranslation } from "react-i18next";
import { CustomerEditDialog } from "@/components/app/customers/customer-edit-dialog";

export const Route = createFileRoute("/_authenticated/customers/")({
  staticData: { breadcrumb: "Customers" },
  head: () => ({
    meta: [
      { title: "Customers" },
      { name: "description", content: "Manage customer profiles, health, LTV, and segments." },
    ],
  }),
  component: CustomersPage,
});

const CUSTOMER_STATUS_KEYS = {
  prospect: "customersPage.statuses.prospect",
  active: "customersPage.statuses.active",
  at_risk: "customersPage.statuses.atRisk",
  churned: "customersPage.statuses.churned",
  vip: "customersPage.statuses.vip",
} as const satisfies Record<(typeof CUSTOMER_STATUSES)[number], string>;

function statusLabelKey(
  status: string,
): (typeof CUSTOMER_STATUS_KEYS)[keyof typeof CUSTOMER_STATUS_KEYS] | null {
  return Object.prototype.hasOwnProperty.call(CUSTOMER_STATUS_KEYS, status)
    ? CUSTOMER_STATUS_KEYS[status as keyof typeof CUSTOMER_STATUS_KEYS]
    : null;
}

function CustomersPage() {
  const { t, i18n } = useTranslation(["crm", "common"]);
  useCustomersRealtime();
  const location = useLocation();
  const { active } = useCurrentWorkspace();
  const { data: members } = useWorkspaceMembers(active?.id);

  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Omit<CustomerFilters, "search">>(() =>
    location.hash?.replace(/^#/, "") === "active" ? { customerStatus: "active" } : {},
  );
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<CustomerRow | null>(null);

  const activeFilters: CustomerFilters = useMemo(() => ({ ...filters, search }), [filters, search]);
  const { data: rows = [], isLoading } = useCustomers(activeFilters);
  const activeCount = useActiveCustomerCount(filters.customerStatus === "active");
  // Lifetime value is stored without a per-row currency, so it is denominated
  // in the tenant's — it was rendering as dollars for every tenant before.
  const locale = i18n.language || "en";
  const money = useCurrencyFormatter({ locale, maximumFractionDigits: 0 });
  const nf = new Intl.NumberFormat(locale);
  const bulk = useBulkUpdateCustomers();

  const stats = useMemo(() => {
    const total = rows.length;
    const active = rows.filter((r) => r.customer_status === "active").length;
    const atRisk = rows.filter(
      (r) => r.customer_status === "at_risk" || (r.customer_health_score ?? 100) < 40,
    ).length;
    const ltv = rows.reduce((s, r) => s + Number(r.customer_lifetime_value ?? 0), 0);
    return { total, active, atRisk, ltv };
  }, [rows]);

  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggleAll = () => setSelected(allChecked ? new Set() : new Set(rows.map((r) => r.id)));
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const segmentOptions = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => (r.segments ?? []).forEach((s) => set.add(s)));
    return Array.from(set).sort();
  }, [rows]);

  const activeFilterCount =
    (filters.customerStatus ? 1 : 0) +
    (filters.segment ? 1 : 0) +
    (filters.ownerId ? 1 : 0) +
    (filters.minHealth ? 1 : 0) +
    (filters.minLtv ? 1 : 0);

  const filtersNode = (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-9 gap-2 rounded-full">
          <Filter className="w-4 h-4" /> {t("contactsPage.filters.button")}
          {activeFilterCount > 0 && (
            <Badge variant="secondary" className="ml-1 h-4 px-1">
              {activeFilterCount}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3">
        <div>
          <label className="text-xs font-medium text-muted-foreground">
            {t("customersPage.filters.statusPlaceholder")}
          </label>
          <Select
            value={filters.customerStatus ?? "any"}
            onValueChange={(v) =>
              setFilters((f) => ({ ...f, customerStatus: v === "any" ? undefined : v }))
            }
          >
            <SelectTrigger>
              <SelectValue placeholder={t("customersPage.filters.statusPlaceholder")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="any">{t("customersPage.filters.anyStatus")}</SelectItem>
              {CUSTOMER_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {t(CUSTOMER_STATUS_KEYS[s])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground">
            {t("customersPage.filters.segmentPlaceholder")}
          </label>
          <Select
            value={filters.segment ?? "any"}
            onValueChange={(v) =>
              setFilters((f) => ({ ...f, segment: v === "any" ? undefined : v }))
            }
          >
            <SelectTrigger>
              <SelectValue placeholder={t("customersPage.filters.segmentPlaceholder")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="any">{t("customersPage.filters.anySegment")}</SelectItem>
              {segmentOptions.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground">
            {t("customersPage.filters.ownerPlaceholder")}
          </label>
          <Select
            value={filters.ownerId ?? "any"}
            onValueChange={(v) =>
              setFilters((f) => ({ ...f, ownerId: v === "any" ? undefined : v }))
            }
          >
            <SelectTrigger>
              <SelectValue placeholder={t("customersPage.filters.ownerPlaceholder")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="any">{t("customersPage.filters.anyOwner")}</SelectItem>
              {(members ?? []).map((m) => (
                <SelectItem key={m.user_id} value={m.user_id}>
                  {m.display_name || m.user_id.slice(0, 8)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <div className="text-xs font-medium text-muted-foreground mb-2">
            {t("customersPage.filters.minimumHealth", { value: filters.minHealth ?? 0 })}
          </div>
          <Slider
            value={[filters.minHealth ?? 0]}
            min={0}
            max={100}
            step={5}
            onValueChange={([v]) => setFilters((f) => ({ ...f, minHealth: v || undefined }))}
          />
        </div>
        <div>
          <div className="text-xs font-medium text-muted-foreground mb-2">
            {t("customersPage.filters.minimumLtv")}
          </div>
          <Input
            type="number"
            value={filters.minLtv ?? ""}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                minLtv: e.target.value ? Number(e.target.value) : undefined,
              }))
            }
          />
        </div>
        <Button variant="ghost" size="sm" className="w-full" onClick={() => setFilters({})}>
          {t("contactsPage.filters.clear")}
        </Button>
      </PopoverContent>
    </Popover>
  );

  return (
    <>
      <AppTopbar title={t("customersPage.title")} subtitle={t("customersPage.subtitle")} />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {filters.customerStatus === "active" && (
          <div className="rounded-[12px] bg-[var(--bg-recessed)] bg-card border px-4 py-2 text-base">
            {t("customersPage.activeBanner.label")} ·{" "}
            {activeCount.isLoading
              ? t("customersPage.activeBanner.loading")
              : activeCount.isError
                ? t("customersPage.activeBanner.unavailable")
                : t("customersPage.activeBanner.total", { count: activeCount.data ?? 0 })}
          </div>
        )}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Stat
            label={t("customersPage.stats.customers")}
            value={nf.format(stats.total)}
            icon={<Users className="w-4 h-4 text-accent" />}
          />
          <Stat
            label={t(
              filters.customerStatus === "active"
                ? "customersPage.stats.activeShown"
                : "customersPage.stats.active",
            )}
            value={nf.format(stats.active)}
            icon={<Activity className="w-4 h-4 text-green-500" />}
          />
          <Stat
            label={t("customersPage.stats.atRisk")}
            value={nf.format(stats.atRisk)}
            icon={<Heart className="w-4 h-4 text-red-500" />}
          />
          <Stat
            label={t("customersPage.stats.totalLtv")}
            value={money(stats.ltv)}
            icon={<DollarSign className="w-4 h-4 text-yellow-500" />}
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <ExpandableSearch
            value={search}
            onChange={setSearch}
            placeholder={t("customersPage.searchPlaceholder")}
          />
          {filtersNode}
        </div>

        {selected.size > 0 && (
          <BulkActionBar
            selectedLabel={t("customersPage.bulk.selected", { count: selected.size })}
            onClear={() => setSelected(new Set())}
            clearLabel={t("customersPage.bulk.clear")}
          >
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="white" className="gap-1.5">
                  {t("customersPage.bulk.setStatus")}
                  <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel className="">
                  {t("customersPage.bulk.customerStatus")}
                </DropdownMenuLabel>
                {CUSTOMER_STATUSES.map((s) => (
                  <DropdownMenuItem
                    key={s}
                    onClick={async () => {
                      await bulk.mutateAsync({
                        ids: [...selected],
                        patch: { customer_status: s },
                      });
                      setSelected(new Set());
                      toast.success(
                        t("customersPage.toasts.statusUpdated", {
                          status: t(CUSTOMER_STATUS_KEYS[s]),
                        }),
                      );
                    }}
                  >
                    {t(CUSTOMER_STATUS_KEYS[s])}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="white" className="gap-1.5">
                  <Tag className="w-4 h-4 " /> {t("customersPage.bulk.segment")}
                  <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={async () => {
                    await bulk.mutateAsync({
                      ids: [...selected],
                      patch: { segments: ["Enterprise"] },
                    });
                    setSelected(new Set());
                  }}
                >
                  {t("customersPage.bulk.setSegment", { segment: "Enterprise" })}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={async () => {
                    await bulk.mutateAsync({ ids: [...selected], patch: { segments: ["SMB"] } });
                    setSelected(new Set());
                  }}
                >
                  {t("customersPage.bulk.setSegment", { segment: "SMB" })}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={async () => {
                    await bulk.mutateAsync({ ids: [...selected], patch: { segments: ["VIP"] } });
                    setSelected(new Set());
                  }}
                >
                  {t("customersPage.bulk.setSegment", { segment: "VIP" })}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={async () => {
                    await bulk.mutateAsync({ ids: [...selected], patch: { segments: [] } });
                    setSelected(new Set());
                  }}
                >
                  {t("customersPage.bulk.clearSegments")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </BulkActionBar>
        )}

        <div className="layer-2 overflow-hidden">
          <div className="grid grid-cols-[36px_1fr_110px_110px_110px_1fr_40px] gap-3 px-4 py-2.5 text-xs font-medium text-muted-foreground border-b border-border bg-muted/30">
            <Checkbox checked={allChecked} onCheckedChange={toggleAll} />
            <div>{t("customersPage.table.customer")}</div>
            <div className="hidden md:block">{t("customersPage.table.status")}</div>
            <div className="hidden md:block">{t("customersPage.table.ltv")}</div>
            <div className="hidden md:block">{t("customersPage.table.health")}</div>
            <div className="hidden md:block">{t("customersPage.table.segments")}</div>
            <div />
          </div>
          {isLoading ? (
            <div className="p-10 text-center text-base text-muted-foreground">
              {t("common:actions.loading")}
            </div>
          ) : rows.length === 0 ? (
            <div className="p-12 text-center">
              <Users className="w-10 h-10 mx-auto text-muted-foreground/50 mb-3" />
              <p className="text-base text-muted-foreground">
                {t("customersPage.empty.description")}
              </p>
              <Link to="/leads" className="inline-block mt-3">
                <Button size="sm" variant="outline">
                  {t("customersPage.empty.goToLeads")} <ArrowRight className="w-4 h-4 ml-1.5" />
                </Button>
              </Link>
            </div>
          ) : (
            rows.map((c) => {
              const sKey = c.customer_status ? statusLabelKey(c.customer_status) : null;
              return (
                <div
                  key={c.id}
                  className="grid grid-cols-[36px_1fr_110px_110px_110px_1fr_40px] gap-3 px-4 py-2.5 border-b border-border/50 last:border-0 hover:bg-muted/30 group items-center"
                >
                  <Checkbox checked={selected.has(c.id)} onCheckedChange={() => toggle(c.id)} />
                  <Link
                    to="/customers/$customerId"
                    params={{ customerId: c.id }}
                    className="flex items-center gap-3 min-w-0"
                  >
                    <Avatar className="w-8 h-8">
                      {c.avatar_url ? <AvatarImage src={c.avatar_url} /> : null}
                      <AvatarFallback className="text-xs bg-(--brand-soft) text-accent">
                        {customerInitials(c)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="text-base font-medium truncate">{customerDisplayName(c)}</div>
                      <div className="text-xs text-muted-foreground truncate">
                        {c.job_title ?? ""}
                        {c.email ? ` · ${c.email}` : ""}
                      </div>
                    </div>
                  </Link>
                  <div className="hidden md:block">
                    <Badge variant="secondary" className="text-xs">
                      {sKey ? t(sKey) : (c.customer_status ?? "—")}
                    </Badge>
                  </div>
                  <div className="hidden md:block text-base">
                    {c.customer_lifetime_value != null
                      ? money(Number(c.customer_lifetime_value))
                      : "—"}
                  </div>
                  <div className="hidden md:flex items-center gap-1.5">
                    <HealthBar score={c.customer_health_score} />
                    <span className="text-xs w-6 text-right">{c.customer_health_score ?? "—"}</span>
                  </div>
                  <div className="hidden md:flex flex-wrap gap-1">
                    {(c.segments ?? []).slice(0, 3).map((s) => (
                      <Badge key={s} variant="outline" className="text-xs">
                        {s}
                      </Badge>
                    ))}
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        size="icon"
                        className="opacity-0 group-hover:opacity-100"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => setEditing(c)}>
                        <Pencil className="w-4 h-4" /> {t("customersPage.actions.editProfile")}
                      </DropdownMenuItem>
                      <Link to="/contacts/$contactId" params={{ contactId: c.id }}>
                        <DropdownMenuItem>
                          {t("customersPage.actions.viewContact")}
                        </DropdownMenuItem>
                      </Link>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              );
            })
          )}
        </div>

        <p className="text-xs text-muted-foreground">
          {t("customersPage.count", { count: rows.length })}
        </p>
      </main>

      <CustomerEditDialog
        open={!!editing}
        onOpenChange={(v) => !v && setEditing(null)}
        customer={editing}
      />
    </>
  );
}

function Stat({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return <KpiTile label={label} value={value} icon={icon} />;
}

function HealthBar({ score }: { score: number | null }) {
  const pct = Math.max(0, Math.min(100, score ?? 0));
  const color = pct >= 70 ? "bg-green-500" : pct >= 40 ? "bg-yellow-500" : "bg-red-500";
  return (
    <div className="w-14 h-1.5 rounded-full bg-muted overflow-hidden">
      <div className={`h-full ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}
