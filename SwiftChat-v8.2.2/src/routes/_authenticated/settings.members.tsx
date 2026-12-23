import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AppTopbar } from "@/components/app/app-topbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
  useCreateInvitation,
  useRevokeInvitation,
  useResendInvitation,
  useUpdateMemberRole,
  useRemoveMember,
  type WorkspaceRole,
} from "@/hooks/use-workspace";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { PermissionGate } from "@/components/app/permission-gate";
import { useCanAct } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/settings/members")({
  component: MembersSettings,
  staticData: { breadcrumb: "Members" },
  head: () => ({
    meta: [
      { title: "Members — Workspace Settings" },
      {
        name: "description",
        content: "Invite teammates, manage roles, and remove members from your workspace.",
      },
    ],
  }),
});

const ROLES: WorkspaceRole[] = ["admin", "agent", "viewer"];

function MembersSettings() {
  const { t } = useTranslation(["settings", "common"]);
  const { data: ws } = useCurrentWorkspace();
  const { data: role } = useWorkspaceRole(ws?.id);
  const canManage = role === "owner" || role === "admin";
  const formatZoned = useZonedDateFormatter();
  const members = useWorkspaceMembers(ws?.id);
  const invites = useWorkspaceInvitations(ws?.id);
  const invite = useCreateInvitation(ws?.id);
  const revoke = useRevokeInvitation(ws?.id);
  const resend = useResendInvitation(ws?.id);
  const updateRole = useUpdateMemberRole(ws?.id);
  const remove = useRemoveMember(ws?.id);
  const canInvite = useCanAct("members.invite");
  const canRemove = useCanAct("members.remove");

  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<WorkspaceRole>("agent");

  const roleLabel = (r: string) => {
    if (r === "owner") return t("settings:routes.members.roles.owner");
    if (r === "admin") return t("settings:routes.members.roles.admin");
    if (r === "manager") return t("settings:routes.members.roles.manager");
    if (r === "agent") return t("settings:routes.members.roles.agent");
    if (r === "viewer") return t("settings:routes.members.roles.viewer");
    return r;
  };

  const statusLabel = (s: string) => {
    if (s === "active") return t("settings:routes.members.statuses.active");
    if (s === "suspended") return t("settings:routes.members.statuses.suspended");
    if (s === "pending") return t("settings:routes.members.statuses.pending");
    return s;
  };

  async function onInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!canInvite) {
      toast.error(t("settings:routes.members.toasts.noPermission"));
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast.error(t("settings:routes.members.toasts.invalidEmail"));
      return;
    }
    try {
      await invite.mutateAsync({ email, role: inviteRole });
      toast.success(t("settings:routes.members.toasts.inviteSent", { email }));
      setEmail("");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("settings:routes.members.toasts.inviteFailed"),
      );
    }
  }

  return (
    <>
      <AppTopbar
        title={t("settings:routes.members.title")}
        subtitle={t("settings:routes.members.subtitle")}
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {canManage && (
          <PermissionGate permission="members.invite">
            <Card>
              <CardHeader>
                <CardTitle>{t("settings:routes.members.inviteCard.title")}</CardTitle>
                <CardDescription>
                  {t("settings:routes.members.inviteCard.description")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={onInvite} className="flex flex-col sm:flex-row gap-3">
                  <div className="flex-1 grid gap-1">
                    <Label htmlFor="email" className="sr-only">
                      {t("settings:routes.members.inviteCard.emailLabel")}
                    </Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder={t("settings:routes.members.inviteCard.emailPlaceholder")}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                  <Select
                    value={inviteRole}
                    onValueChange={(v) => setInviteRole(v as WorkspaceRole)}
                  >
                    <SelectTrigger className="sm:w-40">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ROLES.map((r) => (
                        <SelectItem key={r} value={r}>
                          {roleLabel(r)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button type="submit" className="rounded-full" disabled={invite.isPending}>
                    {invite.isPending
                      ? t("settings:routes.members.inviteCard.sending")
                      : t("settings:routes.members.inviteCard.send")}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </PermissionGate>
        )}

        <Card>
          <CardHeader>
            <CardTitle>
              {t("settings:routes.members.membersCard.title", {
                count: members.data?.length ?? 0,
              })}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {members.isLoading ? (
              <p className="text-base text-muted-foreground">{t("common:actions.loading")}</p>
            ) : members.error ? (
              <p className="text-base text-destructive">
                {t("settings:routes.members.membersCard.loadError")}
              </p>
            ) : (members.data ?? []).length === 0 ? (
              <p className="text-base text-muted-foreground">
                {t("settings:routes.members.membersCard.empty")}
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("settings:routes.members.membersCard.table.user")}</TableHead>
                    <TableHead>{t("settings:routes.members.membersCard.table.role")}</TableHead>
                    <TableHead>{t("settings:routes.members.membersCard.table.status")}</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {members.data!.map((m) => (
                    <TableRow key={m.user_id}>
                      <TableCell>
                        <div className="font-semibold text-base">
                          {m.display_name ?? m.email ?? m.user_id.slice(0, 8)}
                        </div>
                        <div className="text-xs text-muted-foreground">{m.email}</div>
                      </TableCell>
                      <TableCell>
                        {canManage && m.role !== "owner" ? (
                          <Select
                            value={m.role}
                            onValueChange={(v) =>
                              updateRole.mutate({ userId: m.user_id, role: v as WorkspaceRole })
                            }
                          >
                            <SelectTrigger className="w-32">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {ROLES.map((r) => (
                                <SelectItem key={r} value={r}>
                                  {roleLabel(r)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <Badge variant="secondary">{roleLabel(m.role)}</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={m.status === "active" ? "default" : "outline"}>
                          {statusLabel(m.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {canManage && m.role !== "owner" && (
                          <PermissionGate permission="members.remove">
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button size="sm" variant="ghost" className="text-destructive">
                                  {t("common:actions.remove")}
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>
                                    {t("settings:routes.members.removeDialog.title")}
                                  </AlertDialogTitle>
                                  <AlertDialogDescription>
                                    {t("settings:routes.members.removeDialog.description")}
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>
                                    {t("common:actions.cancel")}
                                  </AlertDialogCancel>
                                  <AlertDialogAction
                                    onClick={() => {
                                      if (!canRemove) return;
                                      remove.mutate(m.user_id);
                                    }}
                                  >
                                    {t("common:actions.remove")}
                                  </AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </PermissionGate>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("settings:routes.members.pendingCard.title")}</CardTitle>
          </CardHeader>
          <CardContent>
            {invites.isLoading ? (
              <p className="text-base text-muted-foreground">{t("common:actions.loading")}</p>
            ) : (invites.data ?? []).filter((i) => i.status === "pending").length === 0 ? (
              <p className="text-base text-muted-foreground">
                {t("settings:routes.members.pendingCard.empty")}
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("settings:routes.members.pendingCard.table.email")}</TableHead>
                    <TableHead>{t("settings:routes.members.pendingCard.table.role")}</TableHead>
                    <TableHead>{t("settings:routes.members.pendingCard.table.expires")}</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invites
                    .data!.filter((i) => i.status === "pending")
                    .map((i) => (
                      <TableRow key={i.id}>
                        <TableCell className="text-base">{i.email}</TableCell>
                        <TableCell>
                          <Badge variant="secondary">{roleLabel(i.role)}</Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatZoned(new Date(i.expires_at), { dateStyle: "short" })}
                        </TableCell>
                        <TableCell className="text-right space-x-2">
                          {canManage && (
                            <>
                              <Button size="sm" variant="ghost" onClick={() => resend.mutate(i.id)}>
                                {t("settings:routes.members.pendingCard.resend")}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-destructive"
                                onClick={() => revoke.mutate(i.id)}
                              >
                                {t("settings:routes.members.pendingCard.revoke")}
                              </Button>
                            </>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </main>
    </>
  );
}
