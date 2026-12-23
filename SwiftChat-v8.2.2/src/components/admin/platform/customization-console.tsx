import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Eye,
  EyeOff,
  Globe,
  Palette,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Tag,
} from "lucide-react";

import {
  getCustomizationAdminOverview,
  mutateCustomizationAdmin,
} from "@/lib/admin/customization.functions";
import {
  OP_STATUS_TONE,
  OpErrorBanner,
  OpKpiCard,
  OpNoticesBanner,
  fmtWhen,
} from "../operations/shared-ui";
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
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type ConfirmCustom = {
  entity: "white_label" | "custom_field" | "theme";
  id: string;
  action: string;
  title: string;
  description: string;
  destructive?: boolean;
} | null;

export function CustomizationConsole() {
  const qc = useQueryClient();
  const fetchOverview = useServerFn(getCustomizationAdminOverview);
  const mutateFn = useServerFn(mutateCustomizationAdmin);

  const [tab, setTab] = React.useState<"whitelabel" | "fields" | "themes" | "links">("whitelabel");
  const [search, setSearch] = React.useState("");
  const [entityFilter, setEntityFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);
  const [confirm, setConfirm] = React.useState<ConfirmCustom>(null);

  const query = useQuery({
    queryKey: ["admin", "customization-overview"],
    queryFn: () => fetchOverview(),
    staleTime: 30_000,
  });

  const mutation = useMutation({
    mutationFn: (input: {
      entity: "white_label" | "custom_field" | "theme";
      id: string;
      action: string;
    }) => mutateFn({ data: input }),
    onSuccess: () => {
      toast.success("Customization setting updated.");
      setConfirm(null);
      void qc.invalidateQueries({ queryKey: ["admin", "customization-overview"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const q = search.trim().toLowerCase();

  const whiteLabels = React.useMemo(
    () =>
      (query.data?.whiteLabels ?? []).filter((w) => {
        if (!q) return true;
        return [w.workspaceName, w.brandName ?? "", w.customDomain ?? ""].some((v) =>
          v.toLowerCase().includes(q),
        );
      }),
    [query.data?.whiteLabels, q],
  );

  const customFields = React.useMemo(
    () =>
      (query.data?.customFields ?? []).filter((f) => {
        if (entityFilter !== "all" && f.entityType !== entityFilter) return false;
        if (!q) return true;
        return [f.label, f.key, f.entityType, f.workspaceName].some((v) =>
          v.toLowerCase().includes(q),
        );
      }),
    [query.data?.customFields, entityFilter, q],
  );

  const fieldEntities = React.useMemo(
    () => Array.from(new Set((query.data?.customFields ?? []).map((f) => f.entityType))).sort(),
    [query.data?.customFields],
  );

  const themes = React.useMemo(
    () =>
      (query.data?.themes ?? []).filter((t) => {
        if (!q) return true;
        return [t.name, t.slug ?? "", t.publisherName ?? "", t.status].some((v) =>
          v.toLowerCase().includes(q),
        );
      }),
    [query.data?.themes, q],
  );

  const totalCount =
    tab === "whitelabel"
      ? whiteLabels.length
      : tab === "fields"
        ? customFields.length
        : themes.length;
  const safePage = clampPage(page, totalCount, pageSize);
  const pagedWl = React.useMemo(
    () => pageSlice(whiteLabels, safePage, pageSize),
    [whiteLabels, safePage, pageSize],
  );
  const pagedFields = React.useMemo(
    () => pageSlice(customFields, safePage, pageSize),
    [customFields, safePage, pageSize],
  );
  const pagedThemes = React.useMemo(
    () => pageSlice(themes, safePage, pageSize),
    [themes, safePage, pageSize],
  );

  if (query.error) {
    return (
      <OpErrorBanner message={(query.error as Error).message} onRetry={() => query.refetch()} />
    );
  }

  const k = query.data?.kpis;

  function switchTab(next: typeof tab) {
    setTab(next);
    setEntityFilter("all");
    setPage(1);
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <OpKpiCard
          label="White-Label Configs"
          value={query.isLoading ? null : String(k?.whiteLabelCount ?? 0)}
          icon={Globe}
          tone="text-sky-600 dark:text-sky-400"
          hint={`${k?.verifiedDomains ?? 0} verified domains · ${k?.customCodeConfigs ?? 0} with CSS/JS`}
        />
        <OpKpiCard
          label="Custom Fields"
          value={query.isLoading ? null : String(k?.customFieldsTotal ?? 0)}
          icon={Sliders}
          hint={`${k?.visibleFields ?? 0} visible across CRM & deals`}
        />
        <OpKpiCard
          label="Workspace Themes"
          value={query.isLoading ? null : String(k?.themesTotal ?? 0)}
          icon={Palette}
          tone="text-emerald-600 dark:text-emerald-400"
          hint={`${k?.verifiedThemes ?? 0} verified themes`}
        />
        <OpKpiCard
          label="CRM Tags Registry"
          value={query.isLoading ? null : String(k?.crmTagsTotal ?? 0)}
          icon={Tag}
          hint="Active taxonomy labels across tenants"
        />
      </div>

      <OpNoticesBanner notices={query.data?.tableNotices ?? []} />

      <Tabs value={tab} onValueChange={(v) => switchTab(v as typeof tab)}>
        <div className="flex flex-wrap items-center gap-2.5">
          <TabsList className="h-10 flex-wrap">
            <TabsTrigger value="whitelabel">
              White-Label &amp; Domains ({whiteLabels.length})
            </TabsTrigger>
            <TabsTrigger value="fields">Custom Fields ({customFields.length})</TabsTrigger>
            <TabsTrigger value="themes">Themes Governance ({themes.length})</TabsTrigger>
            <TabsTrigger value="links">Platform Config Links</TabsTrigger>
          </TabsList>
          {tab !== "links" && (
            <>
              <SearchBox
                value={search}
                onValueChange={(next) => {
                  setSearch(next);
                  setPage(1);
                }}
                placeholder="Search workspace, domain, custom field, or theme..."
                className="flex-1 min-w-[220px] [&_input]:!h-10"
              />
              {tab === "fields" && (
                <Select
                  value={entityFilter}
                  onValueChange={(v) => {
                    setEntityFilter(v);
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="h-10 w-[165px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All entities</SelectItem>
                    {fieldEntities.map((ent) => (
                      <SelectItem key={ent} value={ent}>
                        {ent}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Button
                variant="outline"
                size="icon"
                className="h-10 w-10 shrink-0"
                onClick={() => query.refetch()}
                disabled={query.isFetching}
                aria-label="Refresh customization overview"
              >
                <RefreshCw className={`w-4 h-4 ${query.isFetching ? "animate-spin" : ""}`} />
              </Button>
            </>
          )}
        </div>

        <TabsContent value="whitelabel" className="mt-4 space-y-2.5">
          {query.isLoading ? (
            Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-24 w-full" />)
          ) : pagedWl.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No workspace white-label configurations found.
              </CardContent>
            </Card>
          ) : (
            <>
              {pagedWl.map((w) => (
                <Card key={w.id}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {w.primaryColor && (
                          <span
                            className="w-3 h-3 rounded-full border border-[var(--hairline)]"
                            style={{ backgroundColor: w.primaryColor }}
                          />
                        )}
                        <span className="font-medium truncate">
                          {w.brandName || w.workspaceName}
                        </span>
                        <Badge
                          variant="outline"
                          className={w.isActive ? OP_STATUS_TONE.active : OP_STATUS_TONE.archived}
                        >
                          {w.isActive ? "Active" : "Disabled"}
                        </Badge>
                        {w.customDomain && (
                          <Badge
                            variant="outline"
                            className={
                              w.customDomainVerified
                                ? OP_STATUS_TONE.verified
                                : OP_STATUS_TONE.pending
                            }
                          >
                            {w.customDomainVerified ? "Domain Verified" : "Domain Unverified"}
                          </Badge>
                        )}
                        {(w.hasCustomCss || w.hasCustomJs) && (
                          <Badge variant="secondary" className="gap-1">
                            <Code2 className="w-3 h-3" />
                            {w.hasCustomCss && w.hasCustomJs
                              ? "CSS + JS"
                              : w.hasCustomCss
                                ? "Custom CSS"
                                : "Custom JS"}
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                        <span className="font-medium text-foreground/80">{w.workspaceName}</span>
                        {w.customDomain && <span>· Domain: {w.customDomain}</span>}
                        <span>· Updated {fmtWhen(w.updatedAt)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {w.customDomain && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            mutation.mutate({
                              entity: "white_label",
                              id: w.id,
                              action: w.customDomainVerified ? "unverify_domain" : "verify_domain",
                            })
                          }
                        >
                          <ShieldCheck className="w-3.5 h-3.5 mr-1.5" />
                          {w.customDomainVerified ? "Unverify domain" : "Verify domain"}
                        </Button>
                      )}
                      {(w.hasCustomCss || w.hasCustomJs) && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() =>
                            setConfirm({
                              entity: "white_label",
                              id: w.id,
                              action: "clear_custom_code",
                              title: `Strip custom CSS/JS for "${w.workspaceName}"?`,
                              description:
                                "Clears custom CSS and JavaScript overrides on this tenant white-label config to resolve broken styles or script risks.",
                              destructive: true,
                            })
                          }
                        >
                          Clear CSS/JS
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          mutation.mutate({
                            entity: "white_label",
                            id: w.id,
                            action: w.isActive ? "deactivate" : "activate",
                          })
                        }
                      >
                        {w.isActive ? "Disable" : "Enable"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
              <ProPagination
                className="pt-2 border-t border-[var(--hairline)]"
                page={safePage}
                pageSize={pageSize}
                total={whiteLabels.length}
                onPage={setPage}
                onPageSize={(n) => {
                  setPageSize(n);
                  setPage(1);
                }}
                pageSizes={[10, 25, 50]}
                itemLabel="configs"
              />
            </>
          )}
        </TabsContent>

        <TabsContent value="fields" className="mt-4 space-y-2.5">
          {pagedFields.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No custom field definitions match your filter.
              </CardContent>
            </Card>
          ) : (
            <>
              {pagedFields.map((f) => (
                <Card key={f.id}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary" className="uppercase text-xs">
                          {f.entityType}
                        </Badge>
                        <span className="font-medium">{f.label}</span>
                        <code className="text-xs font-mono text-muted-foreground">{f.key}</code>
                        <Badge variant="outline">{f.fieldType}</Badge>
                        {!f.isVisible && (
                          <Badge variant="outline" className={OP_STATUS_TONE.archived}>
                            Hidden
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                        <span className="font-medium text-foreground/80">{f.workspaceName}</span>
                        <span>· {f.isRequired ? "Required" : "Optional"}</span>
                        <span>· Updated {fmtWhen(f.updatedAt)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={mutation.isPending}
                        onClick={() =>
                          mutation.mutate({
                            entity: "custom_field",
                            id: f.id,
                            action: f.isVisible ? "hide" : "show",
                          })
                        }
                      >
                        {f.isVisible ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5 mr-1.5" /> Hide
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5 mr-1.5" /> Show
                          </>
                        )}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
              <ProPagination
                className="pt-2 border-t border-[var(--hairline)]"
                page={safePage}
                pageSize={pageSize}
                total={customFields.length}
                onPage={setPage}
                onPageSize={(n) => {
                  setPageSize(n);
                  setPage(1);
                }}
                pageSizes={[10, 25, 50]}
                itemLabel="fields"
              />
            </>
          )}
        </TabsContent>

        <TabsContent value="themes" className="mt-4 space-y-2.5">
          {pagedThemes.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No themes found.
              </CardContent>
            </Card>
          ) : (
            <>
              {pagedThemes.map((t) => (
                <Card key={t.id}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{t.name}</span>
                        <Badge variant="outline" className={OP_STATUS_TONE[t.status] ?? ""}>
                          {t.status}
                        </Badge>
                        {t.isVerified && (
                          <Badge variant="outline" className={OP_STATUS_TONE.verified}>
                            Verified
                          </Badge>
                        )}
                        {t.isFeatured && <Badge variant="secondary">Featured</Badge>}
                      </div>
                      <div className="text-xs text-muted-foreground flex flex-wrap gap-2">
                        {t.publisherName && <span>By {t.publisherName}</span>}
                        <span>· {t.installCount} installs</span>
                        <span>· {t.isPublic ? "Public" : "Private"}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                        <span>Public</span>
                        <Switch
                          checked={t.isPublic}
                          disabled={mutation.isPending}
                          onCheckedChange={(v) =>
                            mutation.mutate({
                              entity: "theme",
                              id: t.id,
                              action: v ? "public" : "private",
                            })
                          }
                        />
                      </label>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          mutation.mutate({
                            entity: "theme",
                            id: t.id,
                            action: t.isVerified ? "unverify" : "verify",
                          })
                        }
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                        {t.isVerified ? "Unverify" : "Verify"}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          mutation.mutate({
                            entity: "theme",
                            id: t.id,
                            action: t.isFeatured ? "unfeature" : "feature",
                          })
                        }
                      >
                        <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                        {t.isFeatured ? "Unfeature" : "Feature"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
              <ProPagination
                className="pt-2 border-t border-[var(--hairline)]"
                page={safePage}
                pageSize={pageSize}
                total={themes.length}
                onPage={setPage}
                onPageSize={(n) => {
                  setPageSize(n);
                  setPage(1);
                }}
                pageSizes={[10, 25, 50]}
                itemLabel="themes"
              />
            </>
          )}
        </TabsContent>

        <TabsContent value="links" className="mt-4">
          <div className="grid gap-3 md:grid-cols-2">
            {[
              {
                title: "Platform Branding & Landing",
                desc: "Configure global app logo, primary accent color, landing sections, and SEO defaults.",
                to: "/admin/settings",
              },
              {
                title: "Plan Features & Module Flags",
                desc: "Control global module toggles, plan feature gating, and required plugins.",
                to: "/admin/features",
              },
              {
                title: "Marketplace Theme Moderation",
                desc: "Approve, reject, or review pending theme submissions from vendors.",
                to: "/admin/marketplace-ops",
              },
              {
                title: "PWA & Installable App Config",
                desc: "Manage Progressive Web App manifest icons, display mode, and install banners.",
                to: "/admin/pwa",
              },
            ].map((item) => (
              <Card key={item.to}>
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="font-medium text-sm">{item.title}</div>
                    <div className="text-xs text-muted-foreground">{item.desc}</div>
                  </div>
                  <Button asChild variant="outline" size="sm" className="shrink-0">
                    <Link to={item.to}>
                      Open
                      <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      <AlertDialog open={Boolean(confirm)} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirm?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={
                confirm?.destructive
                  ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  : undefined
              }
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
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
