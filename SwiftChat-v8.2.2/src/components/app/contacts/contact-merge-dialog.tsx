import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { toast } from "sonner";
import {
  useMergeContacts,
  type ContactRow,
  contactDisplayName,
  primaryEmail,
  primaryPhone,
} from "@/hooks/use-contacts";

export function ContactMergeDialog({
  open,
  onOpenChange,
  contacts,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  contacts: ContactRow[];
}) {
  const { t, i18n } = useTranslation(["crm", "common"]);
  const numFmt = new Intl.NumberFormat(i18n.language || "en");
  const [primaryId, setPrimaryId] = useState<string>(contacts[0]?.id ?? "");
  const merge = useMergeContacts();

  const run = async () => {
    try {
      const dupes = contacts.filter((c) => c.id !== primaryId).map((c) => c.id);
      await merge.mutateAsync({ primaryId, duplicateIds: dupes });
      const mergedCount = dupes.length + 1;
      toast.success(
        t("contactMerge.toasts.merged", {
          count: mergedCount,
          formattedCount: numFmt.format(mergedCount),
        }),
      );
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("contactMerge.toasts.failed"));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v && merge.isPending) return;
        onOpenChange(v);
      }}
    >
      <DialogContent
        onEscapeKeyDown={(e) => {
          if (merge.isPending) e.preventDefault();
        }}
        onPointerDownOutside={(e) => {
          if (merge.isPending) e.preventDefault();
        }}
        onInteractOutside={(e) => {
          if (merge.isPending) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {t("contactMerge.title", {
              count: contacts.length,
              formattedCount: numFmt.format(contacts.length),
            })}
          </DialogTitle>
          <DialogDescription>{t("contactMerge.description")}</DialogDescription>
        </DialogHeader>

        <RadioGroup value={primaryId} onValueChange={setPrimaryId} className="space-y-2 mt-2">
          {contacts.map((c) => (
            <label
              key={c.id}
              htmlFor={`merge-${c.id}`}
              className="flex items-start gap-3 border rounded-control p-3 cursor-pointer hover:bg-muted/40"
            >
              <RadioGroupItem id={`merge-${c.id}`} value={c.id} className="mt-1" />
              <div className="flex-1 min-w-0">
                <p className="font-medium text-base truncate">{contactDisplayName(c)}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {primaryEmail(c) ?? "—"} · {primaryPhone(c) ?? "—"}
                </p>
              </div>
            </label>
          ))}
        </RadioGroup>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={merge.isPending}>
            {t("common:actions.cancel")}
          </Button>
          <Button onClick={run} disabled={merge.isPending || !primaryId}>
            {t("contactMerge.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
