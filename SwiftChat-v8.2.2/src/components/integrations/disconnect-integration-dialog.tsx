import { Brand } from "@/components/brand";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { RichTextarea } from "@/shared/components/rich-textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import type { IntegrationProvider } from "@/lib/integrations/core";
import { useInstalledIntegrations } from "@/lib/integrations/installed-store";
import { useTranslation } from "react-i18next";

export function DisconnectIntegrationDialog({
  provider,
  open,
  onOpenChange,
  onConfirmed,
}: {
  provider: IntegrationProvider | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onConfirmed?: () => void;
}) {
  const { t } = useTranslation("features");
  const { remove } = useInstalledIntegrations();
  const [reason, setReason] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!provider) return null;

  const confirm = async (event: React.MouseEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await remove(provider.id, reason || undefined);
      toast.success(`${provider.name} disconnected`, {
        description: reason ? `Reason: ${reason}` : undefined,
      });
      setReason("");
      setAcknowledged(false);
      onOpenChange(false);
      onConfirmed?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not disconnect integration");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AlertDialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setReason("");
          setAcknowledged(false);
        }
        onOpenChange(o);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            {t("disconnectIntegrationDialog.disconnect", { name: provider.name })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t("disconnectIntegrationDialog.thisRevokes")} <Brand />
            {t("disconnectIntegrationDialog.sAccessToAndStops", {
              vendor: provider.vendor,
              name: provider.name,
            })}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="space-y-3 text-base">
          <div>
            <Label htmlFor="disconnect-reason" className="text-xs">
              {t("disconnectIntegrationDialog.reasonOptionalForAuditTrail")}
            </Label>
            <RichTextarea
              id="disconnect-reason"
              rows={2}
              value={reason}
              onChange={(v) => setReason(v)}
              placeholder={t("disconnectIntegrationDialog.rotatingCredentialsSwitchingProvider")}
            />
          </div>
          <label className="flex items-start gap-2 cursor-pointer">
            <Checkbox
              checked={acknowledged}
              onCheckedChange={(v) => setAcknowledged(v === true)}
              className="mt-0.5"
            />
            <span className="text-xs">
              {t("disconnectIntegrationDialog.iUnderstandThatConnectedWorkflows")}
            </span>
          </label>
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel>{t("disconnectIntegrationDialog.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={!acknowledged || busy}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={confirm}
          >
            {busy ? "Disconnecting" : "Disconnect"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
