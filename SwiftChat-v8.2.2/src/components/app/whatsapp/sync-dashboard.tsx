import { useState } from "react";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { StatCard } from "@/shared/components/stat-card";
import { useChannelAccounts, type ChannelAccountRow } from "@/hooks/use-channel-accounts";
import {
  useSyncJobs,
  useSyncCursors,
  useSyncStatistics,
  useRunSync,
  useRunAllSyncs,
  type SyncKind,
  type SyncJobRow,
  type SyncCursorRow,
} from "@/hooks/use-sync";
import { RefreshCw, CheckCircle2, XCircle, AlertTriangle, Loader2, Clock } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { SelectMenu } from "@/components/ui/select-menu";
import { Button } from "@/components/ui/button";
import { useTranslation } from "react-i18next";

const KIND_LABELS: Record<SyncKind, string> = {
  templates: "Templates",
  business_profile: "Business Profile",
  phone_numbers: "Phone Numbers",
  media_cleanup: "Media Cleanup",
  webhook_drain: "Webhook Queue",
  outbox_drain: "Outbox Queue",
  scheduled_messages: "Scheduled Messages",
  contacts_reconcile: "Contacts Reconcile",
  conversations_reconcile: "Conversations Reconcile",
  status_reconcile: "Status Reconcile",
  account_health: "Account Health",
};

const ACCOUNT_SCOPED: SyncKind[] = [
  "account_health",
  "business_profile",
  "phone_numbers",
  "templates",
];

const WORKSPACE_SCOPED: SyncKind[] = [
  "webhook_drain",
  "outbox_drain",
  "scheduled_messages",
  "media_cleanup",
  "contacts_reconcile",
  "conversations_reconcile",
  "status_reconcile",
];

