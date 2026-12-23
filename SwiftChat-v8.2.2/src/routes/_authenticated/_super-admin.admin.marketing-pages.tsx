import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { GeneralPagesCms } from "@/components/admin/general-pages-cms";
import { MarketingPagesCms } from "@/components/admin/marketing-pages-cms";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/marketing-pages")({
  staticData: { breadcrumb: "Marketing Pages" },
  head: () => ({
    meta: [{ title: "Super Admin — Marketing Pages CMS" }, { name: "robots", content: "noindex" }],
  }),
  component: MarketingPagesAdminPage,
});

function MarketingPagesAdminPage() {
  const { t } = useTranslation("admin");
  return (
    <AdminPageShell
      title={t("marketingPagesCms.pageTitle")}
      description={t("marketingPagesCms.pageDescription")}
    >
      <Tabs defaultValue="marketing" className="space-y-4">
        <TabsList>
          <TabsTrigger value="marketing">{t("marketingPagesCms.tabMarketing")}</TabsTrigger>
          <TabsTrigger value="general">{t("marketingPagesCms.tabGeneralLegal")}</TabsTrigger>
        </TabsList>
        <TabsContent value="marketing" className="mt-0">
          <MarketingPagesCms />
        </TabsContent>
        <TabsContent value="general" className="mt-0">
          <GeneralPagesCms />
        </TabsContent>
      </Tabs>
    </AdminPageShell>
  );
}
