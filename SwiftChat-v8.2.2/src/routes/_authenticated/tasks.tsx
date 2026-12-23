import { createFileRoute } from "@tanstack/react-router";
import { AppTopbar } from "@/components/app/app-topbar";
import { TaskKanban } from "@/components/app/tasks/task-kanban";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/tasks")({
  validateSearch: (search: Record<string, unknown>) => ({
    taskId: typeof search.taskId === "string" ? search.taskId : undefined,
  }),
  component: TasksPage,
  head: () => ({
    meta: [{ title: "Tasks" }],
  }),
});

function TasksPage() {
  const { t } = useTranslation("features");
  return (
    <>
      <AppTopbar
        title={t("tasksPage.tasks")}
        subtitle={t("tasksPage.trackOpenInProgressCompleted")}
      />
      <main className="p-4 md:p-6 space-y-6 w-full">
        <TaskKanban />
      </main>
    </>
  );
}