export function SyncDashboard() {
  const { t } = useTranslation("whatsapp");
  const { data: ws } = useCurrentWorkspace();
  const workspaceId = ws?.id;
  const { data: accountsData } = useChannelAccounts(workspaceId);
  const accounts = (accountsData?.accounts ?? []) as ChannelAccountRow[];
  const [selectedAccountId, setSelectedAccountId] = useState<string | "">("");

  const { data: jobsData } = useSyncJobs(workspaceId);
  const { data: cursorsData } = useSyncCursors(workspaceId);
  const { data: stats } = useSyncStatistics(workspaceId);
  const runSync = useRunSync(workspaceId);
  const runAll = useRunAllSyncs(workspaceId);

  const jobs = (jobsData?.jobs ?? []) as unknown as SyncJobRow[];
  const cursors = (cursorsData?.cursors ?? []) as unknown as SyncCursorRow[];

  const currentAccount = accounts.find((a) => a.id === selectedAccountId) ?? accounts[0];
  const currentAccountId = currentAccount?.id;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-bold text-xl">{t("syncDashboard.synchronization")}</h2>
          <p className="text-base text-muted-foreground">
            {t("syncDashboard.manageTemplatesContactsConversations")}
          </p>
        </div>
        {currentAccountId && (
          <Button
            size="sm"
            className="rounded-full"
            onClick={() => runAll.mutate({ channelAccountId: currentAccountId })}
            disabled={runAll.isPending}
          >
            {runAll.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            {t("syncDashboard.syncEverything")}
          </Button>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label={t("syncDashboard.runs24h")} value={stats?.totalRuns ?? 0} />
        <StatCard
          label={t("syncDashboard.success")}
          value={Object.values(stats?.byKind ?? {}).reduce((n, s) => n + s.success, 0)}
          tone="success"
        />
        <StatCard
          label={t("syncDashboard.partial")}
          value={Object.values(stats?.byKind ?? {}).reduce((n, s) => n + s.partial, 0)}
          tone="warning"
        />
        <StatCard
          label={t("syncDashboard.failed")}
          value={Object.values(stats?.byKind ?? {}).reduce((n, s) => n + s.failed, 0)}
          tone="danger"
        />
      </div>

      {/* Account picker + per-account syncs */}
      <div className="layer-2 p-4 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold text-base">{t("syncDashboard.perAccountSync")}</h3>
          <SelectMenu
            value={selectedAccountId || currentAccountId || ""}
            onChange={(e) => setSelectedAccountId(e.target.value)}
            className="h-9 rounded-full text-base min-w-[220px]"
          >
            {accounts.length === 0 && (
              <option value="">{t("syncDashboard.noAccountsConnected")}</option>
            )}
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.display_name || a.phone_number || a.id.slice(0, 8)}
              </option>
            ))}
          </SelectMenu>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {ACCOUNT_SCOPED.map((kind) => {
            const cur = cursors.find(
              (c) => c.kind === kind && c.channel_account_id === currentAccountId,
            );
            return (
              <SyncRow
                key={kind}
                label={KIND_LABELS[kind]}
                cursor={cur}
                disabled={!currentAccountId || runSync.isPending}
                onRun={() =>
                  runSync.mutate({ kind, channelAccountId: currentAccountId ?? undefined })
                }
              />
            );
          })}
        </div>
      </div>

      {/* Workspace-scoped syncs */}
      <div className="layer-2 p-4 space-y-3">
        <h3 className="font-semibold text-base">{t("syncDashboard.workspaceSync")}</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {WORKSPACE_SCOPED.map((kind) => {
            const cur = cursors.find((c) => c.kind === kind && c.channel_account_id === null);
            return (
              <SyncRow
                key={kind}
                label={KIND_LABELS[kind]}
                cursor={cur}
                disabled={runSync.isPending}
                onRun={() => runSync.mutate({ kind })}
              />
            );
          })}
        </div>
      </div>

      {/* Recent jobs */}
      <div className="layer-2 overflow-hidden">
        <div className="p-4 border-b border-[var(--hairline)] flex items-center justify-between">
          <h3 className="font-semibold text-base">{t("syncDashboard.recentSyncJobs")}</h3>
          <span className="text-xs text-muted-foreground">
            {t("syncDashboard.runs", { length: jobs.length })}
          </span>
        </div>
        <div className="max-h-[420px] overflow-y-auto divide-y divide-[var(--hairline)]">
          {jobs.length === 0 && (
            <div className="p-6 text-center text-base text-muted-foreground">
              {t("syncDashboard.noSyncJobsYet")}
            </div>
          )}
          {jobs.map((j) => (
            <div key={j.id} className="p-3 flex items-center gap-3 text-base">
              <StatusIcon status={j.status} />
              <div className="flex-1 min-w-0">
                <div className="font-medium truncate">{KIND_LABELS[j.kind] ?? j.kind}</div>
                <div className="text-xs text-muted-foreground truncate">
                  {t("syncDashboard.attempt", {
                    trigger_source: j.trigger_source,
                    attempt: j.attempt,
                  })}
                  {j.error ? ` · ${j.error}` : ""}
                </div>
              </div>
              <div className="text-xs text-muted-foreground text-right shrink-0">
                <div>
                  {t("syncDashboard.ok", {
                    items_succeeded: j.items_succeeded,
                    items_processed: j.items_processed,
                  })}
                </div>
                <div>
                  {j.duration_ms ?? 0}
                  {t("syncDashboard.ms")}{" "}
                  {formatDistanceToNow(new Date(j.started_at), { addSuffix: true })}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SyncRow({
  label,
  cursor,
  onRun,
  disabled,
}: {
  label: string;
  cursor?: {
    last_success_at: string | null;
    last_failure_at: string | null;
    last_error: string | null;
  };
  onRun: () => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation("whatsapp");
  const ok = cursor?.last_success_at;
  const err = cursor?.last_failure_at && cursor?.last_error;
  return (
    <div className="flex items-center justify-between rounded-control border border-border p-3">
      <div className="min-w-0">
        <div className="font-semibold text-base">{label}</div>
        <div className="text-xs text-muted-foreground truncate">
          {ok ? (
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {t("syncRow.synced")} {formatDistanceToNow(new Date(ok), { addSuffix: true })}
            </span>
          ) : (
            "never synced"
          )}
          {err && <span className="text-destructive"> · {cursor?.last_error}</span>}
        </div>
      </div>
      <Button
        size="sm"
        variant="outline"
        className="rounded-full"
        onClick={onRun}
        disabled={disabled}
      >
        <RefreshCw className="w-3.5 h-3.5" /> {t("syncRow.sync")}
      </Button>
    </div>
  );
}

function StatusIcon({ status }: { status: SyncJobRow["status"] }) {
  const cls = "w-4 h-4 shrink-0";
  if (status === "success") return <CheckCircle2 className={`${cls} text-success`} />;
  if (status === "partial") return <AlertTriangle className={`${cls} text-amber-600`} />;
  if (status === "failed") return <XCircle className={`${cls} text-destructive`} />;
  if (status === "running") return <Loader2 className={`${cls} animate-spin text-primary`} />;
  return <Clock className={`${cls} text-muted-foreground`} />;
}
