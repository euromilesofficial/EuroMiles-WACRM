import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { Bell, CheckCheck, Archive, Trash2, ArchiveRestore, Send, Plus } from "lucide-react";
import { toast } from "sonner";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { SearchBox } from "@/shared/components/search-box";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationPrevious,
  PaginationNext,
  PaginationEllipsis,
} from "@/components/ui/pagination";

import {
  useNotifications,
  useMarkRead,
  useMarkAllRead,
  useArchiveNotification,
  useUnarchiveNotification,
  useDeleteNotification,
  useCreateNotification,
  useUnreadCount,
  type NotificationRow,
  type NotificationCategory,
  type NotificationStatus,
} from "@/hooks/use-notifications";
import { iconForCategory } from "@/components/app/notification-center";
import { notificationActionUrl, selectNotificationTenant } from "@/lib/notifications/action-url";
import {
  notificationSection,
  NOTIFICATION_SECTIONS,
  type NotificationSection,
} from "@/lib/notifications/presentation";
import { useOrganizations } from "@/hooks/use-organization";
import { useWorkspaces } from "@/hooks/use-workspace";
import { AppTopbar } from "@/components/app/app-topbar";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/notifications")({
  component: NotificationsPage,
});

const CATEGORIES: { value: NotificationCategory; label: string }[] = [
  { value: "system", label: "System alerts" },
  { value: "workspace", label: "Workspace" },
  { value: "invitation", label: "Invitations" },
  { value: "security", label: "Security" },
  { value: "subscription", label: "Subscription" },
  { value: "mention", label: "Mentions" },
  { value: "assignment", label: "Assignments" },
  { value: "task", label: "Tasks" },
  { value: "deal", label: "Deals" },
  { value: "campaign", label: "Campaigns" },
  { value: "workflow", label: "Workflows" },
  { value: "usage_alert", label: "Usage alerts" },
  { value: "ai", label: "AI" },
  { value: "info", label: "General" },
  { value: "ticket_mention", label: "Ticket mentions" },
  { value: "livechat_handoff", label: "Live chat handoffs" },
  { value: "birthday", label: "Birthdays" },
  { value: "communication", label: "Communication" },
  { value: "crm", label: "CRM" },
  { value: "project", label: "Projects & boards" },
  { value: "marketing", label: "Marketing" },
  { value: "automation", label: "Automation" },
  { value: "insights", label: "Insights" },
  { value: "api_configuration", label: "API configuration" },
  { value: "settings", label: "Settings" },
  { value: "platform", label: "Platform" },
];

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

/** Page numbers to render, with `null` marking an ellipsis gap. */
function pageWindow(current: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const out: (number | null)[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) out.push(null);
  for (let p = start; p <= end; p++) out.push(p);
  if (end < total - 1) out.push(null);
  out.push(total);
  return out;
}

