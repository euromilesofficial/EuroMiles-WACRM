import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  CheckCircle2,
  Eye,
  Handshake,
  IdCard,
  Package,
  Receipt,
  RefreshCw,
  ShieldOff,
  Target,
  Users,
  XCircle,
} from "lucide-react";

import {
  getCrmAdminOverview,
  mutateCrmRecordAdmin,
  type CrmDealItem,
  type CrmLeadItem,
} from "@/lib/admin/crm.functions";
import {
  OP_STATUS_TONE,
  OpErrorBanner,
  OpInspectDialog,
  OpKpiCard,
  OpNoticesBanner,
  fmtAmount,
  fmtWhen,
} from "./shared-ui";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ProPagination } from "@/components/ui/pro-pagination";
import { clampPage, pageSlice } from "@/components/app/admin/admin-pagination";
import { SearchBox } from "@/shared/components/search-box";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type ConfirmCrm = {
  entity: "lead" | "deal" | "invoice" | "quote" | "product" | "vcard";
  id: string;
  action: string;
  title: string;
  description: string;
} | null;

export function CrmConsole() {
  const qc = useQueryClient();
  const fetchOverview = useServerFn(getCrmAdminOverview);
  const mutateFn = useServerFn(mutateCrmRecordAdmin);

  const [tab, setTab] = React.useState<"deals" | "leads" | "docs" | "catalog">("deals");
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);
  const [confirm, setConfirm] = React.useState<ConfirmCrm>(null);
  const [inspectDeal, setInspectDeal] = React.useState<CrmDealItem | null>(null);
  const [inspectLead, setInspectLead] = React.useState<CrmLeadItem | null>(null);

  const query = useQuery({
    queryKey: ["admin", "crm-overview"],
    queryFn: () => fetchOverview(),
    staleTime: 30_000,
  });

  const mutation = useMutation({
    mutationFn: (input: {
      entity: "lead" | "deal" | "invoice" | "quote" | "product" | "vcard";
      id: string;
      action: string;
    }) => mutateFn({ data: input }),
    onSuccess: () => {
      toast.success("CRM record updated.");
      setConfirm(null);
      void qc.invalidateQueries({ queryKey: ["admin", "crm-overview"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const q = search.trim().toLowerCase();

  const deals = React.useMemo(
    () =>
      (query.data?.deals ?? []).filter((d) => {
        if (statusFilter !== "all" && d.status !== statusFilter) return false;
        if (!q) return true;
        return [d.title, d.workspaceName, d.stageName ?? "", d.status].some((v) =>
          v.toLowerCase().includes(q),
        );
      }),
    [query.data?.deals, q, statusFilter],
  );

  const leads = React.useMemo(
    () =>
      (query.data?.leads ?? []).filter((l) => {
        if (statusFilter !== "all" && l.status !== statusFilter) return false;
        if (!q) return true;
        return [
          l.fullName,
          l.email ?? "",
          l.companyName ?? "",
          l.workspaceName,
          l.source ?? "",
        ].some((v) => v.toLowerCase().includes(q));
      }),
    [query.data?.leads, q, statusFilter],
  );

  const docs = React.useMemo(
    () =>
      (query.data?.docs ?? []).filter((d) => {
        if (statusFilter !== "all" && d.status !== statusFilter && d.kind !== statusFilter) {
          return false;
        }
        if (!q) return true;
        return [d.docNumber, d.title ?? "", d.workspaceName, d.kind].some((v) =>
          v.toLowerCase().includes(q),
        );
      }),
    [query.data?.docs, q, statusFilter],
  );

  const products = React.useMemo(
    () =>
      (query.data?.products ?? []).filter((p) => {
        if (!q) return true;
        return [p.name, p.sku ?? "", p.workspaceName].some((v) => v.toLowerCase().includes(q));
      }),
    [query.data?.products, q],
  );

  const vcards = React.useMemo(
    () =>
      (query.data?.vcards ?? []).filter((v) => {
        if (!q) return true;
        return [v.fullName, v.slug, v.company ?? "", v.workspaceName].some((x) =>
          x.toLowerCase().includes(q),
        );
      }),
    [query.data?.vcards, q],
  );

  const activeListLength =
    tab === "deals"
      ? deals.length
      : tab === "leads"
        ? leads.length
        : tab === "docs"
          ? docs.length
          : products.length;
  const safePage = clampPage(page, activeListLength, pageSize);
  const pagedDeals = React.useMemo(
    () => pageSlice(deals, safePage, pageSize),
    [deals, safePage, pageSize],
  );
  const pagedLeads = React.useMemo(
    () => pageSlice(leads, safePage, pageSize),
    [leads, safePage, pageSize],
  );
  const pagedDocs = React.useMemo(
    () => pageSlice(docs, safePage, pageSize),
    [docs, safePage, pageSize],
  );
  const pagedProducts = React.useMemo(
    () => pageSlice(products, safePage, pageSize),
    [products, safePage, pageSize],
  );

  if (query.error) {
    return (
      <OpErrorBanner message={(query.error as Error).message} onRetry={() => query.refetch()} />
    );
  }

  const k = query.data?.kpis;

  function switchTab(next: "deals" | "leads" | "docs" | "catalog") {
    setTab(next);
    setStatusFilter("all");
    setPage(1);
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <OpKpiCard
          label="Contacts & Leads"
          value={query.isLoading ? null : `${k?.contactsTotal ?? 0}`}
          icon={Users}
          hint={`${k?.leadsTotal ?? 0} tracked leads`}
        />
        <OpKpiCard
          label="Open Pipeline"
          value={query.isLoading ? null : fmtAmount(k?.openPipelineValue ?? 0)}
          icon={Handshake}
          tone="text-emerald-600 dark:text-emerald-400"
          hint={`${k?.openDealsCount ?? 0} open · ${k?.wonDealsCount ?? 0} won deals`}
        />
        <OpKpiCard
          label="Quotes & Invoices"
          value={query.isLoading ? null : fmtAmount(k?.invoicesTotalValue ?? 0)}
          icon={Receipt}
          tone="text-sky-600 dark:text-sky-400"
          hint={`${k?.quotesCount ?? 0} quotes · ${k?.ordersCount ?? 0} commerce orders`}
        />
        <OpKpiCard
          label="Catalog & Digital Cards"
          value={query.isLoading ? null : `${k?.productsCount ?? 0}`}
          icon={Package}
          hint={`${k?.publicVcardsCount ?? 0} active public vCards · ${k?.bookingsCount ?? 0} bookings`}
        />
      </div>

      <OpNoticesBanner notices={query.data?.tableNotices ?? []} />

      <Tabs value={tab} onValueChange={(v) => switchTab(v as typeof tab)}>
        <div className="flex flex-wrap items-center gap-2.5">
          <TabsList className="h-10">
            <TabsTrigger value="deals">Deals ({deals.length})</TabsTrigger>
            <TabsTrigger value="leads">Leads ({leads.length})</TabsTrigger>
            <TabsTrigger value="docs">Invoices &amp; Quotes ({docs.length})</TabsTrigger>
            <TabsTrigger value="catalog">
              Products &amp; vCards ({products.length + vcards.length})
            </TabsTrigger>
          </TabsList>
          <SearchBox
            value={search}
            onValueChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search workspace, name, email, deal, invoice #, SKU..."
            className="flex-1 min-w-[220px] [&_input]:!h-10"
          />
          {tab !== "catalog" && (
            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-10 w-[165px]">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {tab === "deals" && (
                  <>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="won">Won</SelectItem>
                    <SelectItem value="lost">Lost</SelectItem>
                  </>
                )}
                {tab === "leads" && (
                  <>
                    <SelectItem value="new">New</SelectItem>
                    <SelectItem value="working">Working</SelectItem>
                    <SelectItem value="qualified">Qualified</SelectItem>
                    <SelectItem value="unqualified">Unqualified</SelectItem>
                    <SelectItem value="converted">Converted</SelectItem>
                  </>
                )}
                {tab === "docs" && (
                  <>
                    <SelectItem value="invoice">Invoices only</SelectItem>
                    <SelectItem value="quote">Quotes only</SelectItem>
                    <SelectItem value="paid">Paid</SelectItem>
                    <SelectItem value="overdue">Overdue</SelectItem>
                    <SelectItem value="void">Void</SelectItem>
                  </>
                )}
              </SelectContent>
            </Select>
          )}
          <Button
            variant="outline"
            size="icon"
            className="h-10 w-10 shrink-0"
            onClick={() => query.refetch()}
            disabled={query.isFetching}
            aria-label="Refresh CRM data"
          >
            <RefreshCw className={`w-4 h-4 ${query.isFetching ? "animate-spin" : ""}`} />
          </Button>
        </div>

        <TabsContent value="deals" className="mt-4 space-y-2.5">
          {query.isLoading ? (
            Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 w-full" />)
          ) : pagedDeals.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No deals match your filter.
              </CardContent>
            </Card>
          ) : (
            <>
              {pagedDeals.map((d) => (
                <Card key={d.id}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium truncate">{d.title}</span>
                        <Badge variant="outline" className={OP_STATUS_TONE[d.status] ?? ""}>
                          {d.status}
                        </Badge>
                        {d.stageName && <Badge variant="secondary">{d.stageName}</Badge>}
                        <Badge variant="outline" className={OP_STATUS_TONE[d.priority] ?? ""}>
                          {d.priority}
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                        <span className="font-medium text-foreground/80">{d.workspaceName}</span>
                        <span>· Value: {fmtAmount(d.amount, d.currency)}</span>
                        {d.probability != null && <span>· {d.probability}% prob.</span>}
                        <span>· Created {fmtWhen(d.createdAt)}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <Button variant="outline" size="sm" onClick={() => setInspectDeal(d)}>
                        <Eye className="w-3.5 h-3.5 mr-1.5" />
                        Details
                      </Button>
                      {d.status === "open" ? (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setConfirm({
                                entity: "deal",
                                id: d.id,
                                action: "won",
                                title: `Mark "${d.title}" as Won?`,
                                description: "Updates the deal status across the tenant workspace.",
                              })
                            }
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                            Won
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-destructive hover:text-destructive"
                            onClick={() =>
                              setConfirm({
                                entity: "deal",
                                id: d.id,
                                action: "lost",
                                title: `Mark "${d.title}" as Lost?`,
                                description: "Closes the deal as lost with Super Admin override.",
                              })
                            }
                          >
                            <XCircle className="w-3.5 h-3.5 mr-1.5" />
                            Close lost
                          </Button>
                        </>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setConfirm({
                              entity: "deal",
                              id: d.id,
                              action: "reopen",
                              title: `Reopen deal "${d.title}"?`,
                              description: "Restores the deal back to open pipeline status.",
                            })
                          }
                        >
                          Reopen
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
              <div className="pt-2 border-t border-[var(--hairline)]">
                <ProPagination
                  page={safePage}
                  pageSize={pageSize}
                  total={deals.length}
                  onPage={setPage}
                  onPageSize={(n) => {
                    setPageSize(n);
                    setPage(1);
                  }}
                  pageSizes={[10, 25, 50]}
                  itemLabel="deals"
                />
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="leads" className="mt-4 space-y-2.5">
          {pagedLeads.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No leads match your filter.
              </CardContent>
            </Card>
          ) : (
            <>
              {pagedLeads.map((l) => (
                <Card key={l.id}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Target className="w-4 h-4 text-muted-foreground shrink-0" />
                        <span className="font-medium truncate">{l.fullName}</span>
                        <Badge variant="outline" className={OP_STATUS_TONE[l.status] ?? ""}>
                          {l.status}
                        </Badge>
                        {l.score != null && <Badge variant="secondary">Score {l.score}</Badge>}
                      </div>
                      <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                        <span className="font-medium text-foreground/80">{l.workspaceName}</span>
                        {l.companyName && <span>· {l.companyName}</span>}
                        {l.email && <span>· {l.email}</span>}
                        {l.source && <span>· Source: {l.source}</span>}
                        <span>· {fmtWhen(l.createdAt)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button variant="outline" size="sm" onClick={() => setInspectLead(l)}>
                        <Eye className="w-3.5 h-3.5 mr-1.5" />
                        Details
                      </Button>
                      {l.status !== "qualified" && l.status !== "converted" ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setConfirm({
                              entity: "lead",
                              id: l.id,
                              action: "qualify",
                              title: `Qualify lead "${l.fullName}"?`,
                              description: "Marks lead as qualified in the workspace funnel.",
                            })
                          }
                        >
                          Qualify
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() =>
                            setConfirm({
                              entity: "lead",
                              id: l.id,
                              action: "disqualify",
                              title: `Disqualify lead "${l.fullName}"?`,
                              description: "Marks lead as unqualified.",
                            })
                          }
                        >
                          Disqualify
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
              <div className="pt-2 border-t border-[var(--hairline)]">
                <ProPagination
                  page={safePage}
                  pageSize={pageSize}
                  total={leads.length}
                  onPage={setPage}
                  onPageSize={(n) => {
                    setPageSize(n);
                    setPage(1);
                  }}
                  pageSizes={[10, 25, 50]}
                  itemLabel="leads"
                />
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="docs" className="mt-4 space-y-2.5">
          {pagedDocs.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No invoices or quotes found.
              </CardContent>
            </Card>
          ) : (
            <>
              {pagedDocs.map((doc) => (
                <Card key={`${doc.kind}:${doc.id}`}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary" className="uppercase text-xs">
                          {doc.kind}
                        </Badge>
                        <span className="font-medium font-mono">{doc.docNumber}</span>
                        {doc.title && (
                          <span className="text-sm text-muted-foreground truncate">
                            {doc.title}
                          </span>
                        )}
                        <Badge variant="outline" className={OP_STATUS_TONE[doc.status] ?? ""}>
                          {doc.status}
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                        <span className="font-medium text-foreground/80">{doc.workspaceName}</span>
                        <span>· Total: {fmtAmount(doc.total, doc.currency)}</span>
                        {doc.amountPaid != null && (
                          <span>· Paid: {fmtAmount(doc.amountPaid, doc.currency)}</span>
                        )}
                        {doc.dueDate && <span>· Due {fmtWhen(doc.dueDate)}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {doc.kind === "invoice" && doc.status !== "void" && (
                        <>
                          {doc.status !== "paid" && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setConfirm({
                                  entity: "invoice",
                                  id: doc.id,
                                  action: "paid",
                                  title: `Mark invoice ${doc.docNumber} as Paid?`,
                                  description: "Overrides invoice state to Paid.",
                                })
                              }
                            >
                              Mark Paid
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-destructive hover:text-destructive"
                            onClick={() =>
                              setConfirm({
                                entity: "invoice",
                                id: doc.id,
                                action: "void",
                                title: `Void invoice ${doc.docNumber}?`,
                                description: "Marks this tenant invoice as void.",
                              })
                            }
                          >
                            Void
                          </Button>
                        </>
                      )}
                      {doc.kind === "quote" && doc.status !== "accepted" && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setConfirm({
                              entity: "quote",
                              id: doc.id,
                              action: "accept",
                              title: `Mark quote ${doc.docNumber} as Accepted?`,
                              description: "Updates quote status to accepted.",
                            })
                          }
                        >
                          Accept
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
              <div className="pt-2 border-t border-[var(--hairline)]">
                <ProPagination
                  page={safePage}
                  pageSize={pageSize}
                  total={docs.length}
                  onPage={setPage}
                  onPageSize={(n) => {
                    setPageSize(n);
                    setPage(1);
                  }}
                  pageSizes={[10, 25, 50]}
                  itemLabel="documents"
                />
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="catalog" className="mt-4 space-y-6">
          <section className="space-y-2.5">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Package className="w-4 h-4 text-muted-foreground" />
              Products Catalog ({products.length})
            </h3>
            {pagedProducts.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center text-muted-foreground">
                  No products found.
                </CardContent>
              </Card>
            ) : (
              <>
                {pagedProducts.map((p) => (
                  <Card key={p.id}>
                    <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{p.name}</span>
                          <Badge
                            variant="outline"
                            className={p.isActive ? OP_STATUS_TONE.active : OP_STATUS_TONE.archived}
                          >
                            {p.isActive ? "Active" : "Inactive"}
                          </Badge>
                          {p.sku && <Badge variant="secondary">SKU: {p.sku}</Badge>}
                        </div>
                        <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                          <span className="font-medium text-foreground/80">{p.workspaceName}</span>
                          <span>· Price: {fmtAmount(p.price, p.currency)}</span>
                          {p.stockQuantity != null && <span>· Stock: {p.stockQuantity}</span>}
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setConfirm({
                            entity: "product",
                            id: p.id,
                            action: p.isActive ? "deactivate" : "activate",
                            title: `${p.isActive ? "Deactivate" : "Activate"} "${p.name}"?`,
                            description: "Updates product visibility in tenant catalogs.",
                          })
                        }
                      >
                        {p.isActive ? "Deactivate" : "Activate"}
                      </Button>
                    </CardContent>
                  </Card>
                ))}
                <div className="pt-2 border-t border-[var(--hairline)]">
                  <ProPagination
                    page={safePage}
                    pageSize={pageSize}
                    total={products.length}
                    onPage={setPage}
                    onPageSize={(n) => {
                      setPageSize(n);
                      setPage(1);
                    }}
                    pageSizes={[10, 25, 50]}
                    itemLabel="products"
                  />
                </div>
              </>
            )}
          </section>

          <section className="space-y-2.5">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <IdCard className="w-4 h-4 text-muted-foreground" />
              Public Digital Cards / vCards ({vcards.length})
            </h3>
            {vcards.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center text-muted-foreground">
                  No digital cards created across tenants.
                </CardContent>
              </Card>
            ) : (
              vcards.map((v) => {
                const live = v.isPublic && !v.revokedAt;
                return (
                  <Card key={v.id}>
                    <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{v.fullName}</span>
                          <Badge
                            variant="outline"
                            className={live ? OP_STATUS_TONE.active : OP_STATUS_TONE.disabled}
                          >
                            {v.revokedAt ? "Revoked" : v.isPublic ? "Public" : "Private"}
                          </Badge>
                          <code className="text-xs font-mono text-muted-foreground">/{v.slug}</code>
                        </div>
                        <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                          <span className="font-medium text-foreground/80">{v.workspaceName}</span>
                          {v.company && <span>· {v.company}</span>}
                          <span>· {v.viewCount} views</span>
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className={live ? "text-destructive hover:text-destructive" : undefined}
                        onClick={() =>
                          setConfirm({
                            entity: "vcard",
                            id: v.id,
                            action: live ? "revoke" : "restore",
                            title: live
                              ? `Revoke public card "/${v.slug}"?`
                              : `Restore public card "/${v.slug}"?`,
                            description: live
                              ? "Immediately hides this public digital card across the platform."
                              : "Restores public access to this digital card.",
                          })
                        }
                      >
                        <ShieldOff className="w-3.5 h-3.5 mr-1.5" />
                        {live ? "Revoke public card" : "Restore"}
                      </Button>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </section>
        </TabsContent>
      </Tabs>

      <OpInspectDialog
        open={Boolean(inspectDeal)}
        onClose={() => setInspectDeal(null)}
        title={inspectDeal?.title ?? ""}
        subtitle={inspectDeal?.workspaceName}
        status={inspectDeal?.status}
        reason={inspectDeal?.lossReason}
        fields={
          inspectDeal
            ? [
                { label: "Deal ID", value: inspectDeal.id },
                { label: "Workspace ID", value: inspectDeal.workspaceId },
                { label: "Stage", value: inspectDeal.stageName },
                { label: "Amount", value: fmtAmount(inspectDeal.amount, inspectDeal.currency) },
                { label: "Probability", value: `${inspectDeal.probability ?? 0}%` },
                { label: "Expected Close", value: inspectDeal.expectedCloseDate },
              ]
            : []
        }
      />

      <OpInspectDialog
        open={Boolean(inspectLead)}
        onClose={() => setInspectLead(null)}
        title={inspectLead?.fullName ?? ""}
        subtitle={inspectLead?.workspaceName}
        status={inspectLead?.status}
        reason={inspectLead?.disqualifyReason}
        fields={
          inspectLead
            ? [
                { label: "Lead ID", value: inspectLead.id },
                { label: "Company", value: inspectLead.companyName },
                { label: "Email", value: inspectLead.email },
                { label: "Phone", value: inspectLead.phone },
                { label: "Source", value: inspectLead.source },
                { label: "Rating", value: inspectLead.rating },
                { label: "Score", value: inspectLead.score },
              ]
            : []
        }
      />

      <AlertDialog open={Boolean(confirm)} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirm?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={mutation.isPending}
              onClick={() => {
                if (!confirm) return;
                mutation.mutate({
                  entity: confirm.entity,
                  id: confirm.id,
                  action: confirm.action,
                });
              }}
            >
              {mutation.isPending ? "Saving..." : "Confirm"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
