import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  CalendarDays,
  Check,
  Clock,
  LayoutGrid,
  MessageSquare,
  Mic,
  Monitor,
  Moon,
  MoreHorizontal,
  Paperclip,
  Phone,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  UserRound,
  Users,
  Zap,
} from "lucide-react";

import { useTheme } from "@/shared/providers/theme-provider";
import { SegmentedControl } from "@/shared/components/segmented-control";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectLabel,
  SelectGroup,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SelectMenu } from "@/components/ui/select-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSearch,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DrillDownMenu } from "@/components/ui/drill-down-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { FilterChip } from "@/components/ui/filter-chip";
import { ProPagination } from "@/components/ui/pro-pagination";
import { proToast } from "@/components/ui/pro-toast";
import {
  GroupList,
  GroupListHeader,
  KpiTile,
  ListRow,
  QuestionCard,
  SectionHeader,
  Surface,
  TaskRow,
  TaskStack,
} from "@/components/ui/pro-patterns";

/**
 * Hidden Pro UI component gallery — the React port of the design-system
 * showcase. Every pattern here is rendered with the SHARED components, so
 * this page is the visual contract for the whole app. Not linked anywhere.
 */
export const Route = createFileRoute("/dev/pro-ui")({ component: ProUiGallery });

const BRANDS = ["#F97316", "#10B981", "#2563EB", "#6366F1", "#E11D48", "#18181B", "#25D366"];

