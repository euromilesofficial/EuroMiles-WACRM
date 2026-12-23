import { useEffect, useState } from "react";
import {
  useDripSequence,
  useSaveDripSequence,
  useEnrollDripContact,
  type DripStepRow,
} from "@/hooks/use-marketing";
import { useContacts, contactDisplayName } from "@/hooks/use-contacts";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useTemplates } from "@/hooks/use-wa-templates";
import { useChannelAccounts } from "@/hooks/use-channel-accounts";
import { extractTemplateVariables } from "@/lib/marketing/variable-validation";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RichTextarea } from "@/shared/components/rich-textarea";
import { toast } from "sonner";
import { SelectMenu } from "@/components/ui/select-menu";
import { useTranslation } from "react-i18next";

export function DripSequenceEditor({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { t: tx } = useTranslation("campaigns");
  const { active } = useCurrentWorkspace();
  const { data, isLoading, error } = useDripSequence(id ?? undefined);
  const { data: templateData } = useTemplates(active?.id);
  const { data: accountData } = useChannelAccounts(active?.id);
  const save = useSaveDripSequence();
  const enroll = useEnrollDripContact();
  const { data: contacts = [] } = useContacts();
  const [contactId, setContactId] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [trigger, setTrigger] = useState("manual");
  const [steps, setSteps] = useState<Partial<DripStepRow>[]>([]);
  useEffect(() => {
    if (!data?.sequence) return;
    setName(data.sequence.name);
    setDescription(data.sequence.description ?? "");
    setTrigger(data.sequence.trigger_type);
    setSteps(data.steps.map((s) => ({ ...s, variables: { ...s.variables } })));
    setContactId("");
  }, [data]);
  const templates = (templateData?.templates ?? []).filter(
    (t) => t.status?.toUpperCase() === "APPROVED",
  );
  const readOnly = data?.sequence?.status === "active";
  const update = (index: number, patch: Partial<DripStepRow>) =>
    setSteps((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  const move = (index: number, delta: number) =>
    setSteps((rows) => {
      const copy = [...rows];
      [copy[index], copy[index + delta]] = [copy[index + delta], copy[index]];
      return copy;
    });
  const submit = async () => {
    if (!id || !name.trim() || !steps.length) return;
    if (steps.some((s) => !Number.isFinite(s.delay_seconds) || Number(s.delay_seconds) < 0)) {
      toast.error(tx("dripSequenceEditor.toastEveryDelayMustBeA"));
      return;
    }
    try {
      await save.mutateAsync({ id, name, description, trigger_type: trigger, steps });
      toast.success(tx("dripSequenceEditor.toastSequenceSaved"));
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save sequence");
    }
  };
  return (
    <Dialog
      open={!!id}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-3xl max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden">
        <DialogHeader className="shrink-0">
          <DialogTitle>{tx("dripSequenceEditor.editDripSequence")}</DialogTitle>
          <DialogDescription>
            {tx("dripSequenceEditor.configureTheJourneyAndOrdered")}
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto space-y-4 pr-1">
          {isLoading ? (
            <p>{tx("dripSequenceEditor.loadingSequence")}</p>
          ) : error ? (
            <p role="alert">
              {tx("dripSequenceEditor.couldNotLoadSequence", { message: error.message })}
            </p>
          ) : !data?.sequence ? (
            <p role="alert">{tx("dripSequenceEditor.sequenceNotFound")}</p>
          ) : (
            <>
              {readOnly && (
                <p role="alert">{tx("dripSequenceEditor.pauseThisSequenceBeforeEditing")}</p>
              )}
              <label className="block text-base space-y-1">
                {tx("dripSequenceEditor.sequenceName")}
                <Input value={name} onChange={(e) => setName(e.target.value)} disabled={readOnly} />
              </label>
              <label className="block text-base space-y-1">
                {tx("dripSequenceEditor.description")}
                <RichTextarea
                  value={description}
                  onChange={(v) => setDescription(v)}
                  disabled={readOnly}
                />
              </label>
              <label className="block text-base space-y-1">
                {tx("dripSequenceEditor.trigger")}
                <SelectMenu
                  className="w-full"
                  value={trigger}
                  disabled={readOnly}
                  onChange={(e) => setTrigger(e.target.value)}
                >
                  {Array.from(
                    new Set([
                      trigger,
                      "manual",
                      "contact_created",
                      "no_reply",
                      "lead_stalled",
                      "birthday",
                      "anniversary",
                    ]),
                  ).map((t) => (
                    <option key={t} value={t}>
                      {t.replaceAll("_", " ")}
                    </option>
                  ))}
                </SelectMenu>
              </label>
              {steps.map((step, i) => {
                const template = templates.find((t) => t.id === step.template_id);
                const variables = extractTemplateVariables(template?.components);
                return (
                  <fieldset
                    key={i}
                    className="rounded-control border p-4 space-y-3"
                    disabled={readOnly}
                  >
                    <legend className="px-1 text-base font-medium">
                      {tx("dripSequenceEditor.step")} {i + 1}
                    </legend>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={i === 0 || readOnly}
                        onClick={() => move(i, -1)}
                      >
                        {tx("dripSequenceEditor.moveUp")}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={i === steps.length - 1 || readOnly}
                        onClick={() => move(i, 1)}
                      >
                        {tx("dripSequenceEditor.moveDown")}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSteps((s) => s.filter((_, index) => index !== i))}
                      >
                        {tx("dripSequenceEditor.removeStep")}
                      </Button>
                    </div>
                    <label className="block text-base">
                      {tx("dripSequenceEditor.stepName")}
                      <Input
                        value={step.name ?? ""}
                        onChange={(e) => update(i, { name: e.target.value })}
                      />
                    </label>
                    <label className="block text-base">
                      {tx("dripSequenceEditor.delayBeforeThisStepHours")}
                      <Input
                        type="number"
                        min="0"
                        step="0.25"
                        value={Number(step.delay_seconds ?? 0) / 3600}
                        onChange={(e) =>
                          update(i, { delay_seconds: Number(e.target.value) * 3600 })
                        }
                      />
                    </label>
                    <label className="block text-base">
                      {tx("dripSequenceEditor.whatsappTemplateAndSender")}
                      <SelectMenu
                        className="w-full"
                        value={step.template_id ?? ""}
                        onChange={(e) =>
                          update(i, { template_id: e.target.value || null, variables: {} })
                        }
                      >
                        <option value="">
                          {tx("dripSequenceEditor.chooseATemplateBeforeActivation")}
                        </option>
                        {templates.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} · {t.language}
                            {(() => {
                              const account = accountData?.accounts.find(
                                (a) => a.id === t.channel_account_id,
                              );
                              const label = account?.display_name || account?.phone_number;
                              return label ? ` · ${label}` : "";
                            })()}
                          </option>
                        ))}
                      </SelectMenu>
                    </label>
                    <label className="block text-base">
                      {tx("dripSequenceEditor.messageDraftNotes")}
                      <RichTextarea
                        value={step.message_body ?? ""}
                        onChange={(v) => update(i, { message_body: v })}
                      />
                    </label>
                    {variables.map((variable) => (
                      <label className="block text-base" key={variable.token}>
                        {tx("dripSequenceEditor.templateValue", { token: variable.token })}
                        <Input
                          value={String(step.variables?.[variable.token] ?? "")}
                          onChange={(e) =>
                            update(i, {
                              variables: { ...step.variables, [variable.token]: e.target.value },
                            })
                          }
                        />
                      </label>
                    ))}
                  </fieldset>
                );
              })}
              <Button
                variant="outline"
                disabled={readOnly}
                onClick={() =>
                  setSteps((s) => [
                    ...s,
                    {
                      name: `Message ${s.length + 1}`,
                      step_type: "message",
                      delay_seconds: 0,
                      message_body: "",
                      template_id: null,
                      variables: {},
                    },
                  ])
                }
              >
                {tx("dripSequenceEditor.addStep")}
              </Button>
              <p className="text-xs text-muted-foreground">
                {tx("dripSequenceEditor.draftTextIsSavedFor")}
              </p>
              {data.sequence.status === "active" && (
                <div className="rounded-control border p-3 space-y-2">
                  <label className="block text-base">
                    {tx("dripSequenceEditor.enrollAContact")}
                    <SelectMenu
                      className="w-full"
                      value={contactId}
                      onChange={(e) => setContactId(e.target.value)}
                    >
                      <option value="">{tx("dripSequenceEditor.chooseAContact")}</option>
                      {contacts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {contactDisplayName(c)}
                        </option>
                      ))}
                    </SelectMenu>
                  </label>
                  <Button
                    disabled={!contactId || enroll.isPending}
                    onClick={async () => {
                      try {
                        await enroll.mutateAsync({ sequenceId: data.sequence!.id, contactId });
                        toast.success(tx("dripSequenceEditor.toastContactEnrolled"));
                        setContactId("");
                      } catch (e) {
                        toast.error(e instanceof Error ? e.message : "Could not enroll contact");
                      }
                    }}
                  >
                    {enroll.isPending ? "Enrolling" : "Enroll contact"}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
        <div className="shrink-0 flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            {tx("dripSequenceEditor.close")}
          </Button>
          <Button
            disabled={
              save.isPending ||
              isLoading ||
              !!error ||
              !data?.sequence ||
              readOnly ||
              !name.trim() ||
              !steps.length
            }
            onClick={submit}
          >
            {save.isPending ? "Saving" : "Save sequence"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
