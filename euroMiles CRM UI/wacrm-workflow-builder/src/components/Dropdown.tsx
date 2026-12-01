import { useEffect, useRef, useState, type KeyboardEvent as RKE, type ReactNode } from "react";
import { Icon } from "../icons";

export interface MenuItem { label: string; icon?: string; onSelect: () => void; danger?: boolean; disabled?: boolean; sep?: boolean }

/* A small popover menu. Closes on outside click and Escape. Keyboard: arrows move, Enter selects. */
export function Dropdown({ trigger, items, align = "right", label }: { trigger: (open: boolean, toggle: () => void) => ReactNode; items: MenuItem[]; align?: "left" | "right"; label: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [open]);
  const onMenuKey = (e: RKE<HTMLDivElement>) => {
    const btns = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
    const i = btns.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown") { e.preventDefault(); btns[(i + 1) % btns.length]?.focus(); }
    if (e.key === "ArrowUp") { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length]?.focus(); }
  };
  return (
    <div className="wb-dd" ref={ref}>
      {trigger(open, () => setOpen((v) => !v))}
      {open && (
        <div className={`wb-dd-menu is-${align}`} role="menu" aria-label={label} onKeyDown={onMenuKey}>
          {items.map((it, i) => (
            <div key={i}>
              {it.sep && <div className="wb-dd-sep" />}
              <button role="menuitem" className={`wb-dd-item${it.danger ? " is-danger" : ""}`} disabled={it.disabled}
                onClick={() => { setOpen(false); it.onSelect(); }}>
                {it.icon && <Icon name={it.icon} size={14} />}
                <span>{it.label}</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function Caret() { return <Icon name="chevDown" size={13} />; }
