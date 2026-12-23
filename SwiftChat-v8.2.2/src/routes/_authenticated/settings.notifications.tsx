import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { AppTopbar } from "@/components/app/app-topbar";
import { Checkbox } from "@/components/ui/checkbox";

export const Route = createFileRoute("/_authenticated/settings/notifications")({
  component: NotificationSettings,
  staticData: { breadcrumb: "Notifications" },
  head: () => ({
    meta: [
      { title: "Notifications — Account Settings" },
      {
        name: "description",
        content: "Choose which product and workspace events send you a notification.",
      },
      { property: "og:title", content: "Notifications — Account Settings" },
      {
        property: "og:description",
        content: "Choose which product and workspace events send you a notification.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const NOTIFICATION_ITEMS = [
  "routes.notifications.items.inboundMessage",
  "routes.notifications.items.automationErrors",
  "routes.notifications.items.weeklyDigest",
] as const;

function NotificationSettings() {
  const { t } = useTranslation("settings");
  return (
    <>
      <AppTopbar
        title={t("routes.notifications.title")}
        subtitle={t("routes.notifications.subtitle")}
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <ul className="layer-2 divide-y divide-[var(--hairline)] overflow-hidden">
          {NOTIFICATION_ITEMS.map((key) => (
            <li key={key} className="flex items-center justify-between gap-4 px-5 py-4">
              <span className="text-base font-medium">{t(key)}</span>
              <Checkbox defaultChecked />
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
