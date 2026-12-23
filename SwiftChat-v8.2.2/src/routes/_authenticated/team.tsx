import { useClientPagination } from "@/hooks/use-client-pagination";
import { ProPagination } from "@/components/ui/pro-pagination";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  UserPlus,
  MoreHorizontal,
  Circle,
  Mail,
  Copy,
  RefreshCw,
  X,
  ShieldCheck,
  Ban,
  UserCheck,
  ScrollText,
  Loader2,
  Globe2,
  Upload,
} from "lucide-react";
import { AutoInvitePanel } from "@/components/app/team/auto-invite-panel";
import { BulkInviteDialog } from "@/components/app/team/bulk-invite-dialog";

import { AppTopbar } from "@/components/app/app-topbar";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { SearchBox } from "@/shared/components/search-box";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { FiltersPopover, FilterField } from "@/components/ui/filters-popover";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  useCurrentWorkspace,
  useWorkspaceRole,
  useWorkspaceMembers,
  useWorkspaceInvitations,
  useWorkspaceAuditLog,
  useInvitationAuditLog,
  useCreateInvitation,
  useRevokeInvitation,
  useResendInvitation,
  useUpdateMemberRole,
  useRemoveMember,
  useSetMemberStatus,
  useTransferWorkspaceOwnership,
  useWorkspaceRealtime,
  usePresenceHeartbeat,
  type WorkspaceMemberRow,
  type WorkspaceRole,
  type WorkspaceInvitation,
} from "@/hooks/use-workspace";
import { cn } from "@/lib/utils";
import {
  PermissionRoleSelect,
  defaultAssignableRole,
  useAssignableRoles,
  type AssignableRole,
} from "@/components/app/team/permission-role-select";
import { useOrgRoleAssignments, useCanAct } from "@/hooks/use-permissions";
import { PermissionGate } from "@/components/app/permission-gate";

export const Route = createFileRoute("/_authenticated/team")({
  component: TeamPage,
});

const ONLINE_THRESHOLD_MS = 2 * 60 * 1000; // 2 minutes

function isOnline(last: string | null): boolean {
  if (!last) return false;
  return Date.now() - new Date(last).getTime() < ONLINE_THRESHOLD_MS;
}

function relativeTime(iso: string | null, neverLabel: string, lang: string): string {
  if (!iso) return neverLabel;
  const diff = Date.now() - new Date(iso).getTime();
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: "auto", style: "narrow" });
  const m = Math.floor(diff / 60_000);
  if (m < 1) return rtf.format(0, "second");
  if (m < 60) return rtf.format(-m, "minute");
  const h = Math.floor(m / 60);
  if (h < 24) return rtf.format(-h, "hour");
  const d = Math.floor(h / 24);
  if (d < 30) return rtf.format(-d, "day");
  return new Date(iso).toLocaleDateString(lang);
}

