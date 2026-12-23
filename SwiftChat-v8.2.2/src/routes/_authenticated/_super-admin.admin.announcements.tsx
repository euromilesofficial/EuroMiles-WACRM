import { createFileRoute } from "@tanstack/react-router";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AnnouncementsManager } from "@/components/admin/comms/announcements-manager";
import { ReleaseNotesManager } from "@/components/admin/comms/release-notes-manager";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/announcements")({
  head: () => ({
    meta: [{ title: "Super Admin — Communications" }, { name: "robots", content: "noindex" }],
  }),
  component: AnnouncementsPage,
});

function AnnouncementsPage() {
  const { t } = useTranslation("admin");
  return (
    <AdminPageShell
      title={t("announcementsPage.announcementsNotices")}
      description={t("announcementsPage.broadcastPlatformNewsMaintenanceWind")}
    >
      <Tabs defaultValue="announcements" className="space-y-4">
        <TabsList>
          <TabsTrigger value="announcements">{t("announcementsPage.announcements")}</TabsTrigger>
          <TabsTrigger value="maintenance">{t("announcementsPage.maintenance")}</TabsTrigger>
          <TabsTrigger value="releases">{t("announcementsPage.releaseNotes")}</TabsTrigger>
        </TabsList>
        <TabsContent value="announcements">
          <AnnouncementsManager kind="announcement" />
        </TabsContent>
        <TabsContent value="maintenance">
          <AnnouncementsManager kind="maintenance" />
        </TabsContent>
        <TabsContent value="releases">
          <ReleaseNotesManager />
        </TabsContent>
      </Tabs>
    </AdminPageShell>
  );
}
