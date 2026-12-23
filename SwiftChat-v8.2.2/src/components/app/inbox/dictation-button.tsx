/**
 * Record-and-transcribe button.
 *
 * Two states: idle → listening (and briefly "connecting" while a token is
 * fetched and the recognizer spins up). All the actual speech-to-text work
 * is Azure AI Speech's real-time continuous recognition, via the shared
 * `useAzureDictation` hook — see that file for why.
 *
 * Shared by the AI reply assistant's custom instruction (the composer has
 * its own dictation mic wired to the same hook, alongside its separate
 * voice-note recording UI).
 */
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Loader2, Mic, Square } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAzureDictation } from "@/hooks/use-azure-dictation";

export function DictationButton({
  value,
  onText,
  onStateChange,
  resetSignal,
  disabled,
  size = "iconSM",
  variant = "ghost",
  className,
  title,
}: {
  /** The field's current text, so dictation knows what it's appending to. */
  value: string;
  /** Called with the full resulting text (base + transcript) — replace, not append. */
  onText: (text: string) => void;
  /** Notifies parent when mic connecting/active state changes. */
  onStateChange?: (state: { active: boolean; connecting: boolean }) => void;
  /** Increment to cancel and reset an active/connecting dictation session immediately. */
  resetSignal?: number;
  disabled?: boolean;
  size?: "icon" | "iconSM";
  variant?: "ghost" | "outline" | "secondary";
  className?: string;
  title?: string;
}) {
  const { t } = useTranslation("inbox");
  const resolvedTitle = title ?? t("dictation.idleTitle");
  const { active, connecting, toggle, stop } = useAzureDictation({
    value,
    onChange: onText,
    onError: (message) => toast.error(message),
    onNoSpeech: () => toast.info(t("dictation.noSpeech")),
  });

  useEffect(() => {
    if (disabled && (active || connecting)) stop("cancel");
  }, [disabled, active, connecting, stop]);

  const lastResetSignalRef = useRef(resetSignal ?? 0);
  useEffect(() => {
    if (resetSignal == null || resetSignal === lastResetSignalRef.current) return;
    lastResetSignalRef.current = resetSignal;
    if (active || connecting) stop("cancel");
  }, [resetSignal, active, connecting, stop]);

  const onStateChangeRef = useRef(onStateChange);
  onStateChangeRef.current = onStateChange;

  useEffect(() => {
    onStateChangeRef.current?.({ active, connecting });
  }, [active, connecting]);

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={cn(
        "shrink-0 rounded-full transition-all duration-200",
        "border border-border/80 bg-card hover:bg-emerald-500/10 hover:border-emerald-500/30 text-muted-foreground hover:text-emerald-600 dark:hover:text-emerald-400",
        active &&
          "bg-rose-500/10 border-rose-500/40 text-rose-600 dark:text-rose-400 ring-2 ring-rose-500/20",
        className,
      )}
      disabled={disabled || connecting}
      onClick={toggle}
      aria-label={active ? t("dictation.stop") : t("dictation.startAria")}
      aria-pressed={active}
      title={connecting ? t("dictation.connecting") : active ? t("dictation.stop") : resolvedTitle}
    >
      {connecting ? (
        <Loader2 className="h-4 w-4 animate-spin text-emerald-600 dark:text-emerald-400" />
      ) : active ? (
        <Square className="h-3.5 w-3.5 fill-current text-rose-600 dark:text-rose-400" />
      ) : (
        <Mic className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
      )}
    </Button>
  );
}
