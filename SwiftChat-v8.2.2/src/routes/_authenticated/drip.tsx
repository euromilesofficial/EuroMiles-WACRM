import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { DripSequenceEditor } from "@/components/app/campaigns/drip-sequence-editor";
import { AppTopbar } from "@/components/app/app-topbar";
import { Zap, Plus, Play, Pause, Loader2, Archive, Trash2, ArchiveRestore } from "lucide-react";
import { toast } from "sonner";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/shared/components/confirm-dialog";
import { EmptyState } from "@/shared/components/empty-state";
import {
  useDeleteArchivedDripSequence,
  useDripSequences,
  useMarketingRealtime,
  useUpsertDripSequence,
  type DripSequenceRow,
} from "@/hooks/use-marketing";
import { DRIP_PRESETS, useCreateDripFromPreset } from "@/hooks/use-scheduling";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/drip")({
  component: DripPage,
});

const STATUS_TONES: Record<DripSequenceRow["status"], BadgeProps["variant"]> = {
  active: "success",
  paused: "warning",
  draft: "neutral",
  archived: "neutral",
};

function SequenceActions({
  seq,
  onEdit,
  onDelete,
}: {
  seq: DripSequenceRow;
  onEdit: (id: string) => void;
  onDelete: (seq: DripSequenceRow) => void;
}) {
  const { t } = useTranslation("campaigns");
  const upsert = useUpsertDripSequence();
  const toggle = (status: "active" | "paused" | "draft" | "archived") => {
    upsert.mutate(
      { id: seq.id, status },
      {
        onSuccess: () => toast.success(`Sequence ${status}`),
        onError: (e: unknown) => {
          const msg =
            e instanceof Error
              ? e.message
              : typeof (e as { message?: unknown })?.message === "string"
                ? (e as { message: string }).message
                : "Update failed";
          toast.error(
            msg,
            status === "active"
              ? {
                  action: {
                    label: t("dripPage.editSequence"),
                    onClick: () => onEdit(seq.id),
                  },
                }
              : undefined,
          );
        },
      },
    );
  };
  return (
    <div className="flex items-center gap-1.5">
      {seq.status === "active" && (
        <Button
          size="sm"
          variant="outline"
          className="h-8 rounded-full px-3 text-xs"
          onClick={() => toggle("paused")}
          disabled={upsert.isPending}
        >
          <Pause className="w-3.5 h-3.5" /> {t("sequenceActions.pause")}
        </Button>
      )}
      {(seq.status === "paused" || seq.status === "draft") && (
        <Button
          size="sm"
          variant="outline"
          className="h-8 rounded-full px-3 text-xs"
          onClick={() => toggle("active")}
          disabled={upsert.isPending}
        >
          <Play className="w-3.5 h-3.5" /> {t("sequenceActions.activate")}
        </Button>
      )}
      {seq.status !== "archived" && (
        <Button
          size="iconSM"
          variant="ghost"
          aria-label={t("sequenceActions.archive", { defaultValue: "Archive sequence" })}
          className="rounded-full text-muted-foreground hover:text-foreground"
          onClick={() => toggle("archived")}
          disabled={upsert.isPending}
        >
          <Archive className="w-3.5 h-3.5" />
        </Button>
      )}
      {seq.status === "archived" && (
        <>
          <Button
            size="sm"
            variant="outline"
            className="h-8 rounded-full px-3 text-xs"
            onClick={() => toggle("draft")}
            disabled={upsert.isPending}
          >
            <ArchiveRestore className="w-3.5 h-3.5" /> {t("sequenceActions.restore")}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-8 rounded-full px-3 text-xs text-destructive hover:text-destructive"
            onClick={() => onDelete(seq)}
          >
            <Trash2 className="w-3.5 h-3.5" /> {t("sequenceActions.delete")}
          </Button>
        </>
      )}
    </div>
  );
}

