import { createFileRoute } from "@tanstack/react-router";
import { AdminPageShell } from "@/components/admin/admin-page-shell";
import { OmnichannelHub } from "@/components/admin/integrations/omnichannel-hub";

export const Route = createFileRoute("/_authenticated/_super-admin/admin/channel-providers")({
  head: () => ({
    meta: [
      { title: "Channels & Integrations — Super Admin" },
      {
        name: "description",
        content:
          "Control every messaging channel, web widget, social account, OAuth credential, marketplace connector, and unsupported provider across workspaces.",
      },
      { property: "og:title", content: "Channels & Integrations — Super Admin" },
      {
        property: "og:description",
        content:
          "Cross-tenant omnichannel hub: Messenger, Instagram, Telegram, Viber, LINE, WeChat, Email, SMS, TikTok DM, widgets, OAuth & connectors.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: function RouteComponent() {
    return (
      <AdminPageShell
        title="Channels & Integrations"
        description="Govern messaging channels, web widgets, social accounts, OAuth secrets, third-party connectors, and unsupported providers across all tenants."
      >
        <OmnichannelHub />
      </AdminPageShell>
    );
  },
});