function TeamPage() {
  const { t } = useTranslation(["settings", "common"]);
  const { active: ws, isLoading } = useCurrentWorkspace();
  const { data: myRole } = useWorkspaceRole(ws?.id);
  const canManage = myRole === "owner" || myRole === "admin";
  const isOwner = myRole === "owner";

  useWorkspaceRealtime(ws?.id);
  usePresenceHeartbeat(!!ws?.id);

  const { data: members = [], isLoading: mLoading } = useWorkspaceMembers(ws?.id);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);

  return (
    <>
      <AppTopbar
        title={t("settings:team.title")}
        subtitle={
          ws
            ? t("settings:team.subtitle", { count: members.length, workspace: ws.name })
            : t("common:actions.loading")
        }
        actions={
          canManage && (
            <PermissionGate permission="members.invite">
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setBulkOpen(true)}
                  className="gap-1.5"
                >
                  <Upload className="h-4 w-4" /> {t("settings:team.actions.bulkImport")}
                </Button>
                <Button size="sm" onClick={() => setInviteOpen(true)} className="gap-1.5">
                  <UserPlus className="h-4 w-4" /> {t("settings:team.actions.invite")}
                </Button>
              </div>
            </PermissionGate>
          )
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {isLoading || !ws ? (
          <div className="flex items-center gap-2 text-base text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> {t("settings:team.loading")}
          </div>
        ) : (
          <Tabs defaultValue="directory" className="relative">
            <TabsList>
              <TabsTrigger value="directory" className="gap-1.5">
                <ShieldCheck className="h-4 w-4" />
                {t("settings:team.tabs.directory")}
              </TabsTrigger>
              <TabsTrigger value="invitations" className="gap-1.5">
                <Mail className="h-4 w-4" />
                {t("settings:team.tabs.invitations")}
              </TabsTrigger>
              <TabsTrigger value="invite-log" className="gap-1.5">
                <ScrollText className="h-4 w-4" />
                {t("settings:team.tabs.inviteLog")}
              </TabsTrigger>
              <TabsTrigger value="activity" className="gap-1.5">
                <ScrollText className="h-4 w-4" />
                {t("settings:team.tabs.activity")}
              </TabsTrigger>
              <TabsTrigger value="auto-invite" className="gap-1.5">
                <Globe2 className="h-4 w-4" />
                {t("settings:team.tabs.autoInvite")}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="directory" className="mt-6">
              <MemberDirectory
                members={members}
                loading={mLoading}
                canManage={canManage}
                isOwner={isOwner}
                workspaceId={ws.id}
                organizationId={ws.organization_id ?? undefined}
              />
            </TabsContent>
            <TabsContent value="invitations" className="mt-6">
              <InvitationsPanel workspaceId={ws.id} canManage={canManage} />
            </TabsContent>
            <TabsContent value="invite-log" className="mt-6">
              <InvitationAuditLog workspaceId={ws.id} />
            </TabsContent>
            <TabsContent value="activity" className="mt-6">
              <ActivityTimeline workspaceId={ws.id} />
            </TabsContent>
            <TabsContent value="auto-invite" className="mt-6">
              <AutoInvitePanel workspaceId={ws.id} canManage={canManage} />
            </TabsContent>
          </Tabs>
        )}
      </main>

      {ws && (
        <>
          <InviteDialog open={inviteOpen} onOpenChange={setInviteOpen} workspaceId={ws.id} />
          <BulkInviteDialog open={bulkOpen} onOpenChange={setBulkOpen} workspaceId={ws.id} />
        </>
      )}
    </>
  );
}

/* ------------------------------ Directory ------------------------------ */

