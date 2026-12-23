import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus, Shield, Trash2, Save, ChevronsUpDown } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchBox } from "@/shared/components/search-box";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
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
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

import { useActiveOrganization } from "@/hooks/use-organization";
import {
  useAllPermissions,
  useRoles,
  useRolePermissions,
  useCreateRole,
  useDeleteRole,
  useSetRolePermissions,
  usePermissions,
} from "@/hooks/use-permissions";
import { PermissionGate } from "@/components/app/permission-gate";
import { AppTopbar } from "@/components/app/app-topbar";

export const Route = createFileRoute("/_authenticated/roles")({
  component: RolesPage,
});

const GROUP_LABEL_KEYS = {
  contacts: "settings:routes.roles.groups.contacts",
  companies: "settings:routes.roles.groups.companies",
  deals: "settings:routes.roles.groups.deals",
  campaigns: "settings:routes.roles.groups.campaigns",
  automations: "settings:routes.roles.groups.automations",
  inbox: "settings:routes.roles.groups.inbox",
  analytics: "settings:routes.roles.groups.analytics",
  reports: "settings:routes.roles.groups.reports",
  ai: "settings:routes.roles.groups.ai",
  workspaces: "settings:routes.roles.groups.workspaces",
  billing: "settings:routes.roles.groups.billing",
  organizations: "settings:routes.roles.groups.organizations",
  roles: "settings:routes.roles.groups.roles",
  api_keys: "settings:routes.roles.groups.api_keys",
  pages: "settings:routes.roles.groups.pages",
  members: "settings:routes.roles.groups.members",
  audit_logs: "settings:routes.roles.groups.audit_logs",
  social: "settings:routes.roles.groups.social",
  helpdesk: "settings:routes.roles.groups.helpdesk",
  livechat: "settings:routes.roles.groups.livechat",
  satisfaction: "settings:routes.roles.groups.satisfaction",
  commerce: "settings:routes.roles.groups.commerce",
  chatbots: "settings:routes.roles.groups.chatbots",
} as const;

type DomainFilter = "all" | "crm" | "messaging" | "marketing" | "workspace" | "platform";

const DOMAIN_FILTERS: Array<{ id: DomainFilter; label: string; resources?: readonly string[] }> = [
  { id: "all", label: "All" },
  { id: "crm", label: "CRM & Sales", resources: ["contacts", "companies", "deals", "commerce"] },
  {
    id: "messaging",
    label: "Messaging & Support",
    resources: ["inbox", "helpdesk", "livechat", "satisfaction", "social", "chatbots"],
  },
  { id: "marketing", label: "Marketing & AI", resources: ["campaigns", "automations", "ai"] },
  {
    id: "workspace",
    label: "Workspace & Billing",
    resources: ["workspaces", "organizations", "members", "roles", "billing"],
  },
  {
    id: "platform",
    label: "Pages & Platform",
    resources: ["pages", "analytics", "reports", "api_keys", "audit_logs"],
  },
];

