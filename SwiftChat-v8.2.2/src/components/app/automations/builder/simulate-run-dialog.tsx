import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useContacts, primaryPhone, primaryEmail } from "@/hooks/use-contacts";
import { Play, Search, User, Loader2, FlaskConical } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useTranslation } from "react-i18next";

export type SimulateInput = {
  contact: {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
    tags: string[];
  } | null;
  message: string;
  extraJson: string;
};

export function SimulateRunDialog({
  open,
  onClose,
  onRun,
  running,
}: {
  open: boolean;
  onClose: () => void;
  onRun: (payload: Record<string, unknown>) => void;
  running: boolean;
}) {
  const { t } = useTranslation("automations");
  const [q, setQ] = React.useState("");
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState("Hello, I'd like more info");
  const [extra, setExtra] = React.useState("{}");
  const [extraErr, setExtraErr] = React.useState<string | null>(null);

  const { data: contacts = [], isLoading } = useContacts({ search: q });
  const list = contacts.slice(0, 25);
  const selected = list.find((c) => c.id === selectedId) ?? null;

  React.useEffect(() => {
    if (!open) return;
    if (!selectedId && list[0]) setSelectedId(list[0].id);
  }, [open, list, selectedId]);

  const run = () => {
    let parsedExtra: Record<string, unknown> = {};
    if (extra.trim()) {
      try {
        parsedExtra = JSON.parse(extra);
        setExtraErr(null);
      } catch (e) {
        setExtraErr((e as Error).message);
        return;
      }
    }
    const contactPayload = selected
      ? {
          id: selected.id,
          name: selected.display_name ?? selected.first_name ?? "Contact",
          phone: primaryPhone(selected),
          email: primaryEmail(selected),
          tags: selected.tags ?? [],
        }
      : null;
    onRun({
      trigger: "test",
      contact: contactPayload,
      message: { text: message },
      ...parsedExtra,
    });
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && !running && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <FlaskConical className="w-4 h-4 text-primary" /> {t("simulateRunDialog.simulateFlow")}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {t("simulateRunDialog.pickASampleContactAnd")}
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          {/* Contacts */}
          <section className="min-w-0">
            <div className="font-semibold text-muted-foreground mb-1.5 uppercase text-[11px]">
              {t("simulateRunDialog.sampleContact")}
            </div>
            <div className="relative mb-2">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t("simulateRunDialog.searchByNamePhoneEmail")}
                className="w-full pl-8 pr-3 text-xs h-9"
              />
            </div>
            <ScrollArea
              type="hover"
              className="layer-2 bg-[var(--bg-layer-2)] overflow-hidden"
              viewportClassName="max-h-64 [&>div]:!block"
            >
              {isLoading && (
                <div className="flex items-center gap-2 p-3 text-xs text-muted-foreground">
                  <Loader2 className="w-3 h-3 animate-spin" />{" "}
                  {t("simulateRunDialog.loadingContacts")}
                </div>
              )}
              {!isLoading && list.length === 0 && (
                <div className="p-4 text-xs text-muted-foreground text-center">
                  {t("simulateRunDialog.noContactsYouCanStill")}
                </div>
              )}
              {list.map((c) => {
                const name = c.display_name ?? c.first_name ?? "Unnamed";
                const sub = primaryPhone(c) ?? primaryEmail(c) ?? "—";
                const isSel = c.id === selectedId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full text-left px-3 py-2 border-b border-[var(--hairline)] last:border-b-0 flex items-center gap-2 transition ${
                      isSel ? "bg-[var(--brand-soft)]" : "hover:bg-[var(--bg-row-hover)]"
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-full grid place-items-center shrink-0 ${isSel ? "bg-[var(--brand-soft-strong)] text-brand" : "bg-[var(--bg-recessed)] text-muted-foreground"}`}
                    >
                      <User className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium truncate">{name}</div>
                      <div className="text-xs text-muted-foreground truncate">{sub}</div>
                    </div>
                    {isSel && (
                      <div className="text-[11px] text-brand font-semibold">
                        {t("simulateRunDialog.selected")}
                      </div>
                    )}
                  </button>
                );
              })}
            </ScrollArea>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="mt-1.5 text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
            >
              {t("simulateRunDialog.runWithoutContact")}
            </button>
          </section>

          {/* Trigger payload */}
          <section className="min-w-0">
            <div className="font-semibold text-muted-foreground mb-1.5 uppercase text-[11px]">
              {t("simulateRunDialog.triggerPayload")}
            </div>
            <label className="block text-xs text-muted-foreground mb-1">
              {t("simulateRunDialog.simulatedInboundMessage")}
            </label>
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={3}
              className="w-full text-xs px-3 py-2"
              placeholder={t("simulateRunDialog.messagePlaceholder")}
            />
            <label className="block text-xs text-muted-foreground mt-3 mb-1">
              {t("simulateRunDialog.extraVariablesJson")}
            </label>
            <Textarea
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
              rows={6}
              spellCheck={false}
              className={`w-full px-3 py-2 text-xs font-mono ${
                extraErr ? "ring-2 ring-rose-500/40" : ""
              }`}
              placeholder={t("simulateRunDialog.utmSourceTest")}
            />
            {extraErr && (
              <div className="text-xs text-rose-600 mt-1">
                {t("simulateRunDialog.invalidJson", { extraErr })}
              </div>
            )}

            {selected && (
              <div className="mt-3 rounded-[12px] bg-card border border border-[var(--hairline)] p-2.5">
                <div className="text-xs font-semibold text-muted-foreground mb-1">
                  {t("simulateRunDialog.boundToContact")}
                </div>
                <pre className="text-xs font-mono leading-relaxed overflow-x-auto">
                  {JSON.stringify(
                    {
                      id: selected.id,
                      name: selected.display_name ?? selected.first_name,
                      phone: primaryPhone(selected),
                      email: primaryEmail(selected),
                      tags: selected.tags ?? [],
                    },
                    null,
                    2,
                  )}
                </pre>
              </div>
            )}
          </section>
        </div>

        <DialogFooter className="pt-2">
          <Button size="sm" variant="outline" onClick={onClose} disabled={running}>
            {t("simulateRunDialog.cancel")}
          </Button>
          <Button
            size="sm"
            onClick={run}
            disabled={running || !!extraErr}
            className="text-base font-semibold"
          >
            {running ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            {t("simulateRunDialog.runSimulation")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