function MemberDirectory({
  members,
  loading,
  canManage,
  isOwner,
  workspaceId,
  organizationId,
}: {
  members: WorkspaceMemberRow[];
  loading: boolean;
  canManage: boolean;
  isOwner: boolean;
  workspaceId: string;
  organizationId?: string;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const { data: assignments = [] } = useOrgRoleAssignments(organizationId);
  const { roles } = useAssignableRoles();
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "suspended" | "online">(
    "all",
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return members.filter((m) => {
      const hay = `${m.display_name ?? ""} ${m.email ?? ""} ${m.role}`.toLowerCase();
      if (needle && !hay.includes(needle)) return false;
      if (statusFilter === "active" && m.status !== "active") return false;
      if (statusFilter === "suspended" && m.status !== "suspended") return false;
      if (statusFilter === "online" && !isOnline(m.last_seen_at)) return false;
      return true;
    });
  }, [members, q, statusFilter]);

  const onlineCount = members.filter((m) => isOnline(m.last_seen_at)).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-end gap-2 md:absolute md:right-0 md:top-1">
        <ExpandableSearch
          value={q}
          onChange={setQ}
          placeholder={t("settings:team.directory.searchPlaceholder")}
        />
        <FiltersPopover
          count={statusFilter !== "all" ? 1 : 0}
          onClear={() => setStatusFilter("all")}
          label={t("settings:team.directory.filters", { defaultValue: "Filters" })}
          clearLabel={t("settings:team.directory.clearFilters", { defaultValue: "Clear filters" })}
        >
          <FilterField label={t("settings:team.directory.columns.status")}>
            <Select
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("settings:team.directory.filterAll")}</SelectItem>
                <SelectItem value="online">
                  {t("settings:team.directory.filterOnline", { count: onlineCount })}
                </SelectItem>
                <SelectItem value="active">{t("settings:team.directory.filterActive")}</SelectItem>
                <SelectItem value="suspended">
                  {t("settings:team.directory.filterSuspended")}
                </SelectItem>
              </SelectContent>
            </Select>
          </FilterField>
        </FiltersPopover>
      </div>

      <div className="layer-2 overflow-hidden">
        <div className="hidden md:grid grid-cols-[1.5fr_1fr_180px_110px_110px_40px] items-center gap-3 px-4 py-3 bg-muted/40 text-xs  text-muted-foreground font-medium">
          <div>{t("settings:team.directory.columns.member")}</div>
          <div>{t("settings:team.directory.columns.email")}</div>
          <div>{t("settings:team.directory.columns.role")}</div>
          <div>{t("settings:team.directory.columns.status")}</div>
          <div>{t("settings:team.directory.columns.lastActive")}</div>
          <div />
        </div>
        {loading ? (
          <div className="p-8 text-base text-muted-foreground">{t("common:actions.loading")}</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-base text-muted-foreground">
            {t("settings:team.directory.noMatches")}
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {filtered.map((m) => (
              <MemberRow
                key={m.user_id}
                m={m}
                canManage={canManage}
                isOwner={isOwner}
                workspaceId={workspaceId}
                permissionRoleId={
                  assignments.find(
                    (assignment) =>
                      assignment.user_id === m.user_id && assignment.workspace_id === workspaceId,
                  )?.role_id ??
                  roles.find((role) =>
                    m.role === "agent" ? role.key === "support_agent" : role.key === m.role,
                  )?.id
                }
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function MemberRow({
  m,
  canManage,
  isOwner,
  workspaceId,
  permissionRoleId,
}: {
  m: WorkspaceMemberRow;
  canManage: boolean;
  isOwner: boolean;
  workspaceId: string;
  permissionRoleId?: string;
}) {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const online = isOnline(m.last_seen_at);
  const updateRole = useUpdateMemberRole(workspaceId);
  const setStatus = useSetMemberStatus(workspaceId);
  const removeMember = useRemoveMember(workspaceId);
  const transfer = useTransferWorkspaceOwnership(workspaceId);
  const [confirm, setConfirm] = useState<null | "remove" | "suspend" | "transfer">(null);
  const canRemove = useCanAct("members.remove");

  const canActOn = canManage && m.role !== "owner";

  async function doAction() {
    try {
      if (confirm === "remove") {
        if (!canRemove) return;
        await removeMember.mutateAsync(m.user_id);
        toast.success(t("settings:team.member.removedToast"));
      } else if (confirm === "suspend") {
        await setStatus.mutateAsync({
          userId: m.user_id,
          status: m.status === "suspended" ? "active" : "suspended",
        });
        toast.success(
          m.status === "suspended"
            ? t("settings:team.member.reactivatedToast")
            : t("settings:team.member.suspendedToast"),
        );
      } else if (confirm === "transfer") {
        await transfer.mutateAsync(m.user_id);
        toast.success(t("settings:team.member.transferredToast"));
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("settings:team.member.actionFailed"));
    } finally {
      setConfirm(null);
    }
  }

  return (
    <li className="grid grid-cols-[1fr_40px] md:grid-cols-[1.5fr_1fr_180px_110px_110px_40px] items-center gap-3 px-4 py-3 hover:bg-muted/30 transition-colors">
      <div className="flex items-center gap-3 min-w-0">
        <div className="relative">
          <Avatar className="h-9 w-9">
            <AvatarImage src={m.avatar_url ?? undefined} alt={m.display_name ?? ""} />
            <AvatarFallback>
              {(m.display_name ?? m.email ?? "?").slice(0, 1).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <span
            aria-label={
              online ? t("settings:team.status.online") : t("settings:team.status.offline")
            }
            className={cn(
              "absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-surface",
              online ? "bg-success" : "bg-muted-foreground/40",
            )}
          />
        </div>
        <div className="min-w-0">
          <div className="truncate text-base font-medium">
            {m.display_name ?? t("settings:team.member.unnamed")}
          </div>
          <div className="truncate text-base text-muted-foreground md:hidden">{m.email ?? "—"}</div>
        </div>
      </div>
      <div className="hidden md:block truncate text-base text-muted-foreground">
        {m.email ?? "—"}
      </div>
      <div className="hidden md:block">
        {canActOn ? (
          <PermissionRoleSelect
            value={permissionRoleId}
            className="h-8 w-full max-w-[170px] text-sm"
            onChange={async (role) => {
              try {
                await updateRole.mutateAsync({
                  userId: m.user_id,
                  role: role.workspaceRole,
                  permissionRoleId: role.id,
                });
                toast.success(t("settings:team.member.roleUpdatedToast"));
              } catch (e) {
                toast.error(
                  e instanceof Error ? e.message : t("settings:team.member.updateFailed"),
                );
              }
            }}
          />
        ) : (
          <Badge variant={m.role === "owner" ? "default" : "secondary"} className="capitalize">
            {m.role}
          </Badge>
        )}
      </div>
      <div className="hidden md:flex items-center gap-1.5 text-xs">
        <Circle
          className={cn(
            "h-2 w-2 fill-current",
            m.status === "suspended"
              ? "text-destructive"
              : online
                ? "text-success"
                : "text-muted-foreground",
          )}
        />
        <span className="capitalize">
          {m.status === "suspended"
            ? t("settings:team.status.suspended")
            : online
              ? t("settings:team.status.online")
              : t("settings:team.status.offline")}
        </span>
      </div>
      <div className="hidden md:block text-xs text-muted-foreground">
        {relativeTime(
          m.last_seen_at ?? m.last_active_at,
          t("settings:team.never"),
          i18n.language || "en",
        )}
      </div>

      <div className="justify-self-end">
        {canActOn && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="light" size="iconSM" className="rounded-full">
                <MoreHorizontal className="h-4 w-4" />
                <span className="sr-only">{t("settings:team.member.actionsAria")}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setConfirm("suspend")} className="gap-2">
                {m.status === "suspended" ? (
                  <>
                    <UserCheck className="h-4 w-4" /> {t("settings:team.member.reactivate")}
                  </>
                ) : (
                  <>
                    <Ban className="h-4 w-4" /> {t("settings:team.member.suspendAccess")}
                  </>
                )}
              </DropdownMenuItem>
              {isOwner && (
                <DropdownMenuItem onSelect={() => setConfirm("transfer")} className="gap-2">
                  <ShieldCheck className="h-4 w-4" /> {t("settings:team.member.transferOwnership")}
                </DropdownMenuItem>
              )}
              <PermissionGate permission="members.remove">
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => setConfirm("remove")}
                  className="gap-2 text-destructive focus:text-destructive"
                >
                  <X className="h-4 w-4" /> {t("settings:team.member.removeFromWorkspace")}
                </DropdownMenuItem>
              </PermissionGate>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <AlertDialog open={!!confirm} onOpenChange={(v) => !v && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "remove" &&
                t("settings:team.member.confirmRemoveTitle", {
                  name: m.display_name ?? t("settings:team.member.thisMember"),
                })}
              {confirm === "suspend" &&
                (m.status === "suspended"
                  ? t("settings:team.member.confirmReactivateTitle")
                  : t("settings:team.member.confirmSuspendTitle"))}
              {confirm === "transfer" && t("settings:team.member.confirmTransferTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "remove" && t("settings:team.member.confirmRemoveDesc")}
              {confirm === "suspend" &&
                (m.status === "suspended"
                  ? t("settings:team.member.confirmReactivateDesc")
                  : t("settings:team.member.confirmSuspendDesc"))}
              {confirm === "transfer" && t("settings:team.member.confirmTransferDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={doAction}>{t("common:actions.confirm")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

/* ------------------------------ Invitations ------------------------------ */

function InvitationsPanel({ workspaceId, canManage }: { workspaceId: string; canManage: boolean }) {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const { data: invs = [], isLoading } = useWorkspaceInvitations(workspaceId);
  const revoke = useRevokeInvitation(workspaceId);
  const resend = useResendInvitation(workspaceId);

  const pending = invs.filter((i) => i.status === "pending");
  const past = invs.filter((i) => i.status !== "pending");
  const lang = i18n.language || "en";

  function invitationStatusLabel(status: string): string {
    switch (status) {
      case "pending":
        return t("settings:team.invitations.status.pending");
      case "accepted":
        return t("settings:team.invitations.status.accepted");
      case "revoked":
        return t("settings:team.invitations.status.revoked");
      case "expired":
        return t("settings:team.invitations.status.expired");
      default:
        return status;
    }
  }

  async function copy(inv: WorkspaceInvitation, token?: string) {
    const link = `${window.location.origin}/invite/${token ?? inv.token}`;
    try {
      await navigator.clipboard.writeText(link);
      toast.success(t("settings:team.invitations.copiedToast"));
    } catch {
      toast.error(t("settings:team.invitations.copyFailedToast"));
    }
  }

  return (
    <div className="space-y-6">
      <Section
        title={t("settings:team.invitations.pendingTitle", { count: pending.length })}
        desc={t("settings:team.invitations.pendingDesc")}
      >
        {isLoading ? (
          <Loading />
        ) : pending.length === 0 ? (
          <Empty label={t("settings:team.invitations.emptyPending")} />
        ) : (
          <ul className="layer-2 divide-y divide-[var(--hairline)] overflow-hidden">
            {pending.map((inv) => (
              <li key={inv.id} className="flex flex-wrap items-center gap-3 p-3">
                <Mail className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-base font-medium">{inv.email}</div>
                  <div className="text-xs text-muted-foreground">
                    {t("settings:team.invitations.roleExpires", {
                      role: inv.role,
                      date: new Date(inv.expires_at).toLocaleDateString(lang),
                    })}
                  </div>
                </div>
                <Badge>{invitationStatusLabel("pending")}</Badge>
                <Button
                  size="sm"
                  variant="ghost"
                  className="gap-1.5 rounded-full"
                  onClick={() => copy(inv)}
                >
                  <Copy className="h-3.5 w-3.5" /> {t("settings:team.invitations.copyLink")}
                </Button>
                {canManage && (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="gap-1.5 rounded-full"
                      disabled={resend.isPending}
                      onClick={async () => {
                        try {
                          const token = await resend.mutateAsync(inv.id);
                          await copy(inv, token);
                        } catch (e) {
                          toast.error(
                            e instanceof Error
                              ? e.message
                              : t("settings:team.invitations.regenerateFailed"),
                          );
                        }
                      }}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />{" "}
                      {t("settings:team.invitations.regenerateLink")}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-full text-destructive hover:text-destructive"
                      onClick={async () => {
                        try {
                          await revoke.mutateAsync(inv.id);
                          toast.success(t("settings:team.invitations.cancelledToast"));
                        } catch (e) {
                          toast.error(
                            e instanceof Error
                              ? e.message
                              : t("settings:team.invitations.cancelFailed"),
                          );
                        }
                      }}
                    >
                      {t("common:actions.cancel")}
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section
        title={t("settings:team.invitations.historyTitle")}
        desc={t("settings:team.invitations.historyDesc")}
      >
        {past.length === 0 ? (
          <Empty label={t("settings:team.invitations.emptyHistory")} />
        ) : (
          <ul className="layer-2 divide-y divide-[var(--hairline)] overflow-hidden">
            {past.map((inv) => (
              <li key={inv.id} className="flex flex-wrap items-center gap-3 p-3 text-base">
                <Mail className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{inv.email}</div>
                  <div className="text-xs text-muted-foreground">
                    {inv.role} ·{" "}
                    {t("settings:team.invitations.statusWithTime", {
                      status: invitationStatusLabel(inv.status),
                      time: relativeTime(
                        inv.status === "accepted" ? inv.accepted_at : inv.created_at,
                        t("settings:team.never"),
                        lang,
                      ),
                    })}
                  </div>
                </div>
                <Badge variant="secondary" className="capitalize">
                  {invitationStatusLabel(inv.status)}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

/* ------------------------------ Activity ------------------------------ */

const ACTIVITY_PAGE_SIZE = 500;

function ActivityTimeline({ workspaceId }: { workspaceId: string }) {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const [limit, setLimit] = useState(ACTIVITY_PAGE_SIZE);
  const { data = [], isLoading, isFetching } = useWorkspaceAuditLog(workspaceId, limit);
  const hasMore = data.length === limit;
  const pager = useClientPagination(data, 10);
  const lang = i18n.language || "en";
  return (
    <div className="layer-2 p-6 shadow-sm">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">
            {t("settings:team.activity.title")}
          </h2>
          <p className="text-base text-muted-foreground">{t("settings:team.activity.desc")}</p>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link to="/workspace">{t("settings:team.activity.fullAuditLog")}</Link>
        </Button>
      </div>
      {isLoading ? (
        <Loading />
      ) : data.length === 0 ? (
        <Empty label={t("settings:team.activity.empty")} />
      ) : (
        <>
          <ol className="relative ml-3 space-y-4 border-l border-border pl-6">
            {pager.pageItems.map((row) => (
              <li key={row.id} className="relative">
                <span className="absolute -left-[30.5px] top-[7px] h-3 w-3 rounded-full border-2 border-surface bg-primary" />
                <div className="flex flex-wrap items-baseline gap-2 text-base">
                  <Badge variant="secondary" className="capitalize">
                    {row.action}
                  </Badge>
                  <span className="font-medium">{row.resource_type}</span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(row.created_at).toLocaleString(lang)}
                  </span>
                </div>
                <div className="mt-1 text-xs text-muted-foreground font-mono truncate">
                  {row.resource_id}
                </div>
              </li>
            ))}
          </ol>
          {pager.total > 10 && (
            <ProPagination
              className="mt-4"
              page={pager.page}
              pageSize={pager.pageSize}
              total={pager.total}
              onPage={pager.onPage}
              onPageSize={pager.onPageSize}
            />
          )}
          {hasMore && pager.page === pager.totalPages && (
            <div className="mt-4 flex justify-center">
              <Button
                variant="outline"
                size="sm"
                disabled={isFetching}
                onClick={() => setLimit((n) => n + ACTIVITY_PAGE_SIZE)}
              >
                {isFetching ? t("common:actions.loading") : t("settings:team.activity.loadMore")}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ------------------------------ Invite dialog ------------------------------ */

/* ------------------------------ Invitation audit log ------------------------------ */

const INVITE_ACTION_TONES: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  invitation_sent: "default",
  invitation_resent: "secondary",
  invitation_accepted: "default",
  invitation_revoked: "destructive",
  invitation_expired: "outline",
  invitation_deleted: "destructive",
  invite: "secondary",
};

function InvitationAuditLog({ workspaceId }: { workspaceId: string }) {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const { data = [], isLoading } = useInvitationAuditLog(workspaceId, 200);
  const [q, setQ] = useState("");
  const [action, setAction] = useState<string>("all");
  const lang = i18n.language || "en";

  function inviteActionLabel(actionName: string): string {
    switch (actionName) {
      case "invitation_sent":
        return t("settings:team.auditLog.actions.sent");
      case "invitation_resent":
        return t("settings:team.auditLog.actions.resent");
      case "invitation_accepted":
        return t("settings:team.auditLog.actions.accepted");
      case "invitation_revoked":
        return t("settings:team.auditLog.actions.revoked");
      case "invitation_expired":
        return t("settings:team.auditLog.actions.expired");
      case "invitation_deleted":
        return t("settings:team.auditLog.actions.deleted");
      case "invite":
        return t("settings:team.auditLog.actions.invite");
      default:
        return actionName;
    }
  }

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return data.filter((row) => {
      if (action !== "all" && row.action !== action) return false;
      if (!needle) return true;
      const c = row.changes ?? {};
      const hay =
        `${row.actor_name ?? ""} ${row.actor_email ?? ""} ${String((c as { email?: string }).email ?? "")} ${String((c as { role?: string }).role ?? "")}`.toLowerCase();
      return hay.includes(needle);
    });
  }, [data, q, action]);

  return (
    <div className="layer-2">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
        <div>
          <h2 className="font-display text-lg font-semibold">
            {t("settings:team.auditLog.title")}
          </h2>
          <p className="text-base text-muted-foreground">{t("settings:team.auditLog.desc")}</p>
        </div>
        <div className="flex items-center gap-2">
          <SearchBox
            size="sm"
            placeholder={t("settings:team.auditLog.filterPlaceholder")}
            value={q}
            onValueChange={setQ}
            className="w-64"
          />
          <Select value={action} onValueChange={setAction}>
            <SelectTrigger className="w-36 h-9 rounded-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("settings:team.auditLog.allEvents")}</SelectItem>
              <SelectItem value="invitation_sent">
                {t("settings:team.auditLog.actions.sent")}
              </SelectItem>
              <SelectItem value="invitation_resent">
                {t("settings:team.auditLog.actions.resent")}
              </SelectItem>
              <SelectItem value="invitation_accepted">
                {t("settings:team.auditLog.actions.accepted")}
              </SelectItem>
              <SelectItem value="invitation_revoked">
                {t("settings:team.auditLog.actions.revoked")}
              </SelectItem>
              <SelectItem value="invitation_expired">
                {t("settings:team.auditLog.actions.expired")}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {isLoading ? (
        <Loading />
      ) : filtered.length === 0 ? (
        <Empty label={t("settings:team.auditLog.empty")} />
      ) : (
        <ul className="divide-y divide-border">
          {filtered.map((row) => {
            const c = (row.changes ?? {}) as {
              email?: string;
              role?: string;
              from_status?: string;
              to_status?: string;
            };
            const tone = INVITE_ACTION_TONES[row.action] ?? ("secondary" as const);
            const actionLabel = inviteActionLabel(row.action);
            const inviterLabel =
              row.actor_name ?? row.actor_email ?? t("settings:team.auditLog.systemActor");
            return (
              <li key={row.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-base">
                <Badge variant={tone} className="capitalize">
                  {actionLabel}
                </Badge>
                <div className="min-w-0 flex-1">
                  <div className="truncate">
                    <span className="font-medium">{c.email ?? "—"}</span>
                    {c.role && <span className="text-muted-foreground"> · {c.role}</span>}
                  </div>
                  <div className="truncate text-base text-muted-foreground">
                    {t("settings:team.auditLog.byActor", { actor: inviterLabel })}
                    {c.from_status && c.to_status && ` · ${c.from_status} → ${c.to_status}`}
                  </div>
                </div>
                <div className="text-xs text-muted-foreground whitespace-nowrap">
                  {new Date(row.created_at).toLocaleString(lang)}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------ Invite dialog ------------------------------ */

function InviteDialog({
  open,
  onOpenChange,
  workspaceId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  workspaceId: string;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const [email, setEmail] = useState("");
  const { roles } = useAssignableRoles();
  const [selectedRole, setSelectedRole] = useState<AssignableRole | undefined>();
  const create = useCreateInvitation(workspaceId);
  const canInvite = useCanAct("members.invite");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    if (!canInvite) {
      toast.error(t("settings:team.inviteDialog.noPermission"));
      return;
    }
    try {
      const chosen = selectedRole ?? defaultAssignableRole(roles);
      if (!chosen) throw new Error(t("settings:team.inviteDialog.noRole"));
      const inv = await create.mutateAsync({
        email,
        role: chosen.workspaceRole,
        permissionRoleId: chosen.id,
      });
      const link = `${window.location.origin}/invite/${inv.token}`;
      await navigator.clipboard.writeText(link).catch(() => {});
      toast.success(t("settings:team.inviteDialog.createdToast"));
      setEmail("");
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("settings:team.inviteDialog.sendFailed"));
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("settings:team.inviteDialog.title")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="team-invite-email">{t("settings:team.inviteDialog.emailLabel")}</Label>
            <Input
              id="team-invite-email"
              autoFocus
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t("settings:team.inviteDialog.emailPlaceholder")}
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t("settings:team.inviteDialog.roleLabel")}</Label>
            <PermissionRoleSelect
              value={(selectedRole ?? defaultAssignableRole(roles))?.id}
              onChange={setSelectedRole}
            />
            <p className="text-xs text-muted-foreground">
              {t("settings:team.inviteDialog.expiryHint")}
            </p>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t("common:actions.cancel")}
            </Button>
            <Button type="submit" disabled={!canInvite || create.isPending || !email.trim()}>
              {create.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("settings:team.inviteDialog.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------ Bits ------------------------------ */

function Section({
  title,
  desc,
  children,
}: {
  title: string;
  desc?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-3">
        <h2 className="font-display text-lg font-semibold">{title}</h2>
        {desc && <p className="text-base text-muted-foreground">{desc}</p>}
      </div>
      {children}
    </div>
  );
}

function Loading() {
  const { t } = useTranslation("common");
  return <div className="p-4 text-base text-muted-foreground">{t("actions.loading")}</div>;
}
function Empty({ label }: { label: string }) {
  return <div className="layer-2 p-8 text-center text-base text-muted-foreground">{label}</div>;
}
