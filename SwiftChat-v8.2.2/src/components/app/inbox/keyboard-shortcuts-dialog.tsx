import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const SHORTCUTS = [
  {
    sectionKey: "shortcuts.sections.navigation",
    items: [
      { keys: ["J"], descKey: "shortcuts.items.nextConversation" },
      { keys: ["K"], descKey: "shortcuts.items.previousConversation" },
      { keys: ["G", "I"], descKey: "shortcuts.items.goToInbox" },
      { keys: ["G", "U"], descKey: "shortcuts.items.goToUnread" },
      { keys: ["G", "M"], descKey: "shortcuts.items.goToMine" },
      { keys: ["G", "A"], descKey: "shortcuts.items.goToArchive" },
    ],
  },
  {
    sectionKey: "shortcuts.sections.conversation",
    items: [
      { keys: ["R"], descKey: "shortcuts.items.replyFocusComposer" },
      { keys: ["N"], descKey: "shortcuts.items.newInternalNote" },
      { keys: ["E"], descKey: "shortcuts.items.archive" },
      { keys: ["S"], descKey: "shortcuts.items.starUnstar" },
      { keys: ["P"], descKey: "shortcuts.items.pinUnpin" },
      { keys: ["#"], descKey: "shortcuts.items.moveToTrash" },
      { keys: ["!"], descKey: "shortcuts.items.markAsSpam" },
      { keys: ["Shift", "R"], descKey: "shortcuts.items.resolveReopen" },
      { keys: ["A"], descKey: "shortcuts.items.assign" },
    ],
  },
  {
    sectionKey: "shortcuts.sections.searchAi",
    items: [
      { keys: ["⌘", "K"], descKey: "shortcuts.items.searchEverything" },
      { keys: ["⌘", "/"], descKey: "shortcuts.items.aiReplyAssistant" },
      { keys: ["⌘", "Enter"], descKey: "shortcuts.items.sendMessage" },
      { keys: ["/"], descKey: "shortcuts.items.slashCommands" },
    ],
  },
  {
    sectionKey: "shortcuts.sections.interface",
    items: [
      { keys: ["["], descKey: "shortcuts.items.toggleList" },
      { keys: ["]"], descKey: "shortcuts.items.toggleSidePanel" },
      { keys: ["⌘", "\\"], descKey: "shortcuts.items.toggleTheme" },
      { keys: ["?"], descKey: "shortcuts.items.showShortcuts" },
      { keys: ["Esc"], descKey: "shortcuts.items.closeDismiss" },
    ],
  },
] as const;

/** Global "?" shortcut cheat-sheet dialog. Mount once at the inbox root. */
export function KeyboardShortcutsDialog() {
  const { t } = useTranslation("inbox");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "?" || (e.shiftKey && e.key === "/")) {
        e.preventDefault();
        setOpen((o) => !o);
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("shortcuts.title")}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          {SHORTCUTS.map((sec) => (
            <div key={sec.sectionKey}>
              <h3 className="font-semibold uppercase text-[11px] text-muted-foreground mb-2">
                {t(sec.sectionKey)}
              </h3>
              <ul className="space-y-1.5">
                {sec.items.map((it) => (
                  <li key={it.descKey} className="flex items-center justify-between text-base">
                    <span className="text-foreground">{t(it.descKey)}</span>
                    <span className="flex items-center gap-1">
                      {it.keys.map((k) => (
                        <kbd
                          key={k}
                          className="px-1.5 min-w-[24px] h-6 rounded border border-border bg-muted text-xs font-medium text-foreground grid place-items-center"
                        >
                          {k}
                        </kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
