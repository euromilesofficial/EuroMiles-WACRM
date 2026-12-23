"use client";

/**
 * SelectMenu — Pro UI drop-in replacement for the native `<select>`.
 *
 * The Pro UI design system forbids raw browser selects. SelectMenu keeps the
 * native API (`value` / `defaultValue` / `onChange(e)` / `<option>` /
 * `<optgroup>` / `multiple`) so existing call sites migrate by renaming the
 * tag, while rendering the Pro UI `atlas-select-trigger` + `elevated-float`
 * menu (group headers with counts, brand checkmarks, disabled rows).
 * Add a subtitle to any option with `<option data-description="…">`.
 *
 *   <SelectMenu value={v} onChange={(e) => setV(e.target.value)}>
 *     <option value="">All</option>
 *     <option value="a">A</option>
 *   </SelectMenu>
 *
 * New code may prefer the composable primitives in `./select`.
 */

import * as React from "react";
import { Check, ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";
import { menuItemClass } from "@/lib/menu-item-class";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/** Radix Select reserves "" — empty native values are mapped to this token. */
const EMPTY = "__select_menu_empty__";
const toInternal = (v: string) => (v === "" ? EMPTY : v);
const fromInternal = (v: string) => (v === EMPTY ? "" : v);

type MenuOption = {
  value: string;
  label: React.ReactNode;
  disabled: boolean;
  description?: string;
};
type MenuGroup = { label?: React.ReactNode; options: MenuOption[] };

function textOf(node: React.ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node))
    return textOf(node.props.children);
  return "";
}

function collect(children: React.ReactNode, groups: MenuGroup[], current: MenuGroup) {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    const props = child.props as {
      children?: React.ReactNode;
      value?: string | number | readonly string[];
      disabled?: boolean;
      label?: React.ReactNode;
      "data-description"?: string;
    };
    if (child.type === React.Fragment) {
      collect(props.children, groups, current);
    } else if (child.type === "optgroup") {
      const group: MenuGroup = { label: props.label, options: [] };
      groups.push(group);
      collect(props.children, groups, group);
    } else if (child.type === "option") {
      const value = props.value != null ? String(props.value) : textOf(props.children);
      current.options.push({
        value,
        label: props.children,
        disabled: Boolean(props.disabled),
        description: props["data-description"],
      });
    }
  });
}

/**
 * Keep only layout utilities from legacy native-select class strings; the
 * visual treatment (fill, border, radius, padding, focus) comes from Pro UI.
 */
const LAYOUT_CLASS =
  /^(?:[\w-]+:)*!?-?(?:w-|min-w-|max-w-|h-|min-h-|flex-|basis-|grow|shrink|col-|row-|m[trblxyse]?-|self-|justify-self-|order-|hidden$|block$|inline|sr-only$|truncate$)/;
function layoutClasses(className?: string) {
  return (className ?? "")
    .split(/\s+/)
    .filter((c) => LAYOUT_CLASS.test(c))
    .join(" ");
}

type ChangeEvt = React.ChangeEvent<HTMLSelectElement>;

function fakeEvent(value: string, name: string | undefined, selected: string[]): ChangeEvt {
  const target = {
    value,
    name: name ?? "",
    selectedOptions: selected.map((v) => ({ value: v })),
  };
  return { target, currentTarget: target } as unknown as ChangeEvt;
}

export interface SelectMenuProps extends Omit<
  React.SelectHTMLAttributes<HTMLSelectElement>,
  "children" | "size"
> {
  children?: React.ReactNode;
  /** Shown when no option matches the current value. */
  placeholder?: string;
  /** Kept for native compatibility (ignored visually). */
  size?: number;
  /** Extra classes for the floating menu. */
  contentClassName?: string;
}

