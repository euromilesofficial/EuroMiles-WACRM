import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, Pencil, Plus, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useUpdateCustomer, type CustomerRow } from "@/hooks/use-customers";
import {
  useCurrentWorkspace,
  useWorkspaceMembers,
  type WorkspaceMemberRow,
} from "@/hooks/use-workspace";
import { normalizePhone } from "@/lib/inbox/contact-display";
import { TagSelector } from "@/components/app/tags/tag-selector";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";

type Field = "name" | "phone" | "email";

interface Props {
  customer: CustomerRow;
}

/** Inline editable fields with autosave-on-blur, validation, and revert on Esc. */
export function InlineEditableField({
  customer,
  field,
  className,
  placeholder = "—",
  icon,
  type = "text",
}: Props & {
  field: Field;
  className?: string;
  placeholder?: string;
  icon?: React.ReactNode;
  type?: "text" | "tel" | "email";
}) {
  const { t } = useTranslation(["crm", "common"]);
  const initial = readField(customer, field);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState<string>(initial ?? "");
  const [saving, setSaving] = useState(false);
  const update = useUpdateCustomer();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) setValue(initial ?? "");
  }, [initial, editing]);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const commit = async () => {
    const trimmed = value.trim();
    if ((trimmed || null) === (initial ?? null)) {
      setEditing(false);
      return;
    }
    // Validation
    if (field === "email" && trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      toast.error(t("customerHeader.errors.invalidEmail"));
      inputRef.current?.focus();
      return;
    }
    if (field === "phone" && trimmed && !normalizePhone(trimmed)) {
      toast.error(t("customerHeader.errors.invalidPhone"));
      inputRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      const patch = buildPatch(field, trimmed || null);
      await update.mutateAsync({ id: customer.id, patch });
      toast.success(t("common:status.saved"));
      setEditing(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("customerHeader.errors.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const chip = field !== "name";

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className={cn(
          "group inline-flex max-w-full items-center gap-1.5 text-left transition-colors control-focus",
          chip
            ? cn(
                "h-8 rounded-full border px-3 text-xs",
                initial
                  ? "border-border bg-background text-foreground hover:bg-muted/50"
                  : "border-dashed border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground",
              )
            : "rounded-control px-1 -mx-1 hover:bg-muted/60",
          className,
        )}
        title={t("customerHeader.clickToEdit")}
      >
        {chip && !initial ? <Plus className="h-3.5 w-3.5 shrink-0" /> : icon}
        <span className={cn("truncate", !chip && !initial && "italic text-muted-foreground")}>
          {initial || placeholder}
        </span>
        {(initial || !chip) && (
          <Pencil className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-60" />
        )}
      </button>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5">
      <Input
        ref={inputRef}
        type={type}
        value={value}
        disabled={saving}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          } else if (e.key === "Escape") {
            e.preventDefault();
            setValue(initial ?? "");
            setEditing(false);
          }
        }}
        className={cn(chip ? "h-8 w-56 rounded-full px-3 text-xs" : "h-7 text-base", className)}
      />
      {saving ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />
      ) : (
        <>
          <Button
            type="button"
            size="iconXS"
            variant="ghost"
            className="text-primary"
            aria-label={t("common:actions.save", { defaultValue: "Save" })}
            title={t("common:actions.save", { defaultValue: "Save" })}
            onMouseDown={(e) => e.preventDefault()}
            onClick={commit}
          >
            <Check className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="iconXS"
            variant="ghost"
            className="text-muted-foreground"
            aria-label={t("common:actions.cancel", { defaultValue: "Cancel" })}
            title={t("common:actions.cancel", { defaultValue: "Cancel" })}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setValue(initial ?? "");
              setEditing(false);
            }}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </>
      )}
    </span>
  );
}

function readField(c: CustomerRow, f: Field): string | null {
  if (f === "name") {
    return (
      c.display_name?.trim() || [c.first_name, c.last_name].filter(Boolean).join(" ").trim() || null
    );
  }
  if (f === "phone") return c.phone ?? null;
  if (f === "email") return c.email ?? null;
  return null;
}

