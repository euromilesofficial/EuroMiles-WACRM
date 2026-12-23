/**
 * Theme editor v2 — the Visual design menu, its sections and the preview
 * canvas. Edits one mode (light or dark) of a design document at a time;
 * ThemeEditor (routes/_authenticated/settings.themes.tsx) owns the document,
 * saving and the live preview. Roadmap: docs/roadmaps/theme-visual-design-roadmap.md
 */
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import {
  Bell,
  Box,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Component,
  Eye,
  Globe,
  Inbox,
  Info,
  Layers,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Monitor,
  Moon,
  Palette,
  Plus,
  RotateCcw,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Type,
  User,
  Users,
  X,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { menuItemClass } from "@/lib/menu-item-class";
import { cn } from "@/lib/utils";
import { ColorField, Field, GoogleFontField } from "@/components/settings/white-label-fields";
import { ImageDropUpload } from "@/components/branding/image-drop-upload";
import type { BrandingScope } from "@/lib/branding/upload";
import {
  backgroundBaseColor,
  backgroundDeclarations,
  BUTTON_ICON_SIZES,
  BUTTON_TEXT_SIZES,
  compileDesign,
  contrastRatio,
  pickReadableSeenTickColor,
  pickReadableUnseenTickColor,
  readableOn,
  IMAGE_PRESETS,
  imageSource,
  PATTERN_PRESETS,
  patternDataUri,
  SHADOW_PRESETS,
  type Background,
  type BackgroundType,
  type ButtonIconSizeKey,
  type ButtonSizeKey,
  type DesignValues,
} from "@/lib/themes/design";
import type { DesignSectionKey, EditorMode } from "@/lib/themes/editor-step";

export type { DesignSectionKey, EditorMode } from "@/lib/themes/editor-step";

/* ── Menu ──────────────────────────────────────────────────────────────── */

export const DESIGN_MENU: {
  group: string;
  icon: typeof Palette;
  items: DesignSectionKey[];
}[] = [
  { group: "general", icon: Info, items: ["general"] },
  {
    group: "colors",
    icon: Palette,
    items: ["palette", "text", "borders", "background", "contrast"],
  },
  { group: "typography", icon: Type, items: ["body", "heading", "mono", "links"] },
  {
    group: "surfaces",
    icon: Layers,
    items: ["sidebar", "header", "content", "footer", "announcement"],
  },
  {
    group: "components",
    icon: Component,
    items: ["cards", "buttons", "tabs", "dropdowns", "selects", "inbox"],
  },
  {
    group: "utilities",
    icon: SlidersHorizontal,
    items: ["radius", "shadows", "overlays", "behaviour", "extras"],
  },
  { group: "preview", icon: Eye, items: ["preview"] },
];

const K = "settings:themes.design";

/** Grouped menu with sub-links; each sub-link shows what it configures. */
export function DesignMenu({
  section,
  onSelect,
}: {
  section: DesignSectionKey;
  onSelect: (key: DesignSectionKey) => void;
}) {
  const { t } = useTranslation("settings");
  const groupOf = (key: DesignSectionKey) =>
    DESIGN_MENU.find((g) => g.items.includes(key))?.group ?? "";
  // One group open at a time; "" means all closed.
  const [open, setOpen] = useState<string>(() => groupOf(section));
  // Selecting a section from elsewhere (e.g. a Reset link) opens its group.
  useEffect(() => {
    setOpen(groupOf(section));
  }, [section]);
  const toggle = (g: string) => setOpen((prev) => (prev === g ? "" : g));
  return (
    <TooltipProvider delayDuration={300}>
      <nav className="space-y-1" aria-label={t(`${K}.menuLabel`)}>
        {DESIGN_MENU.map(({ group, icon: Icon, items }) => {
          const link = (key: DesignSectionKey, sub: boolean) => {
            const active = section === key;
            return (
              <Tooltip key={key}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => onSelect(key)}
                    aria-current={active ? "page" : undefined}
                    aria-description={t(`${K}.sections.${key}.summary`)}
                    className={`relative flex w-full items-center gap-2 rounded-control py-1.5 text-left transition ${
                      sub
                        ? "px-3 text-sm before:absolute before:top-1 before:bottom-1 before:-left-3.25 before:w-0.5 before:rounded-full before:transition-colors"
                        : "px-3 text-base"
                    } ${sub && active ? "before:bg-primary" : ""} ${
                      active ? "bg-primary/10 font-medium text-primary" : "hover:bg-muted/60"
                    }`}
                  >
                    {!sub && <Icon className="size-4 shrink-0" />}
                    {t(`${K}.sections.${key}.title`)}
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right" className="max-w-60">
                  {t(`${K}.sections.${key}.summary`)}
                </TooltipContent>
              </Tooltip>
            );
          };
          if (items.length === 1) return link(items[0], false);
          const isOpen = open === group;
          const hasActive = items.includes(section);
          const panelId = `design-menu-${group}`;
          return (
            <div key={group}>
              <button
                type="button"
                onClick={() => toggle(group)}
                aria-expanded={isOpen}
                aria-controls={panelId}
                className={`flex w-full items-center gap-2 rounded-control px-3 py-1.5 text-left text-base font-medium transition hover:bg-muted/60 ${
                  hasActive && !isOpen ? "text-primary" : ""
                }`}
              >
                <Icon className="size-4 shrink-0" />
                <span className="flex-1">{t(`${K}.groups.${group}`)}</span>
                <ChevronDown
                  className={`size-4 shrink-0 text-muted-foreground transition-transform duration-200 ${
                    isOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
              {/* Height animates via grid rows (0fr ↔ 1fr), both open and close. */}
              <div
                id={panelId}
                inert={!isOpen}
                className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
                  isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                }`}
              >
                <div className="overflow-hidden">
                  <div
                    className={`mt-0.5 mb-1 ml-5 space-y-0.5 border-l border-border pl-3 transition-transform duration-300 ease-out motion-reduce:transition-none ${
                      isOpen ? "translate-y-0" : "-translate-y-1"
                    }`}
                  >
                    {items.map((key) => link(key, true))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </nav>
    </TooltipProvider>
  );
}

/* ── Mode bar (Light · Dark · System) ──────────────────────────────────── */

export function DesignModeBar({
  mode,
  onChange,
  systemResolved,
  compact = false,
}: {
  mode: EditorMode;
  onChange: (m: EditorMode) => void;
  systemResolved: "light" | "dark";
  /** Just the switch (for a toolbar); the hint becomes its tooltip. */
  compact?: boolean;
}) {
  const { t } = useTranslation("settings");
  const options: [EditorMode, typeof Sun][] = [
    ["light", Sun],
    ["dark", Moon],
    ["system", Monitor],
  ];
  const hint =
    mode === "system"
      ? t(`${K}.modeBar.systemHint`, { mode: t(`${K}.modeBar.${systemResolved}`) })
      : t(`${K}.modeBar.${mode}Hint`);
  const toggle = (
    <Select value={mode} onValueChange={(v) => onChange(v as EditorMode)}>
      <SelectTrigger
        aria-label={t(`${K}.modeBar.editing`)}
        title={compact ? hint : undefined}
        className={
          compact
            ? "h-9 w-auto min-w-[118px] shrink-0 gap-2 rounded-full px-3.5 text-sm font-medium"
            : "h-10 w-auto min-w-[136px] shrink-0 gap-2 font-medium"
        }
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        {options.map(([m, Icon]) => (
          <SelectItem key={m} value={m}>
            <span className="inline-flex items-center gap-2">
              <Icon className="size-3.5 shrink-0" />
              <span>{t(`${K}.modeBar.${m}`)}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  if (compact) return toggle;
  return (
    <Card>
      <CardContent className="flex flex-wrap items-center gap-3 p-4">
        <p className="text-sm font-medium">{t(`${K}.modeBar.editing`)}</p>
        {toggle}
        <p className="w-full text-xs text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}

/* ── Editing context and field controls ────────────────────────────────── */

/** The mode being edited, shared by every card's header menu. */
type ModeControl = {
  mode: EditorMode;
  onMode: (m: EditorMode) => void;
  systemResolved: "light" | "dark";
  /** Stored values per mode, to mark which modes a card customises. */
  modeValues: { light: DesignValues; dark: DesignValues };
};

type Ctx = {
  values: DesignValues;
  update: (path: string[], value: unknown) => void;
  scope: BrandingScope | null;
  modeControl?: ModeControl;
  /** What a card without its own `reset` list clears: the whole section. */
  sectionPaths: string[][];
};
const DesignCtx = createContext<Ctx | null>(null);

function useDesignCtx(): Ctx {
  const ctx = useContext(DesignCtx);
  if (!ctx) throw new Error("Design fields must be inside DesignSectionPanel");
  return ctx;
}

function useDesignField<T = unknown>(path: string[]): [T | undefined, (v: unknown) => void] {
  const ctx = useDesignCtx();
  let cur: unknown = ctx.values;
  for (const key of path)
    cur = cur && typeof cur === "object" ? (cur as Record<string, unknown>)[key] : undefined;
  return [cur as T | undefined, (v) => ctx.update(path, v)];
}

const p = (s: string) => s.split(".");

function DColor({ path, label, hint }: { path: string; label: string; hint?: string }) {
  const [value, set] = useDesignField<string>(p(path));
  return (
    <div className="space-y-1">
      <ColorField label={label} value={value ?? ""} onChange={(v) => set(v)} />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function DLength({
  path,
  label,
  presets = [],
  placeholder,
  dropdown = false,
}: {
  path: string;
  label: string;
  presets?: string[];
  placeholder?: string;
  dropdown?: boolean;
}) {
  const { t } = useTranslation("settings");
  const [value, set] = useDesignField<string>(p(path));
  const [open, setOpen] = useState(false);
  const trimmed = value?.trim() ?? "";
  const defaultLabel = placeholder ? `${t(`${K}.default`)} (${placeholder})` : t(`${K}.default`);

  if (dropdown) {
    const options = trimmed && !presets.includes(trimmed) ? [trimmed, ...presets] : presets;
    return (
      <Field label={label}>
        <Select
          value={trimmed || "__default"}
          onValueChange={(v) => set(v === "__default" ? undefined : v)}
        >
          <SelectTrigger className="font-mono">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__default">{defaultLabel}</SelectItem>
            {options.map((preset) => (
              <SelectItem key={preset} value={preset} className="font-mono">
                {preset}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    );
  }

  return (
    <Field label={label}>
      {presets.length > 0 ? (
        <div className="relative">
          <Input
            value={value ?? ""}
            onChange={(e) => set(e.target.value)}
            placeholder={placeholder}
            className="pr-9 font-mono"
          />
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label={`${label} · ${t(`${K}.default`)}`}
                aria-expanded={open}
                className="absolute top-1/2 right-1.5 flex size-7 -translate-y-1/2 items-center justify-center rounded-[6px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ChevronDown
                  className={`size-4 transition-transform duration-150 ${open ? "rotate-180" : ""}`}
                />
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-44 p-1">
              <div className="max-h-60 overflow-y-auto scrollbar-thin">
                <button
                  type="button"
                  onClick={() => {
                    set(undefined);
                    setOpen(false);
                  }}
                  data-selected={!trimmed || undefined}
                  className={menuItemClass(
                    "default",
                    "min-h-8 w-full justify-between px-2.5 py-1.5 text-sm",
                  )}
                >
                  <span className="truncate">{defaultLabel}</span>
                  {!trimmed && <Check className="size-3.5 shrink-0 text-primary" />}
                </button>
                {presets.map((preset) => {
                  const selected = trimmed === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        set(preset);
                        setOpen(false);
                      }}
                      data-selected={selected || undefined}
                      className={menuItemClass(
                        "default",
                        "min-h-8 w-full justify-between px-2.5 py-1.5 font-mono text-sm",
                      )}
                    >
                      <span className="truncate">{preset}</span>
                      {selected && <Check className="size-3.5 shrink-0 text-primary" />}
                    </button>
                  );
                })}
              </div>
            </PopoverContent>
          </Popover>
        </div>
      ) : (
        <Input
          value={value ?? ""}
          onChange={(e) => set(e.target.value)}
          placeholder={placeholder}
          className="font-mono"
        />
      )}
    </Field>
  );
}

function DSelect({
  path,
  label,
  options,
}: {
  path: string;
  label: string;
  options: { value: string; label: string }[];
}) {
  const { t } = useTranslation("settings");
  const [value, set] = useDesignField<string>(p(path));
  return (
    <Field label={label}>
      <Select
        value={value ?? "__default"}
        onValueChange={(v) => set(v === "__default" ? undefined : v)}
      >
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__default">{t(`${K}.default`)}</SelectItem>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

function SliderField({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  display,
  muted = false,
  onChange,
  onReset,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  display?: string;
  muted?: boolean;
  onChange: (v: number) => void;
  onReset?: () => void;
}) {
  const { t } = useTranslation("settings");
  return (
    <Field label={label}>
      <span className="flex h-10 items-center gap-3 rounded-[8px] border border-[var(--control-border)] bg-[var(--bg-layer-1)] px-3 transition-colors focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-ring/20">
        <Slider
          min={min}
          max={max}
          step={step}
          value={[value]}
          onValueChange={([v]) => onChange(v)}
          className="flex-1"
        />
        <span
          className={`min-w-[3.25rem] shrink-0 rounded-[7px] bg-[var(--bg-recessed)] bg-card border px-2 py-0.5 text-center font-mono text-xs font-medium tabular-nums ${muted ? "text-muted-foreground" : ""}`}
        >
          {display ?? `${value}${unit}`}
        </span>
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            aria-label={t(`${K}.reset`)}
            className="rounded-[6px] p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        )}
      </span>
    </Field>
  );
}

function DSlider({
  path,
  label,
  min,
  max,
  step = 1,
  unit = "",
  fallback,
}: {
  path: string;
  label: string;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  fallback: number;
}) {
  const { t } = useTranslation("settings");
  const [value, set] = useDesignField<number>(p(path));
  const isSet = value != null && Number.isFinite(Number(value));
  return (
    <SliderField
      label={label}
      value={isSet ? Number(value) : fallback}
      min={min}
      max={max}
      step={step}
      unit={unit}
      display={isSet ? `${value}${unit}` : t(`${K}.auto`)}
      muted={!isSet}
      onChange={set}
      onReset={isSet ? () => set(undefined) : undefined}
    />
  );
}

function DSwitch({ path, label, hint }: { path: string; label: string; hint?: string }) {
  const [value, set] = useDesignField<boolean>(p(path));
  return (
    <label className="flex items-start gap-3">
      <Switch checked={Boolean(value)} onCheckedChange={(v) => set(v || undefined)} />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}

/** Card header control: which mode is being edited, and reset for that mode.
 * Every card shows the same mode, so switching in one card switches all. */
function ModeMenu({ title, paths }: { title: string; paths: string[][] }) {
  const { t } = useTranslation("settings");
  const ctx = useDesignCtx();
  const mc = ctx.modeControl;
  if (!mc) return null;
  const M = (k: string) => t(`${K}.modeBar.${k}`);
  const resolved = mc.mode === "system" ? mc.systemResolved : mc.mode;
  const has = (v: DesignValues) => paths.some((path) => readPath(v, path) !== undefined);
  const custom = { light: has(mc.modeValues.light), dark: has(mc.modeValues.dark) };
  const canReset = paths.length > 0 && has(ctx.values);
  const icons = { light: Sun, dark: Moon, system: Monitor } as const;
  const Current = icons[mc.mode];
  const modeLabel =
    mc.mode === "system"
      ? t(`${K}.modeMenu.systemNow`, { mode: M(mc.systemResolved) })
      : M(mc.mode);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0 gap-1.5 rounded-full"
          aria-label={t(`${K}.modeMenu.label`, { card: title, mode: modeLabel })}
        >
          <Current className="size-3.5" />
          {mc.mode === "system" ? M("system") : M(mc.mode)}
          <ChevronDown className="size-3.5 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          {t(`${K}.modeMenu.editingFor`)}
        </DropdownMenuLabel>
        {(["light", "dark", "system"] as const).map((m) => {
          const Icon = icons[m];
          return (
            <DropdownMenuItem key={m} onSelect={() => mc.onMode(m)} className="gap-2">
              <Icon className="size-3.5" />
              <span className="flex-1">
                {m === "system"
                  ? t(`${K}.modeMenu.systemNow`, { mode: M(mc.systemResolved) })
                  : M(m)}
              </span>
              {m !== "system" && custom[m] && (
                <span
                  className="size-1.5 rounded-full bg-primary"
                  title={t(`${K}.modeMenu.custom`)}
                  aria-label={t(`${K}.modeMenu.custom`)}
                />
              )}
              {mc.mode === m && <Check className="size-3.5" />}
            </DropdownMenuItem>
          );
        })}
        {paths.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={!canReset}
              onSelect={() => paths.forEach((path) => ctx.update(path, undefined))}
              className="gap-2 text-destructive focus:text-destructive"
            >
              <RotateCcw className="size-3.5" />
              {t(`${K}.modeMenu.reset`, { card: title, mode: M(resolved) })}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Section({
  title,
  description,
  children,
  cols = 2,
  reset,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  cols?: 1 | 2 | 3;
  /** Dotted paths this card owns, for its Reset; defaults to the whole section. */
  reset?: string[];
}) {
  const ctx = useDesignCtx();
  const paths = reset ? reset.map(p) : ctx.sectionPaths;
  const mc = ctx.modeControl;
  const dark = mc ? (mc.mode === "system" ? mc.systemResolved : mc.mode) === "dark" : false;
  return (
    <Card
      className={
        mc ? cn("border-t-2", dark ? "border-t-indigo-500/70" : "border-t-amber-400/80") : undefined
      }
    >
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <CardTitle>{title}</CardTitle>
            {description && <CardDescription>{description}</CardDescription>}
          </div>
          <ModeMenu title={title} paths={paths} />
        </div>
      </CardHeader>
      <CardContent
        className={`grid grid-cols-1 gap-4 ${cols === 2 ? "md:grid-cols-2" : cols === 3 ? "md:grid-cols-3" : ""}`}
      >
        {children}
      </CardContent>
    </Card>
  );
}

/* ── Presets ───────────────────────────────────────────────────────────── */

const PALETTE_PRESETS: {
  id: string;
  light: Record<string, string>;
  dark: Record<string, string>;
}[] = [
  {
    id: "ocean",
    light: {
      primary: "#2563eb",
      secondary: "#e0e7ff",
      accent: "#0ea5e9",
      muted: "#f1f5f9",
      highlight: "#bfdbfe",
    },
    dark: {
      primary: "#60a5fa",
      secondary: "#1e293b",
      accent: "#38bdf8",
      muted: "#1e293b",
      highlight: "#1e3a8a",
    },
  },
  {
    id: "forest",
    light: {
      primary: "#15803d",
      secondary: "#dcfce7",
      accent: "#65a30d",
      muted: "#f0fdf4",
      highlight: "#bbf7d0",
    },
    dark: {
      primary: "#4ade80",
      secondary: "#14281d",
      accent: "#a3e635",
      muted: "#132017",
      highlight: "#166534",
    },
  },
  {
    id: "sunset",
    light: {
      primary: "#ea580c",
      secondary: "#ffedd5",
      accent: "#e11d48",
      muted: "#fff7ed",
      highlight: "#fed7aa",
    },
    dark: {
      primary: "#fb923c",
      secondary: "#2a1a12",
      accent: "#fb7185",
      muted: "#231711",
      highlight: "#9a3412",
    },
  },
  {
    id: "grape",
    light: {
      primary: "#7c3aed",
      secondary: "#ede9fe",
      accent: "#db2777",
      muted: "#faf5ff",
      highlight: "#ddd6fe",
    },
    dark: {
      primary: "#a78bfa",
      secondary: "#221a33",
      accent: "#f472b6",
      muted: "#1d1729",
      highlight: "#5b21b6",
    },
  },
  {
    id: "graphite",
    light: {
      primary: "#18181b",
      secondary: "#f4f4f5",
      accent: "#3f3f46",
      muted: "#fafafa",
      highlight: "#e4e4e7",
    },
    dark: {
      primary: "#fafafa",
      secondary: "#27272a",
      accent: "#a1a1aa",
      muted: "#18181b",
      highlight: "#3f3f46",
    },
  },
  {
    id: "teal",
    light: {
      primary: "#0f766e",
      secondary: "#ccfbf1",
      accent: "#0891b2",
      muted: "#f0fdfa",
      highlight: "#99f6e4",
    },
    dark: {
      primary: "#2dd4bf",
      secondary: "#112826",
      accent: "#22d3ee",
      muted: "#0f1f1e",
      highlight: "#115e59",
    },
  },
];

const FLAT_PRESETS = [
  "#ffffff",
  "#f8fafc",
  "#f5f5f4",
  "#fefce8",
  "#ecfeff",
  "#0f172a",
  "#111827",
  "#18181b",
  "#1e1b4b",
  "#022c22",
];
const GRADIENT_PRESETS: { angle: number; stops: string[] }[] = [
  { angle: 135, stops: ["#667eea", "#764ba2"] },
  { angle: 135, stops: ["#f093fb", "#f5576c"] },
  { angle: 135, stops: ["#4facfe", "#00f2fe"] },
  { angle: 135, stops: ["#43e97b", "#38f9d7"] },
  { angle: 135, stops: ["#fa709a", "#fee140"] },
  { angle: 160, stops: ["#0f172a", "#1e3a8a"] },
  { angle: 160, stops: ["#18181b", "#3f3f46"] },
  { angle: 120, stops: ["#fdfbfb", "#ebedee"] },
  { angle: 120, stops: ["#e0c3fc", "#8ec5fc"] },
  { angle: 120, stops: ["#fccb90", "#d57eeb"] },
  { angle: 180, stops: ["#a1c4fd", "#c2e9fb"] },
  { angle: 135, stops: ["#134e5e", "#71b280"] },
];
const ANIMATED_PRESETS: { stops: string[]; speed: number }[] = [
  { stops: ["#ee7752", "#e73c7e", "#23a6d5", "#23d5ab"], speed: 5 },
  { stops: ["#667eea", "#764ba2", "#6b8dd6", "#8e37d7"], speed: 5 },
  { stops: ["#0f172a", "#1e3a8a", "#312e81", "#0f172a"], speed: 5 },
  { stops: ["#a1c4fd", "#c2e9fb", "#e0c3fc", "#8ec5fc"], speed: 5 },
  { stops: ["#43e97b", "#38f9d7", "#4facfe", "#43e97b"], speed: 5 },
  { stops: ["#fdfbfb", "#ebedee", "#f5f7fa", "#e4e9f2"], speed: 5 },
];
const BLEND_MODES = [
  "normal",
  "multiply",
  "screen",
  "overlay",
  "soft-light",
  "darken",
  "lighten",
  "color",
];

function Swatch({
  style,
  selected,
  onClick,
  label,
  className,
}: {
  style: CSSProperties;
  selected?: boolean;
  onClick: () => void;
  label: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "h-12 w-16 rounded-control border-2 bg-center transition hover:scale-105",
        selected ? "border-primary ring-2 ring-primary/25" : "border-[var(--control-border)]",
        className,
      )}
      style={style}
    />
  );
}

/** `a:b;c:d;` → React style, for the small background preview. */
function styleFromDecls(decls: string): CSSProperties {
  const out: Record<string, string> = {};
  for (const part of decls.split(/;(?![^(]*\))/)) {
    const i = part.indexOf(":");
    if (i < 1) continue;
    const prop = part
      .slice(0, i)
      .trim()
      .replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
    if (prop === "animation") continue;
    out[prop] = part.slice(i + 1).trim();
  }
  return out as CSSProperties;
}

/** Flat, gradient, animated gradient, pattern or image, with presets and upload. */
function BackgroundEditor({ path, slot }: { path: string; slot: string }) {
  const { t } = useTranslation("settings");
  const ctx = useDesignCtx();
  const [raw, set] = useDesignField<Background>(p(path));
  const bg: Background = raw ?? {};
  const type: BackgroundType = bg.type ?? "flat";
  const patch = (next: Partial<Background>) => set({ ...bg, ...next });
  const types: BackgroundType[] = ["flat", "gradient", "animated", "pattern", "image"];
  const stops = bg.gradient?.stops ?? [];
  const stopCount = Math.max(2, Math.min(4, stops.length + (stops.length < 4 ? 1 : 0)));
  const imageAspect =
    slot === "header" || slot === "footer" || slot === "announcement" ? "panoramic" : "portrait";
  const B = (k: string, o?: Record<string, unknown>) => t(`${K}.bg.${k}`, o);
  const selectField = (
    label: string,
    value: string,
    options: { value: string; label: string }[],
    onChange: (v: string) => void,
  ) => (
    <Field label={label}>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );

  return (
    <div className="space-y-4 md:col-span-full">
      <Tabs value={type} onValueChange={(v) => patch({ type: v as BackgroundType })}>
        <TabsList>
          {types.map((x) => (
            <TabsTrigger key={x} value={x}>
              {B(`types.${x}`)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {type === "flat" && (
        <>
          <div className="flex flex-wrap gap-2">
            {FLAT_PRESETS.map((c) => (
              <Swatch
                key={c}
                label={c}
                style={{ background: c }}
                selected={bg.color === c}
                onClick={() => patch({ color: c })}
              />
            ))}
          </div>
          <ColorField
            label={B("color")}
            value={bg.color ?? ""}
            onChange={(v) => patch({ color: v })}
          />
        </>
      )}

      {(type === "gradient" || type === "animated") && (
        <>
          <div className="flex flex-wrap gap-2">
            {(type === "gradient" ? GRADIENT_PRESETS : ANIMATED_PRESETS).map((g, i) => {
              const angle = "angle" in g ? g.angle : 135;
              return (
                <Swatch
                  key={i}
                  label={g.stops.join(" → ")}
                  style={{ background: `linear-gradient(${angle}deg,${g.stops.join(",")})` }}
                  selected={stops.join() === g.stops.join()}
                  onClick={() =>
                    patch({
                      gradient: { kind: "linear", angle, stops: g.stops },
                      ...("speed" in g ? { speed: g.speed } : {}),
                    })
                  }
                />
              );
            })}
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {Array.from({ length: stopCount }, (_, i) => (
              <ColorField
                key={i}
                label={B("stop", { n: i + 1 })}
                value={stops[i] ?? ""}
                onChange={(v) => {
                  const next = [...stops];
                  next[i] = v;
                  patch({ gradient: { ...bg.gradient, stops: next.filter((s, j) => s || j < 2) } });
                }}
              />
            ))}
          </div>
          <div
            className={`grid grid-cols-1 gap-4 ${type === "animated" ? "md:grid-cols-3" : "md:grid-cols-2"}`}
          >
            {selectField(
              B("kind"),
              bg.gradient?.kind ?? "linear",
              [
                { value: "linear", label: B("linear") },
                { value: "radial", label: B("radial") },
              ],
              (v) => patch({ gradient: { ...bg.gradient, kind: v as "linear" | "radial" } }),
            )}
            <SliderField
              label={B("angle")}
              value={bg.gradient?.angle ?? 135}
              min={0}
              max={360}
              step={5}
              unit="°"
              onChange={(v) => patch({ gradient: { ...bg.gradient, angle: v } })}
            />
            {type === "animated" && (
              <SliderField
                label={B("speed")}
                value={bg.speed ?? 5}
                min={1}
                max={60}
                unit="s"
                onChange={(v) => patch({ speed: v })}
              />
            )}
          </div>
          {type === "animated" && (
            <p className="text-xs text-muted-foreground">{B("reducedMotion")}</p>
          )}
        </>
      )}

      {type === "pattern" && (
        <>
          <div className="flex flex-wrap gap-2">
            {PATTERN_PRESETS.map((id) => (
              <Swatch
                key={id}
                label={B(`patterns.${id}`)}
                style={{
                  backgroundColor: bg.color || "#ffffff",
                  backgroundImage: `url("${patternDataUri(id, bg.patternColor || "#000000", 0.35)}")`,
                }}
                selected={bg.pattern === id}
                onClick={() => patch({ pattern: id })}
              />
            ))}
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <ColorField
              label={B("baseColor")}
              value={bg.color ?? ""}
              onChange={(v) => patch({ color: v })}
            />
            <ColorField
              label={B("patternColor")}
              value={bg.patternColor ?? ""}
              onChange={(v) => patch({ patternColor: v })}
            />
            <SliderField
              label={B("scale")}
              value={bg.patternScale ?? 20}
              min={8}
              max={120}
              step={2}
              unit="px"
              onChange={(v) => patch({ patternScale: v })}
            />
            <SliderField
              label={B("opacity")}
              value={bg.patternOpacity ?? 12}
              min={2}
              max={100}
              unit="%"
              onChange={(v) => patch({ patternOpacity: v })}
            />
          </div>
          {ctx.scope && (
            <ImageDropUpload
              label={B("uploadPattern")}
              value={PATTERN_PRESETS.includes(bg.pattern ?? "") ? "" : (bg.pattern ?? "")}
              onChange={(url) => patch({ pattern: url || undefined })}
              scope={ctx.scope}
              slot={`theme-pattern-${slot}`}
              hint={B("uploadHint")}
            />
          )}
        </>
      )}

      {type === "image" && (
        <>
          <div
            className={
              imageAspect === "panoramic"
                ? "grid grid-cols-2 gap-2.5 sm:grid-cols-3"
                : "flex flex-wrap gap-2.5"
            }
          >
            {IMAGE_PRESETS.map((id) => (
              <Swatch
                key={id}
                label={B(`images.${id}`)}
                className={
                  imageAspect === "panoramic"
                    ? "h-14 w-full rounded-[10px]"
                    : "h-28 w-[72px] rounded-[10px]"
                }
                style={{
                  backgroundImage: `url("${imageSource(`preset:${id}`, imageAspect)}")`,
                  backgroundSize: "cover",
                  backgroundPosition: "center",
                }}
                selected={bg.image === `preset:${id}`}
                onClick={() => patch({ image: `preset:${id}` })}
              />
            ))}
          </div>
          {ctx.scope && (
            <ImageDropUpload
              label={B("uploadImage")}
              value={bg.image?.startsWith("preset:") ? "" : (bg.image ?? "")}
              onChange={(url) => patch({ image: url || undefined })}
              scope={ctx.scope}
              slot={`theme-image-${slot}`}
              hint={B("uploadHint")}
            />
          )}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {selectField(
              B("fit"),
              bg.fit ?? "cover",
              (["cover", "contain", "repeat"] as const).map((f) => ({
                value: f,
                label: B(`fits.${f}`),
              })),
              (v) => patch({ fit: v as Background["fit"] }),
            )}
            <ColorField
              label={B("baseColor")}
              value={bg.color ?? ""}
              onChange={(v) => patch({ color: v })}
            />
          </div>
        </>
      )}

      {(type === "pattern" || type === "image") && (
        <div className="space-y-3 rounded-control border p-3">
          <p className="text-sm font-medium">{B("blendTitle")}</p>
          <p className="text-xs text-muted-foreground">{B("blendHint")}</p>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <ColorField
              label={B("blendColor")}
              value={bg.blend?.color ?? ""}
              onChange={(v) => patch({ blend: { ...bg.blend, color: v } })}
            />
            <SliderField
              label={B("blendOpacity")}
              value={bg.blend?.opacity ?? 40}
              min={0}
              max={100}
              unit="%"
              onChange={(v) => patch({ blend: { ...bg.blend, opacity: v } })}
            />
            {selectField(
              B("blendMode"),
              bg.blend?.mode ?? "normal",
              BLEND_MODES.map((m) => ({ value: m, label: m })),
              (v) => patch({ blend: { ...bg.blend, mode: v } }),
            )}
          </div>
        </div>
      )}

      <div className="flex items-center gap-3">
        <div
          className="h-16 flex-1 rounded-control border"
          style={styleFromDecls(backgroundDeclarations(bg, imageAspect))}
          aria-hidden
        />
        <Button type="button" variant="outline" size="sm" onClick={() => set(undefined)}>
          {t(`${K}.reset`)}
        </Button>
      </div>
    </div>
  );
}

function FontEditor({ path, sizes = true }: { path: string; sizes?: boolean }) {
  const { t } = useTranslation("settings");
  const [family, setFamily] = useDesignField<string>([...p(path), "family"]);
  const [weight, setWeight] = useDesignField<string>([...p(path), "weight"]);
  const L = (k: string) => t(`${K}.font.${k}`);
  return (
    <>
      <div className="md:col-span-full">
        <GoogleFontField
          label={L("family")}
          family={family ?? ""}
          weight={weight ?? ""}
          onFamilyChange={(v) => setFamily(v)}
          onWeightChange={(v) => setWeight(v)}
        />
      </div>
      {sizes ? (
        <>
          <DLength
            path={`${path}.sizeSm`}
            label={L("sizeSm")}
            presets={["11px", "12px", "12.5px", "13px", "13.5px", "14px", "15px"]}
            placeholder="13px"
            dropdown
          />
          <DLength
            path={`${path}.sizeBase`}
            label={L("sizeBase")}
            presets={["13px", "14px", "14.5px", "15px", "16px", "17px", "18px"]}
            placeholder="14px"
            dropdown
          />
          <DLength
            path={`${path}.sizeLg`}
            label={L("sizeLg")}
            presets={["16px", "17px", "18px", "20px", "22px", "24px", "28px", "32px"]}
            placeholder="18px"
            dropdown
          />
          <DLength
            path={`${path}.sizeUpper`}
            label={L("sizeUpper")}
            presets={["9.5px", "10px", "10.5px", "11px", "11.5px", "12px", "13px"]}
            placeholder="11px"
            dropdown
          />
        </>
      ) : (
        <DLength
          path={`${path}.sizeBase`}
          label={L("sizeBase")}
          presets={["11px", "12px", "12.5px", "13px", "13.5px", "14px", "15px"]}
          placeholder="13px"
          dropdown
        />
      )}
      <DLength
        path={`${path}.letterSpacing`}
        label={L("letterSpacing")}
        presets={["-0.03em", "-0.02em", "-0.01em", "0", "0.01em", "0.02em", "0.04em", "0.06em"]}
        placeholder="0"
        dropdown
      />
      <DLength
        path={`${path}.lineHeight`}
        label={L("lineHeight")}
        presets={["1.15", "1.25", "1.35", "1.45", "1.5", "1.6", "1.7", "1.85"]}
        placeholder="1.5"
        dropdown
      />
    </>
  );
}

function ShadowSelect({ path, label }: { path: string; label: string }) {
  const { t } = useTranslation("settings");
  return (
    <DSelect
      path={path}
      label={label}
      options={Object.keys(SHADOW_PRESETS).map((k) => ({
        value: k,
        label: t(`${K}.shadows.${k}`),
      }))}
    />
  );
}

function OverlayFields({ path, backdrop }: { path: string; backdrop: boolean }) {
  const { t } = useTranslation("settings");
  const L = (k: string) => t(`${K}.overlay.${k}`);
  return (
    <>
      <DColor path={`${path}.background`} label={L("background")} />
      <DColor path={`${path}.text`} label={L("text")} />
      <DColor path={`${path}.borderColor`} label={L("borderColor")} />
      <DLength
        path={`${path}.borderWidth`}
        label={L("borderWidth")}
        presets={["0", "1px", "1.5px", "2px", "3px", "4px"]}
      />
      <DLength
        path={`${path}.radius`}
        label={L("radius")}
        presets={["0", "4px", "8px", "12px", "16px", "20px", "24px"]}
      />
      <ShadowSelect path={`${path}.shadow`} label={L("shadow")} />
      {backdrop && (
        <>
          <DColor path={`${path}.backdropColor`} label={L("backdropColor")} />
          <DSlider
            path={`${path}.backdropOpacity`}
            label={L("backdropOpacity")}
            min={0}
            max={100}
            unit="%"
            fallback={50}
          />
          <DSlider
            path={`${path}.backdropBlur`}
            label={L("backdropBlur")}
            min={0}
            max={20}
            unit="px"
            fallback={0}
          />
        </>
      )}
    </>
  );
}

/* ── Sections ──────────────────────────────────────────────────────────── */

function PaletteSection({ mode, accentSlot }: { mode: "light" | "dark"; accentSlot?: ReactNode }) {
  const { t } = useTranslation("settings");
  const ctx = useDesignCtx();
  const L = (k: string) => t(`${K}.colors.${k}`);
  return (
    <>
      <Section title={L("presetsTitle")} description={L("presetsHint")} cols={1}>
        <div className="flex flex-wrap gap-3">
          {PALETTE_PRESETS.map((preset) => {
            const colors = preset[mode];
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => ctx.update(["colors"], { ...(ctx.values.colors ?? {}), ...colors })}
                className="flex items-center gap-2 rounded-control border px-2.5 py-2 text-sm transition hover:bg-muted/60"
              >
                <span className="flex">
                  {Object.entries(colors).map(([k, c]) => (
                    <span
                      key={k}
                      className="-ml-1 size-5 rounded-full border-2 border-background first:ml-0"
                      style={{ background: c }}
                    />
                  ))}
                </span>
                {t(`${K}.palettes.${preset.id}`)}
              </button>
            );
          })}
        </div>
      </Section>
      {mode === "light" && accentSlot}
      <Section title={L("paletteTitle")} description={L("paletteHint")}>
        {mode === "dark" && (
          <DColor path="colors.primary" label={L("primary")} hint={L("primaryHint")} />
        )}
        {mode === "dark" && (
          <DColor path="colors.accent" label={L("accent")} hint={L("accentHint")} />
        )}
        <DColor path="colors.secondary" label={L("secondary")} hint={L("secondaryHint")} />
        <DColor path="colors.muted" label={L("muted")} hint={L("mutedHint")} />
        <DColor path="colors.highlight" label={L("highlight")} hint={L("highlightHint")} />
        <DSwitch path="colors.autoContrast" label={L("accessible")} hint={L("accessibleHint")} />
      </Section>
    </>
  );
}

function ContrastNote() {
  const { t } = useTranslation("settings");
  const [text] = useDesignField<string>(["colors", "text"]);
  const [bg] = useDesignField<string>(["colors", "background"]);
  const ratio = text && bg ? contrastRatio(text, bg) : null;
  if (ratio == null) return null;
  const pass = ratio >= 4.5;
  return (
    <p className="text-sm md:col-span-full">
      <Badge variant={pass ? "secondary" : "destructive"}>{ratio.toFixed(2)} : 1</Badge>{" "}
      {t(`${K}.colors.${pass ? "contrastPass" : "contrastFail"}`)}
    </p>
  );
}

function AreaSection({ area }: { area: "sidebar" | "header" }) {
  const { t } = useTranslation("settings");
  const L = (k: string) => t(`${K}.area.${k}`);
  const a = area;
  return (
    <>
      <Section
        title={L("backgroundTitle")}
        description={L("backgroundHint")}
        cols={1}
        reset={[`${a}.background`]}
      >
        <BackgroundEditor path={`${a}.background`} slot={a} />
      </Section>
      <Section title={L("textTitle")} cols={3} reset={[`${a}.text`, `${a}.icon`, `${a}.accent`]}>
        <DColor path={`${a}.text`} label={L("text")} hint={L("textHint")} />
        <DColor path={`${a}.icon`} label={L("icon")} />
        <DColor path={`${a}.accent`} label={L("accent")} hint={L("accentHint")} />
      </Section>
      <Section
        title={L("statesTitle")}
        description={L(`statesHint_${a}`)}
        reset={["hoverBg", "hoverText", "activeBg", "activeText"].map((k) => `${a}.${k}`)}
      >
        <DColor path={`${a}.hoverBg`} label={L("hoverBg")} />
        <DColor path={`${a}.hoverText`} label={L("hoverText")} />
        <DColor path={`${a}.activeBg`} label={L("activeBg")} />
        <DColor path={`${a}.activeText`} label={L("activeText")} />
      </Section>
      <Section title={L("borderTitle")} reset={[`${a}.borderColor`, `${a}.borderWidth`]}>
        <DColor
          path={`${a}.borderColor`}
          label={L(area === "sidebar" ? "borderSide" : "borderBottom")}
        />
        <DLength
          path={`${a}.borderWidth`}
          label={L("borderWidth")}
          presets={["0", "1px", "1.5px", "2px", "3px", "4px", "5px"]}
        />
      </Section>
      {area === "sidebar" && (
        <Section
          title={L("sizeTitle")}
          description={L("sidebarWidthHint")}
          cols={2}
          reset={["sidebar.width"]}
        >
          <DLength
            path="sidebar.width"
            label={L("sidebarWidth")}
            presets={[
              "200px",
              "220px",
              "240px",
              "256px",
              "280px",
              "300px",
              "320px",
              "360px",
              "400px",
              "440px",
              "480px",
            ]}
            placeholder="256px"
          />
        </Section>
      )}
      <Section
        title={L("buttonsTitle")}
        description={L("buttonsHint")}
        reset={["buttonBg", "buttonText", "buttonHoverBg", "buttonHoverText"].map(
          (k) => `${a}.${k}`,
        )}
      >
        <DColor path={`${a}.buttonBg`} label={L("buttonBg")} />
        <DColor path={`${a}.buttonText`} label={L("buttonText")} />
        <DColor path={`${a}.buttonHoverBg`} label={L("buttonHoverBg")} />
        <DColor path={`${a}.buttonHoverText`} label={L("buttonHoverText")} />
      </Section>
    </>
  );
}

function FooterSection() {
  const { t } = useTranslation("settings");
  const L = (k: string) => t(`${K}.area.${k}`);
  return (
    <>
      <Section
        title={L("backgroundTitle")}
        description={L("backgroundHint")}
        cols={1}
        reset={["footer.background"]}
      >
        <BackgroundEditor path="footer.background" slot="footer" />
      </Section>
      <Section
        title={L("textTitle")}
        cols={2}
        reset={["footer.text", "footer.icon", "footer.accent", "footer.hoverText"]}
      >
        <DColor path="footer.text" label={L("text")} hint={L("textHint")} />
        <DColor path="footer.icon" label={L("icon")} />
        <DColor path="footer.accent" label={L("accent")} hint={L("accentHint")} />
        <DColor path="footer.hoverText" label={L("hoverText")} />
      </Section>
      <Section title={L("borderTitle")} reset={["footer.borderColor", "footer.borderWidth"]}>
        <DColor path="footer.borderColor" label={L("borderTop")} />
        <DLength
          path="footer.borderWidth"
          label={L("borderWidth")}
          presets={["0", "1px", "1.5px", "2px", "3px", "4px"]}
        />
      </Section>
    </>
  );
}

function AnnouncementSection() {
  const { t } = useTranslation("settings");
  const L = (k: string) => t(`${K}.area.${k}`);
  const A = (k: string) => t(`${K}.announcement.${k}`);
  return (
    <>
      <Section
        title={L("backgroundTitle")}
        description={L("backgroundHint")}
        cols={1}
        reset={["announcement.background"]}
      >
        <BackgroundEditor path="announcement.background" slot="announcement" />
      </Section>
      <Section
        title={A("textIconTitle")}
        description={A("textIconHint")}
        cols={2}
        reset={[
          "announcement.text",
          "announcement.bodyText",
          "announcement.icon",
          "announcement.iconBg",
        ]}
      >
        <DColor path="announcement.text" label={A("titleText")} hint={L("textHint")} />
        <DColor path="announcement.bodyText" label={A("bodyText")} />
        <DColor path="announcement.icon" label={L("icon")} />
        <DColor path="announcement.iconBg" label={A("iconBg")} />
      </Section>
      <Section
        title={A("ctaTitle")}
        description={A("ctaHint")}
        cols={3}
        reset={[
          "announcement.ctaStyle",
          "announcement.linkColor",
          "announcement.linkHoverColor",
          "announcement.buttonBg",
          "announcement.buttonText",
          "announcement.buttonHoverBg",
          "announcement.buttonHoverText",
        ]}
      >
        <DSelect
          path="announcement.ctaStyle"
          label={A("ctaStyle")}
          options={["auto", "link", "button", "pill"].map((v) => ({
            value: v,
            label: A(`ctaStyles.${v}`),
          }))}
        />
        <DColor path="announcement.linkColor" label={A("linkColor")} />
        <DColor path="announcement.linkHoverColor" label={A("linkHoverColor")} />
        <DColor path="announcement.buttonBg" label={L("buttonBg")} />
        <DColor path="announcement.buttonText" label={L("buttonText")} />
        <DColor path="announcement.buttonHoverBg" label={L("buttonHoverBg")} />
        <DColor path="announcement.buttonHoverText" label={L("buttonHoverText")} />
      </Section>
      <Section
        title={A("dismissTitle")}
        cols={3}
        reset={[
          "announcement.dismissColor",
          "announcement.dismissHoverBg",
          "announcement.dismissHoverColor",
        ]}
      >
        <DColor path="announcement.dismissColor" label={A("dismissColor")} />
        <DColor path="announcement.dismissHoverBg" label={A("dismissHoverBg")} />
        <DColor path="announcement.dismissHoverColor" label={A("dismissHoverColor")} />
      </Section>
      <Section
        title={A("shapeTitle")}
        cols={2}
        reset={[
          "announcement.borderColor",
          "announcement.borderWidth",
          "announcement.paddingX",
          "announcement.paddingY",
        ]}
      >
        <DColor path="announcement.borderColor" label={L("borderBottom")} />
        <DLength
          path="announcement.borderWidth"
          label={L("borderWidth")}
          presets={["0", "1px", "1.5px", "2px", "3px", "4px"]}
        />
        <DLength
          path="announcement.paddingX"
          label={A("paddingX")}
          presets={["8px", "12px", "16px", "24px", "32px", "48px", "64px"]}
        />
        <DLength
          path="announcement.paddingY"
          label={A("paddingY")}
          presets={["4px", "8px", "12px", "16px", "24px", "32px"]}
        />
      </Section>
    </>
  );
}

const PANEL_RADIUS_PRESETS = ["0", "4px", "8px", "12px", "16px", "24px", "32px", "44px", "48px"];
const CARD_RADIUS_PRESETS = ["0", "4px", "8px", "12px", "16px", "24px", "32px"];
const UTILITY_SHAPE_COMPONENTS = ["input", "textarea", "badge"] as const;
const DROPDOWN_PANEL_RADIUS_PRESETS = [
  "0",
  "4px",
  "6px",
  "8px",
  "10px",
  "12px",
  "16px",
  "20px",
  "24px",
];
const MENU_ITEM_RADIUS_PRESETS = ["0", "4px", "6px", "8px", "10px", "12px", "16px", "24px", "32px"];
const CONTROL_RADIUS_PRESETS = ["0", "4px", "6px", "8px", "10px", "12px", "16px", "9999px"];

const BUTTON_TEXT_SIZE_DEFAULTS: Record<
  ButtonSizeKey,
  { height: string; paddingX: string; fontSize: string; radius: string }
> = {
  xs: { height: "24px", paddingX: "8px", fontSize: "12px", radius: "4px" },
  sm: { height: "32px", paddingX: "16px", fontSize: "13px", radius: "6px" },
  md: { height: "36px", paddingX: "20px", fontSize: "14px", radius: "6px" },
  default: { height: "40px", paddingX: "20px", fontSize: "14px", radius: "8px" },
  lg: { height: "52px", paddingX: "28px", fontSize: "15px", radius: "8px" },
  xl: { height: "52px", paddingX: "28px", fontSize: "15px", radius: "10px" },
};

const BUTTON_ICON_SIZE_DEFAULTS: Record<
  ButtonIconSizeKey,
  { size: string; iconSize: string; radius: string }
> = {
  iconXS: { size: "28px", iconSize: "14px", radius: "9999px" },
  iconSM: { size: "32px", iconSize: "16px", radius: "9999px" },
  icon: { size: "40px", iconSize: "16px", radius: "9999px" },
  iconMD: { size: "44px", iconSize: "18px", radius: "9999px" },
  iconLG: { size: "52px", iconSize: "20px", radius: "9999px" },
};

function ButtonsSection() {
  const { t } = useTranslation("settings");
  const B = (k: string) => t(`${K}.buttons.${k}`);
  return (
    <>
      <Section
        title={B("primaryTitle")}
        cols={3}
        reset={["buttons.primaryBg", "buttons.primaryText", "buttons.primaryHoverBg"]}
      >
        <DColor path="buttons.primaryBg" label={B("primaryBg")} />
        <DColor path="buttons.primaryText" label={B("primaryText")} />
        <DColor path="buttons.primaryHoverBg" label={B("primaryHoverBg")} />
      </Section>
      <Section
        title={B("secondaryTitle")}
        cols={2}
        reset={[
          "buttons.secondaryBg",
          "buttons.secondaryText",
          "buttons.secondaryBorder",
          "buttons.secondaryHoverBg",
        ]}
      >
        <DColor path="buttons.secondaryBg" label={B("secondaryBg")} />
        <DColor path="buttons.secondaryText" label={B("secondaryText")} />
        <DColor path="buttons.secondaryBorder" label={B("secondaryBorder")} />
        <DColor path="buttons.secondaryHoverBg" label={B("secondaryHoverBg")} />
      </Section>
      <Section
        title={B("lightTitle")}
        cols={2}
        reset={[
          "buttons.lightBg",
          "buttons.lightText",
          "buttons.lightBorder",
          "buttons.lightHoverBg",
        ]}
      >
        <DColor path="buttons.lightBg" label={B("lightBg")} />
        <DColor path="buttons.lightText" label={B("lightText")} />
        <DColor path="buttons.lightBorder" label={B("lightBorder")} />
        <DColor path="buttons.lightHoverBg" label={B("lightHoverBg")} />
      </Section>
      <Section
        title={B("ghostTitle")}
        cols={3}
        reset={["buttons.ghostText", "buttons.ghostHoverBg", "buttons.ghostHoverText"]}
      >
        <DColor path="buttons.ghostText" label={B("ghostText")} />
        <DColor path="buttons.ghostHoverBg" label={B("ghostHoverBg")} />
        <DColor path="buttons.ghostHoverText" label={B("ghostHoverText")} />
      </Section>
      <Section
        title={B("dangerTitle")}
        cols={3}
        reset={["buttons.dangerBg", "buttons.dangerText", "buttons.dangerHoverBg"]}
      >
        <DColor path="buttons.dangerBg" label={B("dangerBg")} />
        <DColor path="buttons.dangerText" label={B("dangerText")} />
        <DColor path="buttons.dangerHoverBg" label={B("dangerHoverBg")} />
      </Section>
      <Section
        title={B("sizingTitle")}
        description={B("sizingHint")}
        cols={3}
        reset={[
          "buttons.fontWeight",
          "buttons.borderWidth",
          "utilities.radius.button",
          "buttons.iconRadius",
          "utilities.shadow.button",
        ]}
      >
        <DLength
          path="buttons.fontWeight"
          label={B("fontWeight")}
          presets={["400", "500", "600", "700"]}
          dropdown
        />
        <DLength
          path="buttons.borderWidth"
          label={B("borderWidth")}
          presets={["0", "1px", "1.5px", "2px"]}
        />
        <DLength
          path="utilities.radius.button"
          label={B("radius")}
          presets={CONTROL_RADIUS_PRESETS}
        />
        <DLength
          path="buttons.iconRadius"
          label={B("iconRadius")}
          presets={CONTROL_RADIUS_PRESETS}
          placeholder="9999px"
        />
        <ShadowSelect path="utilities.shadow.button" label={B("shadow")} />
      </Section>
      <Section
        title={B("textSizesTitle")}
        description={B("textSizesHint")}
        cols={1}
        reset={["buttons.sizes", "buttons.height", "buttons.paddingX", "buttons.fontSize"]}
      >
        <div className="space-y-3">
          {BUTTON_TEXT_SIZES.map((sz) => {
            const def = BUTTON_TEXT_SIZE_DEFAULTS[sz];
            return (
              <div
                key={sz}
                className="space-y-2 rounded-control border border-[var(--hairline)] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase text-foreground">
                    {B(`sizeLabels.${sz}`)}
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {def.height} · px {def.paddingX} · {def.fontSize} · r {def.radius}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <DLength
                    path={`buttons.sizes.${sz}.height`}
                    label={B("height")}
                    presets={["24px", "28px", "32px", "36px", "40px", "44px", "52px", "56px"]}
                    placeholder={def.height}
                  />
                  <DLength
                    path={`buttons.sizes.${sz}.paddingX`}
                    label={B("paddingX")}
                    presets={["8px", "12px", "16px", "20px", "24px", "28px", "32px"]}
                    placeholder={def.paddingX}
                  />
                  <DLength
                    path={`buttons.sizes.${sz}.fontSize`}
                    label={B("fontSize")}
                    presets={["11px", "12px", "13px", "14px", "15px", "16px"]}
                    placeholder={def.fontSize}
                  />
                  <DLength
                    path={`buttons.sizes.${sz}.radius`}
                    label={B("radius")}
                    presets={CONTROL_RADIUS_PRESETS}
                    placeholder={def.radius}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Section>
      <Section
        title={B("iconSizesTitle")}
        description={B("iconSizesHint")}
        cols={1}
        reset={["buttons.iconSizes"]}
      >
        <div className="space-y-3">
          {BUTTON_ICON_SIZES.map((isz) => {
            const def = BUTTON_ICON_SIZE_DEFAULTS[isz];
            return (
              <div
                key={isz}
                className="space-y-2 rounded-control border border-[var(--hairline)] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase text-foreground">
                    {B(`sizeLabels.${isz}`)}
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {def.size} × {def.size} · icon {def.iconSize}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <DLength
                    path={`buttons.iconSizes.${isz}.size`}
                    label={B("boxSize")}
                    presets={["24px", "28px", "32px", "36px", "40px", "44px", "52px"]}
                    placeholder={def.size}
                  />
                  <DLength
                    path={`buttons.iconSizes.${isz}.iconSize`}
                    label={B("iconSize")}
                    presets={["12px", "14px", "16px", "18px", "20px", "24px"]}
                    placeholder={def.iconSize}
                  />
                  <DLength
                    path={`buttons.iconSizes.${isz}.radius`}
                    label={B("radius")}
                    presets={CONTROL_RADIUS_PRESETS}
                    placeholder={def.radius}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Section>
    </>
  );
}

function DropdownsSection() {
  const { t } = useTranslation("settings");
  const L = (k: string) => t(`${K}.dropdowns.${k}`);
  return (
    <>
      <Section
        title={L("panelTitle")}
        cols={3}
        reset={[
          "dropdown.background",
          "dropdown.text",
          "dropdown.borderColor",
          "dropdown.borderWidth",
          "dropdown.padding",
          "utilities.radius.dropdown",
          "utilities.shadow.dropdown",
        ]}
      >
        <DColor path="dropdown.background" label={L("background")} />
        <DColor path="dropdown.text" label={L("text")} />
        <DColor path="dropdown.borderColor" label={L("borderColor")} />
        <DLength
          path="dropdown.borderWidth"
          label={L("borderWidth")}
          presets={["0", "1px", "1.5px", "2px"]}
        />
        <DLength
          path="dropdown.padding"
          label={L("padding")}
          presets={["2px", "4px", "6px", "8px", "12px"]}
        />
        <DLength
          path="utilities.radius.dropdown"
          label={L("radius")}
          presets={DROPDOWN_PANEL_RADIUS_PRESETS}
        />
        <ShadowSelect path="utilities.shadow.dropdown" label={L("shadow")} />
      </Section>
      <Section
        title={L("itemsTitle")}
        cols={2}
        reset={[
          "dropdown.itemHoverBg",
          "dropdown.itemHoverText",
          "dropdown.itemRadius",
          "dropdown.itemFontSize",
        ]}
      >
        <DColor path="dropdown.itemHoverBg" label={L("itemHoverBg")} />
        <DColor path="dropdown.itemHoverText" label={L("itemHoverText")} />
        <DLength
          path="dropdown.itemRadius"
          label={L("itemRadius")}
          presets={MENU_ITEM_RADIUS_PRESETS}
        />
        <DLength
          path="dropdown.itemFontSize"
          label={L("itemFontSize")}
          presets={["12px", "13px", "14px", "15px", "16px"]}
        />
      </Section>
    </>
  );
}

function SelectsSection() {
  const { t } = useTranslation("settings");
  const L = (k: string) => t(`${K}.selects.${k}`);
  return (
    <>
      <Section
        title={L("triggerTitle")}
        cols={3}
        reset={["select.background", "select.text", "select.placeholderColor"]}
      >
        <DColor path="select.background" label={L("background")} />
        <DColor path="select.text" label={L("text")} />
        <DColor path="select.placeholderColor" label={L("placeholderColor")} />
      </Section>
      <Section
        title={L("borderStatesTitle")}
        cols={3}
        reset={[
          "select.borderColor",
          "select.borderWidth",
          "select.hoverBg",
          "select.hoverBorderColor",
          "select.iconColor",
        ]}
      >
        <DColor path="select.borderColor" label={L("borderColor")} />
        <DLength
          path="select.borderWidth"
          label={L("borderWidth")}
          presets={["0", "1px", "1.5px", "2px"]}
        />
        <DColor path="select.hoverBg" label={L("hoverBg")} />
        <DColor path="select.hoverBorderColor" label={L("hoverBorderColor")} />
        <DColor path="select.iconColor" label={L("iconColor")} />
      </Section>
      <Section
        title={L("sizingTitle")}
        cols={3}
        reset={[
          "select.height",
          "select.paddingX",
          "select.fontSize",
          "utilities.radius.select",
          "utilities.shadow.select",
        ]}
      >
        <DLength
          path="select.height"
          label={L("height")}
          presets={["32px", "36px", "40px", "44px", "48px"]}
        />
        <DLength
          path="select.paddingX"
          label={L("paddingX")}
          presets={["8px", "12px", "14px", "16px", "20px"]}
        />
        <DLength
          path="select.fontSize"
          label={L("fontSize")}
          presets={["12px", "13px", "14px", "15px", "16px"]}
        />
        <DLength
          path="utilities.radius.select"
          label={L("radius")}
          presets={CONTROL_RADIUS_PRESETS}
        />
        <ShadowSelect path="utilities.shadow.select" label={L("shadow")} />
      </Section>
    </>
  );
}

function InboxSection() {
  const { t } = useTranslation("settings");
  const { values, update } = useDesignCtx();
  const L = (k: string) => t(`${K}.inbox.${k}`);
  const inbox = values.inbox ?? {};
  const outBg = inbox.outgoingBg || values.colors?.primary || "#0dbf84";
  const outFg = inbox.outgoingText || readableOn(outBg) || "#ffffff";
  const inBg = inbox.incomingBg || "#ffffff";
  const inFg = inbox.incomingText || readableOn(inBg) || "#111827";
  const seenColor = inbox.tickSeenColor || pickReadableSeenTickColor(outBg);
  const unseenColor = inbox.tickUnseenColor || outFg;
  const listSeenColor = inbox.listTickSeenColor || "#0ea5e9";
  const listUnseenColor = inbox.listTickUnseenColor || "var(--muted-foreground)";
  const seenRatio = contrastRatio(outBg, seenColor);

  const optimizeContrast = () => {
    const nextSeen = pickReadableSeenTickColor(outBg);
    const nextUnseen = pickReadableUnseenTickColor(outBg);
    update(["inbox", "tickSeenColor"], nextSeen);
    update(["inbox", "tickUnseenColor"], nextUnseen);
  };

  return (
    <>
      <Section
        title={L("bubblesTitle")}
        description={L("bubblesHint")}
        cols={2}
        reset={["inbox.outgoingBg", "inbox.outgoingText"]}
      >
        <DColor path="inbox.outgoingBg" label={L("outgoingBg")} />
        <DColor path="inbox.outgoingText" label={L("outgoingText")} />
      </Section>
      <Section
        title={L("incomingBubblesTitle")}
        description={L("incomingBubblesHint")}
        cols={2}
        reset={["inbox.incomingBg", "inbox.incomingText"]}
      >
        <DColor path="inbox.incomingBg" label={L("incomingBg")} />
        <DColor path="inbox.incomingText" label={L("incomingText")} />
      </Section>
      <Section
        title={L("ticksTitle")}
        description={L("ticksHint")}
        cols={2}
        reset={[
          "inbox.tickSeenColor",
          "inbox.tickUnseenColor",
          "inbox.listTickSeenColor",
          "inbox.listTickUnseenColor",
        ]}
      >
        <DColor path="inbox.tickSeenColor" label={L("tickSeenColor")} />
        <DColor path="inbox.tickUnseenColor" label={L("tickUnseenColor")} />
        <DColor path="inbox.listTickSeenColor" label={L("listTickSeenColor")} />
        <DColor path="inbox.listTickUnseenColor" label={L("listTickUnseenColor")} />
        <div className="md:col-span-full rounded-xl border bg-muted/30 p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>{L("previewLabel")}</span>
              {seenRatio != null && (
                <Badge
                  variant={seenRatio >= 4.2 ? "secondary" : "destructive"}
                  className="text-[11px]"
                >
                  {L("contrastLabel")}: {seenRatio.toFixed(1)}:1
                </Badge>
              )}
            </div>
            <Button type="button" size="sm" variant="outline" onClick={optimizeContrast}>
              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
              {L("optimizeContrast")}
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 rounded-lg border bg-background p-2.5">
              <div className="text-[11px] font-medium text-muted-foreground">
                {L("bubblePreviewTitle")}
              </div>
              <div className="flex flex-col gap-1.5">
                <div
                  className="max-w-[85%] self-start rounded-[8px] border border-border/50 px-3 py-1.5 text-xs"
                  style={{ backgroundColor: inBg, color: inFg }}
                >
                  <div>{L("sampleMessageIncoming")}</div>
                  <div className="mt-0.5 text-[10px] opacity-75">{"10:20 PM"}</div>
                </div>
                <div
                  className="max-w-[85%] self-end rounded-[8px] px-3 py-1.5 text-xs"
                  style={{ backgroundColor: outBg, color: outFg }}
                >
                  <div>{L("sampleMessageUnseen")}</div>
                  <div className="mt-0.5 flex items-center gap-1 text-[10px] opacity-85">
                    <span>10:23 PM</span>
                    <CheckCheck className="h-3 w-3" style={{ color: unseenColor }} />
                  </div>
                </div>
                <div
                  className="max-w-full rounded-[8px] px-3 py-1.5 text-xs"
                  style={{ backgroundColor: outBg, color: outFg }}
                >
                  <div>{L("sampleMessageSeen")}</div>
                  <div className="mt-0.5 flex items-center gap-1 text-[10px] opacity-85">
                    <span>10:34 PM</span>
                    <CheckCheck className="h-3 w-3" style={{ color: seenColor }} />
                  </div>
                </div>
              </div>
            </div>
            <div className="space-y-1.5 rounded-lg border bg-background p-2.5">
              <div className="text-[11px] font-medium text-muted-foreground">
                {L("listPreviewTitle")}
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between rounded-md border bg-card px-2.5 py-1.5 text-xs">
                  <span className="truncate font-medium">{L("sampleContactSeen")}</span>
                  <CheckCheck className="h-3.5 w-3.5 shrink-0" style={{ color: listSeenColor }} />
                </div>
                <div className="flex items-center justify-between rounded-md border bg-card px-2.5 py-1.5 text-xs">
                  <span className="truncate font-medium">{L("sampleContactUnseen")}</span>
                  <CheckCheck className="h-3.5 w-3.5 shrink-0" style={{ color: listUnseenColor }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </Section>
    </>
  );
}

function LinkFamily() {
  const { t } = useTranslation("settings");
  const [family, set] = useDesignField<string>(["typography", "link", "family"]);
  const [weight, setWeight] = useDesignField<string>(["typography", "link", "weight"]);
  return (
    <div className="md:col-span-full">
      <GoogleFontField
        label={t(`${K}.link.family`)}
        family={family ?? ""}
        weight={weight ?? ""}
        onFamilyChange={(v) => set(v)}
        onWeightChange={(v) => setWeight(v)}
      />
    </div>
  );
}

/** Values each section owns, for "Reset this section". */
const SECTION_PATHS: Record<DesignSectionKey, string[][]> = {
  general: [],
  preview: [],
  palette: ["primary", "secondary", "accent", "muted", "highlight", "autoContrast"].map((k) => [
    "colors",
    k,
  ]),
  text: [
    ["colors", "text"],
    ["colors", "textMuted"],
  ],
  borders: [
    ["colors", "border"],
    ["colors", "borderSecondary"],
  ],
  background: [["colors", "background"]],
  contrast: [],
  body: [["typography", "body"]],
  heading: [["typography", "heading"]],
  mono: [["typography", "mono"]],
  links: [["typography", "link"]],
  sidebar: [["sidebar"]],
  header: [["header"]],
  content: [["content"]],
  footer: [["footer"]],
  cards: [["card"], ["utilities", "radius", "card"], ["utilities", "shadow", "card"]],
  buttons: [["buttons"], ["utilities", "radius", "button"], ["utilities", "shadow", "button"]],
  tabs: [
    ["utilities", "tabs"],
    ["utilities", "radius", "tabs"],
    ["utilities", "shadow", "tabs"],
  ],
  dropdowns: [
    ["dropdown"],
    ["utilities", "radius", "dropdown"],
    ["utilities", "shadow", "dropdown"],
  ],
  selects: [["select"], ["utilities", "radius", "select"], ["utilities", "shadow", "select"]],
  inbox: [["inbox"]],
  radius: ["base", "input", "textarea", "badge"].map((k) => ["utilities", "radius", k]),
  shadows: ["input", "textarea", "badge"].map((k) => ["utilities", "shadow", k]),
  overlays: [
    ["utilities", "dialog"],
    ["utilities", "drawer"],
    ["utilities", "toast"],
  ],
  behaviour: ["focus", "motion", "density", "scrollbar", "disabledOpacity", "iconStroke"].map(
    (k) => ["utilities", k],
  ),
  extras: [
    ["utilities", "tooltip"],
    ["utilities", "table"],
  ],
};

function readPath(obj: unknown, path: string[]): unknown {
  let cur = obj;
  for (const key of path)
    cur = cur && typeof cur === "object" ? (cur as Record<string, unknown>)[key] : undefined;
  return cur;
}

/** Built-in colours used when a value is empty, so every pair can be checked. */
const DEFAULT_SURFACE = {
  light: {
    background: "#ffffff",
    text: "#141417",
    muted: "#71717a",
    card: "#ffffff",
    primary: "#0dbf84",
  },
  dark: {
    background: "#111114",
    text: "#f4f4f5",
    muted: "#a1a1aa",
    card: "#1d1d20",
    primary: "#0dbf84",
  },
};

type ContrastPair = {
  key: string;
  fg: string;
  bg: string;
  /** Where "Fix" writes a readable text colour; none when the text is automatic. */
  fixPath?: string[];
};

/** Every text-on-surface pair the design defines, with WCAG ratios. */
function ContrastPanel({ resolved, mode }: { resolved: DesignValues; mode: "light" | "dark" }) {
  const { t } = useTranslation("settings");
  const ctx = useDesignCtx();
  const d = DEFAULT_SURFACE[mode];
  const c = resolved.colors ?? {};
  const u = resolved.utilities ?? {};
  const pageBg = c.background || d.background;
  const text = c.text || d.text;
  const cardBg = resolved.card?.background || d.card;
  const pairs: ContrastPair[] = [
    { key: "bodyText", fg: text, bg: pageBg, fixPath: ["colors", "text"] },
    { key: "mutedText", fg: c.textMuted || d.muted, bg: pageBg, fixPath: ["colors", "textMuted"] },
    { key: "cardText", fg: text, bg: cardBg, fixPath: ["colors", "text"] },
    {
      key: "primaryButton",
      fg: readableOn(c.primary || d.primary) ?? "#ffffff",
      bg: c.primary || d.primary,
    },
  ];
  if (resolved.typography?.link?.color)
    pairs.push({
      key: "links",
      fg: resolved.typography.link.color,
      bg: pageBg,
      fixPath: ["typography", "link", "color"],
    });
  for (const area of ["sidebar", "header", "footer", "announcement"] as const) {
    const a = resolved[area];
    const base = backgroundBaseColor(a?.background);
    if (base) {
      const fg = a?.text || readableOn(base) || "";
      pairs.push({ key: area, fg, bg: base, fixPath: a?.text ? [area, "text"] : undefined });
    }
    if (area !== "announcement" && a?.activeBg && (a.activeText || a.text))
      pairs.push({
        key: `${area}Active`,
        fg: a.activeText || a.text || "",
        bg: a.activeBg,
        fixPath: [area, "activeText"],
      });
  }
  if (u.tabs?.activeBg && u.tabs.activeText)
    pairs.push({
      key: "tabs",
      fg: u.tabs.activeText,
      bg: u.tabs.activeBg,
      fixPath: ["utilities", "tabs", "activeText"],
    });
  for (const o of ["dialog", "drawer", "toast"] as const) {
    const ov = u[o];
    if (ov?.background && ov.text)
      pairs.push({ key: o, fg: ov.text, bg: ov.background, fixPath: ["utilities", o, "text"] });
  }
  if (u.tooltip?.background && u.tooltip.text)
    pairs.push({
      key: "tooltip",
      fg: u.tooltip.text,
      bg: u.tooltip.background,
      fixPath: ["utilities", "tooltip", "text"],
    });

  const rows = pairs.map((pair) => ({ ...pair, ratio: contrastRatio(pair.fg, pair.bg) }));
  const failing = rows.filter((r) => r.ratio != null && r.ratio < 4.5).length;
  const T = (k: string, o?: Record<string, unknown>) => t(`${K}.contrast.${k}`, o);
  return (
    <Section
      title={T("title")}
      description={failing ? T("summaryFail", { count: failing }) : T("summaryPass")}
      cols={1}
    >
      <div className="divide-y rounded-control border">
        {rows.map((r) => {
          const level =
            r.ratio == null
              ? "unknown"
              : r.ratio >= 7
                ? "aaa"
                : r.ratio >= 4.5
                  ? "aa"
                  : r.ratio >= 3
                    ? "large"
                    : "fail";
          const fix =
            r.fixPath && (level === "fail" || level === "large") ? readableOn(r.bg) : null;
          return (
            <div key={r.key} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
              <span
                className="grid h-8 w-12 shrink-0 place-items-center rounded-control border text-sm font-semibold"
                style={{ background: r.bg, color: r.fg }}
                aria-hidden
              >
                {T("sample")}
              </span>
              <span className="min-w-0 flex-1">{T(`pairs.${r.key}`)}</span>
              <span className="font-mono text-xs">
                {r.ratio == null ? "—" : `${r.ratio.toFixed(2)} : 1`}
              </span>
              <Badge
                variant={
                  level === "fail" ? "destructive" : level === "large" ? "outline" : "secondary"
                }
              >
                {T(`levels.${level}`)}
              </Badge>
              {fix && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => ctx.update(r.fixPath!, fix)}
                >
                  {T("fix")}
                </Button>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">{T("note")}</p>
    </Section>
  );
}

/**
 * The selected section's settings, editing `values` (one mode of the design).
 * `accentSlot` renders the tenant-accent picker under Colors → Palette (light);
 * `generalSlot` renders the theme's name/description/file tools and
 * `previewSlot` the full preview with the default-mode picker.
 */
export function DesignSectionPanel({
  section,
  mode,
  values,
  update,
  scope,
  generalSlot,
  previewSlot,
  accentSlot,
  resolved,
  modeControl,
}: {
  section: DesignSectionKey;
  mode: "light" | "dark";
  values: DesignValues;
  /** Light/Dark/System switch + per-card reset in every card header. */
  modeControl?: ModeControl;
  /** The values this mode actually shows (dark falls back to light). */
  resolved: DesignValues;
  update: (path: string[], value: unknown) => void;
  scope: BrandingScope | null;
  generalSlot: ReactNode;
  previewSlot: ReactNode;
  accentSlot?: ReactNode;
}) {
  const { t } = useTranslation("settings");
  const ctx = useMemo(
    () => ({ values, update, scope, modeControl, sectionPaths: SECTION_PATHS[section] }),
    [values, update, scope, modeControl, section],
  );
  const S = (k: string) => t(`${K}.sections.${k}.title`);
  const D = (k: string) => t(`${K}.sections.${k}.description`);
  const C = (k: string) => t(`${K}.colors.${k}`);
  const U = (k: string) => t(`${K}.utilities.${k}`);

  let body: ReactNode = null;
  switch (section) {
    case "general":
      body = generalSlot;
      break;
    case "preview":
      body = previewSlot;
      break;
    case "palette":
      body = <PaletteSection mode={mode} accentSlot={accentSlot} />;
      break;
    case "contrast":
      body = <ContrastPanel resolved={resolved} mode={mode} />;
      break;
    case "text":
      body = (
        <Section title={S("text")} description={D("text")}>
          <DColor path="colors.text" label={C("text")} hint={C("textHint")} />
          <DColor path="colors.textMuted" label={C("textMuted")} hint={C("textMutedHint")} />
          <ContrastNote />
        </Section>
      );
      break;
    case "borders":
      body = (
        <Section title={S("borders")} description={D("borders")}>
          <DColor path="colors.border" label={C("border")} hint={C("borderHint")} />
          <DColor
            path="colors.borderSecondary"
            label={C("borderSecondary")}
            hint={C("borderSecondaryHint")}
          />
        </Section>
      );
      break;
    case "background":
      body = (
        <Section title={S("background")} description={D("background")}>
          <DColor path="colors.background" label={C("background")} hint={C("backgroundHint")} />
        </Section>
      );
      break;
    case "body":
    case "heading":
      body = (
        <Section title={S(section)} description={D(section)} cols={3}>
          <FontEditor path={`typography.${section}`} />
        </Section>
      );
      break;
    case "mono":
      body = (
        <Section title={S("mono")} description={D("mono")} cols={3}>
          <FontEditor path="typography.mono" sizes={false} />
        </Section>
      );
      break;
    case "links": {
      const L = (k: string) => t(`${K}.link.${k}`);
      body = (
        <Section title={S("links")} description={D("links")} cols={3}>
          <DColor path="typography.link.color" label={L("color")} />
          <DColor path="typography.link.hoverColor" label={L("hoverColor")} />
          <DLength
            path="typography.link.size"
            label={L("size")}
            presets={["11px", "12px", "13px", "14px", "15px", "16px", "18px"]}
            placeholder="14px"
            dropdown
          />
          <DSelect
            path="typography.link.transform"
            label={L("transform")}
            options={["none", "uppercase", "lowercase", "capitalize"].map((v) => ({
              value: v,
              label: L(`transforms.${v}`),
            }))}
          />
          <DLength
            path="typography.link.letterSpacing"
            label={L("letterSpacing")}
            presets={["-0.03em", "-0.02em", "-0.01em", "0", "0.01em", "0.02em", "0.04em", "0.06em"]}
            placeholder="0"
            dropdown
          />
          <DSelect
            path="typography.link.underline"
            label={L("underline")}
            options={["always", "hover", "none"].map((v) => ({
              value: v,
              label: L(`underlines.${v}`),
            }))}
          />
          <LinkFamily />
        </Section>
      );
      break;
    }
    case "sidebar":
    case "header":
      body = <AreaSection area={section} />;
      break;
    case "content":
      body = (
        <Section title={S("content")} description={D("content")} cols={1}>
          <BackgroundEditor path="content.background" slot="content" />
        </Section>
      );
      break;
    case "footer":
      body = <FooterSection />;
      break;
    case "announcement":
      body = <AnnouncementSection />;
      break;
    case "cards":
      body = (
        <>
          <Section title={S("cards")} description={D("cards")} cols={3} reset={["card"]}>
            <DColor path="card.background" label={U("cardBackground")} />
            <DColor path="card.borderColor" label={U("cardBorder")} />
            <DLength
              path="card.borderWidth"
              label={U("cardBorderWidth")}
              presets={["0", "1px", "1.5px", "2px", "3px", "4px"]}
            />
          </Section>
          <Section
            title={U("shapeDepthTitle")}
            cols={2}
            reset={["utilities.radius.card", "utilities.shadow.card"]}
          >
            <DLength
              path="utilities.radius.card"
              label={U("cornerRadius")}
              presets={CARD_RADIUS_PRESETS}
            />
            <ShadowSelect path="utilities.shadow.card" label={U("shadow")} />
          </Section>
        </>
      );
      break;
    case "buttons":
      body = <ButtonsSection />;
      break;
    case "dropdowns":
      body = <DropdownsSection />;
      break;
    case "selects":
      body = <SelectsSection />;
      break;
    case "inbox":
      body = <InboxSection />;
      break;
    case "radius":
      body = (
        <Section title={S("radius")} description={D("radius")} cols={3}>
          <DLength
            path="utilities.radius.base"
            label={U("radiusBase")}
            presets={["0", "0.25rem", "0.375rem", "0.5rem", "0.75rem", "1rem"]}
          />
          {UTILITY_SHAPE_COMPONENTS.map((c) => (
            <DLength
              key={c}
              path={`utilities.radius.${c}`}
              label={U(`components.${c}`)}
              presets={c === "textarea" ? PANEL_RADIUS_PRESETS : CONTROL_RADIUS_PRESETS}
            />
          ))}
        </Section>
      );
      break;
    case "shadows":
      body = (
        <Section title={S("shadows")} description={D("shadows")} cols={3}>
          {UTILITY_SHAPE_COMPONENTS.map((c) => (
            <ShadowSelect key={c} path={`utilities.shadow.${c}`} label={U(`components.${c}`)} />
          ))}
        </Section>
      );
      break;
    case "overlays":
      body = (
        <>
          <Section
            title={U("dialogTitle")}
            description={U("dialogHint")}
            cols={3}
            reset={["utilities.dialog"]}
          >
            <OverlayFields path="utilities.dialog" backdrop />
          </Section>
          <Section
            title={U("drawerTitle")}
            description={U("drawerHint")}
            cols={3}
            reset={["utilities.drawer"]}
          >
            <OverlayFields path="utilities.drawer" backdrop />
          </Section>
          <Section
            title={U("toastTitle")}
            description={U("toastHint")}
            cols={3}
            reset={["utilities.toast"]}
          >
            <OverlayFields path="utilities.toast" backdrop={false} />
            <DColor path="utilities.toast.success" label={U("toastSuccess")} />
            <DColor path="utilities.toast.error" label={U("toastError")} />
            <DColor path="utilities.toast.warning" label={U("toastWarning")} />
            <DColor path="utilities.toast.info" label={U("toastInfo")} />
          </Section>
        </>
      );
      break;
    case "tabs": {
      const T = (k: string) => t(`${K}.tabs.${k}`);
      body = (
        <>
          <Section
            title={T("listTitle")}
            description={D("tabs")}
            cols={3}
            reset={[
              "utilities.tabs.style",
              "utilities.tabs.listBg",
              "utilities.tabs.listPadding",
              "utilities.tabs.listRadius",
              "utilities.radius.tabs",
              "utilities.shadow.tabs",
              "utilities.tabs.gap",
            ]}
          >
            <DSelect
              path="utilities.tabs.style"
              label={T("style")}
              options={["pill", "underline", "boxed"].map((v) => ({
                value: v,
                label: T(`styles.${v}`),
              }))}
            />
            <DColor path="utilities.tabs.listBg" label={T("listBg")} />
            <DLength
              path="utilities.tabs.listPadding"
              label={T("listPadding")}
              presets={["0", "2px", "4px", "6px", "8px"]}
            />
            <DLength
              path="utilities.tabs.listRadius"
              label={T("listRadius")}
              presets={["0", "6px", "8px", "12px", "16px", "9999px"]}
            />
            <ShadowSelect path="utilities.shadow.tabs" label={U("shadow")} />
            <DLength
              path="utilities.tabs.gap"
              label={T("gap")}
              presets={["0", "2px", "4px", "8px", "12px", "16px"]}
            />
          </Section>
          <Section
            title={T("itemTitle")}
            cols={3}
            reset={[
              "utilities.tabs.itemHeight",
              "utilities.tabs.itemMinWidth",
              "utilities.tabs.itemPadding",
              "utilities.tabs.itemFontSize",
              "utilities.tabs.itemRadius",
            ]}
          >
            <DLength
              path="utilities.tabs.itemHeight"
              label={T("itemHeight")}
              presets={["28px", "32px", "36px", "40px", "44px"]}
            />
            <DLength
              path="utilities.tabs.itemMinWidth"
              label={T("itemMinWidth")}
              presets={["0", "48px", "64px", "80px", "96px", "120px"]}
            />
            <DLength
              path="utilities.tabs.itemPadding"
              label={T("itemPadding")}
              presets={["6px", "8px", "12px", "16px", "20px"]}
            />
            <DLength
              path="utilities.tabs.itemFontSize"
              label={T("itemFontSize")}
              presets={["12px", "13px", "14px", "15px", "16px"]}
            />
            <DLength
              path="utilities.tabs.itemRadius"
              label={T("itemRadius")}
              presets={["0", "4px", "6px", "8px", "10px", "9999px"]}
            />
          </Section>
          <Section
            title={T("colorsTitle")}
            reset={[
              "utilities.tabs.activeBg",
              "utilities.tabs.activeText",
              "utilities.tabs.hoverBg",
              "utilities.tabs.inactiveText",
            ]}
          >
            <DColor path="utilities.tabs.activeBg" label={T("activeBg")} />
            <DColor path="utilities.tabs.activeText" label={T("activeText")} />
            <DColor path="utilities.tabs.hoverBg" label={T("hoverBg")} />
            <DColor path="utilities.tabs.inactiveText" label={T("inactiveText")} />
          </Section>
        </>
      );
      break;
    }
    case "behaviour":
      body = (
        <>
          <Section
            title={U("focusTitle")}
            description={U("focusHint")}
            cols={3}
            reset={["utilities.focus"]}
          >
            <DColor path="utilities.focus.color" label={U("focusColor")} />
            <DLength
              path="utilities.focus.width"
              label={U("focusWidth")}
              presets={["0", "1px", "1.5px", "2px", "3px", "4px"]}
            />
            <DLength
              path="utilities.focus.offset"
              label={U("focusOffset")}
              presets={["0", "1px", "2px", "3px", "4px"]}
            />
          </Section>
          <Section
            title={U("motionTitle")}
            cols={3}
            reset={["utilities.motion", "utilities.density", "utilities.disabledOpacity"]}
          >
            <DSelect
              path="utilities.motion.speed"
              label={U("motionSpeed")}
              options={["fast", "normal", "slow", "none"].map((v) => ({
                value: v,
                label: U(`speeds.${v}`),
              }))}
            />
            <DSelect
              path="utilities.density"
              label={U("density")}
              options={["compact", "comfortable", "spacious"].map((v) => ({
                value: v,
                label: U(`densities.${v}`),
              }))}
            />
            <DSlider
              path="utilities.disabledOpacity"
              label={U("disabledOpacity")}
              min={0.2}
              max={1}
              step={0.05}
              fallback={0.5}
            />
          </Section>
          <Section
            title={U("scrollbarTitle")}
            cols={3}
            reset={["utilities.scrollbar", "utilities.iconStroke"]}
          >
            <DSelect
              path="utilities.scrollbar.width"
              label={U("scrollbarWidth")}
              options={["auto", "thin", "none"].map((v) => ({
                value: v,
                label: U(`scrollbars.${v}`),
              }))}
            />
            <DColor path="utilities.scrollbar.color" label={U("scrollbarColor")} />
            <DSlider
              path="utilities.iconStroke"
              label={U("iconStroke")}
              min={0.5}
              max={3}
              step={0.25}
              fallback={2}
            />
          </Section>
        </>
      );
      break;
    case "extras":
      body = (
        <>
          <Section title={U("tooltipTitle")} cols={3} reset={["utilities.tooltip"]}>
            <DColor path="utilities.tooltip.background" label={U("tooltipBg")} />
            <DColor path="utilities.tooltip.text" label={U("tooltipText")} />
            <DLength
              path="utilities.tooltip.radius"
              label={U("tooltipRadius")}
              presets={["0", "4px", "6px", "8px", "12px", "9999px"]}
            />
          </Section>
          <Section title={U("tableTitle")} reset={["utilities.table"]}>
            <DColor path="utilities.table.hoverBg" label={U("tableHover")} />
            <DColor path="utilities.table.stripeBg" label={U("tableStripe")} />
          </Section>
        </>
      );
      break;
  }
  // Reset and the Light/Dark/System switch live in each card's header.
  return <DesignCtx.Provider value={ctx}>{body}</DesignCtx.Provider>;
}

/* ── Preview canvas ────────────────────────────────────────────────────── */

/**
 * A small app built from the real components (sidebar, header, card, form
 * controls, tabs, dialog and toast samples), styled by the compiled design for
 * `mode` and scoped to the canvas.
 */
export function DesignPreviewCanvas({
  values,
  mode,
  legacyTokens,
}: {
  values: DesignValues;
  mode: "light" | "dark";
  legacyTokens: Record<string, string>;
}) {
  const { t } = useTranslation("settings");
  const compiled = useMemo(() => compileDesign(values), [values]);
  const tokens = useMemo(
    () => ({ ...legacyTokens, ...compiled.tokens }),
    [legacyTokens, compiled.tokens],
  );
  const P = (k: string) => t(`${K}.preview.${k}`);
  const navItems = [
    { key: "dashboard", icon: LayoutDashboard, active: true },
    { key: "inbox", icon: Inbox, badge: "3" },
    { key: "contacts", icon: Users },
    { key: "settings", icon: Settings },
  ] as const;
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Component className="size-4" />
          {P("title")}
          <Badge variant="outline">{t(`${K}.modeBar.${mode}`)}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        <PreviewFrame dark={mode === "dark"} tokens={tokens} css={compiled.css} title={P("title")}>
          <div
            data-theme-canvas=""
            className="flex min-h-[660px] overflow-hidden bg-background font-sans text-foreground"
          >
            <aside
              data-area="sidebar"
              className="side-nav-shell flex w-[clamp(144px,calc(var(--sidebar-width,256px)*0.68),300px)] shrink-0 flex-col justify-between rounded-none border-0 border-r border-sidebar-border p-2.5 text-xs text-sidebar-foreground"
            >
              <div className="space-y-1">
                <button
                  type="button"
                  data-org-switcher=""
                  className="mb-2 flex w-full items-center justify-between gap-2 rounded-[8px] border border-sidebar-border px-2.5 py-2 text-left text-xs font-medium"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="grid size-5 shrink-0 place-items-center rounded-[5px] bg-primary text-[10px] font-bold text-primary-foreground">
                      S
                    </span>
                    <span className="truncate">{P("workspaceName")}</span>
                  </span>
                  <ChevronDown className="size-3.5 shrink-0 opacity-70" />
                </button>
                {navItems.map(({ key, icon: Icon, ...rest }) => {
                  const active = "active" in rest && rest.active;
                  const badge = "badge" in rest ? rest.badge : undefined;
                  return (
                    <div
                      key={key}
                      data-nav-row=""
                      data-active={active || undefined}
                      className={`flex items-center gap-2 rounded-[8px] px-2.5 py-2 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground ${active ? "bg-sidebar-accent text-sidebar-accent-foreground" : ""}`}
                    >
                      <Icon className="size-3.5 shrink-0" />
                      <span className="min-w-0 flex-1 truncate">{P(key)}</span>
                      {badge && (
                        <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                          {badge}
                        </Badge>
                      )}
                    </div>
                  );
                })}
                <div data-sidebar-divider="" className="my-2 border-t border-sidebar-border" />
              </div>
              <Button size="sm" type="button" className="w-full justify-center gap-1.5">
                <Plus className="size-3.5" />
                {P("newChat")}
              </Button>
            </aside>
            <div className="flex min-w-0 flex-1 flex-col">
              <div
                role="status"
                data-area="announcement"
                data-appearance="soft"
                data-placement="banner"
                className="flex items-start gap-2.5 border-b border-info/30 bg-info-muted px-3 py-2 text-xs text-foreground"
              >
                <span data-announcement-icon-wrap="" className="mt-0.5 inline-flex shrink-0">
                  <Megaphone data-announcement-icon="" className="size-3.5 shrink-0 text-info" />
                </span>
                <div className="min-w-0 flex-1">
                  <p data-announcement-title="" className="font-semibold leading-snug">
                    {P("announcementTitle")}
                  </p>
                  <div data-announcement-body="" className="text-[11px] text-muted-foreground">
                    {P("announcementBody")}
                  </div>
                  <a
                    href="#preview-announcement"
                    data-announcement-cta=""
                    data-cta-style="link"
                    onClick={(e) => e.preventDefault()}
                    className="inline-block text-[11px] font-medium text-accent hover:underline"
                  >
                    {P("announcementCta")}
                  </a>
                </div>
                <button
                  type="button"
                  data-announcement-dismiss=""
                  className="grid size-5 shrink-0 place-items-center rounded text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
                  aria-label="Dismiss"
                >
                  <X className="size-3" />
                </button>
              </div>
              <header
                data-area="header"
                className="bg-[var(--header-background,var(--card))] text-[var(--header-foreground,var(--foreground))]"
              >
                <div
                  data-header-band=""
                  className="flex h-12 items-center gap-2 border-b border-[var(--header-border,var(--border))] px-3 text-xs"
                >
                  <button
                    type="button"
                    data-header-search=""
                    className="flex h-8 flex-1 items-center justify-between gap-2 rounded-[8px] border border-border px-2.5 text-left opacity-85"
                  >
                    <span className="flex min-w-0 items-center gap-1.5 truncate">
                      <Search className="size-3.5 shrink-0" />
                      <span className="truncate">{P("search")}</span>
                    </span>
                    <kbd className="rounded border px-1 py-0.5 font-mono text-[10px] opacity-75">
                      ⌘K
                    </kbd>
                  </button>
                  <Button size="sm" variant="ghost" type="button" className="h-8 px-2 text-xs">
                    {P("docs")}
                  </Button>
                  <Button size="iconSM" variant="ghost" type="button" aria-label="Notifications">
                    <Bell className="size-3.5" />
                  </Button>
                  <Button size="iconSM" variant="ghost" type="button" aria-label={P("themeToggle")}>
                    <Sun className="size-3.5" />
                  </Button>
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
                    SC
                  </span>
                </div>
              </header>
              <div data-area="content" className="flex-1 space-y-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-medium uppercase text-muted-foreground">
                      {P("overline")}
                    </p>
                    <h3 className="font-heading text-lg font-semibold leading-tight">
                      {P("heading")}
                    </h3>
                    <p className="text-xs text-muted-foreground">{P("subtitle")}</p>
                  </div>
                  <div
                    data-ui="tooltip"
                    className="inline-flex items-center gap-1.5 rounded-[6px] bg-popover px-2.5 py-1 text-[11px] font-medium text-popover-foreground shadow-sm"
                  >
                    {P("tooltipText")}
                  </div>
                </div>

                <Card>
                  <CardContent className="space-y-3 p-4 text-sm">
                    <p>
                      {P("body")}{" "}
                      <a
                        className="link text-primary underline"
                        href="#preview"
                        onClick={(e) => e.preventDefault()}
                      >
                        {P("link")}
                      </a>{" "}
                      <code className="font-mono rounded bg-muted px-1.5 py-0.5 text-xs">
                        {P("code")}
                      </code>
                    </p>
                    <div className="border-t border-[var(--hairline)]" />
                    <div className="flex flex-wrap items-center gap-2">
                      <Button size="sm" type="button">
                        {P("primary")}
                      </Button>
                      <Button size="sm" variant="secondary" type="button">
                        {P("secondary")}
                      </Button>
                      <Button size="sm" variant="light" type="button">
                        {P("lightBtn")}
                      </Button>
                      <Button size="sm" variant="ghost" type="button">
                        {P("ghostBtn")}
                      </Button>
                      <Button size="sm" variant="destructive" type="button">
                        {P("dangerBtn")}
                      </Button>
                      <Button size="sm" type="button" disabled>
                        {P("disabledBtn")}
                      </Button>
                      <Badge>{P("badge")}</Badge>
                      <Badge variant="secondary">{P("badgeLive")}</Badge>
                      <span className="rounded bg-muted px-2 py-1 text-xs text-muted-foreground">
                        {P("mutedBox")}
                      </span>
                      <mark className="rounded px-2 py-1 text-xs">{P("highlight")}</mark>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button size="xs" variant="light" type="button">
                        XS
                      </Button>
                      <Button size="sm" variant="light" type="button">
                        SM
                      </Button>
                      <Button size="md" variant="light" type="button">
                        MD
                      </Button>
                      <Button size="default" variant="light" type="button">
                        Default
                      </Button>
                      <Button size="lg" variant="light" type="button">
                        LG
                      </Button>
                      <Button size="iconXS" variant="tactile" type="button" aria-label="Icon XS">
                        <Plus />
                      </Button>
                      <Button size="iconSM" variant="tactile" type="button" aria-label="Icon SM">
                        <Bell />
                      </Button>
                      <Button size="icon" variant="tactile" type="button" aria-label="Icon Default">
                        <Settings />
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                <div className="grid gap-3 lg:grid-cols-12">
                  <Card className="lg:col-span-7">
                    <CardContent className="space-y-2.5 p-3.5 text-sm">
                      <div className="grid gap-2 sm:grid-cols-2">
                        <Input placeholder={P("input")} readOnly />
                        <Select defaultValue="a">
                          <SelectTrigger aria-label={P("selectPlaceholder")}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="a">{P("selectOptionA")}</SelectItem>
                            <SelectItem value="b">{P("selectOptionB")}</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <Textarea rows={2} placeholder={P("textareaPlaceholder")} readOnly />
                      <Tabs defaultValue="a">
                        <TabsList>
                          <TabsTrigger value="a">{P("tabA")}</TabsTrigger>
                          <TabsTrigger value="b">{P("tabB")}</TabsTrigger>
                          <TabsTrigger value="c">{P("tabC")}</TabsTrigger>
                        </TabsList>
                      </Tabs>
                    </CardContent>
                  </Card>

                  <div
                    data-ui="dropdown"
                    className="lg:col-span-5 flex flex-col justify-between rounded-[12px] border bg-popover p-1.5 text-popover-foreground shadow-md"
                  >
                    <div>
                      <div className="px-2.5 py-1 text-[11px] font-medium uppercase text-muted-foreground">
                        {P("menuTitle")}
                      </div>
                      <button
                        type="button"
                        data-ui="menu-item"
                        className={`${menuItemClass()} w-full text-left text-xs`}
                      >
                        <User className="size-3.5" />
                        <span>{P("menuProfile")}</span>
                      </button>
                      <button
                        type="button"
                        data-ui="menu-item"
                        data-highlighted="true"
                        className={`${menuItemClass()} w-full text-left text-xs`}
                      >
                        <Globe className="size-3.5" />
                        <span className="flex-1">{P("menuLanguage")}</span>
                        <ChevronRight className="size-3.5 opacity-60" />
                      </button>
                      <div className="menu-divider my-1 h-px bg-border" />
                      <button
                        type="button"
                        data-ui="menu-item"
                        className={`${menuItemClass()} w-full text-left text-xs text-destructive`}
                      >
                        <LogOut className="size-3.5" />
                        <span>{P("menuSignOut")}</span>
                      </button>
                    </div>
                  </div>
                </div>

                <Card>
                  <CardContent className="p-0">
                    <div className="border-b border-[var(--hairline)] px-3 py-2 text-xs font-medium">
                      {P("tableTitle")}
                    </div>
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--hairline)] text-muted-foreground">
                          <th className="px-3 py-1.5 font-medium">{P("colContact")}</th>
                          <th className="px-3 py-1.5 font-medium">{P("colStatus")}</th>
                          <th className="px-3 py-1.5 font-medium">{P("colChannel")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr className="border-b border-[var(--hairline)]">
                          <td className="px-3 py-1.5 font-medium">Amina Rahman</td>
                          <td className="px-3 py-1.5">
                            <Badge variant="success">{P("rowActive")}</Badge>
                          </td>
                          <td className="px-3 py-1.5 text-muted-foreground">WhatsApp</td>
                        </tr>
                        <tr className="border-b border-[var(--hairline)]">
                          <td className="px-3 py-1.5 font-medium">Lucas Silva</td>
                          <td className="px-3 py-1.5">
                            <Badge variant="warning">{P("rowPending")}</Badge>
                          </td>
                          <td className="px-3 py-1.5 text-muted-foreground">Webchat</td>
                        </tr>
                        <tr>
                          <td className="px-3 py-1.5 font-medium">Sofia Gomez</td>
                          <td className="px-3 py-1.5">
                            <Badge variant="outline">{P("rowResolved")}</Badge>
                          </td>
                          <td className="px-3 py-1.5 text-muted-foreground">Email</td>
                        </tr>
                      </tbody>
                    </table>
                  </CardContent>
                </Card>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div
                    data-ui="dialog"
                    className="rounded-[16px] border bg-popover p-3 text-xs text-popover-foreground shadow-lg"
                  >
                    <p className="font-heading text-sm font-semibold">{P("dialogTitle")}</p>
                    <p className="text-muted-foreground">{P("dialogBody")}</p>
                  </div>
                  <div
                    data-ui="drawer"
                    className="rounded-[16px] border bg-popover p-3 text-xs text-popover-foreground shadow-lg"
                  >
                    <p className="font-heading text-sm font-semibold">{P("drawerTitle")}</p>
                    <p className="text-muted-foreground">{P("drawerBody")}</p>
                  </div>
                  <div className="space-y-2">
                    <div
                      data-ui="toast-sample"
                      data-type="success"
                      className="rounded-[12px] border bg-popover p-2.5 text-xs text-popover-foreground shadow-md"
                    >
                      <p className="font-medium">{P("toast")}</p>
                    </div>
                    <div
                      data-ui="toast-sample"
                      data-type="error"
                      className="rounded-[12px] border bg-popover p-2.5 text-xs text-popover-foreground shadow-md"
                    >
                      <p className="font-medium">{P("toastError")}</p>
                    </div>
                  </div>
                </div>
              </div>
              <footer
                data-area="footer"
                className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--footer-border,var(--border))] bg-[var(--footer-background,var(--background))] px-4 py-2 text-[11px] text-[var(--footer-foreground,var(--muted-foreground))]"
              >
                <span className="flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full bg-primary" />
                  <span>{P("footerLeft")}</span>
                </span>
                <div className="flex items-center gap-3">
                  <a
                    href="#preview-status"
                    onClick={(e) => e.preventDefault()}
                    className="transition-colors hover:underline"
                  >
                    {P("footerStatusLink")}
                  </a>
                  <button type="button" className="transition-colors hover:underline">
                    {P("footerSupportLink")}
                  </button>
                  <span className="opacity-75">{P("footerRight")}</span>
                </div>
              </footer>
            </div>
          </div>
        </PreviewFrame>
      </CardContent>
    </Card>
  );
}

/**
 * An iframe that mirrors the app's stylesheets (kept in sync as they change)
 * and renders `children` into it, so the preview has its own light/dark mode
 * and is untouched by the live workspace theme. The live theme's own rules
 * (#theme-design-css) are left out.
 */
function PreviewFrame({
  dark,
  tokens,
  css,
  title,
  children,
}: {
  dark: boolean;
  tokens: Record<string, string>;
  css: string;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [body, setBody] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const doc = ref.current?.contentDocument;
    if (!doc) return;
    doc.open();
    doc.write("<!doctype html><html><head></head><body style='margin:0'></body></html>");
    doc.close();
    const clones = new Map<Node, HTMLElement>();
    const copy = (node: Node) => {
      const el = node as HTMLElement;
      const isSheet =
        el instanceof HTMLStyleElement ||
        (el instanceof HTMLLinkElement && el.rel === "stylesheet");
      if (!isSheet || el.id === "theme-design-css" || clones.has(node)) return;
      const clone = el.cloneNode(true) as HTMLElement;
      clones.set(node, clone);
      doc.head.appendChild(clone);
    };
    document.head.querySelectorAll("style, link[rel=stylesheet]").forEach(copy);
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        m.addedNodes.forEach(copy);
        m.removedNodes.forEach((n) => {
          clones.get(n)?.remove();
          clones.delete(n);
        });
        const target = m.target.nodeType === 3 ? m.target.parentNode : m.target;
        const clone = target ? clones.get(target) : undefined;
        if (clone && target) clone.textContent = (target as HTMLElement).textContent;
      }
    });
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    setBody(doc.body);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const root = ref.current?.contentDocument?.documentElement;
    if (!root) return;
    root.className = dark ? "dark" : "";
    root.style.cssText = "";
    for (const [name, value] of Object.entries(tokens)) root.style.setProperty(name, value);
  }, [dark, tokens, body]);

  return (
    <>
      <iframe
        ref={ref}
        title={title}
        className="block h-[660px] w-full rounded-control border border-border bg-transparent"
      />
      {body &&
        createPortal(
          <>
            {css && <style>{css}</style>}
            {children}
          </>,
          body,
        )}
    </>
  );
}

/* ── Immutable path update ─────────────────────────────────────────────── */

/** Set `value` at `path` (removing it when empty), returning a new object. */
export function setDesignPath<T extends object>(obj: T, path: string[], value: unknown): T {
  const [head, ...rest] = path;
  const copy: Record<string, unknown> = { ...((obj ?? {}) as Record<string, unknown>) };
  if (rest.length === 0) {
    if (value === undefined || value === "" || value === null) delete copy[head];
    else copy[head] = value;
    return copy as T;
  }
  const child =
    copy[head] && typeof copy[head] === "object" ? (copy[head] as Record<string, unknown>) : {};
  const next = setDesignPath(child, rest, value);
  if (Object.keys(next).length === 0) delete copy[head];
  else copy[head] = next;
  return copy as T;
}