export function SelectMenu({
  children,
  value,
  defaultValue,
  onChange,
  multiple,
  disabled,
  name,
  required,
  className,
  placeholder,
  contentClassName,
  size: _size,
  ...rest
}: SelectMenuProps) {
  const groups = React.useMemo(() => {
    const root: MenuGroup = { options: [] };
    const out: MenuGroup[] = [root];
    collect(children, out, root);
    return out.filter((g) => g.options.length > 0);
  }, [children]);

  const all = React.useMemo(() => groups.flatMap((g) => g.options), [groups]);
  // A disabled empty option is the native placeholder idiom — show it as the
  // placeholder instead of a selectable row.
  const placeholderOpt = all.find((o) => o.value === "" && o.disabled);
  const resolvedPlaceholder =
    placeholder ?? (placeholderOpt ? textOf(placeholderOpt.label) : undefined);
  const triggerProps = rest as React.ComponentPropsWithoutRef<typeof SelectTrigger>;
  const layout = layoutClasses(className);
  // Native selects size to their content; only stretch when the caller asked.
  const hasWidth = /(?:^|\s)(?:[\w-]+:)*(?:w-|flex-1|basis-|grow)/.test(layout);
  const triggerClass = cn(hasWidth ? "min-w-0" : "w-auto min-w-[8rem]", layout);

  if (multiple) {
    return (
      <MultiSelectMenu
        groups={groups}
        value={Array.isArray(value) ? (value as string[]) : []}
        onChange={onChange}
        name={name}
        disabled={disabled}
        className={triggerClass}
        placeholder={resolvedPlaceholder ?? "Select…"}
        contentClassName={contentClassName}
        triggerProps={triggerProps}
      />
    );
  }

  const controlled = value !== undefined;
  const firstEnabled = all.find((o) => !o.disabled && !(o.value === "" && o === placeholderOpt));
  const initial =
    defaultValue !== undefined
      ? String(defaultValue)
      : placeholderOpt
        ? undefined
        : firstEnabled?.value;

  return (
    <Select
      name={name}
      required={required}
      disabled={disabled}
      {...(controlled
        ? { value: toInternal(String(value)) }
        : initial !== undefined
          ? { defaultValue: toInternal(initial) }
          : {})}
      onValueChange={(v) => onChange?.(fakeEvent(fromInternal(v), name, [fromInternal(v)]))}
    >
      <SelectTrigger {...triggerProps} className={cn("normal-case", triggerClass)}>
        <SelectValue placeholder={resolvedPlaceholder} />
      </SelectTrigger>
      <SelectContent className={cn("max-h-[310px]", contentClassName)}>
        {groups.map((group, gi) => {
          const items = group.options
            .filter((o) => o !== placeholderOpt)
            .map((o) => (
              <SelectItem
                key={`${gi}-${o.value}`}
                value={toInternal(o.value)}
                disabled={o.disabled}
                description={o.description}
                className="normal-case"
              >
                {o.label}
              </SelectItem>
            ));
          return group.label != null ? (
            <SelectGroup key={gi}>
              <SelectLabel count={group.options.length}>{group.label}</SelectLabel>
              {items}
            </SelectGroup>
          ) : (
            <React.Fragment key={gi}>{items}</React.Fragment>
          );
        })}
      </SelectContent>
    </Select>
  );
}

function MultiSelectMenu({
  groups,
  value,
  onChange,
  name,
  disabled,
  className,
  placeholder,
  contentClassName,
  triggerProps,
}: {
  groups: MenuGroup[];
  value: string[];
  onChange?: React.ChangeEventHandler<HTMLSelectElement>;
  name?: string;
  disabled?: boolean;
  className?: string;
  placeholder: string;
  contentClassName?: string;
  triggerProps: React.ComponentPropsWithoutRef<typeof SelectTrigger>;
}) {
  const [open, setOpen] = React.useState(false);
  const all = groups.flatMap((g) => g.options);
  const selected = all.filter((o) => value.includes(o.value));
  const toggle = (v: string) => {
    const next = value.includes(v) ? value.filter((x) => x !== v) : [...value, v];
    onChange?.(fakeEvent(next[0] ?? "", name, next));
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild disabled={disabled}>
        <button
          type="button"
          {...(triggerProps as React.ButtonHTMLAttributes<HTMLButtonElement>)}
          data-state={open ? "open" : "closed"}
          className={cn(
            "atlas-select-trigger flex h-10 w-full items-center justify-between gap-2 rounded-[10px] px-3.5 text-base cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
        >
          <span className={cn("truncate", selected.length === 0 && "text-muted-foreground")}>
            {selected.length === 0
              ? placeholder
              : selected.length <= 2
                ? selected.map((o) => textOf(o.label)).join(", ")
                : `${selected.length} selected`}
          </span>
          <ChevronDown
            width={16}
            height={16}
            className="atlas-chevron h-4 w-4 shrink-0 opacity-60"
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className={cn(
          "w-(--radix-popover-trigger-width) min-w-[12rem] max-h-[310px] overflow-y-auto p-2",
          contentClassName,
        )}
      >
        {groups.map((group, gi) => (
          <div key={gi} role="group">
            {group.label != null && (
              <div className="menu-group-label flex items-center justify-between px-2.5 pb-1 pt-2">
                <span>{group.label}</span>
                <span className="tabular-nums">{group.options.length}</span>
              </div>
            )}
            {group.options.map((o) => {
              const isOn = value.includes(o.value);
              return (
                <button
                  key={o.value}
                  type="button"
                  data-ui="menu-item"
                  role="menuitemcheckbox"
                  aria-checked={isOn}
                  disabled={o.disabled}
                  onClick={() => toggle(o.value)}
                  className={cn(
                    menuItemClass("default", "menu-row w-full justify-start pr-8 text-left"),
                    isOn && "bg-muted",
                  )}
                >
                  <span className="truncate">{o.label}</span>
                  {isOn && (
                    <Check
                      width={16}
                      height={16}
                      className="absolute right-2.5 h-4 w-4 text-[var(--brand-primary)]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}
