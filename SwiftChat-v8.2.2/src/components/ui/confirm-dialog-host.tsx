import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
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

/**
 * In-app replacement for window.confirm(). Call `await confirmDialog(msg)`
 * anywhere; <ConfirmDialogHost /> (mounted once in the root route) renders it.
 */
type Pending = { message: string; resolve: (ok: boolean) => void };
let push: ((p: Pending) => void) | null = null;

export function confirmDialog(message: string): Promise<boolean> {
  if (!push) return Promise.resolve(typeof window !== "undefined" && window.confirm(message));
  return new Promise((resolve) => push!({ message, resolve }));
}

const DANGER = /delete|remove|archive|revoke|disconnect|uninstall|clear|cancel|sign out|disable/i;

export function ConfirmDialogHost() {
  const { t } = useTranslation("common");
  const [queue, setQueue] = useState<Pending[]>([]);
  useEffect(() => {
    push = (p) => setQueue((q) => [...q, p]);
    return () => {
      push = null;
    };
  }, []);
  const current = queue[0];
  const close = (ok: boolean) => {
    current?.resolve(ok);
    setQueue((q) => q.slice(1));
  };
  const danger = current ? DANGER.test(current.message) : false;
  return (
    <AlertDialog open={!!current} onOpenChange={(o) => !o && close(false)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t("confirmDialog.title", { defaultValue: "Are you sure?" })}
          </AlertDialogTitle>
          <AlertDialogDescription>{current?.message}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => close(false)}>
            {t("confirmDialog.cancel", { defaultValue: "Cancel" })}
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={() => close(true)}
            className={
              danger
                ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                : undefined
            }
          >
            {t("confirmDialog.confirm", { defaultValue: "Confirm" })}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
