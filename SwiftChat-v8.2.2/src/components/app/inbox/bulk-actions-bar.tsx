import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Archive,
  Check,
  Download,
  Link2,
  Loader2,
  MoreHorizontal,
  Tag,
  Trash2,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import { BulkLinkContactDialog } from "./bulk-link-contact-dialog";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { useCurrentWorkspace, useWorkspaceMembers } from "@/hooks/use-workspace";
import {
  useBulkTagConversations,
  useBulkUpdateConversations,
  useExportConversations,
  useLabels,
} from "@/hooks/use-inbox-organization";
import type { ConversationRow } from "@/hooks/use-conversations";
import { cn } from "@/lib/utils";

type BulkActionKind = "assigned" | "archived" | "deleted";

const BULK_SUCCESS_KEYS = {
  assigned: "bulkActions.toasts.assigned",
  archived: "bulkActions.toasts.archived",
  deleted: "bulkActions.toasts.deleted",
} as const satisfies Record<BulkActionKind, string>;

export function BulkActionsBar({
  selectedIds,
  selectedConversations = [],
  onClear,
}: {
  selectedIds: string[];
  selectedConversations?: ConversationRow[];
  onClear: () => void;
}) {
  const { t } = useTranslation(["inbox", "common"]);
  const { active: workspace } = useCurrentWorkspace();
  const { data: members = [] } = useWorkspaceMembers(workspace?.id);
  const { data: labels = [] } = useLabels();
  const bulkUpdate = useBulkUpdateConversations();
  const bulkTag = useBulkTagConversations();
  const doExport = useExportConversations();
  const [pickedLabels, setPickedLabels] = useState<Set<string>>(new Set());
  const [linkContactOpen, setLinkContactOpen] = useState(false);
  const [open, setOpen] = useState(false);

  const assignmentStats = useMemo(() => {
    let unassignedCount = 0;
    const memberCounts: Record<string, number> = {};
    for (const c of selectedConversations) {
      if (!c.assigned_to) {
        unassignedCount++;
      } else {
        memberCounts[c.assigned_to] = (memberCounts[c.assigned_to] || 0) + 1;
      }
    }
    const total = selectedConversations.length;
    let commonAssigneeLabel: string | null = null;
    if (total > 0) {
      if (unassignedCount === total) {
        commonAssigneeLabel = t("bulkActions.assign.unassigned");
      } else {
        const matchingEntry = Object.entries(memberCounts).find(([, cnt]) => cnt === total);
        if (matchingEntry) {
          const member = members.find((m) => m.user_id === matchingEntry[0]);
          commonAssigneeLabel =
            member?.display_name ?? member?.email ?? t("bulkActions.assign.assigned");
        } else if (Object.keys(memberCounts).length > 0 || unassignedCount > 0) {
          commonAssigneeLabel = t("bulkActions.assign.mixed");
        }
      }
    }
    return { unassignedCount, memberCounts, total, commonAssigneeLabel };
  }, [selectedConversations, members, t]);

  if (selectedIds.length === 0) return null;

  const run = async (patch: Record<string, unknown>, action: BulkActionKind) => {
    try {
      const n = await bulkUpdate.mutateAsync({ ids: selectedIds, patch });
      toast.success(t(BULK_SUCCESS_KEYS[action], { count: n }));
      setOpen(false);
      onClear();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const assignTo = async (userId: string) => {
    await run({ assigned_to: userId === "unassigned" ? "" : userId }, "assigned");
  };

  const applyTags = async () => {
    try {
      const n = await bulkTag.mutateAsync({
        ids: selectedIds,
        labelIds: Array.from(pickedLabels),
      });
      toast.success(t("bulkActions.toasts.labeled", { count: n }));
      setPickedLabels(new Set());
      setOpen(false);
      onClear();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="border-t border-border bg-background/95 backdrop-blur px-3 py-2 flex items-center gap-1 shadow-lg">
      <span className="text-xs font-medium">
        {t("bulkActions.selectedCount", { count: selectedIds.length })}
      </span>

      <div className="flex-1" />

      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="secondary" className="rounded-full">
            <MoreHorizontal className="h-3.5 w-3.5" />
            {t("bulkActions.actionsButton")}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52 p-1.5">
          {/* Level 2 Submenu: Assign */}
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="gap-2 cursor-pointer">
              <UserCheck className="h-4 w-4 text-muted-foreground" />
              <span>{t("bulkActions.assign.label")}</span>
              {assignmentStats.commonAssigneeLabel && (
                <span className="ml-auto text-xs text-muted-foreground truncate max-w-[80px]">
                  {assignmentStats.commonAssigneeLabel}
                </span>
              )}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent
              backLabel={t("bulkActions.assign.label")}
              className="w-56 max-h-64 overflow-y-auto"
            >
              <DropdownMenuItem
                onSelect={() => assignTo("unassigned")}
                className="flex items-center justify-between cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <UserX className="h-4 w-4 text-muted-foreground" />
                  <span>{t("bulkActions.assign.unassign")}</span>
                </div>
                {assignmentStats.total > 0 &&
                assignmentStats.unassignedCount === assignmentStats.total ? (
                  <Check className="h-4 w-4 text-primary shrink-0" />
                ) : assignmentStats.unassignedCount > 0 ? (
                  <span className="text-[10px] rounded-full px-1.5 py-0.5 bg-muted text-muted-foreground font-semibold tabular-nums">
                    {assignmentStats.unassignedCount}
                  </span>
                ) : null}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {members.map((m) => {
                const count = assignmentStats.memberCounts[m.user_id] || 0;
                const isAll = assignmentStats.total > 0 && count === assignmentStats.total;
                const isPartial = count > 0 && !isAll;
                return (
                  <DropdownMenuItem
                    key={m.user_id}
                    onSelect={() => assignTo(m.user_id)}
                    className="flex items-center justify-between cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar className="h-4 w-4 shrink-0">
                        <AvatarImage src={m.avatar_url ?? undefined} />
                        <AvatarFallback className="text-[8px]">
                          {(m.display_name ?? m.email ?? "?")[0]?.toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span className="truncate">
                        {m.display_name ?? m.email ?? t("bulkActions.assign.unnamed")}
                      </span>
                    </div>
                    {isAll ? (
                      <Check className="h-4 w-4 text-primary shrink-0" />
                    ) : isPartial ? (
                      <span className="text-[10px] rounded-full px-1.5 py-0.5 bg-muted text-muted-foreground font-semibold tabular-nums">
                        {count}/{assignmentStats.total}
                      </span>
                    ) : null}
                  </DropdownMenuItem>
                );
              })}
              {members.length === 0 && (
                <p className="px-2 py-3 text-xs text-muted-foreground text-center">
                  {t("bulkActions.assign.noMembers")}
                </p>
              )}
            </DropdownMenuSubContent>
          </DropdownMenuSub>

          {/* Level 2 Submenu: Label */}
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="gap-2 cursor-pointer">
              <Tag className="h-4 w-4 text-muted-foreground" />
              <span>{t("bulkActions.labels.label")}</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent backLabel={t("bulkActions.labels.label")} className="w-60">
              <div className="px-3 pt-2 pb-1 flex items-center justify-between text-xs text-muted-foreground select-none">
                <span>{t("bulkActions.labels.select")}</span>
                {pickedLabels.size > 0 && (
                  <span className="font-medium text-foreground">
                    {t("bulkActions.selectedCount", { count: pickedLabels.size })}
                  </span>
                )}
              </div>

              <div className="p-3 pt-1 max-h-56 overflow-y-auto">
                <div className="flex flex-wrap gap-1.5">
                  {labels.map((l) => {
                    const isSelected = pickedLabels.has(l.id);
                    const color = l.color || "#6366f1";
                    return (
                      <button
                        key={l.id}
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setPickedLabels((s) => {
                            const n = new Set(s);
                            if (n.has(l.id)) n.delete(l.id);
                            else n.add(l.id);
                            return n;
                          });
                        }}
                        className={cn(
                          "group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs transition-colors cursor-pointer select-none border active:scale-95",
                          isSelected
                            ? "font-semibold"
                            : "bg-muted/30 hover:bg-muted/70 border-border/80 text-foreground hover:border-border",
                        )}
                        style={
                          isSelected
                            ? {
                                backgroundColor: `${color}18`,
                                borderColor: `${color}60`,
                                color: color,
                              }
                            : undefined
                        }
                      >
                        {isSelected ? (
                          <span
                            className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full text-white"
                            style={{ backgroundColor: color }}
                          >
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </span>
                        ) : (
                          <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border border-border/80 bg-background group-hover:border-muted-foreground/60 transition-colors">
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: color }}
                            />
                          </span>
                        )}
                        <span className="truncate max-w-[130px]">{l.name}</span>
                      </button>
                    );
                  })}
                </div>
                {labels.length === 0 && (
                  <p className="px-2 py-4 text-xs text-muted-foreground text-center">
                    {t("bulkActions.labels.empty")}
                  </p>
                )}
              </div>

              <DropdownMenuSeparator />

              <div className="p-2">
                <Button
                  size="sm"
                  className="w-full text-xs font-medium h-8"
                  disabled={pickedLabels.size === 0 || bulkTag.isPending}
                  onClick={(e) => {
                    e.stopPropagation();
                    applyTags();
                  }}
                >
                  {bulkTag.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : pickedLabels.size > 0 ? (
                    t("bulkActions.labels.applyCount", { count: pickedLabels.size })
                  ) : (
                    t("bulkActions.labels.apply")
                  )}
                </Button>
              </div>
            </DropdownMenuSubContent>
          </DropdownMenuSub>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            className="gap-2 cursor-pointer"
            onSelect={() => {
              setOpen(false);
              setLinkContactOpen(true);
            }}
          >
            <Link2 className="h-4 w-4 text-muted-foreground" />
            <span>{t("bulkActions.linkContact")}</span>
          </DropdownMenuItem>

          <DropdownMenuItem
            className="gap-2 cursor-pointer"
            disabled={bulkUpdate.isPending}
            onSelect={() => run({ is_archived: true }, "archived")}
          >
            <Archive className="h-4 w-4 text-muted-foreground" />
            <span>{t("bulkActions.archive")}</span>
          </DropdownMenuItem>

          <DropdownMenuItem
            className="gap-2 cursor-pointer"
            disabled={doExport.isPending}
            onSelect={async () => {
              await doExport.mutateAsync(selectedIds);
              toast.success(t("bulkActions.toasts.exportDownloaded"));
              setOpen(false);
            }}
          >
            <Download className="h-4 w-4 text-muted-foreground" />
            <span>{t("bulkActions.export")}</span>
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            variant="danger"
            className="gap-2 cursor-pointer text-destructive focus:text-destructive focus:bg-destructive/10"
            disabled={bulkUpdate.isPending}
            onSelect={() => run({ delete: true }, "deleted")}
          >
            <Trash2 className="h-4 w-4" />
            <span>{t("common:actions.delete")}</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Button
        size="icon"
        variant="outline"
        onClick={onClear}
        aria-label={t("bulkActions.clearSelection")}
      >
        <X className="h-3.5 w-3.5" />
      </Button>

      <BulkLinkContactDialog
        open={linkContactOpen}
        onOpenChange={setLinkContactOpen}
        conversationIds={selectedIds}
        onLinked={() => onClear()}
      />
    </div>
  );
}
