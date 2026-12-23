/**
 * Storage management panel for workspace admins.
 *
 * Shows totals, per-type breakdown, expiring-soon count, and the most
 * recent uploads with quick delete. Uses `getMediaStats` + `deleteMediaAttachment`
 * server functions; realtime updates come from the parent conversation
 * subscription (message_attachments is already in supabase_realtime).
 */

import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { FileText, HardDrive, Trash2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/shared/components/stat-card";
import { formatBytes } from "@/lib/messaging/media.client";
import {
  getMediaStats,
  deleteMediaAttachment,
  cleanupExpiredMedia,
} from "@/lib/messaging/media.functions";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";

interface Stats {
  total_files: number;
  total_bytes: number;
  image_bytes: number;
  video_bytes: number;
  audio_bytes: number;
  document_bytes: number;
  expiring_soon: number;
}
interface RecentRow {
  id: string;
  file_name: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  uploaded_at: string;
  expires_at: string | null;
  download_count: number;
}

export function StorageManagementPanel({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation("features");
  const [stats, setStats] = useState<Stats | null>(null);
  const [recent, setRecent] = useState<RecentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [cleaning, setCleaning] = useState(false);

  const fetchStats = useServerFn(getMediaStats);
  const deleteAtt = useServerFn(deleteMediaAttachment);
  const runCleanup = useServerFn(cleanupExpiredMedia);

  async function refresh() {
    setLoading(true);
    try {
      const res = await fetchStats({ data: { workspaceId } });
      setStats(res.stats);
      setRecent(res.recent);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh(); /* eslint-disable-next-line */
  }, [workspaceId]);

  async function onDelete(id: string) {
    try {
      await deleteAtt({ data: { attachmentId: id } });
      setRecent((r) => r.filter((x) => x.id !== id));
      toast.success(t("storageManagementPanel.toastFileRemoved"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    }
  }

  async function onCleanup() {
    setCleaning(true);
    try {
      const res = await runCleanup({ data: { batch: 100 } });
      toast.success(`Cleaned up ${res.removed} expired file${res.removed === 1 ? "" : "s"}`);
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setCleaning(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={<HardDrive className="h-4.5 w-4.5" />}
          label={t("storageManagementPanel.totalFiles")}
          value={String(stats?.total_files ?? 0)}
          loading={loading}
          timeframe=""
        />
        <StatCard
          label={t("storageManagementPanel.totalSize")}
          value={formatBytes(stats?.total_bytes)}
          loading={loading}
          timeframe=""
        />
        <StatCard
          label={t("storageManagementPanel.images")}
          value={formatBytes(stats?.image_bytes)}
          loading={loading}
          timeframe=""
        />
        <StatCard
          label={t("storageManagementPanel.videos")}
          value={formatBytes(stats?.video_bytes)}
          loading={loading}
          timeframe=""
        />
        <StatCard
          label={t("storageManagementPanel.audio")}
          value={formatBytes(stats?.audio_bytes)}
          loading={loading}
          timeframe=""
        />
        <StatCard
          label={t("storageManagementPanel.documents")}
          value={formatBytes(stats?.document_bytes)}
          loading={loading}
          timeframe=""
        />
        <StatCard
          label={t("storageManagementPanel.expiringWithin7Days")}
          value={String(stats?.expiring_soon ?? 0)}
          loading={loading}
          tone={stats && stats.expiring_soon > 0 ? "warning" : "neutral"}
          timeframe=""
        />
        <div className="flex items-end">
          <Button variant="outline" onClick={onCleanup} disabled={cleaning} className="w-full">
            {cleaning ? (
              <Loader2 className="mr-1 h-4 w-4 animate-spin" />
            ) : (
              <Trash2 className="mr-1 h-4 w-4" />
            )}
            {t("storageManagementPanel.cleanupExpired")}
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{t("storageManagementPanel.recentUploads")}</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-6">
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            </div>
          ) : recent.length === 0 ? (
            <p className="text-base text-muted-foreground">
              {t("storageManagementPanel.noUploadsYet")}
            </p>
          ) : (
            <ul className="divide-y">
              {recent.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-2 text-base">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{r.file_name ?? "Untitled"}</div>
                    <div className="text-xs text-muted-foreground">
                      {r.mime_type ?? "file"} · {formatBytes(r.size_bytes)}
                      {r.download_count > 0 &&
                        ` · ${r.download_count} download${r.download_count === 1 ? "" : "s"}`}
                      {r.expires_at && ` · expires ${new Date(r.expires_at).toLocaleDateString()}`}
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => onDelete(r.id)}
                    aria-label={`Delete ${r.file_name ?? "file"}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
