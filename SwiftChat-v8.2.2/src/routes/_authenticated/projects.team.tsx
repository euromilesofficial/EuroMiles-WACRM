import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { FolderKanban, Plus, Search, UserRoundX, UsersRound } from "lucide-react";
import { toast } from "sonner";

import { AppTopbar } from "@/components/app/app-topbar";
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
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/hooks/use-auth";
import { useCurrentWorkspace, useWorkspaceRole } from "@/hooks/use-workspace";
import {
  useAddPmProjectMember,
  usePmProjectMembers,
  usePmProjects,
  usePmWorkspaceUsers,
  useRemovePmProjectMember,
  useUpdatePmProjectMember,
  type PmProjectMember,
  type PmWorkspaceUser,
} from "@/lib/project-management/client";
import { errorMessage } from "@/components/app/project-management/labels";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/projects/team")({
  component: ProjectTeamPage,
  staticData: { breadcrumb: "Project team" },
  head: () => ({ meta: [{ title: "Project team" }] }),
});

type ProjectRole = PmProjectMember["role"];
const PROJECT_ROLES: { value: ProjectRole; label: string; description: string }[] = [
  { value: "manager", label: "Manager", description: "Manage members and project work" },
  { value: "member", label: "Member", description: "Create and update project tasks" },
  { value: "viewer", label: "Viewer", description: "Read project work" },
];

function displayName(user: PmWorkspaceUser | undefined) {
  return user?.display_name?.trim() || user?.email || "Workspace member";
}

