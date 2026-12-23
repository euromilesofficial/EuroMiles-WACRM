import { ScrollView, View } from "react-native";
import { Stack, router, type Href } from "expo-router";
import { Screen } from "@/components/Screen";
import { Card, EmptyState, NavRow, SectionHeader, type IconName } from "@/components/ui";
import { useTheme } from "@/theme/ThemeProvider";
import { useRole } from "@/hooks/useRole";
import { CAN } from "@/lib/roles";

const REPORTS: { id: string; title: string; subtitle: string; icon: IconName; to: Href }[] = [
  {
    id: "sales-mtd",
    title: "Sales this month",
    subtitle: "Won amount, pipeline, win rate",
    icon: "trending-up-outline",
    to: "/dashboard/sales-analytics",
  },
  {
    id: "convo-week",
    title: "Conversation volume",
    subtitle: "Last 7 days · By status & channel",
    icon: "chatbubbles-outline",
    to: "/dashboard/conversation-analytics",
  },
  {
    id: "perf-30",
    title: "Personal performance",
    subtitle: "Last 30 days · Messages, tasks, CSAT",
    icon: "speedometer-outline",
    to: "/dashboard/performance",
  },
  {
    id: "tasks",
    title: "Open task backlog",
    subtitle: "Overdue items first",
    icon: "checkbox-outline",
    to: "/dashboard/tasks",
  },
  {
    id: "appointments",
    title: "Upcoming appointments",
    subtitle: "Next 7 days",
    icon: "calendar-outline",
    to: "/dashboard/appointments",
  },
];

export default function QuickReports() {
  const t = useTheme();
  const { role } = useRole();

  if (!CAN.viewQuickReports(role)) {
    return (
      <Screen>
        <Stack.Screen
          options={{
            title: "Quick reports",
            headerStyle: { backgroundColor: t.surfaces.header.background },
            headerShadowVisible: false,
          }}
        />
        <EmptyState
          icon="lock-closed-outline"
          text="Access restricted"
          subtitle="Quick reports are available to admins and owners."
        />
      </Screen>
    );
  }

  return (
    <Screen style={{ padding: 0 }}>
      <Stack.Screen
        options={{
          title: "Quick reports",
          headerStyle: { backgroundColor: t.surfaces.header.background },
          headerShadowVisible: false,
        }}
      />
      <ScrollView
        style={{ flex: 1, backgroundColor: t.colors.background }}
        contentContainerStyle={{ padding: t.spacing.lg, gap: t.spacing.md, paddingBottom: 32 }}
      >
        <View style={{ gap: t.spacing.sm, minWidth: 0 }}>
          <SectionHeader title="Snapshots" subtitle="Live workspace and personal breakdowns" />
          <Card>
            {REPORTS.map((r, idx) => (
              <NavRow
                key={r.id}
                first={idx === 0}
                title={r.title}
                subtitle={r.subtitle}
                icon={r.icon}
                onPress={() => router.push(r.to)}
              />
            ))}
          </Card>
        </View>
      </ScrollView>
    </Screen>
  );
}
