import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Mail,
  Copy,
  RefreshCw,
  ShieldCheck,
  Loader2,
  Trash2,
  Send,
  CheckCircle2,
  XCircle,
  Clock,
  UserPlus,
} from "lucide-react";

import { AppTopbar } from "@/components/app/app-topbar";
import { Input } from "@/components/ui/input";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { FiltersPopover, FilterField } from "@/components/ui/filters-popover";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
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
} from "@/components/ui/dialog";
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
  useWorkspaces,
  useMyWorkspaceRoles,
  useInvitationsForWorkspaces,
  useUpdateInvitationRole,
  useRevokeInvitationById,
  useDeleteInvitation,
  useCreateInvitationFor,
  useResendInvitation,
  verifyInvitationToken,
  type WorkspaceRole,
  type WorkspaceInvitation,
  type InvitationVerification,
} from "@/hooks/use-workspace";
import {
  PermissionRoleSelect,
  defaultAssignableRole,
  useAssignableRoles,
  type AssignableRole,
} from "@/components/app/team/permission-role-select";
import { PermissionGate } from "@/components/app/permission-gate";
import { useCanAct } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/invitations")({
  component: InvitationsPage,
  head: () => ({
    meta: [
      { title: "Invitations" },
      {
        name: "description",
        content:
          "Generate, revoke and verify workspace invitations and edit the role each invite grants.",
      },
      { property: "og:title", content: "Invitation management" },
      {
        property: "og:description",
        content:
          "Manage pending workspace invitations and invited roles across all your workspaces.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const MANAGER_ROLES: WorkspaceRole[] = ["owner", "admin"];

function inviteLink(token: string) {
  return `${window.location.origin}/invite/${token}`;
}

async function copyText(text: string, label: string, errorLabel: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(label);
  } catch {
    toast.error(errorLabel);
  }
}

function statusTone(status: WorkspaceInvitation["status"]) {
  if (status === "pending") return "default" as const;
  if (status === "accepted") return "secondary" as const;
  return "outline" as const;
}

function InvitationsPage() {
  const { t } = useTranslation(["settings", "common"]);
  const { data: workspaces = [], isLoading: wsLoading } = useWorkspaces();
  const { data: memberships = [], isLoading: rolesLoading } = useMyWorkspaceRoles();

  const roleByWs = useMemo(
    () => new Map(memberships.map((m) => [m.workspace_id, m.role])),
    [memberships],
  );
  const managed = useMemo(
    () => workspaces.filter((w) => MANAGER_ROLES.includes(roleByWs.get(w.id) as WorkspaceRole)),
    [workspaces, roleByWs],
  );
  const wsName = useMemo(() => new Map(workspaces.map((w) => [w.id, w.name])), [workspaces]);

  const ids = useMemo(() => managed.map((w) => w.id), [managed]);
  const {
    data: invitations = [],
    isLoading: invLoading,
    refetch,
  } = useInvitationsForWorkspaces(ids);

  const [q, setQ] = useState("");
  const [wsFilter, setWsFilter] = useState<string>("all");
  const [createOpen, setCreateOpen] = useState(false);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return invitations.filter((i) => {
      if (wsFilter !== "all" && i.workspace_id !== wsFilter) return false;
      if (!needle) return true;
      return (
        i.email.toLowerCase().includes(needle) ||
        i.role.toLowerCase().includes(needle) ||
        (wsName.get(i.workspace_id) ?? "").toLowerCase().includes(needle)
      );
    });
  }, [invitations, q, wsFilter, wsName]);

  const pending = filtered.filter((i) => i.status === "pending");
  const history = filtered.filter((i) => i.status !== "pending");

  const loading = wsLoading || rolesLoading;

  return (
    <>
      <AppTopbar
        title={t("settings:routes.invitations.title")}
        subtitle={
          loading
            ? t("common:actions.loading")
            : t("settings:routes.invitations.subtitleCount", {
                pending: pending.length,
                count: managed.length,
              })
        }
        actions={
          managed.length > 0 && (
            <PermissionGate permission="members.invite">
              <Button size="sm" className="gap-1.5" onClick={() => setCreateOpen(true)}>
                <UserPlus className="h-4 w-4" /> {t("settings:routes.invitations.newButton")}
              </Button>
            </PermissionGate>
          )
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {loading ? (
          <div className="flex items-center gap-2 text-base text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> {t("settings:routes.invitations.loading")}
          </div>
        ) : managed.length === 0 ? (
          <div className="layer-2 p-8 text-center">
            <ShieldCheck className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
            <p className="text-base text-muted-foreground">
              {t("settings:routes.invitations.noManagedWorkspaces")}
            </p>
          </div>
        ) : (
          <>
            <Tabs defaultValue="pending">
              {/* One toolbar row: tabs left, search + filters right */}
              <div className="flex flex-wrap items-center gap-2">
                <TabsList>
                  <TabsTrigger value="pending" className="gap-1.5">
                    <Clock className="h-4 w-4" />{" "}
                    {t("settings:routes.invitations.tabs.pending", { count: pending.length })}
                  </TabsTrigger>
                  <TabsTrigger value="history" className="gap-1.5">
                    <Mail className="h-4 w-4" />{" "}
                    {t("settings:routes.invitations.tabs.history", { count: history.length })}
                  </TabsTrigger>
                  <TabsTrigger value="verify" className="gap-1.5">
                    <ShieldCheck className="h-4 w-4" />{" "}
                    {t("settings:routes.invitations.tabs.verify")}
                  </TabsTrigger>
                </TabsList>
                <div className="ml-auto flex items-center gap-2">
                  <ExpandableSearch
                    value={q}
                    onChange={setQ}
                    placeholder={t("settings:routes.invitations.searchPlaceholder")}
                  />
                  <FiltersPopover
                    count={wsFilter !== "all" ? 1 : 0}
                    onClear={() => setWsFilter("all")}
                    label={t("settings:routes.invitations.filters", { defaultValue: "Filters" })}
                    clearLabel={t("settings:routes.invitations.clearFilters", {
                      defaultValue: "Clear filters",
                    })}
                  >
                    <FilterField
                      label={t("settings:routes.invitations.workspace", {
                        defaultValue: "Workspace",
                      })}
                    >
                      <Select value={wsFilter} onValueChange={setWsFilter}>
                        <SelectTrigger>
                          <SelectValue
                            placeholder={t("settings:routes.invitations.allWorkspaces")}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">
                            {t("settings:routes.invitations.allWorkspaces")}
                          </SelectItem>
                          {managed.map((w) => (
                            <SelectItem key={w.id} value={w.id}>
                              {w.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </FilterField>
                  </FiltersPopover>
                  <Button
                    variant="white"
                    size="sm"
                    className="h-9 gap-1.5 rounded-full"
                    onClick={() => refetch()}
                  >
                    <RefreshCw className="h-4 w-4" /> {t("settings:routes.invitations.refresh")}
                  </Button>
                </div>
              </div>

              <TabsContent value="pending" className="mt-6">
                <PendingList
                  rows={pending}
                  loading={invLoading}
                  wsName={wsName}
                  roleByWs={roleByWs}
                />
              </TabsContent>

              <TabsContent value="history" className="mt-6">
                <HistoryList rows={history} wsName={wsName} />
              </TabsContent>

              <TabsContent value="verify" className="mt-6">
                <VerifyPanel wsName={wsName} />
              </TabsContent>
            </Tabs>
          </>
        )}

        <CreateInvitationDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          workspaces={managed.map((w) => ({ id: w.id, name: w.name }))}
        />
      </main>
    </>
  );
}

/* ------------------------------ Pending ------------------------------ */

function PendingList({
  rows,
  loading,
  wsName,
  roleByWs,
}: {
  rows: WorkspaceInvitation[];
  loading: boolean;
  wsName: Map<string, string>;
  roleByWs: Map<string, WorkspaceRole>;
}) {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const updateRole = useUpdateInvitationRole();
  const { roles: assignableRoles } = useAssignableRoles();
  const revoke = useRevokeInvitationById();
  const remove = useDeleteInvitation();
  const qc = useQueryClient();
  const resend = useResendInvitation(undefined);
  const [confirmRevoke, setConfirmRevoke] = useState<WorkspaceInvitation | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<WorkspaceInvitation | null>(null);

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-base text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> {t("common:actions.loading")}
      </div>
    );
  }
  if (rows.length === 0) {
    return (
      <div className="layer-2 p-8 text-center text-base text-muted-foreground">
        {t("settings:routes.invitations.pending.empty")}
      </div>
    );
  }

  return (
    <>
      <ul className="divide-y divide-border layer-2">
        {rows.map((inv) => {
          const expired = new Date(inv.expires_at).getTime() < Date.now();
          // Only owners may hand out the admin role on an invitation.
          const isOwnerHere = roleByWs.get(inv.workspace_id) === "owner";
          const selectedPermissionRole = assignableRoles.find(
            (role) => role.id === inv.permission_role_id,
          );
          return (
            <li key={inv.id} className="flex flex-wrap items-center gap-3 p-3">
              <Mail className="h-4 w-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-base font-medium">{inv.email}</div>
                <div className="truncate text-base text-muted-foreground">
                  {wsName.get(inv.workspace_id) ??
                    t("settings:routes.invitations.workspaceFallback")}{" "}
                  ·{" "}
                  {expired
                    ? t("settings:routes.invitations.statuses.expired")
                    : t("settings:routes.invitations.expiresAt", {
                        date: new Date(inv.expires_at).toLocaleDateString(i18n.language || "en"),
                      })}
                </div>
              </div>

              <Badge variant={expired ? "outline" : "default"}>
                {expired
                  ? t("settings:routes.invitations.statuses.expired")
                  : t("settings:routes.invitations.statuses.pending")}
              </Badge>

              <PermissionRoleSelect
                value={selectedPermissionRole?.id}
                onChange={async (selected) => {
                  try {
                    await updateRole.mutateAsync({
                      id: inv.id,
                      role: selected.workspaceRole,
                      permissionRoleId: selected.id,
                    });
                    toast.success(
                      t("settings:routes.invitations.toasts.roleUpdated", { role: selected.name }),
                    );
                  } catch (e) {
                    toast.error(
                      e instanceof Error
                        ? e.message
                        : t("settings:routes.invitations.toasts.roleUpdateError"),
                    );
                  }
                }}
                disabled={!isOwnerHere && selectedPermissionRole?.key === "admin"}
                className="h-8 w-44"
              />

              <Button
                size="sm"
                variant="ghost"
                className="gap-1.5"
                onClick={() =>
                  void copyText(
                    inviteLink(inv.token),
                    t("settings:routes.invitations.toasts.linkCopied"),
                    t("settings:routes.invitations.toasts.copyError"),
                  )
                }
              >
                <Copy className="h-3.5 w-3.5" /> {t("settings:routes.invitations.pending.copyLink")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="gap-1.5"
                disabled={resend.isPending}
                onClick={async () => {
                  try {
                    const token = await resend.mutateAsync(inv.id);
                    qc.invalidateQueries({ queryKey: ["workspace-invitations"] });
                    await copyText(
                      inviteLink(token),
                      t("settings:routes.invitations.toasts.newLinkCopied"),
                      t("settings:routes.invitations.toasts.copyError"),
                    );
                    toast.success(t("settings:routes.invitations.toasts.regenerated"));
                  } catch (e) {
                    toast.error(
                      e instanceof Error
                        ? e.message
                        : t("settings:routes.invitations.toasts.resendError"),
                    );
                  }
                }}
              >
                <RefreshCw className="h-3.5 w-3.5" />{" "}
                {t("settings:routes.invitations.pending.regenerate")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                onClick={() => setConfirmRevoke(inv)}
              >
                {t("settings:routes.invitations.pending.revoke")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                onClick={() => setConfirmDelete(inv)}
                aria-label={t("settings:routes.invitations.pending.deleteAria")}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </li>
          );
        })}
      </ul>

      <AlertDialog open={!!confirmRevoke} onOpenChange={(o) => !o && setConfirmRevoke(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("settings:routes.invitations.confirmRevoke.title")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("settings:routes.invitations.confirmRevoke.description", {
                email: confirmRevoke?.email ?? "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {t("settings:routes.invitations.confirmRevoke.keep")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                const inv = confirmRevoke;
                setConfirmRevoke(null);
                if (!inv) return;
                try {
                  await revoke.mutateAsync(inv.id);
                  toast.success(t("settings:routes.invitations.toasts.revoked"));
                } catch (e) {
                  toast.error(
                    e instanceof Error
                      ? e.message
                      : t("settings:routes.invitations.toasts.revokeError"),
                  );
                }
              }}
            >
              {t("settings:routes.invitations.pending.revoke")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("settings:routes.invitations.confirmDelete.title")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("settings:routes.invitations.confirmDelete.description", {
                email: confirmDelete?.email ?? "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                const inv = confirmDelete;
                setConfirmDelete(null);
                if (!inv) return;
                try {
                  await remove.mutateAsync(inv.id);
                  toast.success(t("settings:routes.invitations.toasts.deleted"));
                } catch (e) {
                  toast.error(
                    e instanceof Error
                      ? e.message
                      : t("settings:routes.invitations.toasts.deleteError"),
                  );
                }
              }}
            >
              {t("common:actions.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/* ------------------------------ History ------------------------------ */

function HistoryList({
  rows,
  wsName,
}: {
  rows: WorkspaceInvitation[];
  wsName: Map<string, string>;
}) {
  const { t, i18n } = useTranslation("settings");
  const statusLabel = (st: string) => {
    if (st === "pending") return t("routes.invitations.statuses.pending");
    if (st === "accepted") return t("routes.invitations.statuses.accepted");
    if (st === "revoked") return t("routes.invitations.statuses.revoked");
    if (st === "expired") return t("routes.invitations.statuses.expired");
    return st;
  };
  if (rows.length === 0) {
    return (
      <div className="layer-2 p-8 text-center text-base text-muted-foreground">
        {t("routes.invitations.history.empty")}
      </div>
    );
  }
  return (
    <ul className="divide-y divide-border layer-2">
      {rows.map((inv) => (
        <li key={inv.id} className="flex flex-wrap items-center gap-3 p-3 text-base">
          {inv.status === "accepted" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-muted-foreground" />
          ) : (
            <XCircle className="h-4 w-4 shrink-0 text-muted-foreground" />
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium">{inv.email}</div>
            <div className="truncate text-base text-muted-foreground">
              {wsName.get(inv.workspace_id) ?? t("routes.invitations.workspaceFallback")} ·{" "}
              {inv.role} ·{" "}
              {new Date(inv.accepted_at ?? inv.created_at).toLocaleString(i18n.language || "en")}
            </div>
          </div>
          <Badge variant={statusTone(inv.status)}>{statusLabel(inv.status)}</Badge>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------ Verify ------------------------------ */

function VerifyPanel({ wsName }: { wsName: Map<string, string> }) {
  const { t, i18n } = useTranslation("settings");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<InvitationVerification | null>(null);

  const statusLabel = (st: string | undefined) => {
    if (st === "pending") return t("routes.invitations.statuses.pending");
    if (st === "accepted") return t("routes.invitations.statuses.accepted");
    if (st === "revoked") return t("routes.invitations.statuses.revoked");
    if (st === "expired") return t("routes.invitations.statuses.expired");
    return st ?? "";
  };

  async function run() {
    setBusy(true);
    try {
      setResult(await verifyInvitationToken(value));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("routes.invitations.verify.errorToast"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-4 layer-2 p-6">
      <div>
        <h2 className="font-display text-lg font-semibold">
          {t("routes.invitations.verify.title")}
        </h2>
        <p className="text-base text-muted-foreground">
          {t("routes.invitations.verify.description")}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Input
          className="min-w-[240px] flex-1"
          placeholder={t("routes.invitations.verify.placeholder")}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && value.trim()) void run();
          }}
        />
        <Button
          onClick={() => void run()}
          disabled={busy || !value.trim()}
          className="gap-1.5 rounded-full"
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ShieldCheck className="h-4 w-4" />
          )}{" "}
          {t("routes.invitations.verify.button")}
        </Button>
      </div>

      {result && (
        <div className="layer-2 space-y-2 p-4 text-base">
          {!result.found ? (
            <div className="flex items-center gap-2 text-destructive">
              <XCircle className="h-4 w-4" /> {t("routes.invitations.verify.notFound")}
            </div>
          ) : (
            <>
              <div
                className={`flex items-center gap-2 font-medium ${result.usable ? "text-primary" : "text-destructive"}`}
              >
                {result.usable ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
                {result.usable
                  ? t("routes.invitations.verify.usable")
                  : result.expired
                    ? t("routes.invitations.statuses.expired")
                    : t("routes.invitations.verify.notUsable", {
                        status: statusLabel(result.status),
                      })}
              </div>
              <dl className="grid grid-cols-[120px_1fr] gap-y-1 text-muted-foreground">
                <dt>{t("routes.invitations.verify.fields.email")}</dt>
                <dd className="break-all text-foreground">{result.email}</dd>
                <dt>{t("routes.invitations.verify.fields.role")}</dt>
                <dd className="capitalize text-foreground">{result.role}</dd>
                <dt>{t("routes.invitations.verify.fields.workspace")}</dt>
                <dd className="text-foreground">
                  {wsName.get(result.workspace_id ?? "") ?? result.workspace_id}
                </dd>
                <dt>{t("routes.invitations.verify.fields.status")}</dt>
                <dd className="text-foreground">{statusLabel(result.status)}</dd>
                <dt>{t("routes.invitations.verify.fields.expires")}</dt>
                <dd className="text-foreground">
                  {result.expires_at
                    ? new Date(result.expires_at).toLocaleString(i18n.language || "en")
                    : "—"}
                </dd>
              </dl>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------------------ Create ------------------------------ */

function CreateInvitationDialog({
  open,
  onOpenChange,
  workspaces,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  workspaces: { id: string; name: string }[];
}) {
  const { t } = useTranslation(["settings", "common"]);
  const create = useCreateInvitationFor();
  const [email, setEmail] = useState("");
  const { roles } = useAssignableRoles();
  const [selectedRole, setSelectedRole] = useState<AssignableRole | undefined>();
  const [workspaceId, setWorkspaceId] = useState<string>(workspaces[0]?.id ?? "");
  const canInvite = useCanAct("members.invite");

  const target = workspaceId || workspaces[0]?.id || "";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;
    if (!canInvite) {
      toast.error(t("settings:routes.members.toasts.noPermission"));
      return;
    }
    try {
      const chosen = selectedRole ?? defaultAssignableRole(roles);
      if (!chosen) throw new Error(t("settings:team.bulkInvite.toasts.noRole"));
      const inv = await create.mutateAsync({
        workspaceId: target,
        email,
        role: chosen.workspaceRole,
        permissionRoleId: chosen.id,
      });
      await copyText(
        inviteLink(inv.token),
        t("settings:routes.invitations.toasts.createdCopied"),
        t("settings:routes.invitations.toasts.copyError"),
      );
      setEmail("");
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("settings:routes.invitations.toasts.createError"),
      );
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("settings:routes.invitations.createDialog.title")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="inv-workspace">
              {t("settings:routes.invitations.createDialog.workspaceLabel")}
            </Label>
            <Select value={target} onValueChange={setWorkspaceId}>
              <SelectTrigger id="inv-workspace">
                <SelectValue
                  placeholder={t("settings:routes.invitations.createDialog.workspacePlaceholder")}
                />
              </SelectTrigger>
              <SelectContent>
                {workspaces.map((w) => (
                  <SelectItem key={w.id} value={w.id}>
                    {w.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="inv-email">
              {t("settings:routes.invitations.createDialog.emailLabel")}
            </Label>
            <Input
              id="inv-email"
              type="email"
              autoFocus
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t("settings:routes.members.inviteCard.emailPlaceholder")}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="inv-role">
              {t("settings:routes.invitations.createDialog.roleLabel")}
            </Label>
            <PermissionRoleSelect
              value={(selectedRole ?? defaultAssignableRole(roles))?.id}
              onChange={setSelectedRole}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {t("settings:routes.invitations.createDialog.hint")}
          </p>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t("common:actions.cancel")}
            </Button>
            <Button
              type="submit"
              disabled={!canInvite || create.isPending || !email.trim() || !target}
              className="gap-1.5"
            >
              {create.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {t("settings:routes.invitations.createDialog.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
