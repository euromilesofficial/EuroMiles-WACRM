import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import { History, RotateCcw, Loader2 } from "lucide-react";
import { WorkspaceContextIndicator } from "@/components/app/vcards/workspace-context-indicator";
import {
  useVCardRevisions,
  useRestoreVCardVersion,
  useCanManageVCardLifecycle,
  VCARD_FIELD_LABELS,
  type VCard,
  type VCardRevision,
  type VCardRevisionAction,
} from "@/hooks/use-vcards";

const ACTION_STYLE: Record<
  VCardRevisionAction,
  {
    labelKey:
      | "settings:vcards.history.actions.created"
      | "settings:vcards.history.actions.updated"
      | "settings:vcards.history.actions.revoked"
      | "settings:vcards.history.actions.restored";
    variant: "secondary" | "outline" | "destructive" | "default";
  }
> = {
  created: { labelKey: "settings:vcards.history.actions.created", variant: "secondary" },
  updated: { labelKey: "settings:vcards.history.actions.updated", variant: "outline" },
  revoked: { labelKey: "settings:vcards.history.actions.revoked", variant: "destructive" },
  restored: { labelKey: "settings:vcards.history.actions.restored", variant: "default" },
};

function formatWhen(iso: string, language: string) {
  return new Date(iso).toLocaleString(language || "en", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function VCardHistorySheet({
  card,
  open,
  onOpenChange,
}: {
  card: VCard | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const { data: revisions = [], isLoading } = useVCardRevisions(open ? card?.id : undefined);
  const { canManage } = useCanManageVCardLifecycle();
  const restore = useRestoreVCardVersion();
  const [toRestore, setToRestore] = useState<VCardRevision | null>(null);

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full sm:max-w-md flex flex-col">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <History className="h-4 w-4" />
              {t("settings:vcards.history.title")}
            </SheetTitle>
            <SheetDescription>
              {card
                ? t("settings:vcards.history.description", {
                    name: card.full_name,
                    version: card.version,
                  })
                : ""}
            </SheetDescription>
            <div className="pt-1">
              <WorkspaceContextIndicator compact />
            </div>
          </SheetHeader>

          <ScrollArea className="flex-1 -mx-6 px-6">
            {isLoading ? (
              <p className="py-8 text-base text-muted-foreground text-center">
                {t("settings:vcards.history.loading")}
              </p>
            ) : revisions.length === 0 ? (
              <p className="py-8 text-base text-muted-foreground text-center">
                {t("settings:vcards.history.empty")}
              </p>
            ) : (
              <ol className="space-y-3 py-4">
                {revisions.map((rev) => {
                  const style = ACTION_STYLE[rev.action] ?? ACTION_STYLE.updated;
                  const fields = rev.changed_fields.filter((f) => VCARD_FIELD_LABELS[f]);
                  const isCurrent = rev.version === card?.version;
                  return (
                    <li key={rev.id} className="rounded border p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge variant={style.variant}>{t(style.labelKey)}</Badge>
                          <span className="text-xs text-muted-foreground">v{rev.version}</span>
                          {isCurrent && (
                            <span className="text-xs text-muted-foreground">
                              · {t("settings:vcards.history.currentBadge")}
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {formatWhen(rev.created_at, i18n.language)}
                        </span>
                      </div>
                      {fields.length > 0 && (
                        <p className="text-xs text-muted-foreground">
                          {t("settings:vcards.history.changed", {
                            fields: fields.map((f) => VCARD_FIELD_LABELS[f]).join(", "),
                          })}
                        </p>
                      )}
                      {rev.action === "revoked" && rev.note && (
                        <p className="text-xs text-muted-foreground">
                          {t("settings:vcards.history.reason", { reason: rev.note })}
                        </p>
                      )}
                      {!isCurrent && canManage && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setToRestore(rev)}
                          disabled={restore.isPending}
                        >
                          {restore.isPending && toRestore?.id === rev.id ? (
                            <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                          ) : (
                            <RotateCcw className="h-3.5 w-3.5 " />
                          )}
                          {t("settings:vcards.history.restoreButton")}
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </ScrollArea>
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={!!toRestore}
        onOpenChange={(v) => !v && setToRestore(null)}
        title={t("settings:vcards.history.confirmTitle", { version: toRestore?.version ?? "" })}
        description={t("settings:vcards.history.confirmDescription")}
        confirmLabel={t("settings:vcards.history.confirmLabel")}
        onConfirm={async () => {
          if (!toRestore) return;
          try {
            await restore.mutateAsync(toRestore);
            toast.success(
              t("settings:vcards.history.restoredToast", { version: toRestore.version }),
            );
            setToRestore(null);
          } catch (e) {
            toast.error(e instanceof Error ? e.message : t("settings:vcards.history.restoreError"));
          }
        }}
      />
    </>
  );
}
