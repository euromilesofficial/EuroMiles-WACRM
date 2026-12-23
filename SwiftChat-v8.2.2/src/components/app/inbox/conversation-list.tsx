import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { useNavLabel } from "@/lib/i18n/nav-label";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch, Link } from "@tanstack/react-router";
import { Skeleton } from "@/components/ui/skeleton";
import { menuItemClass } from "@/lib/menu-item-class";
import { ScrollArea } from "@/components/ui/scroll-area";

import {
  Search,
  ArrowUpDown,
  Inbox as InboxIcon,
  CheckSquare,
  Tag,
  SlidersHorizontal,
  RefreshCw,
  AlertCircle,
  AlertTriangle,
  ChevronsUpDown,
  ChevronDown,
  Check,
  Settings2,
  Info,
  Plus,
  X,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { useTenantTimezone } from "@/hooks/use-timezone";
import { formatInTimezone } from "@/lib/datetime/timezone";
import {
  useConversations,
  useConversationCounts,
  useChannelUnreadCounts,
  useInfiniteScroll,
  useWorkspaceTypingIndicators,
  type ConversationFilter,
  type ConversationSort,
  type ConversationRow,
  type InboxChannel,
} from "@/hooks/use-conversations";
import {
  FILTERABLE_CHANNELS,
  channelLabel,
  channelSetupPath,
  isFilterableChannel,
} from "@/lib/inbox/channel-capabilities";
import {
  normalizeChannelAccounts,
  mergeAccountSources,
  type SyncedChannelAccount,
} from "@/lib/inbox/account-sync";
import { useLiveChatAccounts, liveChatAccountId } from "@/hooks/use-livechat-accounts";
import { externalAccountKeyForConversation } from "@/lib/inbox/external-account-ids";
import { useInboxChannelRefresh } from "@/hooks/use-inbox-channel-refresh";
import { useExternalChannelAccounts } from "@/hooks/use-external-accounts";

import { ChannelIcon } from "./channel-icon";
import { useCurrentWorkspace, useWorkspaceMembers } from "@/hooks/use-workspace";
import { useChannelAccounts, type ChannelAccountRow } from "@/hooks/use-channel-accounts";

import {
  ConversationListItem,
  ConversationListItemSkeleton,
  type ConversationListAction,
} from "./conversation-list-item";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { resolveContactDisplayName, resolveContactInitials } from "@/lib/inbox/contact-display";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { LabelManagerDialog } from "./label-manager";
import { AdvancedSearchDialog } from "./advanced-search";
import { BulkActionsBar } from "./bulk-actions-bar";
import { BulkLinkContactDialog } from "./bulk-link-contact-dialog";
import { toast } from "sonner";
import {
  useSetConversationLabels,
  useBulkUpdateConversations,
  useExportConversations,
  useLabels,
} from "@/hooks/use-inbox-organization";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  useInboxSyncSettings,
  SYNC_INTERVAL_OPTIONS,
  SYNC_BUTTON_OPTIONS,
  type SyncButtonMode,
} from "@/lib/inbox/sync-settings";
import { cn } from "@/lib/utils";
import { EmptyState as SharedEmptyState } from "@/shared/components/empty-state";
import { useOpenTaskCounts } from "@/hooks/use-conversation-tasks";
import { InboxViewMenu } from "./inbox-view-menu";
import type { InboxView } from "@/lib/inbox/inbox-views";

/** One completed conversation-list refresh, kept for the sync details panel. */
type SyncRun = {
  at: number;
  ms: number;
  count: number;
  ok: boolean;
  error: string | null;
};

type Props = {
  headerActions?: React.ReactNode;
  /** Desktop rail collapsed state (68px avatar rail). */
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  selectedId?: string;
  onSelect: (c: ConversationRow) => void;
  onItemAction?: (conversation: ConversationRow, action: ConversationListAction) => void;
  inboxId?: string | null;
  inboxView: InboxView;
  onInboxViewChange: (view: InboxView) => void;
  /** Optional controlled filter (from the view menu). Falls back to internal state. */
  filter?: ConversationFilter;
  onFilterChange?: (f: ConversationFilter) => void;
  onScopeChange?: (scope: { channels: InboxChannel[]; accountId: string | null }) => void;
  /** True when the dedicated "Pinned" view is active (shows every pinned row). */
  pinnedView?: boolean;
};

const FILTER_LABEL_KEYS = {
  all: "list.filters.all",
  unread: "list.filters.unread",
  mine: "list.filters.mine",
  unassigned: "list.filters.unassigned",
  open: "list.filters.open",
  pending: "list.filters.pending",
  resolved: "list.filters.resolved",
  starred: "list.filters.starred",
  archived: "list.filters.archived",
  snoozed: "list.filters.snoozed",
} as const satisfies Record<ConversationFilter, string>;

const SORT_LABEL_KEYS = {
  recent: "list.sort.shortRecent",
  oldest: "list.sort.shortOldest",
  priority: "list.sort.shortPriority",
  unread: "list.sort.shortUnread",
} as const satisfies Record<ConversationSort, string>;

const SYNC_BUTTON_LABEL_KEYS = {
  always: "list.syncSettings.buttonModes.always",
  "auto-off": "list.syncSettings.buttonModes.autoOff",
  never: "list.syncSettings.buttonModes.never",
} as const satisfies Record<SyncButtonMode, string>;

function syncIntervalLabel(
  value: number,
  fallback: string,
  t: TFunction<["inbox", "common"]>,
): string {
  switch (value) {
    case 0:
      return t("list.syncSettings.intervals.off");
    case 10_000:
      return t("list.syncSettings.intervals.tenSeconds");
    case 30_000:
      return t("list.syncSettings.intervals.thirtySeconds");
    case 60_000:
      return t("list.syncSettings.intervals.oneMinute");
    case 300_000:
      return t("list.syncSettings.intervals.fiveMinutes");
    default:
      return fallback;
  }
}

function formatSyncAgoLocalized(
  at: number | null,
  locale: string,
  neverLabel: string,
  now: number = Date.now(),
): string {
  if (!at) return neverLabel;
  const s = Math.max(0, Math.round((now - at) / 1000));
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "narrow" });
  if (s < 5) return rtf.format(0, "second");
  if (s < 60) return rtf.format(-s, "second");
  const m = Math.floor(s / 60);
  if (m < 60) return rtf.format(-m, "minute");
  const h = Math.floor(m / 60);
  if (h < 24) return rtf.format(-h, "hour");
  return rtf.format(-Math.floor(h / 24), "day");
}

function formatSyncDurationLocalized(ms: number | null, locale: string): string {
  if (ms == null) return "—";
  if (ms < 1000) {
    return new Intl.NumberFormat(locale, {
      style: "unit",
      unit: "millisecond",
      unitDisplay: "narrow",
    }).format(Math.max(1, Math.round(ms)));
  }
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: "second",
    unitDisplay: "narrow",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(ms / 1000);
}

/** Per-workspace localStorage key for the selected inbox account filter. */
const accountKey = (workspaceId?: string) => `swiftchat.inbox.account.${workspaceId ?? "none"}`;

/** Per-workspace localStorage key for the selected channel tile filters. */
const channelsKey = (workspaceId?: string) => `swiftchat.inbox.channels.${workspaceId ?? "none"}`;

function readSavedAccountId(workspaceId?: string): string | null {
  if (typeof window === "undefined" || !workspaceId) return null;
  try {
    return window.localStorage.getItem(accountKey(workspaceId));
  } catch {
    return null;
  }
}

function writeSavedAccountId(workspaceId: string | undefined, id: string | null) {
  if (typeof window === "undefined" || !workspaceId) return;
  try {
    if (id) window.localStorage.setItem(accountKey(workspaceId), id);
    else window.localStorage.removeItem(accountKey(workspaceId));
  } catch {
    /* storage unavailable */
  }
}

