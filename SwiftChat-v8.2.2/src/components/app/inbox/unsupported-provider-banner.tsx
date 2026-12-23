/**
 * Persistent in-app notification for unsupported channel providers.
 *
 * Any `channel_accounts` row whose provider is outside the supported registry
 * cannot be routed by the inbox: it is silently invisible while still counted
 * as "connected". This banner surfaces that state for the current tenant on
 * every authenticated screen (it does not auto-dismiss) and offers a direct
 * action to resolve it — remap onto a supported provider or disable the
 * account — for workspace owners/admins.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle, Wrench } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useCurrentWorkspace, useWorkspaceRole } from "@/hooks/use-workspace";
import { useChannelAccounts, type ChannelAccountRow } from "@/hooks/use-channel-accounts";
import { normalizeChannelAccounts } from "@/lib/inbox/account-sync";
import {
  TENANT_REMAP_LABELS,
  TENANT_REMAP_TARGETS,
  type TenantRemapTarget,
} from "@/lib/inbox/provider-repair";
import { repairWorkspaceProvider } from "@/lib/inbox/provider-repair.functions";

type Group = {
  provider: string;
  reason: string;
  accountIds: string[];
  names: string[];
};

export function UnsupportedProviderBanner() {
  const { t } = useTranslation(["inbox", "common"]);
  const { active: workspace } = useCurrentWorkspace();
  const workspaceId = workspace?.id;

  const { data: accountsData } = useChannelAccounts(workspaceId);
  const { data: role } = useWorkspaceRole(workspaceId);
  const canFix = role === "owner" || role === "admin";

  const [open, setOpen] = useState(false);
  const [targets, setTargets] = useState<Record<string, TenantRemapTarget>>({});
  const qc = useQueryClient();
  const repairFn = useServerFn(repairWorkspaceProvider);

  const groups = useMemo<Group[]>(() => {
    const { invalid } = normalizeChannelAccounts<ChannelAccountRow>(accountsData);
    const map = new Map<string, Group>();
    for (const item of invalid) {
      const key = item.provider || t("unsupportedProvider.emptyProvider");
      let g = map.get(key);
      if (!g) {
        g = { provider: key, reason: item.reason, accountIds: [], names: [] };
        map.set(key, g);
      }
      g.accountIds.push(item.row.id);
      g.names.push(item.row.display_name || t("unsupportedProvider.untitledAccount"));
    }
    return Array.from(map.values());
  }, [accountsData, t]);

  const repair = useMutation({
    mutationFn: (input: {
      fromProvider: string;
      action: "remap" | "disable";
      toProvider?: TenantRemapTarget;
      accountIds: string[];
    }) => repairFn({ data: { workspaceId: workspaceId!, ...input } }),
    onSuccess: (res) => {
      toast.success(
        res.action === "remap"
          ? t("unsupportedProvider.remapSuccess", { count: res.affected })
          : t("unsupportedProvider.disableSuccess", { count: res.affected }),
      );
      void qc.invalidateQueries({ queryKey: ["channel-accounts", workspaceId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!workspaceId || groups.length === 0) return null;

  const accountCount = groups.reduce((n, g) => n + g.accountIds.length, 0);

  return (
    <>
      <div
        role="alert"
        aria-live="polite"
        className="flex flex-wrap items-center gap-3 border-b border-warning/30 bg-warning-muted px-4 py-2.5 sm:px-6"
      >
        <AlertTriangle className="h-4 w-4 shrink-0 text-warning" aria-hidden />
        <p className="min-w-0 flex-1 text-base text-warning">
          <span className="text-base font-semibold">
            {t("unsupportedProvider.bannerHeading", { count: accountCount })}
          </span>{" "}
          <span className="text-warning/90">
            {t("unsupportedProvider.bannerDetail", {
              count: accountCount,
              providers: groups.map((g) => g.provider).join(", "),
            })}
          </span>
        </p>
        {canFix ? (
          <Button
            size="sm"
            variant="outline"
            className="shrink-0"
            onClick={() => setOpen(true)}
          >
            <Wrench className="h-3.5 w-3.5" aria-hidden />
            {t("unsupportedProvider.resolveNow")}
          </Button>
        ) : (
          <Link
            to="/integrations/marketplace"
            className="shrink-0 text-xs font-medium text-accent hover:underline"
          >
            {t("unsupportedProvider.askAdmin")}
          </Link>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("unsupportedProvider.dialogTitle")}</DialogTitle>
            <DialogDescription>
              {t("unsupportedProvider.dialogDescription")}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {groups.map((g) => (
              <div key={g.provider} className="layer-2 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-base font-semibold truncate">{g.provider}</p>
                    <p className="text-xs text-muted-foreground">{g.reason}</p>
                  </div>
                  <Badge variant="secondary">
                    {t("unsupportedProvider.accountCount", { count: g.accountIds.length })}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground truncate">{g.names.join(", ")}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={targets[g.provider] ?? ""}
                    onValueChange={(v) =>
                      setTargets((prev) => ({ ...prev, [g.provider]: v as TenantRemapTarget }))
                    }
                  >
                    <SelectTrigger
                      className="w-56"
                      aria-label={t("unsupportedProvider.mapToAriaLabel", {
                        provider: g.provider,
                      })}
                    >
                      <SelectValue placeholder={t("unsupportedProvider.mapToPlaceholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      {TENANT_REMAP_TARGETS.map((target) => (
                        <SelectItem key={target} value={target}>
                          {TENANT_REMAP_LABELS[target]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    size="sm"
                    disabled={!targets[g.provider] || repair.isPending}
                    onClick={() =>
                      repair.mutate({
                        fromProvider: g.provider,
                        action: "remap",
                        toProvider: targets[g.provider],
                        accountIds: g.accountIds,
                      })
                    }
                  >
                    {t("unsupportedProvider.apply")}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={repair.isPending}
                    onClick={() =>
                      repair.mutate({
                        fromProvider: g.provider,
                        action: "disable",
                        accountIds: g.accountIds,
                      })
                    }
                  >
                    {t("unsupportedProvider.disable")}
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <DialogFooter>
            <Link
              to="/integrations/marketplace"
              className="text-xs font-medium text-accent hover:underline"
              onClick={() => setOpen(false)}
            >
              {t("unsupportedProvider.manageChannels")}
            </Link>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t("common:actions.close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