function buildPatch(f: Field, v: string | null) {
  if (f === "name") {
    // Store into display_name; also derive first/last for search fields.
    if (!v) return { display_name: null, first_name: null, last_name: null };
    const parts = v.split(/\s+/);
    const first = parts.shift() ?? null;
    const last = parts.length ? parts.join(" ") : null;
    return { display_name: v, first_name: first, last_name: last };
  }
  if (f === "phone") {
    return { phone: v ? (normalizePhone(v) ?? v) : null };
  }
  return { email: v };
}

/** Inline owner picker with autosave. */
export function InlineOwnerPicker({ customer }: Props) {
  const { t } = useTranslation("crm");
  const { active } = useCurrentWorkspace();
  const { data: members = [] } = useWorkspaceMembers(active?.id);
  const update = useUpdateCustomer();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const current = members.find((m) => m.user_id === customer.owner_id) as
    WorkspaceMemberRow | undefined;

  const setOwner = async (userId: string | null) => {
    setSaving(true);
    try {
      await update.mutateAsync({ id: customer.id, patch: { owner_id: userId } });
      toast.success(
        t(userId ? "customerHeader.toasts.ownerUpdated" : "customerHeader.toasts.ownerCleared"),
      );
      setOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("customerHeader.errors.ownerFailed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "control-focus group inline-flex h-8 items-center gap-2 rounded-full border text-xs transition-colors hover:bg-muted/50",
            current
              ? "border-border bg-background pl-1.5 pr-2.5"
              : "border-dashed border-border px-3 text-muted-foreground hover:text-foreground",
          )}
          title={t("customerHeader.changeOwner")}
          aria-label={t("customerHeader.changeOwner")}
        >
          {current ? (
            <>
              <Avatar className="h-5 w-5">
                {current.avatar_url ? <AvatarImage src={current.avatar_url} /> : null}
                <AvatarFallback className="text-[8px]">
                  {initials(current.display_name || current.email || "?")}
                </AvatarFallback>
              </Avatar>
              <span className="font-medium text-foreground">
                {current.display_name || current.email}
              </span>
            </>
          ) : (
            <>
              <UserPlus className="h-3.5 w-3.5" />
              <span>{t("customerHeader.unassigned")}</span>
            </>
          )}
          {saving ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <ChevronDown className="h-3 w-3 opacity-60" />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent className="p-0 w-64" align="start">
        <ScrollArea type="hover" viewportClassName="max-h-72 [&>div]:!block">
          <div className="py-1">
            <button
              type="button"
              onClick={() => setOwner(null)}
              className={cn(
                "flex w-full items-center gap-2.5 px-3 py-2 text-left text-base hover:bg-muted/60",
                !customer.owner_id && "bg-muted/40",
              )}
            >
              <span className="grid h-7 w-7 place-items-center rounded-full border border-dashed text-muted-foreground">
                <UserPlus className="h-3.5 w-3.5" />
              </span>
              <span className="flex-1 text-muted-foreground">{t("customerHeader.unassigned")}</span>
              {!customer.owner_id && <Check className="h-3.5 w-3.5 text-primary" />}
            </button>
            {members.length === 0 && (
              <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                {t("customerHeader.noMembers")}
              </div>
            )}
            {members.map((m) => (
              <button
                key={m.user_id}
                type="button"
                onClick={() => setOwner(m.user_id)}
                className={cn(
                  "flex w-full items-center gap-2.5 px-3 py-2 text-left text-base hover:bg-muted/60",
                  customer.owner_id === m.user_id && "bg-muted/40",
                )}
              >
                <Avatar className="h-7 w-7">
                  {m.avatar_url ? <AvatarImage src={m.avatar_url} /> : null}
                  <AvatarFallback className="text-xs">
                    {initials(m.display_name || m.email || "?")}
                  </AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{m.display_name || m.email}</span>
                  {m.display_name && m.email && (
                    <span className="block truncate text-xs text-muted-foreground">{m.email}</span>
                  )}
                </span>
                {customer.owner_id === m.user_id && <Check className="h-3.5 w-3.5 text-primary" />}
              </button>
            ))}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}

function initials(s: string) {
  return s
    .split(/\s+/)
    .map((x) => x[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** Wraps the shared TagSelector inline. */
export function InlineTagEditor({ customer }: Props) {
  return <TagSelector entityType="contact" entityId={customer.id} compact />;
}