function ProUiGallery() {
  const { theme, setTheme } = useTheme();
  const [brand, setBrand] = React.useState<string | null>(null);
  const [view, setView] = React.useState<"components" | "toasts">("components");

  React.useEffect(() => {
    const root = document.documentElement;
    if (brand) root.style.setProperty("--brand-primary", brand);
    return () => {
      root.style.removeProperty("--brand-primary");
    };
  }, [brand]);

  return (
    <TooltipProvider delayDuration={150}>
      <div className="min-h-dvh bg-[var(--bg-canvas)] p-3 sm:p-5 lg:p-6">
        <div className="layer-0 mx-auto max-w-[1260px] space-y-5 p-3.5 sm:p-5 lg:p-6">
          {/* Control bar */}
          <header className="layer-1 sticky top-3 z-40 flex flex-col gap-3 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="brand-orb flex h-10 w-10 items-center justify-center rounded-[13px] text-[16px] font-bold">
                  P
                </div>
                <div>
                  <div className="text-[15.5px] font-semibold leading-tight">
                    Pro UI Design System
                  </div>
                  <div className="text-xs text-muted-foreground">
                    SwiftChat shared component gallery
                  </div>
                </div>
              </div>
              <SegmentedControl
                ariaLabel="View"
                value={view}
                onChange={setView}
                options={[
                  { value: "components", label: "Component Library" },
                  { value: "toasts", label: "Toast Studio (10)" },
                ]}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hairline)] pt-2">
              <SegmentedControl
                size="sm"
                ariaLabel="Theme mode"
                value={theme as "light" | "dark" | "system"}
                onChange={(t) => setTheme(t)}
                options={[
                  { value: "light", label: "Light", icon: <Sun width={14} height={14} /> },
                  { value: "dark", label: "Dark", icon: <Moon width={14} height={14} /> },
                  { value: "system", label: "System", icon: <Monitor width={14} height={14} /> },
                ]}
              />
              <div className="flex items-center gap-2.5 rounded-full bg-[var(--bg-recessed)] bg-card border px-3 py-1.5">
                <span className="text-xs font-medium text-muted-foreground">Brand</span>
                {BRANDS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Brand ${c}`}
                    onClick={() => setBrand(c)}
                    className="h-[22px] w-[22px] cursor-pointer rounded-full transition-transform hover:scale-110"
                    style={{
                      background: c,
                      boxShadow:
                        brand === c
                          ? "0 0 0 2px var(--bg-layer-1), 0 0 0 4px var(--brand-primary)"
                          : undefined,
                    }}
                  />
                ))}
                <button
                  type="button"
                  onClick={() => setBrand(null)}
                  className="text-[11.5px] text-muted-foreground underline-offset-2 hover:underline"
                >
                  Tenant
                </button>
              </div>
            </div>
          </header>

          {view === "components" ? <ComponentLibrary /> : <ToastStudio />}
        </div>
      </div>
    </TooltipProvider>
  );
}

function ComponentLibrary() {
  const [railActive, setRailActive] = React.useState(0);
  const [resolved, setResolved] = React.useState(false);
  const [chips, setChips] = React.useState<Record<string, boolean>>({ Legal: true });
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);
  const [sort, setSort] = React.useState("recent");
  const [agent, setAgent] = React.useState("legal");
  const [native, setNative] = React.useState("warm");
  const [dialog, setDialog] = React.useState<null | "delegate" | "delete">(null);
  const [drawer, setDrawer] = React.useState<null | "left" | "right">(null);
  const [autoApprove, setAutoApprove] = React.useState(true);

  return (
    <main className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 px-1 pt-1">
        <div>
          <h1 className="pro-page-title">Component Library</h1>
          <p className="mt-1 text-base text-muted-foreground">
            #F6F6F6 cards, 1.25px rim panels, soft form controls and animated tab indicators.
          </p>
        </div>
        <Button variant="dark" onClick={() => proToast.pill("Toast Studio is in the top switcher")}>
          Open Toast Studio <ArrowRight width={15} height={15} />
        </Button>
      </div>

      {/* 1. Surfaces */}
      <Surface level={1} className="space-y-4 p-5 sm:p-6">
        <SectionHeader
          title="1. Surfaces & 1.25px Rim Bevel"
          subtitle="Three tonal layers separate workspace zones without dark outlines."
        />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-[18px] bg-[var(--bg-layer-0)] p-5">
            <div className="text-base font-semibold">Layer 0 · Outer Shell</div>
            <div className="mt-1 font-mono text-xs text-muted-foreground">
              --bg-layer-0 · r 24px
            </div>
          </div>
          <Surface level={1} className="p-5">
            <div className="text-base font-semibold">Layer 1 · Inner Panel</div>
            <div className="mt-1 font-mono text-xs text-muted-foreground">
              --bg-layer-1 · 1.25px rim
            </div>
          </Surface>
          <Surface level={2} className="p-5">
            <div className="text-base font-semibold">Layer 2 · Elevated Card</div>
            <div className="mt-1 font-mono text-xs text-muted-foreground">
              --bg-layer-2 · soft shadow
            </div>
          </Surface>
        </div>
      </Surface>

      {/* 2. Buttons */}
      <Surface level={1} className="space-y-5 p-5 sm:p-6">
        <SectionHeader
          title="2. Buttons & Action Controls"
          subtitle="Border XOR Shadow: light = 1px border, solid = soft shadow, ghost = neither."
        />
        <Surface level={2} className="space-y-5 p-5">
          <div className="space-y-2.5">
            <div className="micro-label">Small · 36px</div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button size="sm" variant="dark">
                Ask Legal Agent
              </Button>
              <Button size="sm" variant="brand">
                Run Workflow
              </Button>
              <Button size="sm" variant="light">
                Review offer
              </Button>
              <Button size="sm" variant="ghost">
                Not now
              </Button>
            </div>
          </div>
          <div className="h-px bg-[var(--hairline)]" />
          <div className="space-y-2.5">
            <div className="micro-label">Medium · 44px</div>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="dark">
                <Check width={16} height={16} /> Yes, ask Legal
              </Button>
              <Button variant="brand">
                <Mic width={16} height={16} /> Talk to Atlas
              </Button>
              <Button variant="light">
                <Plus width={16} height={16} /> New Conversation
              </Button>
              <Button variant="destructive">End Call</Button>
            </div>
          </div>
          <div className="h-px bg-[var(--hairline)]" />
          <div className="space-y-2.5">
            <div className="micro-label">Large · 52px</div>
            <div className="flex flex-wrap items-center gap-3">
              <Button size="lg" variant="dark">
                Start Live Briefing
              </Button>
              <Button size="lg" variant="brand">
                Launch Voice Mode
              </Button>
              <Button size="lg" variant="light">
                Cancel
              </Button>
            </div>
          </div>
          <div className="h-px bg-[var(--hairline)]" />
          <div className="space-y-3">
            <div className="micro-label">Icon Buttons · Tactile Squircle</div>
            <div className="flex flex-wrap items-center justify-between gap-5 rounded-[18px] bg-[var(--bg-layer-0)] p-4">
              <div className="flex items-center gap-3">
                {[Users, CalendarDays, BarChart3, Settings, Bell].map((Icon, i) => (
                  <Tooltip key={i}>
                    <TooltipTrigger asChild>
                      <Button
                        variant="tactile"
                        size="iconMD"
                        data-active={railActive === i}
                        className="h-[46px] w-[46px] rounded-[15px]"
                        onClick={() => setRailActive(i)}
                        aria-label={`Rail item ${i + 1}`}
                      >
                        <Icon width={19} height={19} />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Rail item {i + 1}</TooltipContent>
                  </Tooltip>
                ))}
              </div>
              <div className="flex items-center gap-3.5">
                <Button variant="tactile" size="icon" aria-label="36">
                  <Plus width={16} height={16} />
                </Button>
                <Button variant="tactile" size="iconMD" aria-label="44">
                  <Plus width={18} height={18} />
                </Button>
                <Button variant="tactile" size="iconLG" aria-label="52">
                  <Plus width={20} height={20} />
                </Button>
              </div>
            </div>
          </div>
        </Surface>
      </Surface>

      {/* 3. Tabs */}
      <Surface level={1} className="space-y-6 p-5 sm:p-6">
        <SectionHeader
          title="3. Tab Lists & Navigation Tracks"
          subtitle="Sliding pill indicator; active pill turns crisp off-white in dark mode."
        />
        <Tabs defaultValue="all" className="space-y-3">
          <div className="micro-label">Segmented Pill Track · 44px</div>
          <TabsList>
            <TabsTrigger value="all">
              <LayoutGrid /> All Tasks
            </TabsTrigger>
            <TabsTrigger value="blocked">
              Blocked <span className="h-2 w-2 rounded-full bg-rose-500" />
            </TabsTrigger>
            <TabsTrigger value="approval">Needs Approval</TabsTrigger>
            <TabsTrigger value="done">Done</TabsTrigger>
          </TabsList>
          {["all", "blocked", "approval", "done"].map((v) => (
            <TabsContent key={v} value={v}>
              <Surface className="p-4 text-[13px] text-muted-foreground">Panel: {v}</Surface>
            </TabsContent>
          ))}
        </Tabs>
        <Tabs defaultValue="chat" className="space-y-3">
          <div className="micro-label">Large Icon + Label Track · 50px</div>
          <TabsList size="lg">
            <TabsTrigger value="chat">
              <MessageSquare /> Chat Workspace
            </TabsTrigger>
            <TabsTrigger value="voice">
              <Mic className="text-brand" /> Talk to Atlas
            </TabsTrigger>
            <TabsTrigger value="agents">
              <Zap /> AI Agents
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <Tabs defaultValue="overview" className="space-y-3">
          <div className="micro-label">Underline Tabs · 48px</div>
          <TabsList variant="underline">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="integrations">Integrations</TabsTrigger>
            <TabsTrigger value="permissions">Permissions</TabsTrigger>
            <TabsTrigger value="billing">Billing</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="space-y-3">
          <div className="micro-label">Sidebar Vertical Nav · 46px</div>
          <div className="side-nav-shell max-w-sm space-y-1 rounded-[18px] p-2.5">
            {["Dashboard Overview", "Conversations", "Tasks & Actions"].map((l, i) => (
              <button
                key={l}
                type="button"
                className={`side-nav-btn flex w-full items-center ${i === 0 ? "active" : ""}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      </Surface>

      {/* 4. Menus & selects */}
      <Surface level={1} className="space-y-6 p-5 sm:p-6">
        <SectionHeader
          title="4. Dropdowns, Overflow Menus & Custom Select"
          subtitle="Cascading flyout with search, radio side flyout, drill-down menu, grouped select."
        />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <Surface className="space-y-3 p-5">
            <div className="micro-label">4A. Cascading flyout + search</div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="atlas-select-trigger flex h-[54px] w-full items-center justify-between gap-3 rounded-[12px] px-3.5 text-left"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-emerald-600 text-white">
                      <MessageSquare width={18} height={18} />
                    </span>
                    <span>
                      <span className="block text-base font-semibold">All channels</span>
                      <span className="block text-xs text-muted-foreground">7 connected</span>
                    </span>
                  </span>
                  <SlidersHorizontal width={16} height={16} className="text-muted-foreground" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-[300px]" scrollable={false}>
                <DropdownMenuSearch placeholder="Search channels or accounts" />
                <DropdownMenuItem>
                  All channels <DropdownMenuShortcut>7</DropdownMenuShortcut>
                </DropdownMenuItem>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger>WhatsApp</DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-[280px]">
                    <DropdownMenuItem>All WhatsApp accounts</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="justify-between">
                      WRAPCODERS{" "}
                      <Badge variant="success" dot>
                        Connected
                      </Badge>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem>
                      <Plus /> Connect another account
                    </DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuItem>
                  Messenger{" "}
                  <span className="ml-auto text-xs font-semibold text-emerald-600">
                    Connect
                  </span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </Surface>

          <Surface className="space-y-3 p-5">
            <div className="micro-label">4B. Radio flyout + 4C. Drill-down</div>
            <div className="flex items-center gap-2.5">
              <div className="atlas-search-pill flex h-10 flex-1 items-center gap-2 rounded-[13px] px-3.5 text-[13px] text-muted-foreground">
                <Search width={15} height={15} /> Sorted by:{" "}
                <strong className="font-medium text-foreground">{sort}</strong>
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="tactile"
                    size="icon"
                    className="h-10 w-10 rounded-[13px]"
                    aria-label="List options"
                  >
                    <SlidersHorizontal width={17} height={17} />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-[240px]" scrollable={false}>
                  <DropdownMenuLabel>Conversation list</DropdownMenuLabel>
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>Sort: {sort}</DropdownMenuSubTrigger>
                    <DropdownMenuSubContent className="w-[188px]">
                      <DropdownMenuRadioGroup value={sort} onValueChange={setSort}>
                        {["recent", "oldest", "priority", "unread"].map((s) => (
                          <DropdownMenuRadioItem key={s} value={s} className="capitalize">
                            {s}
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                  <DropdownMenuItem>Bulk select</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="danger">
                    <Trash2 /> Delete all
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <DrillDownMenu
                trigger={
                  <Button variant="tactile" size="icon" aria-label="More">
                    <MoreHorizontal width={16} height={16} />
                  </Button>
                }
                categories={[
                  {
                    id: "call",
                    label: "Call & payment",
                    icon: <Phone />,
                    items: [
                      { label: "Start voice call", onSelect: () => proToast.info("Calling…") },
                      {
                        label: "Send payment link",
                        onSelect: () => proToast.mint("Link inserted"),
                      },
                    ],
                  },
                  {
                    id: "contact",
                    label: "Contact",
                    icon: <UserRound />,
                    items: [
                      { label: "View CRM profile", onSelect: () => proToast.pill("Profile") },
                    ],
                  },
                  {
                    id: "danger",
                    label: "Danger zone",
                    icon: <AlertTriangle />,
                    danger: true,
                    items: [{ label: "Delete conversation", onSelect: () => setDialog("delete") }],
                  },
                ]}
              />
            </div>
          </Surface>

          <Surface className="space-y-3 p-5">
            <div className="micro-label">Select + group + subtitles · 46px</div>
            <Select value={agent} onValueChange={setAgent}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-[310px]">
                <SelectGroup>
                  <SelectLabel count={3}>Department Agents</SelectLabel>
                  <SelectItem
                    value="legal"
                    description="Contracts, NDAs & payment terms"
                    leading={<span className="h-2.5 w-2.5 rounded-full bg-brand" />}
                  >
                    Legal Agent
                  </SelectItem>
                  <SelectItem
                    value="finance"
                    description="Invoices, payouts & budgets"
                    leading={<span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />}
                  >
                    Finance Agent
                  </SelectItem>
                  <SelectItem
                    value="people"
                    description="Offers & onboarding"
                    leading={<span className="h-2.5 w-2.5 rounded-full bg-purple-500" />}
                  >
                    People Ops Agent
                  </SelectItem>
                </SelectGroup>
                <SelectSeparator />
                <SelectGroup>
                  <SelectLabel count={1}>Escalation Queue</SelectLabel>
                  <SelectItem value="counsel" disabled description="Offline until Monday">
                    External Counsel
                  </SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
            <div className="micro-label pt-2">Native-compatible SelectMenu</div>
            <SelectMenu
              value={native}
              onChange={(e) => setNative(e.target.value)}
              className="w-full"
            >
              <option value="warm" data-description="Atlas Studio">
                Warm Natural
              </option>
              <option value="crisp">Crisp Concise</option>
              <option value="deep">Deep Research</option>
            </SelectMenu>
          </Surface>
        </div>
      </Surface>

      {/* 5. Cards */}
      <Surface level={1} className="space-y-5 p-5 sm:p-6">
        <SectionHeader
          title="5. Cards & Interactive Patterns"
          subtitle="Task stack, question → resolved card and KPI tiles."
        />
        <TaskStack>
          <TaskRow
            icon={<AlertTriangle />}
            tone="rose"
            title="Vendor contract renewal"
            subtitle="Waiting for legal review since Monday"
            status={
              <Badge variant="danger" dot>
                Blocked
              </Badge>
            }
            action={
              <Button size="sm" variant="dark">
                Ask Legal Agent
              </Button>
            }
          />
          <TaskRow
            icon={<UserRound />}
            tone="purple"
            title="New hire offer — Product Designer"
            subtitle="Needs your OK on compensation range"
            status={
              <Badge variant="purple" dot>
                Needs approval
              </Badge>
            }
            action={
              <Button size="sm" variant="light">
                Review offer
              </Button>
            }
          />
        </TaskStack>
        <QuestionCard
          question="Should Legal also check the new payment terms? It adds about 20 minutes to the review."
          resolved={resolved}
          resolvedText="Added · Legal will check payment terms too"
          onUndo={() => setResolved(false)}
          actions={
            <>
              <Button size="sm" variant="dark" onClick={() => setResolved(true)}>
                Yes, add it
              </Button>
              <Button size="sm" variant="light">
                No
              </Button>
            </>
          }
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <KpiTile
            label="Active Agents"
            value="6 Delegated"
            hint="↑ 2 running live tasks"
            hintTone="up"
            icon={<Zap />}
          />
          <KpiTile
            label="Tasks Resolved"
            value="94.2%"
            hint="18 completed today"
            icon={<Check />}
            tone="blue"
          />
          <KpiTile
            label="Time Saved"
            value="4.8 Hours"
            hint="This week alone"
            icon={<Clock />}
            tone="purple"
          />
        </div>
      </Surface>

      {/* 6. Inputs */}
      <Surface level={1} className="space-y-5 p-5 sm:p-6">
        <SectionHeader title="6. Inputs, Textarea, Search & 60px Composer" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Input placeholder="Type workspace name..." />
          <div className="atlas-search-pill flex h-[46px] items-center gap-2.5 rounded-full px-4">
            <Sparkles width={16} height={16} className="text-brand" />
            <input
              placeholder="Ask Atlas anything..."
              className="w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
            />
            <kbd className="rounded-[7px] bg-[var(--bg-recessed)] bg-card border px-2 py-0.5 font-mono text-xs text-muted-foreground">
              ⌘K
            </kbd>
          </div>
        </div>
        <Textarea rows={3} placeholder="Add context, deadline notes, or instructions..." />
        <div className="flex flex-wrap gap-2">
          {["Summarise my week", "Draft a reply to Northwind"].map((t) => (
            <FilterChip key={t}>{t}</FilterChip>
          ))}
        </div>
        <div className="atlas-composer flex h-[60px] items-center justify-between gap-3 rounded-full pl-4 pr-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Button variant="ghost" size="icon" className="rounded-full" aria-label="Attach">
              <Paperclip width={17} height={17} />
            </Button>
            <input
              placeholder="Ask Atlas or delegate a task..."
              className="w-full bg-transparent text-[14.5px] outline-none placeholder:text-muted-foreground"
            />
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="tactile"
              size="icon"
              className="h-10 w-10 rounded-full"
              aria-label="Voice"
            >
              <Mic width={17} height={17} />
            </Button>
            <Button variant="dark" size="icon" className="h-10 w-10 rounded-full" aria-label="Send">
              <ArrowRight width={17} height={17} />
            </Button>
          </div>
        </div>
      </Surface>

      {/* 7. Badges & chips */}
      <Surface level={1} className="space-y-5 p-5 sm:p-6">
        <SectionHeader title="7. Status Badges (26px) & Filter Chips (30px)" />
        <Surface className="space-y-5 p-5">
          <div className="flex flex-wrap gap-2">
            {(["danger", "purple", "info", "success", "warning", "brand", "neutral"] as const).map(
              (v) => (
                <Badge key={v} variant={v} dot>
                  {v}
                </Badge>
              ),
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {(["danger", "purple", "info", "success", "warning", "brand", "neutral"] as const).map(
              (v) => (
                <Badge key={v} variant={v} appearance="solid" dot>
                  {v}
                </Badge>
              ),
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {["Legal", "Finance", "Hiring", "Vendors"].map((c) => (
              <FilterChip
                key={c}
                active={!!chips[c]}
                onClick={() => setChips((s) => ({ ...s, [c]: !s[c] }))}
              >
                {c}
              </FilterChip>
            ))}
            <FilterChip active variant="solid">
              Solid active
            </FilterChip>
          </div>
        </Surface>
      </Surface>

      {/* 8. Overlays */}
      <Surface level={1} className="space-y-5 p-5 sm:p-6">
        <SectionHeader title="8. Tooltips, Modals & Offcanvas Drawers" />
        <div className="flex flex-wrap items-center gap-2.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="sm" variant="light">
                Top tooltip
              </Button>
            </TooltipTrigger>
            <TooltipContent>Quick Command · ⌘K</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="sm" variant="light">
                Right
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">6 agents online</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button size="sm" variant="brand">
                Rich light tip
              </Button>
            </TooltipTrigger>
            <TooltipContent variant="rich">
              <div className="text-xs font-semibold">Legal Agent · SLA 2h</div>
              <div className="mt-0.5 text-[11.5px] opacity-75">
                Reviews vendor renewals and flags non-standard clauses.
              </div>
            </TooltipContent>
          </Tooltip>
          <Button size="sm" variant="dark" onClick={() => setDialog("delegate")}>
            Delegate modal
          </Button>
          <Button size="sm" variant="destructive" onClick={() => setDialog("delete")}>
            Delete confirm
          </Button>
          <Button size="sm" variant="light" onClick={() => setDrawer("left")}>
            Left drawer
          </Button>
          <Button size="sm" variant="light" onClick={() => setDrawer("right")}>
            Right inspector
          </Button>
        </div>
      </Surface>

      {/* 9. Lists, billing, pagination */}
      <Surface level={1} className="space-y-6 p-5 sm:p-6">
        <SectionHeader title="9. Group List, Billing Card & Pagination" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <GroupList>
            <GroupListHeader>Approvals · 2</GroupListHeader>
            <ListRow
              title="Northwind MSA Renewal"
              subtitle="Legal Agent · Updated 14m ago"
              chevron
              onClick={() => proToast.info("Opened")}
            />
            <GroupListHeader>Workspace</GroupListHeader>
            <ListRow
              title="Auto-approve routine renewals"
              subtitle="Under $1,500 monthly threshold"
              trailing={<Switch checked={autoApprove} onCheckedChange={setAutoApprove} />}
            />
            <ListRow
              title="Production API Key"
              subtitle="sk_live_••••f31c"
              trailing={
                <Button size="sm" variant="light" className="h-8 text-xs">
                  Copy
                </Button>
              }
            />
          </GroupList>
          <Surface className="space-y-4 p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[15px] font-semibold">Invoice #INV-2026-114</div>
                <div className="text-xs text-muted-foreground">
                  Enterprise · November cycle
                </div>
              </div>
              <Badge variant="warning" dot>
                Due Nov 25
              </Badge>
            </div>
            <div className="space-y-2 border-t border-[var(--hairline)] pt-2 text-[13px]">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Seats (12 × $35)</span>
                <span className="font-medium">$420.00</span>
              </div>
              <div className="flex justify-between border-t border-[var(--hairline)] pt-2 text-[14.5px] font-semibold">
                <span>Total Due</span>
                <span>$587.37</span>
              </div>
            </div>
            <div className="flex justify-between gap-2.5">
              <Button size="sm" variant="light">
                Download PDF
              </Button>
              <Button size="sm" variant="dark">
                Pay $587.37
              </Button>
            </div>
          </Surface>
        </div>
        <Surface className="p-4">
          <ProPagination
            page={page}
            pageSize={pageSize}
            total={120}
            onPage={setPage}
            onPageSize={(n) => {
              setPageSize(n);
              setPage(1);
            }}
          />
        </Surface>
      </Surface>

      <Dialog open={dialog === "delegate"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delegate New Task</DialogTitle>
            <DialogDescription>Assign an action directly to a department agent.</DialogDescription>
          </DialogHeader>
          <Surface className="space-y-3.5 p-4">
            <Input defaultValue="Review Q4 vendor renewal terms" className="h-[42px]" />
            <Select value={agent} onValueChange={setAgent}>
              <SelectTrigger className="h-[42px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="legal">Legal Agent</SelectItem>
                <SelectItem value="finance">Finance Agent</SelectItem>
              </SelectContent>
            </Select>
          </Surface>
          <DialogFooter className="gap-2.5">
            <Button variant="light" onClick={() => setDialog(null)}>
              Cancel
            </Button>
            <Button
              variant="dark"
              onClick={() => {
                setDialog(null);
                proToast.mint("Task delegated");
              }}
            >
              Send to Agent
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={dialog === "delete"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Conversation?</DialogTitle>
            <DialogDescription>This removes the thread and its voice transcript.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2.5">
            <Button variant="light" onClick={() => setDialog(null)}>
              Keep Thread
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setDialog(null);
                proToast.error("Thread deleted", { description: "Moved to archive for 30 days." });
              }}
            >
              Delete Permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Sheet open={drawer !== null} onOpenChange={(o) => !o && setDrawer(null)}>
        <SheetContent side={drawer ?? "right"} showClose>
          <SheetHeader>
            <SheetTitle>{drawer === "left" ? "Conversations" : "Live Inspector"}</SheetTitle>
          </SheetHeader>
          <div className="mt-4 space-y-2">
            <Surface className="p-3.5">
              <div className="text-[13.5px] font-semibold">What is blocked today?</div>
              <div className="text-xs text-muted-foreground">Now · 2 active blockers</div>
            </Surface>
            <div className="list-row-hover  rounded-[12px] p-3.5">
              <div className="text-[13.5px] font-medium">Morning brief</div>
              <div className="text-xs text-muted-foreground">09:30 · 4 items</div>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </main>
  );
}

function ToastStudio() {
  const items: Array<[string, string, () => void]> = [
    [
      "1. Mint Confirmation Pill",
      "Delegated-action banner",
      () => proToast.mint('Sent "Finish vendor review" to Legal Agent'),
    ],
    [
      "2. Brand Action Toast",
      "Brand orb + timer hairline",
      () =>
        proToast.brand("Atlas is handling your request", { description: "Monitoring 2 agents." }),
    ],
    [
      "3. Elevated Info Card",
      "Soft blue icon badge",
      () => proToast.info("Calendar synced", { description: "Vendor call moved to 3:00 PM." }),
    ],
    [
      "4. Warning Notice",
      "Soft amber icon badge",
      () =>
        proToast.warning("WhatsApp token expiring", { description: "Reconnect within 48 hours." }),
    ],
    [
      "5. Error / Destructive",
      "Rose badge + Retry",
      () =>
        proToast.error("Sync failed", {
          description: "Could not reach webhook.",
          onRetry: () => proToast.info("Retrying…"),
        }),
    ],
    [
      "6. Undo Action Toast",
      "Undo pill",
      () =>
        proToast.undo('Archived "Vendor options"', {
          onUndo: () => proToast.pill("Restored thread"),
        }),
    ],
    [
      "7. Async Progress",
      "Brand progress bar",
      () => {
        const p = proToast.progress("Syncing 7 channels…", 35);
        setTimeout(() => p.update(70), 700);
        setTimeout(() => p.done("Synced"), 1600);
      },
    ],
    [
      "8. Agent Message",
      "Avatar + timestamp",
      () => proToast.agent("Legal Agent", "Redlines ready for Northwind contract."),
    ],
    ["9. Dark Micro Pill", "Compact status pill", () => proToast.pill("Copied to clipboard")],
    [
      "10. Approval Toast",
      "Approve / Dismiss",
      () =>
        proToast.approval("Approve Q4 software renewal?", {
          description: "Finance flagged $1,240.",
          onApprove: () => proToast.mint("Renewal approved"),
        }),
    ],
  ];
  return (
    <section className="space-y-5">
      <div className="px-1 pt-1">
        <h1 className="pro-page-title">Toast Studio (10)</h1>
        <p className="mt-1 text-base text-muted-foreground">
          All variants go through sonner — max 3 stacked, top-right.
        </p>
      </div>
      <Surface level={1} className="p-5 sm:p-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {items.map(([title, sub, fire]) => (
            <Surface key={title} className="flex items-center justify-between gap-4 p-4">
              <div>
                <div className="text-base font-semibold">{title}</div>
                <div className="text-xs text-muted-foreground">{sub}</div>
              </div>
              <Button size="sm" variant="light" onClick={fire}>
                Trigger
              </Button>
            </Surface>
          ))}
        </div>
      </Surface>
    </section>
  );
}
