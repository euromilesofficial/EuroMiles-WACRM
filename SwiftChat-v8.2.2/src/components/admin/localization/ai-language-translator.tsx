/**
 * Super Admin → Localization: translate the whole app into one language with
 * AI, show progress, publish it, and later update or remove it.
 *
 * Runs in the browser as a loop of small server calls (translateUiBatch), so
 * nothing times out and progress is saved after every batch: closing the tab
 * and pressing the button again continues where it stopped.
 */
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Languages, Loader2, Square, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import {
  getAiLocaleStatus,
  publishAiLocale,
  removeAiLocale,
  translateUiBatch,
} from "@/lib/i18n/ai-locales.functions";
import { PLATFORM_RUNTIME_QUERY_KEY } from "@/hooks/use-platform-runtime";
import { languageLabel } from "@/lib/i18n/locale-data";

/** Namespaces translated at the same time (each call is one AI request). */
const PARALLEL = 3;

export function AiLanguageTranslator({ code }: { code: string }) {
  const { t } = useTranslation("admin");
  const qc = useQueryClient();
  const statusFn = useServerFn(getAiLocaleStatus);
  const batchFn = useServerFn(translateUiBatch);
  const publishFn = useServerFn(publishAiLocale);
  const removeFn = useServerFn(removeAiLocale);

  const status = useQuery({
    queryKey: ["ai-locale-status", code],
    queryFn: () => statusFn({ data: { locale: code } }),
    staleTime: 30_000,
    retry: false,
  });
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const stopRef = useRef(false);

  const total = status.data?.total ?? 0;
  const translated = done ?? status.data?.translated ?? 0;
  const pct = total ? Math.floor((translated / total) * 100) : 0;
  const ready = status.data?.ready ?? false;
  const complete = total > 0 && translated >= total;

  const refreshRuntime = () => qc.invalidateQueries({ queryKey: PLATFORM_RUNTIME_QUERY_KEY });

  const run = async () => {
    const s = status.data ?? (await status.refetch()).data;
    if (!s) return;
    stopRef.current = false;
    setRunning(true);
    let count = s.translated;
    setDone(count);
    const queue = s.namespaces.filter((n) => n.translated < n.total).map((n) => n.ns);
    try {
      const worker = async () => {
        while (!stopRef.current) {
          const ns = queue.shift();
          if (!ns) return;
          for (;;) {
            if (stopRef.current) return;
            const r = await batchFn({ data: { locale: code, ns } });
            count += r.translated;
            setDone(count);
            if (r.remaining === 0 || r.translated === 0) break;
          }
        }
      };
      await Promise.all(Array.from({ length: PARALLEL }, worker));
      if (stopRef.current) {
        toast.message(t("aiTranslate.paused"));
        return;
      }
      const res = await publishFn({ data: { locale: code } });
      if (res.ok) {
        toast.success(t("aiTranslate.published", { name: languageLabel(code) }));
        await refreshRuntime();
        // Make the new language usable right away (pickers read UI_LOCALES).
        window.location.reload();
      } else {
        toast.error(t("aiTranslate.incomplete", { count: res.missing }));
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
      void status.refetch().then(() => setDone(null));
    }
  };

  const remove = async () => {
    if (!(await confirmDialog(t("aiTranslate.removeConfirm", { name: languageLabel(code) }))))
      return;
    try {
      await removeFn({ data: { locale: code } });
      toast.success(t("aiTranslate.removed"));
      await refreshRuntime();
      window.location.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[12px] border border-dashed border-[var(--control-border)] px-3 py-2">
      <span lang={code} className="min-w-[110px] text-[13.5px] font-medium">
        {languageLabel(code)}
      </span>
      {status.isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-hidden />
      ) : status.error ? (
        <span className="flex-1 text-xs text-danger">
          {status.error instanceof Error ? status.error.message : String(status.error)}
        </span>
      ) : (
        <div className="flex min-w-[160px] flex-1 items-center gap-2">
          <Progress value={pct} className="h-1.5 flex-1" aria-label={t("aiTranslate.progress")} />
          <span className="w-28 text-right text-xs tabular-nums text-muted-foreground">
            {ready && !running ? t("aiTranslate.live") : `${pct}% · ${translated}/${total}`}
          </span>
        </div>
      )}
      {running ? (
        <Button size="sm" variant="outline" onClick={() => (stopRef.current = true)}>
          <Square className="h-3.5 w-3.5" />
          {t("aiTranslate.stop")}
        </Button>
      ) : (
        <Button
          size="sm"
          variant={ready ? "outline" : "default"}
          disabled={status.isLoading}
          onClick={() => void run()}
        >
          <Languages className="h-3.5 w-3.5" />
          {ready
            ? t("aiTranslate.update")
            : translated > 0 && !complete
              ? t("aiTranslate.continue")
              : t("aiTranslate.translate")}
        </Button>
      )}
      {(ready || translated > 0) && !running && (
        <Button
          size="sm"
          variant="ghost"
          className="text-destructive"
          onClick={() => void remove()}
          aria-label={t("aiTranslate.remove")}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      )}
    </div>
  );
}
