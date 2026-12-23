import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { AppTopbar } from "@/components/app/app-topbar";
import { useCurrentWorkspace, useWorkspaceRole } from "@/hooks/use-workspace";

/**
 * Page shell shared by the Customization pages (Brand, Themes): top bar plus
 * the workspace and owner/admin gates. The body renders only once both pass.
 */
export function CustomizationPage({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const currentWorkspace = useCurrentWorkspace();
  const workspaceId = currentWorkspace.active?.id ?? null;
  const workspaceRole = useWorkspaceRole(workspaceId ?? undefined);

  let body: ReactNode = children;
  if (currentWorkspace.isLoading || (workspaceId && workspaceRole.isPending)) {
    body = <p className="text-muted-foreground">{t("common:actions.loading")}</p>;
  } else if (!workspaceId) {
    body = <p className="text-muted-foreground">{t("settings:whiteLabel.noWorkspace")}</p>;
  } else if (workspaceRole.data !== "owner" && workspaceRole.data !== "admin") {
    body = <p className="text-muted-foreground">{t("settings:whiteLabel.adminOnly")}</p>;
  }

  return (
    <>
      <AppTopbar title={title} subtitle={subtitle} />
      <main className="mx-auto w-full max-w-7xl space-y-6 p-6">{body}</main>
    </>
  );
}
