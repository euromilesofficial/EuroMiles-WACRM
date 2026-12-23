import { useClientPagination } from "@/hooks/use-client-pagination";
import { ProPagination } from "@/components/ui/pro-pagination";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  Building2,
  Users,
  Mail,
  Settings2,
  Bell,
  ScrollText,
  ShieldAlert,
  Archive,
  Loader2,
  Copy,
  X,
} from "lucide-react";
import { AppTopbar } from "@/components/app/app-topbar";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  useCurrentWorkspace,
  useWorkspaceRole,
  useWorkspaceMembers,
  useWorkspaceInvitations,
  useWorkspaceAuditLog,
  useUpdateWorkspace,
  useCreateInvitation,
  useRevokeInvitation,
  useUpdateMemberRole,
  useRemoveMember,
  useTransferWorkspaceOwnership,
  useArchiveWorkspace,
  useDeleteWorkspace,
  type WorkspaceRow,
  type WorkspaceRole,
} from "@/hooks/use-workspace";
import { PermissionGate } from "@/components/app/permission-gate";
import { useCanAct } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/workspace")({
  component: WorkspacePage,
});

const ROLES: WorkspaceRole[] = ["owner", "admin", "agent", "viewer"];

function WorkspacePage() {
  const { t } = useTranslation(["settings", "common"]);
  const { active: ws, isLoading } = useCurrentWorkspace();
  const { data: myRole } = useWorkspaceRole(ws?.id);
  const canEdit = myRole === "owner" || myRole === "admin";
  const isOwner = myRole === "owner";

  const roleLabel = (r: string) => {
    if (r === "owner") return t("settings:routes.members.roles.owner");
    if (r === "admin") return t("settings:routes.members.roles.admin");
    if (r === "manager") return t("settings:routes.members.roles.manager");
    if (r === "agent") return t("settings:routes.members.roles.agent");
    if (r === "viewer") return t("settings:routes.members.roles.viewer");
    return r;
  };

  return (
    <>
      <AppTopbar
        title={t("settings:routes.workspace.title")}
        subtitle={
          ws
            ? `${ws.name} · ${myRole ? roleLabel(myRole) : t("settings:routes.workspace.memberFallback")}`
            : t("common:actions.loading")
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {isLoading || !ws ? (
          <div className="flex items-center gap-2 text-base text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" /> {t("settings:routes.workspace.loading")}
          </div>
        ) : (
          <Tabs defaultValue="general" className="w-full">
            <TabsList className="flex flex-wrap gap-0.5 p-0.75 w-max justify-start">
              <TabsTrigger value="general" className="gap-1.5">
                <Building2 className="h-4 w-4" />
                {t("settings:routes.workspace.tabs.general")}
              </TabsTrigger>
              <TabsTrigger value="members" className="gap-1.5">
                <Users className="h-4 w-4" />
                {t("settings:routes.workspace.tabs.members")}
              </TabsTrigger>
              <TabsTrigger value="invitations" className="gap-1.5">
                <Mail className="h-4 w-4" />
                {t("settings:routes.workspace.tabs.invitations")}
              </TabsTrigger>
              <TabsTrigger value="preferences" className="gap-1.5">
                <Settings2 className="h-4 w-4" />
                {t("settings:routes.workspace.tabs.preferences")}
              </TabsTrigger>
              <TabsTrigger value="notifications" className="gap-1.5">
                <Bell className="h-4 w-4" />
                {t("settings:routes.workspace.tabs.notifications")}
              </TabsTrigger>
              <TabsTrigger value="activity" className="gap-1.5">
                <ScrollText className="h-4 w-4" />
                {t("settings:routes.workspace.tabs.activity")}
              </TabsTrigger>
              <TabsTrigger value="danger" className="gap-1.5">
                <ShieldAlert className="h-4 w-4" />
                {t("settings:routes.workspace.tabs.danger")}
              </TabsTrigger>
            </TabsList>

            <div className="mt-6 layer-2 p-6 shadow-sm">
              <TabsContent value="general">
                <GeneralTab ws={ws} canEdit={canEdit} />
              </TabsContent>
              <TabsContent value="members">
                <MembersTab ws={ws} canEdit={canEdit} isOwner={isOwner} myRole={myRole ?? null} />
              </TabsContent>
              <TabsContent value="invitations">
                <InvitationsTab ws={ws} canEdit={canEdit} />
              </TabsContent>
              <TabsContent value="preferences">
                <PreferencesTab ws={ws} canEdit={canEdit} />
              </TabsContent>
              <TabsContent value="notifications">
                <NotificationsTab ws={ws} canEdit={canEdit} />
              </TabsContent>
              <TabsContent value="activity">
                <ActivityTab wsId={ws.id} />
              </TabsContent>
              <TabsContent value="danger">
                <DangerTab ws={ws} isOwner={isOwner} />
              </TabsContent>
            </div>
          </Tabs>
        )}
      </main>
    </>
  );
}

/* ------------------------------ General ------------------------------ */

function GeneralTab({ ws, canEdit }: { ws: WorkspaceRow; canEdit: boolean }) {
  const { t } = useTranslation(["settings", "common"]);
  const [form, setForm] = useState({
    name: ws.name,
    description: ws.description ?? "",
    avatar_url: ws.avatar_url ?? "",
  });
  const mut = useUpdateWorkspace(ws.id);

  async function save() {
    try {
      await mut.mutateAsync({
        name: form.name.trim(),
        description: form.description.trim() || null,
        avatar_url: form.avatar_url.trim() || null,
      });
      toast.success(t("settings:routes.workspace.general.toasts.updated"));
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : t("settings:routes.workspace.general.toasts.updateError"),
      );
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="font-display text-lg font-semibold">
          {t("settings:routes.workspace.tabs.general")}
        </h2>
        <p className="text-base text-muted-foreground">
          {t("settings:routes.workspace.general.description")}
        </p>
      </div>

      <div className="flex items-start gap-4">
        <Avatar className="h-20 w-20 rounded-control">
          <AvatarImage src={form.avatar_url || undefined} alt={form.name} />
          <AvatarFallback className="rounded-control bg-gradient-accent font-display text-2xl text-accent-foreground">
            {form.name.slice(0, 1).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="w-avatar">{t("settings:routes.workspace.general.avatarUrl")}</Label>
          <Input
            id="w-avatar"
            value={form.avatar_url}
            disabled={!canEdit}
            onChange={(e) => setForm({ ...form, avatar_url: e.target.value })}
            placeholder="https:///avatar.png"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="w-name">{t("settings:routes.general.fields.name")}</Label>
        <Input
          id="w-name"
          value={form.name}
          disabled={!canEdit}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="w-desc">{t("settings:routes.general.fields.description")}</Label>
        <Textarea
          id="w-desc"
          value={form.description}
          disabled={!canEdit}
          rows={3}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          placeholder={t("settings:routes.workspace.general.descriptionPlaceholder")}
        />
      </div>

      <div className="space-y-1.5">
        <Label>{t("settings:routes.general.fields.slug")}</Label>
        <Input value={ws.slug} readOnly disabled className="font-mono" />
      </div>

      {canEdit && (
        <Button onClick={save} disabled={mut.isPending || !form.name.trim()}>
          {mut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          {t("common:actions.saveChanges")}
        </Button>
      )}
    </div>
  );
}

/* ------------------------------ Members ------------------------------ */

function MembersTab({
  ws,
  canEdit,
  isOwner,
  myRole,
}: {
  ws: WorkspaceRow;
  canEdit: boolean;
  isOwner: boolean;
  myRole: WorkspaceRole | null;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const { data: members = [], isLoading } = useWorkspaceMembers(ws.id);
  const updateRole = useUpdateMemberRole(ws.id);
  const removeMember = useRemoveMember(ws.id);
  const canRemove = useCanAct("members.remove");

  const roleLabel = (r: string) => {
    if (r === "owner") return t("settings:routes.members.roles.owner");
    if (r === "admin") return t("settings:routes.members.roles.admin");
    if (r === "manager") return t("settings:routes.members.roles.manager");
    if (r === "agent") return t("settings:routes.members.roles.agent");
    if (r === "viewer") return t("settings:routes.members.roles.viewer");
    return r;
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-semibold">
          {t("settings:routes.workspace.tabs.members")}
        </h2>
        <p className="text-base text-muted-foreground">
          {t("settings:routes.workspace.members.description")}
        </p>
      </div>

      {isLoading ? (
        <div className="text-base text-muted-foreground">{t("common:actions.loading")}</div>
      ) : (
        <div className="rounded-control border border-border">
          {members.map((m) => (
            <div
              key={m.user_id}
              className="flex items-center gap-3 border-b border-border p-3 last:border-b-0"
            >
              <Avatar className="h-9 w-9">
                <AvatarImage src={m.avatar_url ?? undefined} />
                <AvatarFallback>
                  {(m.display_name ?? m.user_id).slice(0, 1).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <div className="truncate text-base font-medium">
                  {m.display_name ?? t("settings:routes.workspace.members.unnamed")}
                </div>
                <div className="truncate text-base text-muted-foreground font-mono">
                  {m.user_id.slice(0, 8)}
                </div>
              </div>
              {canEdit && m.role !== "owner" ? (
                <Select
                  value={m.role}
                  onValueChange={async (v) => {
                    try {
                      await updateRole.mutateAsync({ userId: m.user_id, role: v as WorkspaceRole });
                      toast.success(t("settings:routes.workspace.members.roleUpdatedToast"));
                    } catch (e) {
                      toast.error(
                        e instanceof Error
                          ? e.message
                          : t("settings:routes.workspace.members.updateFailed"),
                      );
                    }
                  }}
                >
                  <SelectTrigger className="w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLES.filter((r) => r !== "owner" || isOwner).map((r) => (
                      <SelectItem key={r} value={r}>
                        {roleLabel(r)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Badge variant={m.role === "owner" ? "default" : "secondary"}>
                  {roleLabel(m.role)}
                </Badge>
              )}
              {canEdit && m.role !== "owner" && (
                <PermissionGate permission="members.remove">
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="outline"
                        size="icon"
                        className="text-muted-foreground hover:text-destructive"
                        aria-label={t("settings:routes.workspace.members.removeAria")}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>
                          {t("settings:routes.members.removeDialog.title")}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                          {t("settings:routes.workspace.members.removeDescription")}
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={async () => {
                            if (!canRemove) return;
                            try {
                              await removeMember.mutateAsync(m.user_id);
                              toast.success(t("settings:routes.workspace.members.removedToast"));
                            } catch (e) {
                              toast.error(
                                e instanceof Error
                                  ? e.message
                                  : t("settings:routes.workspace.members.removeFailed"),
                              );
                            }
                          }}
                        >
                          {t("common:actions.remove")}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </PermissionGate>
              )}
            </div>
          ))}
          {members.length === 0 && (
            <div className="p-8 text-center text-base text-muted-foreground">
              {t("settings:routes.members.membersCard.empty")}
            </div>
          )}
        </div>
      )}

      <RolesLegend myRole={myRole} />
    </div>
  );
}

function RolesLegend({ myRole }: { myRole: WorkspaceRole | null }) {
  const { t } = useTranslation("settings");
  const rows: { role: WorkspaceRole; label: string; desc: string }[] = [
    {
      role: "owner",
      label: t("routes.members.roles.owner"),
      desc: t("routes.workspace.rolesLegend.owner"),
    },
    {
      role: "admin",
      label: t("routes.members.roles.admin"),
      desc: t("routes.workspace.rolesLegend.admin"),
    },
    {
      role: "agent",
      label: t("routes.members.roles.agent"),
      desc: t("routes.workspace.rolesLegend.agent"),
    },
    {
      role: "viewer",
      label: t("routes.members.roles.viewer"),
      desc: t("routes.workspace.rolesLegend.viewer"),
    },
  ];
  return (
    <div className="rounded-control border border-dashed border-border p-4 text-base">
      <div className="mb-2 font-medium">{t("routes.workspace.rolesLegend.title")}</div>
      <ul className="space-y-1 text-muted-foreground">
        {rows.map((item) => (
          <li key={item.role} className="flex gap-2">
            <Badge variant="secondary" className="min-w-14 justify-center">
              {item.label}
            </Badge>
            <span>{item.desc}</span>
            {myRole === item.role && (
              <Badge className="ml-auto">{t("routes.workspace.rolesLegend.you")}</Badge>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------ Invitations ------------------------------ */

function InvitationsTab({ ws, canEdit }: { ws: WorkspaceRow; canEdit: boolean }) {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const { data: invs = [], isLoading } = useWorkspaceInvitations(ws.id);
  const create = useCreateInvitation(ws.id);
  const revoke = useRevokeInvitation(ws.id);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<WorkspaceRole>("agent");
  const canInvite = useCanAct("members.invite");

  const roleLabel = (r: string) => {
    if (r === "owner") return t("settings:routes.members.roles.owner");
    if (r === "admin") return t("settings:routes.members.roles.admin");
    if (r === "manager") return t("settings:routes.members.roles.manager");
    if (r === "agent") return t("settings:routes.members.roles.agent");
    if (r === "viewer") return t("settings:routes.members.roles.viewer");
    return r;
  };

  const statusLabel = (st: string) => {
    if (st === "pending") return t("settings:routes.invitations.statuses.pending");
    if (st === "accepted") return t("settings:routes.invitations.statuses.accepted");
    if (st === "revoked") return t("settings:routes.invitations.statuses.revoked");
    if (st === "expired") return t("settings:routes.invitations.statuses.expired");
    return st;
  };

  async function send() {
    if (!email.trim()) return;
    if (!canInvite) {
      toast.error(t("settings:routes.members.toasts.noPermission"));
      return;
    }
    try {
      const inv = await create.mutateAsync({ email, role });
      const link = `${window.location.origin}/invite/${inv.token}`;
      await navigator.clipboard.writeText(link).catch(() => {});
      toast.success(t("settings:routes.invitations.toasts.createdCopied"));
      setEmail("");
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : t("settings:routes.invitations.toasts.createError"),
      );
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-lg font-semibold">
          {t("settings:routes.workspace.tabs.invitations")}
        </h2>
        <p className="text-base text-muted-foreground">
          {t("settings:routes.workspace.invitations.description")}
        </p>
      </div>

      {canEdit && (
        <div className="flex flex-col gap-2 rounded-control border border-border p-4 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="inv-email">
              {t("settings:routes.invitations.createDialog.emailLabel")}
            </Label>
            <Input
              id="inv-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t("settings:routes.members.inviteCard.emailPlaceholder")}
            />
          </div>
          <div className="w-full sm:w-36 space-y-1.5">
            <Label>{t("settings:routes.invitations.createDialog.roleLabel")}</Label>
            <Select value={role} onValueChange={(v) => setRole(v as WorkspaceRole)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLES.filter((r) => r !== "owner").map((r) => (
                  <SelectItem key={r} value={r}>
                    {roleLabel(r)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button onClick={send} disabled={!canInvite || create.isPending || !email.trim()}>
            {create.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {t("settings:routes.members.inviteCard.send")}
          </Button>
        </div>
      )}

      {isLoading ? (
        <div className="text-base text-muted-foreground">{t("common:actions.loading")}</div>
      ) : invs.length === 0 ? (
        <div className="rounded-control border border-dashed border-border p-8 text-center text-base text-muted-foreground">
          {t("settings:routes.workspace.invitations.empty")}
        </div>
      ) : (
        <div className="rounded-control border border-border">
          {invs.map((inv) => {
            const link = `${window.location.origin}/invite/${inv.token}`;
            return (
              <div
                key={inv.id}
                className="flex flex-wrap items-center gap-3 border-b border-border p-3 last:border-b-0"
              >
                <Mail className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-base font-medium">{inv.email}</div>
                  <div className="text-xs text-muted-foreground">
                    {roleLabel(inv.role)} ·{" "}
                    {t("settings:routes.invitations.expiresAt", {
                      date: new Date(inv.expires_at).toLocaleDateString(i18n.language || "en"),
                    })}
                  </div>
                </div>
                <Badge variant={inv.status === "pending" ? "default" : "secondary"}>
                  {statusLabel(inv.status)}
                </Badge>
                {inv.status === "pending" && (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="gap-1.5"
                      onClick={() => {
                        navigator.clipboard.writeText(link);
                        toast.success(t("settings:routes.workspace.invitations.linkCopiedToast"));
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" />{" "}
                      {t("settings:routes.invitations.pending.copyLink")}
                    </Button>
                    {canEdit && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={async () => {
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
                      </Button>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ------------------------------ Preferences ------------------------------ */

function PreferencesTab({ ws, canEdit }: { ws: WorkspaceRow; canEdit: boolean }) {
  const { t } = useTranslation("settings");
  const prefs = (ws.preferences ?? {}) as Record<string, unknown>;
  const [form, setForm] = useState({
    default_view: (prefs.default_view as string) ?? "dashboard",
    density: (prefs.density as string) ?? "comfortable",
    week_start: (prefs.week_start as string) ?? "monday",
  });
  const mut = useUpdateWorkspace(ws.id);

  async function save() {
    try {
      await mut.mutateAsync({ preferences: { ...prefs, ...form } });
      toast.success(t("routes.workspace.preferences.savedToast"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("routes.workspace.preferences.saveFailed"));
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="font-display text-lg font-semibold">
          {t("routes.workspace.tabs.preferences")}
        </h2>
        <p className="text-base text-muted-foreground">
          {t("routes.workspace.preferences.description")}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label>{t("routes.workspace.preferences.defaultLandingLabel")}</Label>
          <Select
            value={form.default_view}
            onValueChange={(v) => setForm({ ...form, default_view: v })}
            disabled={!canEdit}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="dashboard">
                {t("routes.workspace.preferences.landing.dashboard")}
              </SelectItem>
              <SelectItem value="inbox">
                {t("routes.workspace.preferences.landing.inbox")}
              </SelectItem>
              <SelectItem value="contacts">
                {t("routes.workspace.preferences.landing.contacts")}
              </SelectItem>
              <SelectItem value="deals">
                {t("routes.workspace.preferences.landing.deals")}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>{t("routes.workspace.preferences.densityLabel")}</Label>
          <Select
            value={form.density}
            onValueChange={(v) => setForm({ ...form, density: v })}
            disabled={!canEdit}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="compact">
                {t("routes.workspace.preferences.density.compact")}
              </SelectItem>
              <SelectItem value="comfortable">
                {t("routes.workspace.preferences.density.comfortable")}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>{t("routes.workspace.preferences.weekStartLabel")}</Label>
          <Select
            value={form.week_start}
            onValueChange={(v) => setForm({ ...form, week_start: v })}
            disabled={!canEdit}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="monday">
                {t("routes.workspace.preferences.weekStart.monday")}
              </SelectItem>
              <SelectItem value="sunday">
                {t("routes.workspace.preferences.weekStart.sunday")}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {canEdit && (
        <Button onClick={save} disabled={mut.isPending}>
          {mut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          {t("routes.workspace.preferences.saveButton")}
        </Button>
      )}
    </div>
  );
}

/* ------------------------------ Notifications ------------------------------ */

function NotificationsTab({ ws, canEdit }: { ws: WorkspaceRow; canEdit: boolean }) {
  const { t } = useTranslation(["settings", "common"]);
  const mut = useUpdateWorkspace(ws.id);
  const prefs = (ws.preferences ?? {}) as Record<string, unknown>;
  const notif = (prefs.notifications as Record<string, boolean>) ?? {};
  const [state, setState] = useState({
    workspace_enabled: ws.notifications_enabled,
    mentions: notif.mentions ?? true,
    assignments: notif.assignments ?? true,
    digest: notif.digest ?? false,
  });

  async function save() {
    try {
      await mut.mutateAsync({
        notifications_enabled: state.workspace_enabled,
        preferences: {
          ...prefs,
          notifications: {
            mentions: state.mentions,
            assignments: state.assignments,
            digest: state.digest,
          },
        },
      });
      toast.success(t("settings:routes.workspace.notifications.savedToast"));
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : t("settings:routes.workspace.notifications.saveFailed"),
      );
    }
  }

  const rows: [keyof typeof state, string, string][] = [
    [
      "workspace_enabled",
      t("settings:routes.general.fields.notifications"),
      t("settings:routes.workspace.notifications.items.workspaceEnabledDesc"),
    ],
    [
      "mentions",
      t("settings:routes.workspace.notifications.items.mentionsTitle"),
      t("settings:routes.workspace.notifications.items.mentionsDesc"),
    ],
    [
      "assignments",
      t("settings:routes.workspace.notifications.items.assignmentsTitle"),
      t("settings:routes.workspace.notifications.items.assignmentsDesc"),
    ],
    [
      "digest",
      t("settings:routes.workspace.notifications.items.digestTitle"),
      t("settings:routes.workspace.notifications.items.digestDesc"),
    ],
  ];

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="font-display text-lg font-semibold">
          {t("settings:routes.workspace.tabs.notifications")}
        </h2>
        <p className="text-base text-muted-foreground">
          {t("settings:routes.workspace.notifications.description")}
        </p>
      </div>

      <div className="divide-y divide-border rounded-control border border-border">
        {rows.map(([key, title, desc]) => (
          <div key={key} className="flex items-center justify-between p-4">
            <div>
              <div className="text-base font-semibold">{title}</div>
              <div className="text-xs text-muted-foreground">{desc}</div>
            </div>
            <Switch
              checked={Boolean(state[key])}
              onCheckedChange={(v) => setState({ ...state, [key]: v })}
              disabled={!canEdit}
            />
          </div>
        ))}
      </div>

      {canEdit && (
        <Button onClick={save} disabled={mut.isPending}>
          {mut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          {t("common:actions.save")}
        </Button>
      )}
    </div>
  );
}

/* ------------------------------ Activity ------------------------------ */

const ACTIVITY_PAGE_SIZE = 500;

function ActivityTab({ wsId }: { wsId: string }) {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const [limit, setLimit] = useState(ACTIVITY_PAGE_SIZE);
  const { data = [], isLoading, isFetching } = useWorkspaceAuditLog(wsId, limit);
  const hasMore = data.length === limit;
  const pager = useClientPagination(data, 10);
  return (
    <div>
      <h2 className="font-display text-lg font-semibold">
        {t("settings:routes.workspace.activity.title")}
      </h2>
      <p className="mb-4 text-base text-muted-foreground">
        {t("settings:routes.workspace.activity.description")}
      </p>
      {isLoading ? (
        <div className="text-base text-muted-foreground">{t("common:actions.loading")}</div>
      ) : data.length === 0 ? (
        <div className="rounded-control border border-dashed border-border p-8 text-center text-base text-muted-foreground">
          {t("settings:routes.workspace.activity.empty")}
        </div>
      ) : (
        <>
          <ul className="divide-y divide-border overflow-hidden rounded-control border border-border">
            {pager.pageItems.map((row) => (
              <li key={row.id} className="flex items-start gap-3 p-3 text-base">
                <Badge variant="secondary" className="shrink-0 capitalize">
                  {row.action}
                </Badge>
                <div className="min-w-0 flex-1">
                  <div className="font-medium">
                    {row.resource_type} <span className="font-normal text-muted-foreground">·</span>{" "}
                    <span className="font-mono text-xs text-muted-foreground">
                      {row.resource_id}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {new Date(row.created_at).toLocaleString(i18n.language || "en")}
                  </div>
                </div>
              </li>
            ))}
          </ul>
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
                {isFetching
                  ? t("common:actions.loading")
                  : t("settings:routes.workspace.activity.loadMore")}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ------------------------------ Danger zone ------------------------------ */

function DangerTab({ ws, isOwner }: { ws: WorkspaceRow; isOwner: boolean }) {
  const { t } = useTranslation(["settings", "common"]);
  const archive = useArchiveWorkspace(ws.id);
  const del = useDeleteWorkspace(ws.id);
  const transfer = useTransferWorkspaceOwnership(ws.id);
  const { data: members = [] } = useWorkspaceMembers(ws.id);
  const transferable = useMemo(() => members.filter((m) => m.role !== "owner"), [members]);
  const [newOwner, setNewOwner] = useState("");
  const [confirmName, setConfirmName] = useState("");
  const navigate = useNavigate();

  if (!isOwner) {
    return (
      <div className="rounded-control border border-dashed border-border p-6 text-base text-muted-foreground">
        {t("settings:routes.workspace.danger.ownerOnly")}
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      {/* Archive */}
      <div className="rounded-control border border-border p-5">
        <div className="flex items-center gap-2">
          <Archive className="h-4 w-4 text-muted-foreground" />
          <h3 className="font-display font-semibold">
            {ws.archived_at
              ? t("settings:routes.workspace.danger.restoreTitle")
              : t("settings:routes.workspace.danger.archiveTitle")}
          </h3>
        </div>
        <p className="mt-1 text-base text-muted-foreground">
          {ws.archived_at
            ? t("settings:routes.workspace.danger.restoreDescription")
            : t("settings:routes.workspace.danger.archiveDescription")}
        </p>
        <Button
          variant="outline"
          className="mt-4"
          disabled={archive.isPending}
          onClick={async () => {
            try {
              await archive.mutateAsync(!ws.archived_at);
              toast.success(
                ws.archived_at
                  ? t("settings:routes.workspace.danger.restoredToast")
                  : t("settings:routes.workspace.danger.archivedToast"),
              );
            } catch (e) {
              toast.error(
                e instanceof Error ? e.message : t("settings:routes.workspace.danger.failedToast"),
              );
            }
          }}
        >
          {archive.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          {ws.archived_at
            ? t("settings:routes.workspace.danger.restoreTitle")
            : t("settings:routes.workspace.danger.archiveTitle")}
        </Button>
      </div>

      {/* Transfer */}
      <div className="rounded-control border border-border p-5">
        <h3 className="font-display font-semibold">
          {t("settings:routes.workspace.danger.transferTitle")}
        </h3>
        <p className="mt-1 text-base text-muted-foreground">
          {t("settings:routes.workspace.danger.transferDescription")}
        </p>
        <div className="mt-4 space-y-3">
          <div className="space-y-1.5">
            <Label>{t("settings:routes.workspace.danger.newOwnerLabel")}</Label>
            <Select value={newOwner} onValueChange={setNewOwner}>
              <SelectTrigger>
                <SelectValue placeholder={t("settings:routes.workspace.danger.selectMember")} />
              </SelectTrigger>
              <SelectContent>
                {transferable.map((m) => (
                  <SelectItem key={m.user_id} value={m.user_id}>
                    {m.display_name ?? m.user_id.slice(0, 8)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            variant="outline"
            disabled={transfer.isPending || !newOwner}
            onClick={async () => {
              try {
                await transfer.mutateAsync(newOwner);
                toast.success(t("settings:routes.workspace.danger.transferredToast"));
                setNewOwner("");
              } catch (e) {
                toast.error(
                  e instanceof Error
                    ? e.message
                    : t("settings:routes.workspace.danger.transferFailed"),
                );
              }
            }}
          >
            {transfer.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {t("settings:routes.workspace.danger.transferTitle")}
          </Button>
        </div>
      </div>

      {/* Delete */}
      <div className="rounded-control border border-destructive/40 bg-destructive/5 p-5">
        <h3 className="font-display font-semibold text-destructive">
          {t("settings:routes.workspace.danger.deleteTitle")}
        </h3>
        <p className="mt-1 text-base text-muted-foreground">
          {t("settings:routes.workspace.danger.deleteDescription")}
        </p>
        <div className="mt-4 space-y-3">
          <div className="space-y-1.5">
            <Label>
              <Trans
                t={t}
                i18nKey="settings:routes.workspace.danger.typeConfirmLabel"
                values={{ name: ws.name }}
                components={{ code: <code className="rounded bg-muted px-1 py-0.5 text-xs" /> }}
              />
            </Label>
            <Input
              value={confirmName}
              onChange={(e) => setConfirmName(e.target.value)}
              placeholder={ws.name}
            />
          </div>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" disabled={confirmName !== ws.name || del.isPending}>
                {del.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                {t("settings:routes.workspace.danger.deleteForever")}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {t("settings:routes.workspace.danger.confirmTitle", { name: ws.name })}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {t("settings:routes.workspace.danger.confirmDescription")}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t("common:actions.cancel")}</AlertDialogCancel>
                <AlertDialogAction
                  onClick={async () => {
                    try {
                      await del.mutateAsync();
                      toast.success(t("settings:routes.data.toasts.workspaceDeleted"));
                      navigate({ to: "/dashboard", replace: true });
                    } catch (e) {
                      toast.error(
                        e instanceof Error
                          ? e.message
                          : t("settings:routes.data.toasts.deleteFailed"),
                      );
                    }
                  }}
                >
                  {t("settings:routes.workspace.danger.deleteDialogAction")}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    </div>
  );
}