function ProjectTeamPage() {
  const { t } = useTranslation("features");
  const { active: workspace, isLoading: workspaceLoading } = useCurrentWorkspace();
  const { data: workspaceRole } = useWorkspaceRole(workspace?.id);
  const { user: currentUser } = useAuth();
  const projects = usePmProjects(workspace?.id);
  const workspaceUsers = usePmWorkspaceUsers(workspace?.id);
  const [projectId, setProjectId] = useState<string | null>(null);
  const project = projects.data?.find((item) => item.id === projectId) ?? projects.data?.[0];
  const members = usePmProjectMembers(project?.id);
  const addMember = useAddPmProjectMember();
  const updateMember = useUpdatePmProjectMember();
  const removeMember = useRemovePmProjectMember();
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [newUserId, setNewUserId] = useState("");
  const [newRole, setNewRole] = useState<ProjectRole>("member");
  const [removeTarget, setRemoveTarget] = useState<PmProjectMember | null>(null);

  const byUserId = useMemo(
    () => new Map((workspaceUsers.data ?? []).map((item) => [item.user_id, item])),
    [workspaceUsers.data],
  );
  const projectMembers = members.data ?? [];
  const memberIds = new Set(projectMembers.map((item) => item.user_id));
  const availableUsers = (workspaceUsers.data ?? []).filter(
    (item) => !memberIds.has(item.user_id) && item.user_id !== project?.owner_id,
  );
  const myProjectRole = projectMembers.find((item) => item.user_id === currentUser?.id)?.role;
  const canManage =
    ["owner", "admin", "manager"].includes(workspaceRole ?? "") ||
    project?.owner_id === currentUser?.id ||
    myProjectRole === "manager";
  const ownerUser = project?.owner_id ? byUserId.get(project.owner_id) : undefined;
  const ownerIsMember = !!project?.owner_id && memberIds.has(project.owner_id);
  const visibleMembers = projectMembers.filter((member) => {
    const needle = search.trim().toLowerCase();
    if (!needle) return true;
    const user = byUserId.get(member.user_id);
    return `${displayName(user)} ${user?.email ?? ""} ${member.role}`
      .toLowerCase()
      .includes(needle);
  });
  const ownerVisible =
    ownerUser &&
    !ownerIsMember &&
    (!search.trim() ||
      `${displayName(ownerUser)} ${ownerUser.email ?? ""} owner`
        .toLowerCase()
        .includes(search.trim().toLowerCase()));

  async function addSelectedMember() {
    if (!workspace || !project || !newUserId) return;
    try {
      await addMember.mutateAsync({
        workspace_id: workspace.id,
        project_id: project.id,
        user_id: newUserId,
        role: newRole,
      });
      toast.success(t("projectTeamPage.toastProjectMemberAdded"));
      setNewUserId("");
      setNewRole("member");
      setAddOpen(false);
    } catch (error) {
      toast.error(`Could not add project member. ${errorMessage(error)}`);
    }
  }

  async function changeRole(member: PmProjectMember, role: ProjectRole) {
    if (!workspace || !project || role === member.role) return;
    try {
      await updateMember.mutateAsync({
        id: member.id,
        workspace_id: workspace.id,
        project_id: project.id,
        role,
      });
      toast.success(t("projectTeamPage.toastProjectRoleUpdated"));
    } catch (error) {
      toast.error(`Could not update project role. ${errorMessage(error)}`);
    }
  }

  async function confirmRemove() {
    if (!workspace || !project || !removeTarget) return;
    try {
      await removeMember.mutateAsync({
        id: removeTarget.id,
        workspace_id: workspace.id,
        project_id: project.id,
      });
      toast.success(t("projectTeamPage.toastProjectMemberRemoved"));
      setRemoveTarget(null);
    } catch (error) {
      toast.error(`Could not remove project member. ${errorMessage(error)}`);
    }
  }

  return (
    <>
      <AppTopbar
        title={t("projectTeamPage.projectTeam")}
        subtitle={t("projectTeamPage.assignWorkspaceMembersAndSet")}
        actions={
          <div className="flex items-center gap-2">
            <Button asChild size="sm" variant="outline">
              <Link to="/team">{t("projectTeamPage.workspaceUsers")}</Link>
            </Button>
            {canManage && project && (
              <Button size="sm" onClick={() => setAddOpen(true)}>
                <Plus className="mr-1.5 size-4" /> {t("projectTeamPage.addMember")}
              </Button>
            )}
          </div>
        }
      />
      <main className="mx-auto w-full max-w-6xl space-y-5 p-4 md:p-6">
        {!workspace && !workspaceLoading ? (
          <StatePanel
            title={t("projectTeamPage.chooseAWorkspace")}
            description={t("projectTeamPage.selectAWorkspaceToManage")}
          />
        ) : projects.isLoading ? (
          <StatePanel
            title={t("projectTeamPage.loadingProjects")}
            description={t("projectTeamPage.fetchingTheProjectsInThis")}
          />
        ) : projects.error ? (
          <StatePanel
            title={t("projectTeamPage.projectsCouldNotLoad")}
            description={errorMessage(projects.error)}
          />
        ) : !project ? (
          <StatePanel
            title={t("projectTeamPage.noProjectsYet")}
            description={t("projectTeamPage.createAProjectFirstThen")}
            action={
              <Button asChild>
                <Link to="/projects">{t("projectTeamPage.openProjects")}</Link>
              </Button>
            }
          />
        ) : (
          <>
            <section className="flex flex-wrap items-end justify-between gap-4 rounded-surface border border-border bg-surface p-4 shadow-sm md:p-5">
              <div className="min-w-0 space-y-2">
                <Label htmlFor="project-team-project">{t("projectTeamPage.project")}</Label>
                <Select
                  value={project.id}
                  onValueChange={(value) => {
                    setProjectId(value);
                    setSearch("");
                  }}
                >
                  <SelectTrigger id="project-team-project" className="min-w-52 max-w-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(projects.data ?? []).map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-3 text-base text-muted-foreground">
                <UsersRound className="size-4" aria-hidden="true" />
                <span>
                  {projectMembers.length + (ownerUser && !ownerIsMember ? 1 : 0)}{" "}
                  {t("projectTeamPage.people")}
                </span>
                <Button asChild size="sm" variant="ghost">
                  <Link
                    to="/projects/$projectId"
                    params={{ projectId: project.id }}
                    search={{ taskId: undefined }}
                  >
                    {t("projectTeamPage.openProject")}
                  </Link>
                </Button>
              </div>
            </section>

            <section
              className="overflow-hidden rounded-surface border border-border bg-surface shadow-sm"
              aria-label={t("projectTeamPage.projectMembers")}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-4 md:px-5">
                <div>
                  <h2 className="font-display text-base font-semibold">
                    {t("projectTeamPage.peopleOnThisProject")}
                  </h2>
                  <p className="text-base text-muted-foreground">
                    {t("projectTeamPage.projectRolesControlWhoCan")}
                  </p>
                </div>
                <ExpandableSearch
                  value={search}
                  onChange={setSearch}
                  placeholder={t("projectTeamPage.searchPeople")}
                />
              </div>
              {members.isLoading || workspaceUsers.isLoading ? (
                <p className="p-6 text-base text-muted-foreground">
                  {t("projectTeamPage.loadingMembers")}
                </p>
              ) : members.error || workspaceUsers.error ? (
                <p className="p-6 text-base text-destructive" role="alert">
                  {errorMessage(members.error ?? workspaceUsers.error)}
                </p>
              ) : visibleMembers.length === 0 && !ownerVisible ? (
                <div className="flex flex-col items-center gap-2 p-10 text-center">
                  <UsersRound className="size-7 text-muted-foreground" aria-hidden="true" />
                  <p className="font-medium">
                    {search ? "No matching people" : "No project members yet"}
                  </p>
                  <p className="text-base text-muted-foreground">
                    {search
                      ? "Try another name or email."
                      : "Add a workspace user to start collaborating."}
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {ownerVisible && (
                    <li>
                      <PersonRow
                        user={ownerUser}
                        role="Owner"
                        workspaceRole={ownerUser.workspace_role}
                      />
                    </li>
                  )}
                  {visibleMembers.map((member) => {
                    const person = byUserId.get(member.user_id);
                    const isOwner = member.user_id === project.owner_id;
                    return (
                      <li
                        key={member.id}
                        className="flex flex-wrap items-center gap-3 px-4 py-3 md:px-5"
                      >
                        <PersonIdentity user={person} />
                        <span className="hidden w-24 text-xs capitalize text-muted-foreground sm:block">
                          {person?.workspace_role ?? "—"}
                        </span>
                        {isOwner ? (
                          <Badge variant="secondary">{t("projectTeamPage.owner")}</Badge>
                        ) : canManage ? (
                          <Select
                            value={member.role}
                            disabled={updateMember.isPending}
                            onValueChange={(value) => void changeRole(member, value as ProjectRole)}
                          >
                            <SelectTrigger
                              aria-label={`Project role for ${displayName(person)}`}
                              className="w-32"
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {PROJECT_ROLES.map((role) => (
                                <SelectItem key={role.value} value={role.value}>
                                  {role.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <Badge variant="secondary" className="capitalize">
                            {member.role}
                          </Badge>
                        )}
                        {canManage && !isOwner && (
                          <Button
                            size="icon"
                            variant="outline"
                            className="ml-auto text-muted-foreground hover:text-destructive"
                            aria-label={`Remove ${displayName(person)} from project`}
                            onClick={() => setRemoveTarget(member)}
                          >
                            <UserRoundX className="size-4" />
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <p className="text-base text-muted-foreground">
              {t("projectTeamPage.needSomeoneWhoIsNot")}{" "}
              <Link
                to="/team"
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                {t("projectTeamPage.inviteUsers")}
              </Link>{" "}
              {t("projectTeamPage.beforeYouAddThemTo")}
            </p>
          </>
        )}
      </main>

      <Dialog
        open={addOpen}
        onOpenChange={(open) => {
          setAddOpen(open);
          if (!open) setNewUserId("");
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("projectTeamPage.addProjectMember")}</DialogTitle>
            <DialogDescription>
              {t("projectTeamPage.chooseACurrentWorkspaceUser")}
            </DialogDescription>
          </DialogHeader>
          {workspaceUsers.isLoading ? (
            <p className="text-base text-muted-foreground">
              {t("projectTeamPage.loadingWorkspaceUsers")}
            </p>
          ) : workspaceUsers.error ? (
            <p className="text-base text-destructive" role="alert">
              {workspaceUsers.error.message}
            </p>
          ) : availableUsers.length === 0 ? (
            <div className="space-y-3 text-base text-muted-foreground">
              <p>{t("projectTeamPage.noMoreActiveWorkspaceUsers")}</p>
              <Button asChild variant="outline">
                <Link to="/team">{t("projectTeamPage.viewWorkspaceUsers")}</Link>
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="project-new-member">{t("projectTeamPage.workspaceUser")}</Label>
                <Select value={newUserId || undefined} onValueChange={setNewUserId}>
                  <SelectTrigger id="project-new-member">
                    <SelectValue placeholder={t("projectTeamPage.chooseAPerson")} />
                  </SelectTrigger>
                  <SelectContent>
                    {availableUsers.map((person) => (
                      <SelectItem key={person.user_id} value={person.user_id}>
                        {displayName(person)}
                        {person.email && person.email !== displayName(person)
                          ? ` · ${person.email}`
                          : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="project-new-role">{t("projectTeamPage.projectRole")}</Label>
                <Select value={newRole} onValueChange={(value) => setNewRole(value as ProjectRole)}>
                  <SelectTrigger id="project-new-role">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROJECT_ROLES.map((role) => (
                      <SelectItem key={role.value} value={role.value}>
                        {role.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {PROJECT_ROLES.find((role) => role.value === newRole)?.description}
                </p>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>
              {t("projectTeamPage.cancel")}
            </Button>
            {!workspaceUsers.isLoading && !workspaceUsers.error && availableUsers.length > 0 && (
              <Button
                disabled={!newUserId || addMember.isPending}
                onClick={() => void addSelectedMember()}
              >
                {addMember.isPending ? "Adding" : "Add member"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!removeTarget}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("projectTeamPage.removeFromProject")}</AlertDialogTitle>
            <AlertDialogDescription>
              {displayName(removeTarget ? byUserId.get(removeTarget.user_id) : undefined)}{" "}
              {t("projectTeamPage.willNoLongerBeA")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removeMember.isPending}>
              {t("projectTeamPage.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={removeMember.isPending}
              onClick={(event) => {
                event.preventDefault();
                void confirmRemove();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t("projectTeamPage.removeMember")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function PersonIdentity({ user }: { user: PmWorkspaceUser | undefined }) {
  const name = displayName(user);
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <Avatar className="size-9">
        <AvatarImage src={user?.avatar_url ?? undefined} alt="" />
        <AvatarFallback>{name.slice(0, 1).toUpperCase()}</AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <div className="truncate text-base font-medium">{name}</div>
        <div className="truncate text-base text-muted-foreground">
          {user?.email ?? "Former workspace member"}
        </div>
      </div>
    </div>
  );
}

function PersonRow({
  user,
  role,
  workspaceRole,
}: {
  user: PmWorkspaceUser;
  role: string;
  workspaceRole: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3 md:px-5">
      <PersonIdentity user={user} />
      <span className="hidden w-24 text-xs capitalize text-muted-foreground sm:block">
        {workspaceRole}
      </span>
      <Badge variant="secondary">{role}</Badge>
    </div>
  );
}

function StatePanel({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <section className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-surface border border-dashed border-border bg-surface p-6 text-center">
      <FolderKanban className="size-9 text-muted-foreground" aria-hidden="true" />
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      <p className="max-w-md text-base text-muted-foreground">{description}</p>
      {action}
    </section>
  );
}
