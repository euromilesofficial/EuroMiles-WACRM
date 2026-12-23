import { createFileRoute } from "@tanstack/react-router";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NotificationsBroadcaster } from "@/components/admin/comms/notifications-broadcaster";
import { SystemTemplatesManager } from "@/components/admin/comms/system-templates-manager";
import {
  CommsCsatGovernancePanel,
  CommsInboxOpsPanel,
} from "@/components/admin/comms/comms-ops-panel";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/communications")({
  head: () => ({
    meta: [{ title: "Super Admin — Communications" }, { name: "robots", content: "noindex" }],
  }),
  component: CommunicationsPage,
});

function CommunicationsPage() {
  const { t } = useTranslation("admin");
  return (
    <AdminPageShell
      title={t("communicationsPage.communications")}
      description={t("communicationsPage.sendPlatformWideNotificationsAnd")}
    >
      <Tabs defaultValue="broadcast" className="space-y-4">
        <TabsList className="h-10">
          <TabsTrigger value="broadcast">{t("communicationsPage.broadcast")}</TabsTrigger>
          <TabsTrigger value="templates">{t("communicationsPage.systemMessages")}</TabsTrigger>
          <TabsTrigger value="inbox-ops">Inbox &amp; Escalations</TabsTrigger>
          <TabsTrigger value="csat-ops">CSAT &amp; Surveys</TabsTrigger>
        </TabsList>
        <TabsContent value="broadcast">
          <NotificationsBroadcaster />
        </TabsContent>
        <TabsContent value="templates">
          <SystemTemplatesManager />
        </TabsContent>
        <TabsContent value="inbox-ops">
          <CommsInboxOpsPanel />
        </TabsContent>
        <TabsContent value="csat-ops">
          <CommsCsatGovernancePanel />
        </TabsContent>
      </Tabs>
    </AdminPageShell>
  );
}