function NotificationsPage() {
  const { t } = useTranslation("features");
  const [tab, setTab] = useState<NotificationStatus | "all">("unread");
  const [section, setSection] = useState<NotificationSection | "All">("All");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const { data: unread = 0 } = useUnreadCount();
  const { data: all = [] } = useNotifications({ status: "all" });

  const markAllRead = useMarkAllRead();

  const filtered = useMemo(() => {
    let list = all;
    if (section !== "All") list = list.filter((n) => notificationSection(n) === section);
    if (tab !== "all") list = list.filter((n) => n.status === tab);
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter(
        (n) => n.title.toLowerCase().includes(q) || (n.body ?? "").toLowerCase().includes(q),
      );
    }
    return list;
  }, [all, tab, section, query]);

  // Any filter change restarts the pager.
  useEffect(() => {
    setPage(1);
  }, [tab, section, query, pageSize]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  // Items can disappear (archive/delete) while on a tail page.
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * pageSize;
  const pageItems = filtered.slice(start, start + pageSize);
  const goTo = (p: number) => setPage(Math.min(Math.max(1, p), pageCount));

  const counts = useMemo(
    () => ({
      unread: all.filter((n) => n.status === "unread").length,
      read: all.filter((n) => n.status === "read").length,
      archived: all.filter((n) => n.status === "archived").length,
      all: all.length,
    }),
    [all],
  );

  return (
    <>
      <AppTopbar
        title={t("notificationsPage.notifications")}
        subtitle={
          unread > 0
            ? `${unread} unread · Realtime updates enabled`
            : "All caught up · Realtime updates enabled"
        }
        actions={
          <div className="flex gap-2">
            <TestNotificationButton />
            <Button variant="outline" onClick={() => markAllRead.mutate()} disabled={unread === 0}>
              <CheckCheck className="h-4 w-4" /> {t("notificationsPage.markAllRead")}
            </Button>
          </div>
        }
      />
      <main className="container mx-auto max-w-7xl p-6 space-y-6">
        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
          <div className="flex flex-wrap gap-2 items-center">
            <TabsList>
              <TabsTrigger value="unread">
                {t("notificationsPage.unread")}{" "}
                <Badge variant="secondary" className="ml-2">
                  {counts.unread}
                </Badge>
              </TabsTrigger>
              <TabsTrigger value="read">
                {t("notificationsPage.read")}{" "}
                <Badge variant="secondary" className="ml-2">
                  {counts.read}
                </Badge>
              </TabsTrigger>
              <TabsTrigger value="archived">
                {t("notificationsPage.archived")}{" "}
                <Badge variant="secondary" className="ml-2">
                  {counts.archived}
                </Badge>
              </TabsTrigger>
              <TabsTrigger value="all">
                {t("notificationsPage.all")}{" "}
                <Badge variant="secondary" className="ml-2">
                  {counts.all}
                </Badge>
              </TabsTrigger>
            </TabsList>

            <SearchBox
              size="sm"
              placeholder={t("notificationsPage.searchNotifications")}
              value={query}
              onValueChange={setQuery}
              className="ml-auto w-full max-w-xs"
            />
            <Select
              value={section}
              onValueChange={(v) => setSection(v as NotificationSection | "All")}
            >
              <SelectTrigger className="w-52 h-9 rounded-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">{t("notificationsPage.allSections")}</SelectItem>
                {NOTIFICATION_SECTIONS.map((name) => (
                  <SelectItem key={name} value={name}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <TabsContent value={tab} className="mt-4 space-y-4">
            <NotificationList items={pageItems} />

            {filtered.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-base text-muted-foreground">
                  <span>
                    {t("notificationsPage.showing")} {start + 1}–
                    {Math.min(start + pageSize, filtered.length)}{" "}
                    {t("notificationsPage.of", { length: filtered.length })}
                  </span>
                  <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}>
                    <SelectTrigger className="h-8 w-[88px] rounded-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PAGE_SIZE_OPTIONS.map((n) => (
                        <SelectItem key={n} value={String(n)}>
                          {t("notificationsPage.page", { n })}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {pageCount > 1 && (
                  <Pagination className="mx-0 w-auto justify-end">
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious
                          className={cn(
                            "cursor-pointer rounded-pill",
                            currentPage === 1 && "pointer-events-none opacity-50",
                          )}
                          aria-disabled={currentPage === 1}
                          onClick={() => goTo(currentPage - 1)}
                        />
                      </PaginationItem>
                      {pageWindow(currentPage, pageCount).map((p, i) =>
                        p === null ? (
                          <PaginationItem key={`gap-${i}`}>
                            <PaginationEllipsis />
                          </PaginationItem>
                        ) : (
                          <PaginationItem key={p}>
                            <PaginationLink
                              className="cursor-pointer"
                              isActive={p === currentPage}
                              onClick={() => goTo(p)}
                            >
                              {p}
                            </PaginationLink>
                          </PaginationItem>
                        ),
                      )}
                      <PaginationItem>
                        <PaginationNext
                          className={cn(
                            "cursor-pointer rounded-pill",
                            currentPage === pageCount && "pointer-events-none opacity-50",
                          )}
                          aria-disabled={currentPage === pageCount}
                          onClick={() => goTo(currentPage + 1)}
                        />
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                )}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </main>
    </>
  );
}

function NotificationList({ items }: { items: NotificationRow[] }) {
  const { t } = useTranslation("features");
  const { data: organizations = [] } = useOrganizations();
  const { data: workspaces = [] } = useWorkspaces();
  const markRead = useMarkRead();
  const archive = useArchiveNotification();
  const unarchive = useUnarchiveNotification();
  const del = useDeleteNotification();

  if (items.length === 0) {
    return (
      <Card>
        <CardContent className="py-16 text-center text-muted-foreground">
          <Bell className="h-10 w-10 mx-auto mb-3 opacity-40" />
          {t("notificationList.nothingHereYet")}
        </CardContent>
      </Card>
    );
  }

  return (
    <ul className="layer-2 divide-y overflow-hidden ">
      {items.map((n) => {
        const meta = iconForCategory(n.category);
        const Icon = meta.icon;
        const unread = n.status === "unread";
        return (
          <li
            key={n.id}
            className={cn(
              "flex gap-4 p-4 hover:bg-muted/40 transition-colors",
              unread && "bg-muted transition-colors",
            )}
          >
            <div
              className={cn(
                "grid h-10 w-10 shrink-0 place-items-center rounded-control",
                meta.tone === "success" && "bg-(--brand-soft) text-success",
                meta.tone === "warn" && "bg-warning/15 text-warning",
                meta.tone === "info" && "bg-(--brand-soft) text-accent",
                meta.tone === "danger" && "bg-destructive/15 text-destructive",
              )}
            >
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="truncate font-medium">{n.title}</span>
                  {n.category && (
                    <Badge variant="outline" className="uppercase text-[11px]">
                      {n.category}
                    </Badge>
                  )}
                </div>
                <span className="text-xs text-muted-foreground whitespace-nowrap">
                  {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                </span>
              </div>
              {n.body && <p className="mt-1 text-base text-muted-foreground">{n.body}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {notificationActionUrl(n) && (
                  <Button asChild size="sm" variant="outline" className="rounded-full">
                    <a
                      href={notificationActionUrl(n)!}
                      onClick={() => {
                        selectNotificationTenant(n, organizations, workspaces);
                        if (unread) markRead.mutate(n.id);
                      }}
                    >
                      {t("notificationList.open")}
                    </a>
                  </Button>
                )}
                {unread && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => markRead.mutate(n.id)}
                  >
                    <CheckCheck className="h-3.5 w-3.5 " /> {t("notificationList.markRead")}
                  </Button>
                )}
                {n.status !== "archived" ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => archive.mutate(n.id)}
                  >
                    <Archive className="h-3.5 w-3.5 " /> {t("notificationList.archive")}
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => unarchive.mutate(n.id)}
                  >
                    <ArchiveRestore className="h-3.5 w-3.5 " /> {t("notificationList.restore")}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-full text-destructive hover:text-destructive"
                  onClick={() => del.mutate(n.id)}
                >
                  <Trash2 className="h-3.5 w-3.5 " /> {t("notificationList.delete")}
                </Button>
              </div>
            </div>
            {unread && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-accent" />}
          </li>
        );
      })}
    </ul>
  );
}

function TestNotificationButton() {
  const { t } = useTranslation("features");
  const create = useCreateNotification();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [actionUrl, setActionUrl] = useState("");
  const [category, setCategory] = useState<NotificationCategory>("info");

  const submit = async () => {
    if (!title.trim()) return toast.error(t("testNotificationButton.toastTitleRequired"));
    if (
      actionUrl.trim() &&
      !notificationActionUrl({ action_url: actionUrl.trim(), data: {}, organization_id: null })
    ) {
      return toast.error(t("testNotificationButton.toastUseAnAppPathOr"));
    }
    await create.mutateAsync({
      title: title.trim(),
      body: body.trim() || undefined,
      category,
      action_url: actionUrl.trim() || undefined,
    });
    setTitle("");
    setBody("");
    setActionUrl("");
    setOpen(false);
    toast.success(t("testNotificationButton.toastNotificationSent"));
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="light" size="sm" className="rounded-full">
          <Plus className="h-4 w-4" /> {t("testNotificationButton.sendTest")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("testNotificationButton.sendATestNotification")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>{t("testNotificationButton.category")}</Label>
            <Select value={category} onValueChange={(v) => setCategory(v as NotificationCategory)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{t("testNotificationButton.title")}</Label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("testNotificationButton.newCommentOnDeal")}
            />
          </div>
          <div>
            <Label>{t("testNotificationButton.body")}</Label>
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={3}
              placeholder={t("testNotificationButton.sarahRepliedOnAcmeCorp")}
            />
          </div>
          <div>
            <Label>{t("testNotificationButton.openLinkOptional")}</Label>
            <Input
              value={actionUrl}
              onChange={(e) => setActionUrl(e.target.value)}
              placeholder="/projects/tasks"
            />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={create.isPending}>
            <Send className="h-4 w-4" /> {t("testNotificationButton.send")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
