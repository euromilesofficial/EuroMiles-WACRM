import { useEffect, type ReactNode } from "react";
import { Icon } from "../icons";

export function Modal({ title, icon, onClose, children, footer, width = 520, label }: { title: ReactNode; icon?: string; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: number; label?: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="wb-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="wb-modal" role="dialog" aria-modal="true" aria-label={label ?? (typeof title === "string" ? title : undefined)} style={{ width }}>
        <div className="wb-modal-h">
          <div className="wb-modal-t">{icon && <Icon name={icon} size={16} />}<span>{title}</span></div>
          <button className="wb-icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" size={16} /></button>
        </div>
        <div className="wb-modal-b">{children}</div>
        {footer && <div className="wb-modal-f">{footer}</div>}
      </div>
    </div>
  );
}
