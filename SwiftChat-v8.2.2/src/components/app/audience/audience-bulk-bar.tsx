import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Tag, Trash2, Download, Users, ListPlus, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  useBulkTagContacts,
  useBulkUpdateContacts,
  useBulkDeleteContacts,
  useAddContactsToList,
  toCSV,
  downloadCSV,
  type AudienceContact,
} from "@/hooks/use-audience";
import { useContactLists } from "@/hooks/use-marketing-extras";
import { PermissionGate } from "@/components/app/permission-gate";
import { useCanAct } from "@/hooks/use-permissions";

const LIFECYCLE_STAGES = ["lead", "customer", "prospect", "churned"] as const;
type LifecycleStage = (typeof LIFECYCLE_STAGES)[number];

const LIFECYCLE_LABEL_KEYS = {
  lead: "audienceBulk.lifecycle.lead",
  customer: "audienceBulk.lifecycle.customer",
  prospect: "audienceBulk.lifecycle.prospect",
  churned: "audienceBulk.lifecycle.churned",
} as const satisfies Record<LifecycleStage, string>;

export interface AudienceBulkBarProps {
  rows: AudienceContact[];
  selected: Set<string>;
  onClear: () => void;
}

export function AudienceBulkBar({ rows, selected, onClear }: AudienceBulkBarProps) {
  const { t, i18n } = useTranslation(["crm", "common"]);
  const locale = i18n.language || "en";
  const [tagInput, setTagInput] = useState("");
  const tagMut = useBulkTagContacts();
  const upMut = useBulkUpdateContacts();
  const delMut = useBulkDeleteContacts();
  const addMut = useAddContactsToList();
  const canDelete = useCanAct("contacts.delete");
  const { data: lists } = useContactLists();
  const ids = Array.from(selected);

  if (selected.size === 0) return null;

  const doExport = () => {
    const subset = rows.filter((r) => selected.has(r.id));
    downloadCSV(`audience-${new Date().toISOString().slice(0, 10)}.csv`, toCSV(subset));
    toast.success(t("audienceBulk.toasts.exported", { count: subset.length }));
  };

  return (
    <div className="sticky bottom-4 mx-auto z-40 max-w-5xl w-fit max-w-full">
      <div className="elevated-float rounded-[20px] xl:rounded-full px-3.5 py-2 flex flex-wrap xl:flex-nowrap items-center gap-2">
        <div className="flex items-center gap-2 pl-1 pr-1 shrink-0 whitespace-nowrap">
          <Users className="h-4 w-4 text-primary shrink-0" />
          <span className="text-base font-semibold tabular-nums">
            {t("audienceBulk.selectedCount", {
              count: selected.size,
              formattedCount: new Intl.NumberFormat(locale).format(selected.size),
            })}
          </span>
        </div>

        <div className="hidden sm:block h-5 w-px bg-[var(--hairline)] shrink-0" />

        <div className="hidden sm:flex items-center gap-1.5 shrink-0">
          <Input
            className="h-8 w-32 lg:w-36 rounded-full px-3 text-xs"
            placeholder={t("audienceBulk.tagPlaceholder")}
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
          />
          <Button
            size="sm"
            variant="outline"
            className="h-8 rounded-full px-3 gap-1.5 text-xs whitespace-nowrap shrink-0"
            disabled={!tagInput.trim() || tagMut.isPending}
            onClick={() =>
              tagMut.mutate(
                { ids, add: [tagInput.trim()] },
                {
                  onSuccess: () => {
                    toast.success(t("audienceBulk.toasts.tagApplied"));
                    setTagInput("");
                  },
                  onError: (e) =>
                    toast.error((e as Error).message || t("common:status.somethingWrong")),
                },
              )
            }
          >
            <Tag className="h-3.5 w-3.5 shrink-0" /> {t("audienceBulk.actions.tag")}
          </Button>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-full px-3 gap-1.5 text-xs whitespace-nowrap shrink-0"
            >
              <ListPlus className="h-3.5 w-3.5 shrink-0" />
              {t("audienceBulk.actions.addToList")}
              <ChevronDown className="h-3.5 w-3.5 opacity-60 shrink-0" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>{t("audienceBulk.listMenu.title")}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {(lists ?? []).length === 0 && (
              <DropdownMenuItem disabled>{t("audienceBulk.listMenu.empty")}</DropdownMenuItem>
            )}
            {(lists ?? []).map((l) => (
              <DropdownMenuItem
                key={l.id}
                onClick={() =>
                  addMut.mutate(
                    { listId: l.id, contactIds: ids },
                    {
                      onSuccess: () =>
                        toast.success(t("audienceBulk.toasts.addedToList", { name: l.name })),
                      onError: (e) =>
                        toast.error((e as Error).message || t("common:status.somethingWrong")),
                    },
                  )
                }
              >
                {l.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-full px-3 gap-1.5 text-xs whitespace-nowrap shrink-0"
            >
              {t("audienceBulk.actions.setStatus")}
              <ChevronDown className="h-3.5 w-3.5 opacity-60 shrink-0" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>{t("audienceBulk.statusMenu.title")}</DropdownMenuLabel>
            {LIFECYCLE_STAGES.map((s) => (
              <DropdownMenuItem
                key={s}
                onClick={() =>
                  upMut.mutate(
                    { ids, patch: { lifecycle_stage: s } },
                    {
                      onSuccess: () =>
                        toast.success(
                          t("audienceBulk.toasts.statusSet", {
                            status: t(LIFECYCLE_LABEL_KEYS[s]),
                          }),
                        ),
                    },
                  )
                }
              >
                {t(LIFECYCLE_LABEL_KEYS[s])}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() =>
                upMut.mutate(
                  { ids, patch: { do_not_contact: true } },
                  { onSuccess: () => toast.success(t("audienceBulk.toasts.markedDnc")) },
                )
              }
            >
              {t("audienceBulk.statusMenu.markDnc")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Button
          size="sm"
          variant="outline"
          onClick={doExport}
          className="h-8 rounded-full px-3 gap-1.5 text-xs whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5 shrink-0" /> {t("audienceBulk.actions.export")}
        </Button>

        <PermissionGate permission="contacts.delete">
          <Button
            size="iconSM"
            variant="destructive"
            className="h-8 w-8 rounded-full shrink-0"
            aria-label={t("audienceBulk.actions.archiveAria")}
            title={t("audienceBulk.actions.archiveAria")}
            onClick={async () => {
              if (!canDelete) return;
              if (!(await confirmDialog(t("audienceBulk.confirmArchive", { count: ids.length }))))
                return;
              delMut.mutate(ids, {
                onSuccess: () => {
                  toast.success(t("audienceBulk.toasts.archived"));
                  onClear();
                },
              });
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </PermissionGate>

        <Button
          size="sm"
          variant="ghost"
          onClick={onClear}
          className="h-8 rounded-full px-3 text-xs whitespace-nowrap shrink-0"
        >
          {t("audienceBulk.actions.clear")}
        </Button>
      </div>
    </div>
  );
}
