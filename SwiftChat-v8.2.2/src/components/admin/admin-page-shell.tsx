import { Fragment, type ReactNode } from "react";
import { flattenActionNodes, normalizeActionNode } from "@/components/app/action-bar";

export function AdminPageShell({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const actionNodes = actions ? flattenActionNodes(actions) : [];
  return (
    <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold">{title}</h2>
          {description && <p className="text-base text-muted-foreground mt-1">{description}</p>}
        </div>
        {actionNodes.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            {actionNodes.map((node, i) => (
              <Fragment key={i}>{normalizeActionNode(node)}</Fragment>
            ))}
          </div>
        )}
      </div>
      {children}
    </main>
  );
}

export function AdminEmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-[12px] border border-dashed border-[var(--control-border)] bg-[var(--bg-layer-2)] p-12 text-center">
      <div className="mx-auto w-12 h-12 rounded-[12px] bg-[var(--brand-soft)] text-brand grid place-items-center">
        <Icon className="w-5 h-5" />
      </div>
      <h3 className="font-display font-semibold mt-4">{title}</h3>
      <p className="text-base text-muted-foreground mt-1 max-w-md mx-auto">{description}</p>
    </div>
  );
}