function DripPage() {
  const { t } = useTranslation("campaigns");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DripSequenceRow | null>(null);
  useMarketingRealtime();
  const { data: sequences, isLoading } = useDripSequences();
  const create = useCreateDripFromPreset();
  const deleteArchived = useDeleteArchivedDripSequence();

  const createSequence = (preset: (typeof DRIP_PRESETS)[number]["id"]) => {
    if (create.isPending) return;
    create.mutate(
      { preset },
      {
        onSuccess: (seq) => {
          toast.success(`Created "${seq.name}" as a draft sequence`);
          setEditingId(seq.id);
        },
        onError: (e: unknown) =>
          toast.error(e instanceof Error ? e.message : "Could not create the sequence"),
      },
    );
  };

  return (
    <>
      <AppTopbar
        title={t("dripPage.dripSequences")}
        subtitle={t("dripPage.automatedMultiStepWhatsappJourneys")}
        actions={
          // Was a button with no onClick at all. The backend is real — the
          // tables, the preset creator and the `drip-tick` executor all exist —
          // so it is wired to the existing preset path rather than disabled.
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="light"
                size="sm"
                className="rounded-full"
                disabled={create.isPending}
              >
                {create.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                {t("dripPage.newSequence")}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              {DRIP_PRESETS.map((preset) => (
                <DropdownMenuItem
                  key={preset.id}
                  disabled={create.isPending}
                  onSelect={() => createSequence(preset.id)}
                  className="flex-col items-start gap-0.5"
                >
                  <span className="font-medium">{preset.label}</span>
                  <span className="text-xs text-muted-foreground">{preset.description}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {isLoading ? (
          <div className="text-base text-muted-foreground">{t("dripPage.loadingSequences")}</div>
        ) : !sequences || sequences.length === 0 ? (
          <div className="rounded-control border border-dashed border-[var(--control-border)] bg-[var(--bg-layer-2)]">
            <EmptyState
              icon={Zap}
              title={t("dripPage.noDripSequencesYet")}
              description={t("dripPage.buildAutomatedWelcomeOnboardingAnd")}
            />
          </div>
        ) : (
          <div className="rounded-control border border-[var(--hairline)] bg-[var(--bg-layer-2)] overflow-hidden divide-y divide-[var(--hairline)]">
            {sequences.map((s) => (
              <div
                key={s.id}
                className="p-5 flex flex-wrap items-center gap-3 hover:bg-[var(--bg-row-hover)] transition-colors"
              >
                <div className="w-10 h-10 rounded-full bg-[var(--brand-soft)] text-primary grid place-items-center shrink-0">
                  <Zap className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-[220px]">
                  <div className="font-medium">{s.name}</div>
                  <div className="text-xs text-muted-foreground mt-0.5 capitalize">
                    Trigger: {s.trigger_type.replace("_", " ")}{" "}
                    {t("dripPage.enrolledCompleted", {
                      enrolled_count: s.enrolled_count,
                      completed_count: s.completed_count,
                    })}
                  </div>
                </div>
                <Badge variant={STATUS_TONES[s.status] ?? "neutral"} dot className="capitalize">
                  {s.status}
                </Badge>
                <SequenceActions seq={s} onEdit={setEditingId} onDelete={setDeleteTarget} />
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-full px-3.5 text-xs"
                  onClick={() => setEditingId(s.id)}
                >
                  {t("dripPage.editSequence")}
                </Button>
              </div>
            ))}
          </div>
        )}
      </main>
      <DripSequenceEditor id={editingId} onClose={() => setEditingId(null)} />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={`Delete “${deleteTarget?.name ?? "sequence"}”?`}
        description={t("dripPage.thisPermanentlyRemovesTheArchived")}
        confirmLabel={t("dripPage.deleteSequence")}
        destructive
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await deleteArchived.mutateAsync(deleteTarget.id);
            toast.success(t("dripPage.toastSequenceDeleted"));
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not delete sequence");
            throw error;
          }
        }}
      />
    </>
  );
}
