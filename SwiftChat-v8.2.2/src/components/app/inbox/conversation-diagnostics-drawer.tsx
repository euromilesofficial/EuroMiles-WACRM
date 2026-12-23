/**
 * Conversation diagnostics drawer — explains why a thread is (or isn't)
 * properly linked into the unified Inbox and what to do next.
 */
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, AlertTriangle, XCircle, RefreshCw, Stethoscope } from "lucide-react";
import { Trans, useTranslation } from "react-i18next";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  diagnoseConversation,
  type DiagnosticCheck,
  type DiagnosticStatus,
} from "@/lib/inbox/diagnostics.functions";
import { cn } from "@/lib/utils";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  conversationId: string | null;
  workspaceId: string | null | undefined;
};

const STATUS_META = {
  ok: { icon: CheckCircle2, className: "text-primary", labelKey: "diagnostics.status.ok" },
  warn: {
    icon: AlertTriangle,
    className: "text-muted-foreground",
    labelKey: "diagnostics.status.warn",
  },
  fail: { icon: XCircle, className: "text-destructive", labelKey: "diagnostics.status.fail" },
} as const satisfies Record<
  DiagnosticStatus,
  { icon: typeof CheckCircle2; className: string; labelKey: string }
>;

function CheckRow({ check }: { check: DiagnosticCheck }) {
  const { t } = useTranslation("inbox");
  const meta = STATUS_META[check.status];
  const Icon = meta.icon;
  return (
    <li className="layer-2 p-3 space-y-1.5">
      <div className="flex items-start gap-2">
        <Icon className={cn("h-4 w-4 mt-0.5 shrink-0", meta.className)} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="text-base font-semibold">{check.label}</p>
            <Badge
              variant={check.status === "fail" ? "destructive" : "secondary"}
              className="text-xs"
            >
              {t(meta.labelKey)}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-1 break-words">{check.detail}</p>
          {check.action && (
            <p className="text-xs mt-1.5">
              <span className="font-medium">{t("diagnostics.nextStep")} </span>
              <span className="text-muted-foreground">{check.action}</span>
            </p>
          )}
        </div>
      </div>
    </li>
  );
}

export function ConversationDiagnosticsDrawer({
  open,
  onOpenChange,
  conversationId,
  workspaceId,
}: Props) {
  const { t } = useTranslation("inbox");
  const run = useServerFn(diagnoseConversation);
  const query = useQuery({
    queryKey: ["conversation-diagnostics", conversationId, workspaceId],
    enabled: open && !!conversationId && !!workspaceId,
    staleTime: 15_000,
    queryFn: () => run({ data: { conversationId: conversationId!, workspaceId: workspaceId! } }),
  });

  const data = query.data;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-md overflow-x-hidden flex flex-col p-0">
        <SheetHeader className="p-4 pb-3 border-b border-border">
          <SheetTitle className="flex items-center gap-2 text-base">
            <Stethoscope className="h-4 w-4" /> {t("diagnostics.title")}
          </SheetTitle>
          <SheetDescription className="text-xs">{t("diagnostics.description")}</SheetDescription>
        </SheetHeader>

        <ScrollArea className="flex-1 min-h-0">
          <div className="p-4 space-y-4">
            {query.isLoading && (
              <div className="space-y-2">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-20 w-full" />
                ))}
              </div>
            )}

            {query.isError && (
              <p className="text-base text-destructive">
                {t("diagnostics.error", { message: (query.error as Error).message })}
              </p>
            )}

            {data && (
              <>
                <div
                  className={cn(
                    "layer-2 p-3",
                    data.linked
                      ? "border-border bg-muted/40"
                      : "border-destructive/40 bg-destructive/5",
                  )}
                >
                  <div className="flex items-center gap-2">
                    <Badge variant={data.linked ? "secondary" : "destructive"}>
                      {data.linked ? t("diagnostics.linked") : t("diagnostics.notLinked")}
                    </Badge>
                    <span className="text-xs text-muted-foreground capitalize">{data.channel}</span>
                  </div>
                  <p className="text-base mt-2">{data.summary}</p>
                </div>

                <ul className="space-y-2">
                  {data.checks.map((c) => (
                    <CheckRow key={c.id} check={c} />
                  ))}
                </ul>

                <p className="text-xs text-muted-foreground">
                  <Trans
                    t={t}
                    i18nKey="diagnostics.conversationId"
                    values={{ id: data.conversationId }}
                    components={{ mono: <span className="font-mono" /> }}
                  />
                </p>
              </>
            )}
          </div>
        </ScrollArea>

        <div className="p-3 border-t border-border flex justify-end">
          <Button
            variant="outline"
            size="sm"
            onClick={() => query.refetch()}
            disabled={query.isFetching}
          >
            <RefreshCw className={cn("h-4 w-4 mr-2", query.isFetching && "animate-spin")} />
            {t("diagnostics.rerunChecks")}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