function readSavedChannels(workspaceId?: string): InboxChannel[] {
  if (typeof window === "undefined" || !workspaceId) return [];
  try {
    const raw = window.localStorage.getItem(channelsKey(workspaceId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isFilterableChannel);
  } catch {
    return [];
  }
}

function writeSavedChannels(workspaceId: string | undefined, channels: InboxChannel[]) {
  if (typeof window === "undefined" || !workspaceId) return;
  try {
    if (channels.length > 0) {
      window.localStorage.setItem(channelsKey(workspaceId), JSON.stringify(channels));
    } else {
      window.localStorage.removeItem(channelsKey(workspaceId));
    }
  } catch {
    /* storage unavailable */
  }
}

/** Per-workspace localStorage key for the inbox search term. */
const searchKey = (workspaceId?: string) => `swiftchat.inbox.search.${workspaceId ?? "none"}`;

function readSavedSearch(workspaceId?: string): string {
  if (typeof window === "undefined" || !workspaceId) return "";
  try {
    return window.localStorage.getItem(searchKey(workspaceId)) ?? "";
  } catch {
    return "";
  }
}

function writeSavedSearch(workspaceId: string | undefined, term: string) {
  if (typeof window === "undefined" || !workspaceId) return;
  try {
    if (term.trim()) window.localStorage.setItem(searchKey(workspaceId), term);
    else window.localStorage.removeItem(searchKey(workspaceId));
  } catch {
    /* storage unavailable */
  }
}

/**
 * Connection status badge for an account row in the selector.
 *
 * Live Chat "accounts" are chatbots, so this is how you tell a live widget bot
 * from a disabled/archived one at a glance; the same badge is reused for every
 * channel since they all carry a normalized `status`.
 */
function AccountStatusBadge({
  status,
  reason,
  className,
}: {
  status?: string | null;
  reason?: string | null;
  className?: string;
}) {
  const { t } = useTranslation(["inbox", "common"]);
  const s = (status ?? "").toLowerCase();
  const tone =
    s === "connected"
      ? { variant: "success" as const, label: t("list.accountStatus.connected") }
      : s === "pending" || s === "syncing"
        ? { variant: "warning" as const, label: t("list.accountStatus.syncing") }
        : s === "error" || s === "invalid"
          ? { variant: "danger" as const, label: t("list.accountStatus.error") }
          : { variant: "neutral" as const, label: t("common:status.disabled") };

  return (
    <Badge
      variant={tone.variant}
      dot
      title={reason ?? tone.label}
      className={`shrink-0 ${className ?? ""}`}
    >
      {tone.label}
    </Badge>
  );
}

export function ConversationList({
  headerActions,
  collapsed = false,
  onToggleCollapse,
  selectedId,
  onSelect,
  onItemAction,
  inboxId,
  inboxView,
  onInboxViewChange,
  filter: filterProp,
  onFilterChange,
  onScopeChange,
  pinnedView = false,
}: Props) {
  const { t, i18n } = useTranslation(["inbox", "common"]);
  const locale = i18n.language || "en";
  const navLabel = useNavLabel();
  const tenantTimezone = useTenantTimezone();
  const [filterState, setFilterState] = useState<ConversationFilter>("all");
  const filter = filterProp ?? filterState;
  const setFilter = (f: ConversationFilter) => {
    if (onFilterChange) onFilterChange(f);
    else setFilterState(f);
  };
  const [sort, setSort] = useState<ConversationSort>("recent");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [channels, setChannels] = useState<InboxChannel[]>([]);
  const [selectMode, setSelectMode] = useState(false);
  const [pinnedExpanded, setPinnedExpanded] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [labelsOpen, setLabelsOpen] = useState(false);
  const [accountId, setAccountIdState] = useState<string | null>(null);

  // A selection made under one filter/channel/account/search must not survive
  // into a different view — otherwise rows picked earlier can silently ride
  // along into a later bulk action (e.g. Delete) on a view the user can no
  // longer see them in.
  useEffect(() => {
    setSelectedIds(new Set());
  }, [filter, channels, accountId, debouncedSearch]);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [accountSearch, setAccountSearch] = useState("");
  const isMobile = useIsMobile();
  const accountSearchRef = useRef<HTMLInputElement>(null);
  const { active: workspace } = useCurrentWorkspace();

  // Quick per-item actions (Assign / Label / Link contact / Export) in each
  // row's own menu — these used to require bulk-select, which made them
  // unusable for the common case of acting on a single conversation.
  const { data: quickActionMembers = [] } = useWorkspaceMembers(workspace?.id);
  const { data: quickActionLabels = [] } = useLabels();
  const quickAssign = useBulkUpdateConversations();
  const setConversationLabels = useSetConversationLabels();
  const quickExport = useExportConversations();
  const [linkContactId, setLinkContactId] = useState<string | null>(null);

  const handleQuickAssign = async (conversationId: string, userId: string | null) => {
    try {
      await quickAssign.mutateAsync({
        ids: [conversationId],
        patch: { assigned_to: userId ?? "" },
      });
      toast.success(userId ? t("list.toasts.assigned") : t("list.toasts.unassigned"));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const handleQuickApplyLabels = async (conversationId: string, labelIds: string[]) => {
    // The submenu is a checkbox list seeded from the conversation's own
    // labels, so unchecking one has to take it off — not just skip adding it.
    const current = (conversations ?? [])
      .find((c) => c.id === conversationId)
      ?.labels?.map((l) => l.id);
    try {
      const { added, removed } = await setConversationLabels.mutateAsync({
        conversationId,
        labelIds,
        currentLabelIds: current ?? [],
      });
      if (added || removed) toast.success(t("list.toasts.labelsUpdated"));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const handleQuickExport = async (conversationId: string) => {
    try {
      await quickExport.mutateAsync([conversationId]);
      toast.success(t("list.toasts.exportDownloaded"));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const handleQuickDelete = async (conversationId: string) => {
    if (!(await confirmDialog(t("list.confirmDelete")))) return;
    try {
      // Same patch + mutation as the bulk "Delete" action, scoped to one id.
      await quickAssign.mutateAsync({ ids: [conversationId], patch: { delete: true } });
      toast.success(t("list.toasts.deleted"));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const {
    data: accountsData,
    isError: accountsError,
    error: accountsErrorObj,
    isFetching: accountsFetching,
    refetch: refetchAccounts,
  } = useChannelAccounts(workspace?.id);
  // Live Chat has no `channel_accounts` rows — widget-enabled chatbots are the
  // accounts, projected into the same shape so the selector treats them alike.
  const { data: liveChatAccounts } = useLiveChatAccounts(workspace?.id);
  // Telegram / Messenger / Instagram each have their own provider table.
  const { data: externalAccounts } = useExternalChannelAccounts(workspace?.id);
  // Validate providers at the sync boundary: rows with an unsupported
  // `provider` never reach inbox state, they are surfaced as an error instead.
  // `mergeAccountSources` additionally drops rows left over from another
  // workspace and de-duplicates ids, so a partially-settled merge can never
  // point the thread view at a stale account.
  const { accounts, invalid: invalidAccounts } = useMemo(
    () =>
      normalizeChannelAccounts<ChannelAccountRow>(
        mergeAccountSources<ChannelAccountRow>(
          workspace?.id,
          accountsData,
          externalAccounts,
          liveChatAccounts,
        ),
      ),
    [workspace?.id, accountsData, externalAccounts, liveChatAccounts],
  );

  const selectedAccount = accounts.find((a) => a.id === accountId) ?? null;

  // "Which mailbox / number did this land on?" — with several accounts on one
  // channel the contact name alone doesn't say. Keyed by the same synthetic
  // ids the selector uses, so provider-table and Live Chat accounts match too.
  const accountLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of accounts) {
      const label = (a.phone_number ?? a.display_name ?? "").trim();
      if (label) map.set(a.id, label);
    }
    return map;
  }, [accounts]);

  /** The account label to show on a row, or undefined when it adds nothing. */
  const rowAccountLabel = (c: ConversationRow): string | undefined => {
    // Filtered to one account already — the header says which.
    if (accountId || accountLabelById.size < 2) return undefined;
    const meta = (c.metadata ?? {}) as Record<string, unknown>;
    const botId = typeof meta.chatbot_id === "string" ? meta.chatbot_id : null;
    const key =
      (botId ? liveChatAccountId(botId) : null) ??
      externalAccountKeyForConversation(
        c.channel,
        typeof meta.account_id === "string" ? meta.account_id : null,
      ) ??
      c.channel_account_id;
    return key ? accountLabelById.get(key) : undefined;
  };

  // Switching channel/account force-fetches the list, folder counts and unread
  // badges so a stale cached page never survives the switch.
  useInboxChannelRefresh(workspace?.id, channels, accountId);

  // Keep the selected account + channels in the URL so the inbox view is shareable.
  const navigate = useNavigate();
  const urlSearchParams = useSearch({ strict: false }) as {
    account?: string;
    q?: string;
    channels?: string;
  };
  const urlAccountId = urlSearchParams.account ?? null;
  const urlQ = urlSearchParams.q ?? null;
  const urlChannelsRaw = urlSearchParams.channels ?? null;
  const urlChannels: InboxChannel[] = (urlChannelsRaw ?? "")
    .split(",")
    .map((c) => c.trim())
    .filter(isFilterableChannel);
  useEffect(() => {
    onScopeChange?.({ channels, accountId });
  }, [channels, accountId, onScopeChange]);
  const syncFiltersToUrl = (id: string | null, chs?: InboxChannel[]) => {
    navigate({
      to: ".",
      search: (prev: Record<string, unknown>) => ({
        ...prev,
        account: id ?? undefined,
        ...(chs === undefined ? {} : { channels: chs.length > 0 ? chs.join(",") : undefined }),
      }),
      replace: true,
    });
  };
  const syncAccountToUrl = (id: string | null) => syncFiltersToUrl(id);
  const setAccountId = (id: string | null) => {
    setAccountIdState(id);
    syncAccountToUrl(id);
  };

  /** Update channel filter state + per-workspace storage + URL in one place. */
  const applyChannels = (next: InboxChannel[], accountForUrl?: string | null) => {
    setChannels(next);
    writeSavedChannels(workspace?.id, next);
    syncFiltersToUrl(accountForUrl === undefined ? accountId : accountForUrl, next);
  };

  const filteredAccounts = accountSearch.trim()
    ? accounts.filter((a) => {
        const q = accountSearch.toLowerCase();
        return (
          a.display_name.toLowerCase().includes(q) ||
          (a.phone_number?.toLowerCase().includes(q) ?? false) ||
          channelLabel(a.channel).toLowerCase().includes(q)
        );
      })
    : accounts;

  /** Select an account (or "All") and mirror it onto the channel filter. */
  const selectAccount = (a: SyncedChannelAccount<ChannelAccountRow> | null) => {
    setAccountIdState(a?.id ?? null);
    setAccountMenuOpen(false);
    setAccountSearch("");
    const nextChannels: InboxChannel[] = (() => {
      if (!a) return [];
      return FILTERABLE_CHANNELS.includes(a.channel) ? [a.channel] : [];
    })();
    writeSavedAccountId(workspace?.id, a?.id ?? null);
    applyChannels(nextChannels, a?.id ?? null);
  };

  // Focus the account search input when the dropdown opens.
  useEffect(() => {
    if (accountMenuOpen) {
      const t = setTimeout(() => accountSearchRef.current?.focus(), 50);
      return () => clearTimeout(t);
    }
  }, [accountMenuOpen]);

  // Restore the chosen account/channel filter once the account list has loaded.
  // The URL query param wins over the per-workspace localStorage fallback so
  // shared/bookmarked inbox links open with the same account selected.
  // Treat a failed sync as "settled" so the restore effect still applies the
  // saved channel filter instead of hanging in the loading state forever.
  const accountsLoaded = accountsData !== undefined || accountsError;
  const restoredRef = useRef(false);
  useEffect(() => {
    if (restoredRef.current || !workspace?.id || !accountsLoaded) return;
    restoredRef.current = true;
    const savedAccountId = urlAccountId ?? readSavedAccountId(workspace.id);
    // URL channels win over the per-workspace localStorage fallback.
    const savedChannels = urlChannels.length > 0 ? urlChannels : readSavedChannels(workspace.id);
    const match = savedAccountId ? accounts.find((a) => a.id === savedAccountId) : null;
    if (match) {
      setAccountIdState(match.id);
      writeSavedAccountId(workspace.id, match.id);
      const ch = match.channel;
      const next = FILTERABLE_CHANNELS.includes(ch) ? [ch] : [];
      setChannels(next);
      writeSavedChannels(workspace.id, next);
      if (!urlAccountId || urlChannels.join(",") !== next.join(",")) {
        syncFiltersToUrl(match.id, next);
      }
    } else {
      // Stale account (deleted, or belongs to another workspace) — purge it
      // from the URL and from this workspace's saved filter.
      if (savedAccountId) writeSavedAccountId(workspace.id, null);
      setChannels(savedChannels);
      writeSavedChannels(workspace.id, savedChannels);
      if (urlAccountId || urlChannels.join(",") !== savedChannels.join(",")) {
        syncFiltersToUrl(null, savedChannels);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace?.id, accountsLoaded, accounts.length, urlAccountId, urlChannelsRaw]);

  // Switching workspaces invalidates the current account filter immediately:
  // clear state and drop the inherited ?account= param so the new workspace
  // never renders another tenant's account selection while accounts load.
  const prevWorkspaceRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    const prev = prevWorkspaceRef.current;
    prevWorkspaceRef.current = workspace?.id;
    if (prev === workspace?.id) return;
    restoredRef.current = false;
    setAccountIdState(null);
    setChannels([]);
    if (prev !== undefined) {
      // Search terms are per-workspace too — clear and re-restore.
      searchRestoredRef.current = false;
      setSearch("");
      setDebouncedSearch("");
    }
    // On first mount keep the URL params (they target the current workspace).
    if (prev !== undefined && (urlAccountId || urlQ || urlChannelsRaw)) {
      navigate({
        to: ".",
        search: (p: Record<string, unknown>) => ({
          ...p,
          account: undefined,
          q: undefined,
          channels: undefined,
        }),
        replace: true,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace?.id]);

  // React to external URL changes (e.g. the topbar badge clear button) so the
  // account/channel filters stay in sync with the URL after the initial restore.
  useEffect(() => {
    if (!restoredRef.current) return;
    if (urlAccountId === accountId && urlChannels.join(",") === channels.join(",")) return;
    setAccountIdState(urlAccountId);
    writeSavedAccountId(workspace?.id, urlAccountId);
    let nextChannels: InboxChannel[] = urlChannels;
    if (urlAccountId) {
      const match = accounts.find((a) => a.id === urlAccountId);
      if (match) {
        const ch = match.channel;
        nextChannels = FILTERABLE_CHANNELS.includes(ch) ? [ch] : [];
      }
    }
    setChannels(nextChannels);
    writeSavedChannels(workspace?.id, nextChannels);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlAccountId, urlChannelsRaw, accountId, accounts.length, workspace?.id]);

  const [advOpen, setAdvOpen] = useState(false);

  /** Channel that a given account maps onto in the filter row. */
  const accountChannel = (a: SyncedChannelAccount<ChannelAccountRow>) => a.channel;

  // Toggling channels manually must drop an account selection that no longer matches.
  const toggleChannel = (c: InboxChannel) => {
    const next = channels.includes(c) ? channels.filter((x) => x !== c) : [...channels, c];
    let nextAccount: string | null = accountId;
    if (selectedAccount) {
      const accCh = accountChannel(selectedAccount);
      if (next.length !== 1 || next[0] !== accCh) {
        nextAccount = null;
        setAccountIdState(null);
        writeSavedAccountId(workspace?.id, null);
      }
    }
    applyChannels(next, nextAccount);
  };

  /** Reset everything back to "All accounts / All channels / All conversations". */
  const resetFilters = () => {
    setSearch("");
    selectAccount(null);
    setFilter("all");
  };

  // ⌘K / Ctrl+K opens advanced search.
  // `defaultPrevented` is checked first so this backs off when another ⌘K
  // owner (the composer's template picker, or the app-wide command palette in
  // layout-context.tsx) already claimed the same keydown — otherwise several
  // unrelated ⌘K dialogs opened on top of each other.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setAdvOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const onSetSearch = (e: Event) => {
      const next = (e as CustomEvent<string>).detail ?? "";
      setSearch(next);
      setDebouncedSearch(next);
    };
    window.addEventListener("inbox:set-search", onSetSearch);
    return () => window.removeEventListener("inbox:set-search", onSetSearch);
  }, []);

  // Restore the last search term for this workspace (URL wins over storage).
  const searchRestoredRef = useRef(false);
  useEffect(() => {
    if (searchRestoredRef.current || !workspace?.id) return;
    searchRestoredRef.current = true;
    const restored = urlQ ?? readSavedSearch(workspace.id);
    if (restored) {
      setSearch(restored);
      setDebouncedSearch(restored);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace?.id]);

  // Debounce the search term, then persist it (URL + per-workspace storage).
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      if (!searchRestoredRef.current) return;
      writeSavedSearch(workspace?.id, search);
      const next = search.trim() ? search : undefined;
      if ((urlQ ?? undefined) !== next) {
        navigate({
          to: ".",
          search: (prev: Record<string, unknown>) => ({ ...prev, q: next }),
          replace: true,
        });
      }
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, workspace?.id]);

  const qc = useQueryClient();
  const { data: counts } = useConversationCounts(inboxId);
  const { data: unreadCounts } = useChannelUnreadCounts(inboxId);
  const channelUnread = unreadCounts?.byChannel;
  const accountUnread = unreadCounts?.byAccount;
  // When one account is selected the badge must reflect that account only,
  // otherwise it shows every channel's unread total.
  const totalChannelUnread = accountId
    ? (accountUnread?.[accountId] ?? 0)
    : Object.values(channelUnread ?? {}).reduce((a, b) => a + (b ?? 0), 0);
  const {
    conversations,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    dataUpdatedAt,
  } = useConversations({
    filter,
    inboxId,
    search: debouncedSearch,
    sort,
    channels: channels.length > 0 ? channels : undefined,
    // Selecting one account must narrow the list to that account, not just to
    // its channel — several WhatsApp accounts share the `whatsapp` channel.
    accountId,
  });

  const selectedConversations = useMemo(
    () => conversations.filter((c) => selectedIds.has(c.id)),
    [conversations, selectedIds],
  );

  // Open linked-task counts for the visible rows (one query for the whole page).
  const { data: openTaskCounts } = useOpenTaskCounts(conversations.map((c) => c.id));

  // Pinned threads sit at the top: the first few inline, the rest behind a
  // toggle row. The dedicated "pinned" view shows all of them.
  const PINNED_INLINE_LIMIT = 3;
  const listItems = useMemo(() => {
    const isPinned = (c: (typeof conversations)[number]) => {
      const m = (c.metadata ?? {}) as Record<string, unknown>;
      return m.pinned === true || m.pinned === "true";
    };
    const pinnedRows = conversations.filter(isPinned);
    const otherRows = conversations.filter((c) => !isPinned(c));
    const showAllPinned = pinnedView || pinnedExpanded;
    const inline = showAllPinned ? pinnedRows : pinnedRows.slice(0, PINNED_INLINE_LIMIT);
    const hidden = pinnedRows.length - inline.length;
    const items: Array<
      { kind: "row"; c: (typeof conversations)[number] } | { kind: "toggle"; hidden: number }
    > = [
      ...inline.map((c) => ({ kind: "row" as const, c })),
      ...(hidden > 0 || (pinnedExpanded && pinnedRows.length > PINNED_INLINE_LIMIT)
        ? [{ kind: "toggle" as const, hidden }]
        : []),
      ...otherRows.map((c) => ({ kind: "row" as const, c })),
    ];
    return items;
  }, [conversations, pinnedView, pinnedExpanded]);

  // Typing indicators for the whole workspace, keyed by conversation id.
  const typingByConversation = useWorkspaceTypingIndicators();

  // Background/auto refetches stay silent; only an explicit manual sync shows
  // the "Updating conversations" feedback.
  const [manualSync, setManualSync] = useState(false);

  // Per-workspace sync preferences: background cadence + sync button visibility.
  const {
    settings: syncSettings,
    update: updateSyncSettings,
    showSyncButton,
  } = useInboxSyncSettings(workspace?.id);

  // Track when the last refetch (background or manual) finished and how long
  // it took, so the toolbar can prove background updates are still running.
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [lastSyncMs, setLastSyncMs] = useState<number | null>(null);
  // Rolling history of recent sync runs shown in the sync details panel.
  const [syncRuns, setSyncRuns] = useState<SyncRun[]>([]);

  const fetchStartedRef = useRef<number | null>(null);
  const countRef = useRef(0);
  countRef.current = conversations.length;
  const errorRef = useRef<unknown>(null);
  errorRef.current = isError ? error : null;
  useEffect(() => {
    if (isFetching) {
      if (fetchStartedRef.current == null) fetchStartedRef.current = Date.now();
      return;
    }
    if (fetchStartedRef.current != null) {
      const ms = Date.now() - fetchStartedRef.current;
      setLastSyncMs(ms);
      fetchStartedRef.current = null;
      const err = errorRef.current;
      setSyncRuns((prev) =>
        [
          {
            at: Date.now(),
            ms,
            count: countRef.current,
            ok: !err,
            error: err ? (err instanceof Error ? err.message : String(err)) : null,
          },
          ...prev,
        ].slice(0, 20),
      );
    }
    if (dataUpdatedAt) setLastSyncedAt(dataUpdatedAt);
  }, [isFetching, dataUpdatedAt, conversations.length, isError, error]);

  // Re-render the relative label on a slow tick so "2m ago" stays truthful.
  const [, setAgoTick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setAgoTick((n) => n + 1), 15_000);
    return () => window.clearInterval(t);
  }, []);
  const lastSyncedLabel = formatSyncAgoLocalized(lastSyncedAt, locale, t("list.sync.never"));

  // Track the most recent sync failure so the toolbar can surface *why* the
  // list may be stale and when it will try again.
  const [lastErrorAt, setLastErrorAt] = useState<number | null>(null);
  const [lastErrorMsg, setLastErrorMsg] = useState<string | null>(null);
  useEffect(() => {
    if (isError) {
      setLastErrorAt(Date.now());
      setLastErrorMsg(
        error instanceof Error
          ? error.message
          : typeof error === "string"
            ? error
            : t("list.sync.unknownError"),
      );
    } else if (!isFetching && dataUpdatedAt) {
      // A successful refresh clears the failure state.
      setLastErrorAt(null);
      setLastErrorMsg(null);
    }
  }, [isError, error, isFetching, dataUpdatedAt, t]);

  const syncFailed = isError || lastErrorAt != null;
  const retryIntervalMs = Math.max(syncSettings.refetchIntervalMs || 0, 15_000);
  const nextRetryAt = lastErrorAt != null ? lastErrorAt + retryIntervalMs : null;
  const nextRetryLabel = (() => {
    if (isFetching) return t("list.sync.retryingNow");
    if (nextRetryAt == null) return "—";
    const secs = Math.max(0, Math.round((nextRetryAt - Date.now()) / 1000));
    if (secs <= 0) return t("list.sync.anyMoment");
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "narrow" });
    if (secs < 60) return rtf.format(secs, "second");
    return rtf.format(Math.round(secs / 60), "minute");
  })();

  const syncNow = () => {
    setManualSync(true);
    void Promise.allSettled([
      refetch(),
      qc.invalidateQueries({ queryKey: ["conversation-counts"] }),
      qc.invalidateQueries({ queryKey: ["conversation-channel-unread"] }),
    ]).finally(() => setManualSync(false));
  };

  const sentinelRef = useInfiniteScroll(() => {
    if (hasNextPage && !isFetchingNextPage) fetchNextPage();
  }, hasNextPage ?? false);

  const selectChannel = (c: InboxChannel | null) => {
    setAccountIdState(null);
    writeSavedAccountId(workspace?.id, null);
    applyChannels(c ? [c] : [], null);
    setAccountMenuOpen(false);
    setAccountSearch("");
  };

  const accountsByChannel = (c: InboxChannel) =>
    filteredAccounts.filter((a) => accountChannel(a) === c);

  const q = accountSearch.trim().toLowerCase();
  const visibleChannels = FILTERABLE_CHANNELS.filter(
    (c) => !q || channelLabel(c).toLowerCase().includes(q) || accountsByChannel(c).length > 0,
  );

  const triggerTitle = selectedAccount
    ? selectedAccount.display_name
    : channels.length === 1
      ? channelLabel(channels[0]!)
      : t("list.channels.all");
  const singleChannelAccountCount =
    channels.length === 1 ? accounts.filter((a) => accountChannel(a) === channels[0]).length : 0;
  const triggerSubtitle = accountsError
    ? t("list.accounts.loadErrorShort")
    : !accountsLoaded
      ? t("list.accounts.loadingShort")
      : selectedAccount
        ? (selectedAccount.phone_number ?? channelLabel(accountChannel(selectedAccount)))
        : channels.length === 1
          ? t("list.accounts.count", { count: singleChannelAccountCount })
          : accounts.length > 0
            ? t("list.accounts.connectedCount", { count: accounts.length })
            : t("list.accounts.noneConnected");

  return (
    <TooltipProvider delayDuration={200}>
      {collapsed && (
        <div className="hidden min-[992px]:flex flex-col h-full bg-card">
          <div className="flex h-14 shrink-0 items-center justify-center border-b border-border px-2">
            {onToggleCollapse && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="iconSM"
                    onClick={onToggleCollapse}
                    aria-expanded={false}
                    aria-label={t("list.expandSidebar")}
                    className="h-9 w-9 rounded-lg text-muted-foreground hover:text-foreground"
                  >
                    <PanelLeftOpen className="h-4 w-4" aria-hidden />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="right">{t("list.expandSidebar")}</TooltipContent>
              </Tooltip>
            )}
          </div>

          <ScrollArea
            type="hover"
            className="min-h-0 flex-1 w-full"
            viewportClassName="[&>div]:!block [&>div]:!w-full"
            scrollBarClassName="w-1.5 right-0 py-1"
            role="listbox"
            aria-label={t("list.ariaLabel")}
          >
            <div className="flex flex-col items-center gap-3 px-2 py-3.5">
              {isLoading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-10 rounded-full" />
                ))
              ) : conversations.length === 0 ? (
                <div className="py-6 text-muted-foreground" title={t("list.empty.noneYet")}>
                  <InboxIcon className="h-4 w-4" aria-hidden />
                </div>
              ) : (
                listItems.map((item) => {
                  if (item.kind === "toggle") return null;
                  const c = item.c;
                  const resolvedName = resolveContactDisplayName(c.contact);
                  const name =
                    resolvedName === "Unknown contact"
                      ? t("listItem.unknownContact")
                      : resolvedName;
                  const initials = resolveContactInitials(c.contact);
                  const active = c.id === selectedId;
                  const unread = c.unread_count > 0;
                  const preview = c.last_message_preview ?? t("listItem.noMessagesYet");
                  return (
                    <Tooltip key={c.id}>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() => onSelect(c)}
                          aria-label={name}
                          aria-current={active ? "true" : undefined}
                          className={cn(
                            "relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl transition-colors control-focus",
                            active
                              ? "bg-[var(--bg-row-hover)] ring-1 ring-primary/40"
                              : "hover:bg-[var(--bg-row-hover)]",
                          )}
                        >
                          <div className="relative">
                            <Avatar className="h-9 w-9">
                              <AvatarImage src={c.contact?.avatar_url ?? undefined} alt={name} />
                              <AvatarFallback className="text-xs font-medium">
                                {initials || "?"}
                              </AvatarFallback>
                            </Avatar>
                            <ChannelIcon
                              channel={c.channel}
                              boxed
                              className="conv-row-channel absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-card"
                              iconClassName="h-full w-full"
                            />
                            {unread && (
                              <span className="absolute -right-1 -top-1 min-w-[16px] h-4 rounded-full bg-primary px-1 text-[10px] font-semibold leading-4 text-center text-primary-foreground">
                                {c.unread_count > 99 ? "99+" : c.unread_count}
                              </span>
                            )}
                          </div>
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="right" className="max-w-56 space-y-0.5">
                        <div className="font-medium leading-tight">{name}</div>
                        <div className="line-clamp-2 text-xs opacity-80">{preview}</div>
                      </TooltipContent>
                    </Tooltip>
                  );
                })
              )}
            </div>
          </ScrollArea>
        </div>
      )}
      <div className={cn("flex flex-col h-full bg-card", collapsed && "min-[992px]:hidden")}>
        {/* Two-row header: [view · channel] then [search · options · actions].
            The "Inbox" title is kept for screen readers only — the rail already marks the page. */}
        <h1 className="sr-only">{navLabel("Inbox")}</h1>
        <div className="grid grid-cols-2 items-center gap-2 border-b border-border p-2 sm:p-3">
          <InboxViewMenu
            view={inboxView}
            onChange={onInboxViewChange}
            inboxId={inboxId}
            className="w-full min-w-0"
          />
          {/* Channel + account selector */}
          <DropdownMenu open={accountMenuOpen} onOpenChange={setAccountMenuOpen}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="atlas-select-trigger min-w-0 w-full h-14 flex items-center gap-2.5 rounded-[12px] px-2.5 text-left control-focus max-sm:h-10 max-sm:gap-2 max-sm:px-2"
                aria-label={t("list.accounts.selectAriaLabel")}
              >
                {selectedAccount || channels.length === 1 ? (
                  <ChannelIcon
                    channel={selectedAccount ? accountChannel(selectedAccount) : channels[0]!}
                    boxed
                    className="h-5 w-5 shrink-0 rounded-full"
                    iconClassName="h-full w-full"
                  />
                ) : (
                  <span className="shrink-0 place-items-center rounded-control">
                    <InboxIcon className="h-4 w-4" />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-medium text-foreground">
                    {triggerTitle}
                  </span>
                  {/* Secondary caption — dropped on phones so the trigger fits one line. */}
                  <span className="block truncate text-xs text-muted-foreground max-sm:hidden">
                    {triggerSubtitle}
                  </span>
                </span>
                {totalChannelUnread > 0 && (
                  <span className="min-w-[20px] h-5 rounded-full bg-primary px-1.5 text-xs font-semibold leading-5 text-center text-primary-foreground">
                    {totalChannelUnread > 99 ? "99+" : totalChannelUnread}
                  </span>
                )}
                {/* The trigger already reads as a control on a phone; the caret is the first thing to go when width is scarce. */}
                <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground max-sm:hidden" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              sideOffset={6}
              collisionPadding={12}
              avoidCollisions
              scrollable={false}
              className="z-50 w-[--radix-dropdown-menu-trigger-width] min-w-72 max-w-[calc(100vw-1.5rem)] p-0"
            >
              <div className="px-2 pt-2 pb-1.5 border-b border-border">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                  <Input
                    ref={accountSearchRef}
                    value={accountSearch}
                    onChange={(e) => setAccountSearch(e.target.value)}
                    placeholder={t("list.accounts.searchPlaceholder")}
                    className="pl-7 pr-7 text-xs"
                    aria-label={t("list.accounts.searchAriaLabel")}
                    onKeyDown={(e) => {
                      if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
                        e.stopPropagation();
                      }
                      if (e.key === "Escape") setAccountMenuOpen(false);
                    }}
                  />
                  {accountSearch && (
                    <button
                      type="button"
                      onClick={() => setAccountSearch("")}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      aria-label={t("list.clearSearch")}
                      tabIndex={-1}
                    >
                      <span className="sr-only">{t("list.clear")}</span>
                      <span aria-hidden className="text-xs leading-none">
                        ×
                      </span>
                    </button>
                  )}
                </div>
              </div>
              <ScrollArea className="max-h-80" viewportClassName="max-h-80 py-1 [&>div]:!block">
                <DropdownMenuItem className="gap-2.5 mx-1" onSelect={() => selectChannel(null)}>
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-control bg-muted text-muted-foreground">
                    <InboxIcon className="h-4 w-4" />
                  </span>
                  <span className="flex-1">{t("list.channels.all")}</span>
                  {totalChannelUnread > 0 && (
                    <span className="text-xs font-semibold text-muted-foreground">
                      {totalChannelUnread > 99 ? "99+" : totalChannelUnread}
                    </span>
                  )}
                  {!accountId && channels.length === 0 && (
                    <Check className="h-3.5 w-3.5 text-accent" />
                  )}
                </DropdownMenuItem>
                <DropdownMenuSeparator className="mx-1" />
                {accountsError ? (
                  <div
                    className="mx-1 my-1 rounded-control border border-danger/30 bg-danger-muted px-3 py-3 space-y-2"
                    role="alert"
                    aria-live="assertive"
                  >
                    <div className="flex items-start gap-2">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden />
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs font-semibold text-danger">
                          {t("list.accounts.loadErrorTitle")}
                        </p>
                        <p className="text-xs text-danger/80">
                          {accountsErrorObj instanceof Error && accountsErrorObj.message
                            ? accountsErrorObj.message
                            : t("list.accounts.loadErrorHint")}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 pl-6">
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-xs"
                        disabled={accountsFetching}
                        onClick={(e) => {
                          e.preventDefault();
                          void refetchAccounts();
                        }}
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${accountsFetching ? "animate-spin" : ""}`}
                          aria-hidden
                        />
                        {accountsFetching ? t("list.accounts.retrying") : t("common:actions.retry")}
                      </Button>
                      <Link
                        to="/integrations/marketplace"
                        className="text-xs font-medium text-accent hover:underline"
                        onClick={() => setAccountMenuOpen(false)}
                      >
                        {t("list.accounts.manageChannels")}
                      </Link>
                    </div>
                  </div>
                ) : !accountsLoaded ? (
                  <div className="px-2 py-1.5 space-y-2" role="status" aria-live="polite">
                    <p className="px-1 text-xs text-muted-foreground">
                      {t("list.accounts.loading")}
                    </p>
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="flex items-center gap-2 px-1">
                        <Skeleton className="h-4 w-4 rounded-control" />
                        <div className="flex-1 space-y-1">
                          <Skeleton className="h-3 w-24" />
                          <Skeleton className="h-2.5 w-16" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <>
                    {invalidAccounts.length > 0 && (
                      <div
                        className="mx-1 my-1 rounded-control border border-warning/30 bg-warning-muted px-3 py-2.5 space-y-1.5"
                        role="alert"
                        aria-live="polite"
                      >
                        <div className="flex items-start gap-2">
                          <AlertCircle
                            className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                            aria-hidden
                          />
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-xs font-semibold text-warning">
                              {t("list.accounts.unsupportedChannel", {
                                count: invalidAccounts.length,
                              })}
                            </p>
                            <ul className="space-y-0.5">
                              {invalidAccounts.slice(0, 3).map(({ row, reason }) => (
                                <li key={row.id} className="text-xs text-warning/90 truncate">
                                  <span className="font-medium">{row.display_name}</span> — {reason}
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                        <div className="pl-6">
                          <Link
                            to="/integrations/marketplace"
                            className="text-xs font-medium text-accent hover:underline"
                            onClick={() => setAccountMenuOpen(false)}
                          >
                            {t("list.accounts.manageChannels")}
                          </Link>
                        </div>
                      </div>
                    )}
                    {visibleChannels.map((c) => {
                      const chAccounts = accountsByChannel(c);
                      const setupTo = channelSetupPath(c);
                      const unread = channelUnread?.[c] ?? 0;
                      const isActive = channels.length === 1 && channels[0] === c;
                      const row = (
                        <>
                          <ChannelIcon
                            channel={c}
                            boxed
                            className="h-5 w-5 rounded-full"
                            iconClassName="h-full w-full"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate">{channelLabel(c)}</span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {chAccounts.length > 0
                                ? t("list.accounts.count", { count: chAccounts.length })
                                : t("list.accounts.noneConnected")}
                            </span>
                          </span>
                          {unread > 0 && (
                            <span className="min-w-[20px] h-5 rounded-full bg-primary px-1.5 text-xs font-semibold leading-5 text-center text-primary-foreground">
                              {unread > 99 ? "99+" : unread}
                            </span>
                          )}
                          {isActive && !accountId && <Check className="h-3.5 w-3.5 text-accent" />}
                        </>
                      );

                      if (chAccounts.length === 0) {
                        return (
                          <div key={c} className="mx-1 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => selectChannel(c)}
                              className={menuItemClass("default", "flex-1 text-left")}
                            >
                              {row}
                            </button>
                            <Link
                              to={setupTo.to}
                              params={setupTo.params}
                              className="shrink-0 rounded px-2 py-1 text-xs font-medium text-accent hover:underline"
                              onClick={() => setAccountMenuOpen(false)}
                            >
                              {t("list.accounts.connect")}
                            </Link>
                          </div>
                        );
                      }

                      return (
                        <DropdownMenuSub key={c}>
                          <DropdownMenuSubTrigger className="gap-2 mx-1">
                            {row}
                          </DropdownMenuSubTrigger>
                          <DropdownMenuSubContent
                            backLabel={channelLabel(c)}
                            sideOffset={6}
                            alignOffset={-4}
                            collisionPadding={12}
                            avoidCollisions
                            className="z-[60] max-h-[60vh] w-[min(15rem,calc(100vw-2rem))] overflow-y-auto p-1"
                          >
                            <DropdownMenuItem className="gap-2" onSelect={() => selectChannel(c)}>
                              <ChannelIcon
                                channel={c}
                                boxed
                                className="h-5 w-5 rounded-full"
                                iconClassName="h-full w-full"
                              />
                              <span className="flex-1">
                                {t("list.accounts.allForChannel", { channel: channelLabel(c) })}
                              </span>
                              {isActive && !accountId && (
                                <Check className="h-3.5 w-3.5 text-accent" />
                              )}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {chAccounts.map((a) => (
                              <DropdownMenuItem
                                key={a.id}
                                className="gap-2"
                                onSelect={() => selectAccount(a)}
                              >
                                <ChannelIcon
                                  channel={c}
                                  boxed
                                  className="h-5 w-5 rounded-full"
                                  iconClassName="h-full w-full"
                                />
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate">{a.display_name}</span>
                                  <span className="block truncate text-xs text-muted-foreground">
                                    {a.phone_number ?? channelLabel(c)}
                                  </span>
                                </span>
                                <AccountStatusBadge status={a.status} reason={a.status_reason} />
                                {accountId === a.id && (
                                  <Check className="h-3.5 w-3.5 text-accent" />
                                )}
                              </DropdownMenuItem>
                            ))}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem asChild className="gap-2">
                              <Link
                                to={setupTo.to}
                                params={setupTo.params}
                                onClick={() => setAccountMenuOpen(false)}
                                className="font-normal text-foreground hover:text-accent focus:text-accent data-[highlighted]:text-accent cursor-pointer"
                              >
                                <Plus className="h-3.5 w-3.5 shrink-0" />
                                <span className="flex-1">{t("list.accounts.connectAnother")}</span>
                              </Link>
                            </DropdownMenuItem>
                          </DropdownMenuSubContent>
                        </DropdownMenuSub>
                      );
                    })}
                    {visibleChannels.length === 0 && (
                      <div className="px-2 py-3 text-xs text-muted-foreground text-center">
                        {t("list.accounts.noMatch", { query: accountSearch })}
                      </div>
                    )}
                    {accounts.length === 0 && (
                      <div className="mt-1 border-t border-border px-3 py-3 text-center space-y-2">
                        <p className="text-xs text-muted-foreground">
                          {t("list.accounts.emptyTitle")}
                        </p>
                        <Link
                          to="/integrations/marketplace"
                          className="inline-block text-xs font-medium text-accent hover:underline"
                          onClick={() => setAccountMenuOpen(false)}
                        >
                          {t("list.accounts.emptyAction")}
                        </Link>
                      </div>
                    )}
                  </>
                )}
              </ScrollArea>
            </DropdownMenuContent>
          </DropdownMenu>

          <div className="col-span-2 flex min-w-0 items-center gap-1.5">
            <div className="relative min-w-0 flex-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  isMobile
                    ? t("list.search.placeholderMobile")
                    : t("list.search.placeholderDesktop")
                }
                className="h-9 pl-8"
                aria-label={t("list.search.ariaLabel")}
              />
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="shrink-0"
                  aria-label={t("list.options.ariaLabel")}
                  title={t("list.options.ariaLabel")}
                >
                  {syncFailed ? (
                    <AlertTriangle className="h-4 w-4 text-destructive" />
                  ) : (
                    <SlidersHorizontal className="h-4 w-4" />
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel>{t("list.options.heading")}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className="gap-2">
                    <ArrowUpDown className="h-4 w-4" />
                    {t("list.options.sortLabel", { sort: t(SORT_LABEL_KEYS[sort]) })}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-44">
                    <DropdownMenuRadioGroup
                      value={sort}
                      onValueChange={(value) => setSort(value as ConversationSort)}
                    >
                      <DropdownMenuRadioItem value="recent">
                        {t("list.sort.mostRecent")}
                      </DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="oldest">
                        {t("list.sort.oldestFirst")}
                      </DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="priority">
                        {t("list.sort.priority")}
                      </DropdownMenuRadioItem>
                      <DropdownMenuRadioItem value="unread">
                        {t("list.sort.unreadFirst")}
                      </DropdownMenuRadioItem>
                    </DropdownMenuRadioGroup>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                {/* A checkbox item reserves an indicator slot on the left, which
                 * pushed this row's icon out of line with every other item in
                 * the menu. Plain item + a trailing tick keeps the column. */}
                <DropdownMenuItem
                  onSelect={() => {
                    setSelectMode(!selectMode);
                    setSelectedIds(new Set());
                  }}
                >
                  <CheckSquare className="h-4 w-4" />
                  {t("list.options.bulkSelect")}
                  {selectMode && <Check className="ml-auto h-4 w-4" />}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setLabelsOpen(true)}>
                  <Tag className="h-4 w-4" />
                  {t("list.options.manageLabels")}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setAdvOpen(true)}>
                  <Search className="h-4 w-4" />
                  {t("list.options.advancedSearch")}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {showSyncButton && (
                  <DropdownMenuItem onSelect={syncNow} disabled={manualSync}>
                    <RefreshCw className={cn("h-4 w-4", manualSync && "animate-spin")} />
                    {t("list.options.syncConversations")}
                  </DropdownMenuItem>
                )}
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className="gap-2">
                    <Settings2 className="h-4 w-4" />
                    {t("list.options.syncSettings")}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-56">
                    <DropdownMenuCheckboxItem
                      checked={syncSettings.realtimeEnabled}
                      onCheckedChange={(checked) =>
                        updateSyncSettings({ realtimeEnabled: Boolean(checked) })
                      }
                    >
                      {t("list.syncSettings.liveUpdates")}
                    </DropdownMenuCheckboxItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuSub>
                      <DropdownMenuSubTrigger>
                        {t("list.syncSettings.backgroundRefresh")}
                      </DropdownMenuSubTrigger>
                      <DropdownMenuSubContent className="w-44">
                        <DropdownMenuRadioGroup
                          value={String(syncSettings.refetchIntervalMs)}
                          onValueChange={(value) =>
                            updateSyncSettings({ refetchIntervalMs: Number(value) })
                          }
                        >
                          {SYNC_INTERVAL_OPTIONS.map((option) => (
                            <DropdownMenuRadioItem key={option.value} value={String(option.value)}>
                              {syncIntervalLabel(option.value, option.label, t)}
                            </DropdownMenuRadioItem>
                          ))}
                        </DropdownMenuRadioGroup>
                      </DropdownMenuSubContent>
                    </DropdownMenuSub>
                    <DropdownMenuSub>
                      <DropdownMenuSubTrigger>
                        {t("list.syncSettings.manualSyncButton")}
                      </DropdownMenuSubTrigger>
                      <DropdownMenuSubContent className="w-44">
                        <DropdownMenuRadioGroup
                          value={syncSettings.syncButtonMode}
                          onValueChange={(value) =>
                            updateSyncSettings({
                              syncButtonMode: value as typeof syncSettings.syncButtonMode,
                            })
                          }
                        >
                          {SYNC_BUTTON_OPTIONS.map((option) => (
                            <DropdownMenuRadioItem key={option.value} value={option.value}>
                              {t(SYNC_BUTTON_LABEL_KEYS[option.value])}
                            </DropdownMenuRadioItem>
                          ))}
                        </DropdownMenuRadioGroup>
                      </DropdownMenuSubContent>
                    </DropdownMenuSub>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
                <DropdownMenuSub>
                  <DropdownMenuSubTrigger className="gap-2">
                    <Info className={cn("h-4 w-4", syncFailed && "text-destructive")} />
                    {t("list.options.syncDetails")}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent className="w-64">
                    <DropdownMenuLabel>
                      {t("list.sync.statusLabel", {
                        status: isFetching
                          ? t("list.sync.statusSyncing")
                          : syncFailed
                            ? t("list.sync.statusFailed")
                            : t("list.sync.statusHealthy"),
                      })}
                    </DropdownMenuLabel>
                    <div className="space-y-1 px-2 py-1 text-xs text-muted-foreground">
                      <div>{t("list.sync.lastSynced", { time: lastSyncedLabel })}</div>
                      <div>
                        {t("list.sync.duration", {
                          duration: formatSyncDurationLocalized(lastSyncMs, locale),
                        })}
                      </div>
                      <div>
                        {t("list.sync.conversationsCount", {
                          total: new Intl.NumberFormat(locale).format(conversations.length),
                        })}
                      </div>
                      {syncFailed && (
                        <>
                          <div className="break-words text-destructive">
                            {t("list.sync.lastError", {
                              error: lastErrorMsg ?? t("list.sync.unknownError"),
                            })}
                          </div>
                          <div className="text-destructive">
                            {t("list.sync.nextRetry", { time: nextRetryLabel })}
                          </div>
                        </>
                      )}
                    </div>
                    {syncRuns.length > 0 && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuLabel>{t("list.sync.recentSyncs")}</DropdownMenuLabel>
                        <div className="max-h-32 space-y-1 overflow-y-auto px-2 pb-1 text-xs text-muted-foreground">
                          {syncRuns.map((run) => (
                            <div key={run.at}>
                              <div className="flex justify-between gap-2">
                                <span className={cn(!run.ok && "text-destructive")}>
                                  {formatInTimezone(
                                    new Date(run.at),
                                    tenantTimezone,
                                    {
                                      hour: "numeric",
                                      minute: "2-digit",
                                      second: "2-digit",
                                    },
                                    locale,
                                  )}
                                </span>
                                <span>
                                  {formatSyncDurationLocalized(run.ms, locale)} ·{" "}
                                  {t("list.sync.runItemCount", { count: run.count })}
                                </span>
                              </div>
                              {!run.ok && run.error && (
                                <div className="break-words text-destructive">{run.error}</div>
                              )}
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={syncNow} disabled={manualSync}>
                      <RefreshCw className={cn("h-4 w-4", manualSync && "animate-spin")} />
                      {t("list.sync.syncNow")}
                    </DropdownMenuItem>
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              </DropdownMenuContent>
            </DropdownMenu>
            {headerActions}
            {onToggleCollapse && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={onToggleCollapse}
                    aria-expanded={!collapsed}
                    aria-label={t("list.collapseSidebar")}
                    className="hidden min-[992px]:inline-flex shrink-0"
                  >
                    <PanelLeftClose className="h-4 w-4" aria-hidden />
                  </Button>
                </TooltipTrigger>
                <TooltipContent className="text-xs">{t("list.collapseSidebar")}</TooltipContent>
              </Tooltip>
            )}
          </div>
        </div>
        {selectMode && conversations.length > 0 && (
          <div className="px-3 py-1.5 border-b border-border flex items-center gap-2 bg-muted/40">
            <Checkbox
              checked={
                selectedIds.size === conversations.length && conversations.length > 0
                  ? true
                  : selectedIds.size > 0
                    ? "indeterminate"
                    : false
              }
              onCheckedChange={(v) => {
                if (v) {
                  setSelectedIds(new Set(conversations.map((c) => c.id)));
                } else {
                  setSelectedIds(new Set());
                  setSelectMode(false);
                }
              }}
              aria-label={t("list.bulk.selectAll")}
            />
            <span className="text-xs text-muted-foreground select-none">
              {selectedIds.size > 0
                ? t("list.bulk.selectedCount", { count: selectedIds.size })
                : t("list.bulk.selectAll")}
            </span>
            <div className="ml-auto flex items-center gap-1.5">
              <span className="flex items-center gap-1 text-xs text-muted-foreground select-none">
                <SlidersHorizontal className="h-3 w-3" />
                {t("list.bulk.mode")}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => {
                  setSelectedIds(new Set());
                  setSelectMode(false);
                }}
                title={t("list.bulk.exitAriaLabel")}
                aria-label={t("list.bulk.exitAriaLabel")}
                className="gap-1"
              >
                <X className="h-3! w-3!" />
                {t("list.bulk.done")}
              </Button>
            </div>
          </div>
        )}

        {/* Background refresh indicator */}
        {manualSync && !isLoading && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-2 px-3 py-1.5 border-b border-border bg-muted/30 text-xs text-muted-foreground"
          >
            <RefreshCw className="h-3 w-3 animate-spin" aria-hidden />
            {t("list.updating")}
          </div>
        )}

        {/* List */}
        <ScrollArea
          type="hover"
          className="group/inbox-scroll min-h-0 flex-1"
          viewportClassName="[&>div]:!block [&>div]:!w-full"
          role="listbox"
          aria-label={t("list.ariaLabel")}
        >
          {isLoading ? (
            <div role="status" aria-live="polite">
              <span className="sr-only">{t("list.loading")}</span>
              {Array.from({ length: 8 }).map((_, i) => (
                <ConversationListItemSkeleton key={i} />
              ))}
            </div>
          ) : isError ? (
            <div className="p-6 text-center space-y-3">
              <AlertCircle className="h-8 w-8 mx-auto text-destructive" aria-hidden />
              <div className="text-base font-semibold">{t("list.errorTitle")}</div>
              <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                {(error as { message?: string } | null)?.message ?? t("list.unknownError")}
              </p>
              <Button size="sm" variant="outline" onClick={syncNow} disabled={manualSync}>
                <RefreshCw className={cn("h-3.5 w-3.5 mr-1.5", manualSync && "animate-spin")} />
                {t("list.retrySync")}
              </Button>
            </div>
          ) : conversations.length === 0 ? (
            <EmptyState
              filter={filter}
              filterLabel={t(FILTER_LABEL_KEYS[filter] ?? "list.filters.all")}
              search={debouncedSearch}
              accountName={selectedAccount?.display_name ?? null}
              channelCount={channels.length}
              canReset={Boolean(selectedAccount) || filter !== "all" || channels.length > 0}
              onReset={resetFilters}
              onSync={syncNow}
              isFetching={manualSync}
            />
          ) : (
            <>
              {listItems.map((item) => {
                if (item.kind === "toggle") {
                  return (
                    <button
                      key="pinned-toggle"
                      type="button"
                      onClick={() => setPinnedExpanded((v) => !v)}
                      className="flex w-full items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-muted"
                    >
                      <span>
                        {pinnedExpanded
                          ? t("list.pinned.showLess")
                          : t("list.pinned.more", { count: item.hidden })}
                      </span>
                      <ChevronDown
                        className={cn(
                          "h-3.5 w-3.5 transition-transform",
                          pinnedExpanded && "rotate-180",
                        )}
                      />
                    </button>
                  );
                }
                const c = item.c;
                const checked = selectedIds.has(c.id);
                return (
                  <div key={c.id} className={cn("flex items-stretch", selectMode && "gap-0")}>
                    {selectMode && (
                      <label className="flex items-center px-2 border-b border-border cursor-pointer hover:bg-muted">
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(v) =>
                            setSelectedIds((s) => {
                              const n = new Set(s);
                              if (v) n.add(c.id);
                              else n.delete(c.id);
                              return n;
                            })
                          }
                          aria-label={t("list.bulk.selectConversation")}
                        />
                      </label>
                    )}
                    <div className="flex-1 min-w-0">
                      <ConversationListItem
                        conversation={c}
                        isActive={c.id === selectedId}
                        accountLabel={rowAccountLabel(c)}
                        typingUserIds={typingByConversation[c.id]}
                        openTaskCount={openTaskCounts?.[c.id] ?? 0}
                        onSelect={() =>
                          selectMode
                            ? setSelectedIds((s) => {
                                const n = new Set(s);
                                if (n.has(c.id)) n.delete(c.id);
                                else n.add(c.id);
                                return n;
                              })
                            : onSelect(c)
                        }
                        onAction={onItemAction}
                        members={quickActionMembers}
                        labels={quickActionLabels}
                        onAssign={handleQuickAssign}
                        onApplyLabels={handleQuickApplyLabels}
                        onManageLabels={() => setLabelsOpen(true)}
                        onLinkContact={(id) => setLinkContactId(id)}
                        onExport={handleQuickExport}
                        onDelete={handleQuickDelete}
                      />
                    </div>
                  </div>
                );
              })}
              <div ref={sentinelRef} className="h-9" />
              {isFetchingNextPage && (
                <div className="p-3">
                  <ConversationListItemSkeleton />
                </div>
              )}
            </>
          )}
        </ScrollArea>

        {selectMode && (
          <BulkActionsBar
            selectedIds={Array.from(selectedIds)}
            selectedConversations={selectedConversations}
            onClear={() => {
              setSelectedIds(new Set());
              setSelectMode(false);
            }}
          />
        )}

        <LabelManagerDialog open={labelsOpen} onOpenChange={setLabelsOpen} />
        <BulkLinkContactDialog
          open={linkContactId !== null}
          onOpenChange={(v) => {
            if (!v) setLinkContactId(null);
          }}
          conversationIds={linkContactId ? [linkContactId] : []}
          onLinked={() => setLinkContactId(null)}
        />
        <AdvancedSearchDialog
          open={advOpen}
          onOpenChange={setAdvOpen}
          onSelectHit={(hit) => {
            if (hit.conversation_id) {
              // Best-effort: match against currently loaded list; otherwise the caller reloads.
              const found = conversations.find((c) => c.id === hit.conversation_id);
              if (found) onSelect(found);
            }
          }}
        />
      </div>
    </TooltipProvider>
  );
}

function EmptyState({
  filter,
  filterLabel,
  search,
  accountName,
  channelCount,
  canReset,
  onReset,
  onSync,
  isFetching,
}: {
  filter: ConversationFilter;
  filterLabel: string;
  search: string;
  accountName: string | null;
  channelCount: number;
  canReset: boolean;
  onReset: () => void;
  onSync: () => void;
  isFetching: boolean;
}) {
  const { t } = useTranslation("inbox");
  const title = search
    ? t("list.empty.noMatches")
    : accountName
      ? t("list.empty.noForAccount", { accountName })
      : filter === "unread"
        ? t("list.empty.allRead")
        : filter === "mine"
          ? t("list.empty.noneMine")
          : channelCount > 0
            ? t("list.empty.noneOnChannels")
            : t("list.empty.noneYet");

  const detail = search
    ? t("list.empty.searchDetail", { query: search })
    : accountName
      ? t("list.empty.accountFilterDetail", { filter: filterLabel })
      : filter !== "all" || channelCount > 0
        ? t("list.empty.filterDetail", { filter: filterLabel })
        : t("list.empty.defaultDetail");

  return (
    <SharedEmptyState
      icon={InboxIcon}
      title={title}
      description={detail}
      action={
        canReset && (
          <Button size="sm" variant="outline" onClick={onReset}>
            {t("list.empty.showAll")}
          </Button>
        )
      }
      secondary={
        <Button size="sm" variant="ghost" onClick={onSync} disabled={isFetching}>
          <RefreshCw className={cn("h-3.5 w-3.5 mr-1.5", isFetching && "animate-spin")} />
          {t("list.empty.refresh")}
        </Button>
      }
    />
  );
}
