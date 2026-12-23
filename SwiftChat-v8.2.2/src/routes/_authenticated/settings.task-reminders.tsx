import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { AppTopbar } from "@/components/app/app-topbar";
import { TaskRemindersPanel } from "@/components/app/settings/task-reminders-panel";

export const Route = createFileRoute("/_authenticated/settings/task-reminders")({
  component: TaskRemindersSettings,
  staticData: { breadcrumb: "Task reminders" },
  head: () => ({
    meta: [
      { title: "Task Reminders — Account Settings" },
      {
        name: "description",
        content: "Configure reminder schedules and notifications for your team's tasks.",
      },
      { property: "og:title", content: "Task Reminders — Account Settings" },
      {
        property: "og:description",
        content: "Configure reminder schedules and notifications for your team's tasks.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function TaskRemindersSettings() {
  const { t } = useTranslation("settings");
  return (
    <>
      <AppTopbar
        title={t("routes.taskReminders.title")}
        subtitle={t("routes.taskReminders.subtitle")}
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <TaskRemindersPanel />
      </main>
    </>
  );
}