function RolesPage() {
  const { t } = useTranslation(["settings", "common"]);
  const { active } = useActiveOrganization();
  const orgId = active?.id ?? null;
  const roles = useRoles(orgId);
  const catalog = useAllPermissions();
  const { isSuperAdmin, can } = usePermissions();
  const canManage = isSuperAdmin || can("roles.manage");

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = roles.data?.find((r) => r.id === selectedId) ?? roles.data?.[0] ?? null;
  const rolePerms = useRolePermissions(selected?.id);

  const [pending, setPending] = useState<Set<string> | null>(null);
  const [search, setSearch] = useState("");
  const [domain, setDomain] = useState<DomainFilter>("all");
  const [openGroups, setOpenGroups] = useState<string[] | null>(null);

  const grouped = useMemo(() => {
    const allowedResources = DOMAIN_FILTERS.find((d) => d.id === domain)?.resources;
    const q = search.trim().toLowerCase();
    const groups = new Map<string, NonNullable<typeof catalog.data>>();
    (catalog.data ?? [])
      .filter((p) => {
        if (allowedResources && !allowedResources.includes(p.resource)) return false;
        if (!q) return true;
        return (
          p.key.toLowerCase().includes(q) ||
          (p.description?.toLowerCase().includes(q) ?? false) ||
          p.resource.toLowerCase().includes(q)
        );
      })
      .forEach((p) => {
        const key = p.resource;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(p);
      });
    return Array.from(groups.entries());
  }, [catalog.data, domain, search]);

  useEffect(() => {
    setOpenGroups(null);
  }, [domain, selected?.id]);

  const effectivePerms = pending ?? new Set(rolePerms.data ?? []);
  const dirty = pending !== null;
  const totalCatalogCount = (catalog.data ?? []).length;
  const totalEnabledCount = (catalog.data ?? []).filter((p) => effectivePerms.has(p.id)).length;

  const allGroupKeys = useMemo(() => grouped.map(([resource]) => resource), [grouped]);
  const resolvedOpenGroups = search.trim()
    ? allGroupKeys
    : (openGroups ?? (allGroupKeys[0] ? [allGroupKeys[0]] : []));
  const allExpanded =
    allGroupKeys.length > 0 && allGroupKeys.every((key) => resolvedOpenGroups.includes(key));

  const setRolePerms = useSetRolePermissions();
  const deleteRole = useDeleteRole();

  function togglePerm(id: string) {
    const base = new Set(effectivePerms);
    if (base.has(id)) base.delete(id);
    else base.add(id);
    setPending(base);
  }

  function toggleGroup(ids: string[], on: boolean) {
    const base = new Set(effectivePerms);
    ids.forEach((id) => (on ? base.add(id) : base.delete(id)));
    setPending(base);
  }

  async function save() {
    if (!selected || !pending) return;
    try {
      await setRolePerms.mutateAsync({ roleId: selected.id, permissionIds: Array.from(pending) });
      setPending(null);
      toast.success(t("settings:routes.roles.toasts.permissionsUpdated"));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const groupLabel = (resource: string) => {
    const key = GROUP_LABEL_KEYS[resource as keyof typeof GROUP_LABEL_KEYS];
    return key ? t(key) : resource;
  };

  return (
    <>
      <AppTopbar
        title={t("settings:routes.roles.title")}
        subtitle={t("settings:routes.roles.subtitle")}
        actions={
          <PermissionGate permission="roles.manage">
            <CreateRoleDialog orgId={orgId} />
          </PermissionGate>
        }
      />

      <main className="p-6 space-y-6 max-w-[1400px] w-full mx-auto">
        {isSuperAdmin && (
          <Alert>
            <Shield className="h-6 w-6" />
            <AlertTitle className="text-xl font-semibold">
              {t("settings:routes.roles.superAdminTitle")}
            </AlertTitle>
            <AlertDescription>{t("settings:routes.roles.superAdminDescription")}</AlertDescription>
          </Alert>
        )}

        <div className="space-y-6">
          {/* Full-width compact role selector strip */}
          <Card>
            <CardHeader className="pb-3 flex-row items-center justify-between gap-4 flex-wrap">
              <div>
                <CardTitle className="text-lg font-semibold">
                  {t("settings:routes.roles.listTitle")}
                </CardTitle>
                <CardDescription>
                  {t("settings:routes.roles.availableCount", { count: roles.data?.length ?? 0 })}
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              {roles.isLoading ? (
                <p className="text-xs text-muted-foreground p-2">{t("common:actions.loading")}</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {roles.data?.map((r) => {
                    const isSelected = selected?.id === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          setSelectedId(r.id);
                          setPending(null);
                        }}
                        className={`w-full text-left px-3.5 py-2.5 rounded-control border-2 transition-colors ${
                          isSelected
                            ? "border-primary bg-[var(--brand-soft)]"
                            : "border-[var(--hairline)] hover:bg-muted"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-base truncate">{r.name}</span>
                          {r.is_system ? (
                            <Badge variant="secondary" className="text-[11px] shrink-0">
                              {t("settings:team.roleSelect.system")}
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-[11px] shrink-0">
                              {t("settings:team.roleSelect.custom")}
                            </Badge>
                          )}
                        </div>
                        {r.description && (
                          <p className="text-xs text-muted-foreground truncate mt-0.5">
                            {r.description}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Full-width grouped accordion permission matrix */}
          <Card className="w-full">
            <CardHeader className="space-y-4">
              <div className="flex flex-row items-center justify-between gap-4 flex-wrap">
                <div>
                  <CardTitle className="text-lg font-semibold flex items-center gap-2 flex-wrap">
                    <span>{selected?.name ?? t("settings:team.roleSelect.placeholder")}</span>
                    {selected?.is_system && (
                      <Badge variant="secondary">{t("settings:team.roleSelect.system")}</Badge>
                    )}
                    {selected && totalCatalogCount > 0 && (
                      <Badge variant="outline" className="tabular-nums text-xs font-medium">
                        {totalEnabledCount} / {totalCatalogCount}
                      </Badge>
                    )}
                  </CardTitle>
                  <CardDescription>
                    {selected?.description ?? t("settings:routes.roles.selectPrompt")}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <SearchBox
                    placeholder={t("settings:routes.roles.filterPlaceholder")}
                    value={search}
                    onValueChange={setSearch}
                    className="h-9 w-56"
                  />
                  {selected && grouped.length > 0 && !search.trim() && (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-9 rounded-full"
                      onClick={() => setOpenGroups(allExpanded ? [] : allGroupKeys)}
                    >
                      <ChevronsUpDown className="w-3.5 h-3.5" />
                      {allExpanded ? "Collapse All" : "Expand All"}
                    </Button>
                  )}
                  {selected && (
                    <Select value={domain} onValueChange={(v) => setDomain(v as DomainFilter)}>
                      <SelectTrigger
                        className="h-9 w-auto rounded-full"
                        aria-label="Permission domains"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {DOMAIN_FILTERS.map((d) => (
                          <SelectItem key={d.id} value={d.id}>
                            {d.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  {canManage && selected && !selected.is_system && (
                    <Button
                      variant="outline"
                      className="h-9 rounded-full"
                      onClick={async () => {
                        if (
                          !(await confirmDialog(
                            t("settings:routes.roles.deleteConfirm", { name: selected.name }),
                          ))
                        )
                          return;
                        await deleteRole.mutateAsync(selected.id);
                        setSelectedId(null);
                        toast.success(t("settings:routes.roles.toasts.deleted"));
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5" /> {t("common:actions.delete")}
                    </Button>
                  )}
                  {canManage && selected && dirty && (
                    <Button
                      className="h-9 rounded-full"
                      onClick={save}
                      disabled={setRolePerms.isPending}
                    >
                      <Save className="w-3.5 h-3.5" /> {t("common:actions.saveChanges")}
                    </Button>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {!selected && (
                <p className="text-base text-muted-foreground">
                  {t("settings:routes.roles.noneSelected")}
                </p>
              )}
              {selected && grouped.length === 0 && (
                <p className="text-base text-muted-foreground py-6 text-center">
                  No permissions match your current filter.
                </p>
              )}
              {selected && grouped.length > 0 && (
                <Accordion
                  type="multiple"
                  value={resolvedOpenGroups}
                  onValueChange={setOpenGroups}
                  className="space-y-2.5"
                >
                  {grouped.map(([resource, perms]) => {
                    const ids = perms.map((p) => p.id);
                    const enabledInGroup = ids.filter((id) => effectivePerms.has(id)).length;
                    const allOn = enabledInGroup === ids.length && ids.length > 0;
                    const someOn = enabledInGroup > 0 && !allOn;
                    // System roles are shared templates: only a super admin may edit them
                    // (migration 20261129210000); org admins duplicate them instead.
                    const disabled = !canManage || (selected.is_system && !isSuperAdmin);
                    return (
                      <AccordionItem
                        key={resource}
                        value={resource}
                        className="rounded-control border border-[var(--control-border)] bg-[var(--bg-layer-2)]/40 px-4"
                      >
                        <div className="flex items-center gap-3">
                          <Checkbox
                            checked={allOn ? true : someOn ? "indeterminate" : false}
                            disabled={disabled}
                            onCheckedChange={(v) => toggleGroup(ids, !!v)}
                            aria-label={`Toggle all ${groupLabel(resource)} permissions`}
                          />
                          <AccordionTrigger className="flex-1 py-3.5 hover:no-underline">
                            <div className="flex flex-1 items-center justify-between gap-3 pr-2 min-w-0">
                              <div className="min-w-0">
                                <div className="font-semibold text-[15px] text-foreground truncate">
                                  {groupLabel(resource)}
                                </div>
                                <div className="text-xs font-normal text-muted-foreground">
                                  {t("settings:routes.roles.permissionsCount", {
                                    count: perms.length,
                                  })}
                                </div>
                              </div>
                              <Badge
                                variant={allOn ? "success" : someOn ? "brand" : "neutral"}
                                className="shrink-0 tabular-nums"
                              >
                                {enabledInGroup} / {perms.length}
                              </Badge>
                            </div>
                          </AccordionTrigger>
                        </div>
                        <AccordionContent className="pt-1 pb-4">
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            {perms.map((p) => (
                              <label
                                key={p.id}
                                className={`flex items-start gap-2.5 rounded-control p-2.5 border-2 text-base transition-colors ${effectivePerms.has(p.id) ? "bg-[var(--brand-soft)] border-primary" : "border-transparent bg-background/60 hover:bg-muted"}`}
                              >
                                <Checkbox
                                  checked={effectivePerms.has(p.id)}
                                  disabled={disabled}
                                  onCheckedChange={() => togglePerm(p.id)}
                                  className="mt-0.5"
                                />
                                <div className="min-w-0">
                                  <div className="font-mono text-[13px] font-medium text-foreground/75 truncate">
                                    {p.key}
                                  </div>
                                  <div className="text-base font-semibold">
                                    {p.description ?? p.action}
                                  </div>
                                </div>
                              </label>
                            ))}
                          </div>
                        </AccordionContent>
                      </AccordionItem>
                    );
                  })}
                </Accordion>
              )}
              {selected?.is_system && (
                <p className="text-xs text-muted-foreground mt-4">
                  {isSuperAdmin
                    ? t("settings:routes.roles.systemSuperAdminHint")
                    : t("settings:routes.roles.systemReadOnlyHint")}
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </>
  );
}

function CreateRoleDialog({ orgId }: { orgId: string | null }) {
  const { t } = useTranslation(["settings", "common"]);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const create = useCreateRole();

  async function submit() {
    if (!orgId || !name.trim()) return;
    const key = name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
    try {
      await create.mutateAsync({ organization_id: orgId, key, name: name.trim(), description });
      toast.success(t("settings:routes.roles.toasts.created"));
      setOpen(false);
      setName("");
      setDescription("");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="light" size="sm" className="rounded-full">
          <Plus className="w-3.5 h-3.5 mr-1.5" />{" "}
          {t("settings:routes.roles.createDialog.newButton")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("settings:routes.roles.createDialog.title")}</DialogTitle>
          <DialogDescription>
            {t("settings:routes.roles.createDialog.description")}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium">
              {t("settings:routes.roles.createDialog.nameLabel")}
            </label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("settings:routes.roles.createDialog.namePlaceholder")}
            />
          </div>
          <div>
            <label className="text-xs font-medium">
              {t("settings:routes.roles.createDialog.descriptionLabel")}
            </label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            {t("common:actions.cancel")}
          </Button>
          <Button onClick={submit} disabled={create.isPending || !name.trim()}>
            {t("common:actions.create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
