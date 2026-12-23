import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { AppTopbar } from "@/components/app/app-topbar";
import { BirthdayRemindersPanel } from "@/components/app/settings/birthday-reminders-panel";

export const Route = createFileRoute("/_authenticated/settings/birthdays")({
  component: BirthdayRemindersSettings,
  staticData: { breadcrumb: "Birthday reminders" },
  head: () => ({
    meta: [
      { title: "Birthday Reminders — Account Settings" },
      {
        name: "description",
        content: "Automate birthday greetings and manage reminder schedules for your contacts.",
      },
      { property: "og:title", content: "Birthday Reminders — Account Settings" },
      {
        property: "og:description",
        content: "Automate birthday greetings and manage reminder schedules for your contacts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function BirthdayRemindersSettings() {
  const { t } = useTranslation("settings");
  return (
    <>
      <AppTopbar title={t("routes.birthdays.title")} subtitle={t("routes.birthdays.subtitle")} />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <BirthdayRemindersPanel />
      </main>
    </>
  );
}
