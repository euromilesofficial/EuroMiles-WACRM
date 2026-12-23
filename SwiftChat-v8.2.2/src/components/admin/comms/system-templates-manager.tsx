import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MessageSquareText, Plus, Trash2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RichTextarea } from "@/shared/components/rich-textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  listSystemTemplates,
  upsertSystemTemplate,
  deleteSystemTemplate,
} from "@/lib/admin/communications.functions";
import { TranslationsEditor } from "./translations-editor";
import type { Translations } from "@/lib/i18n/languages";
import { SelectMenu } from "@/components/ui/select-menu";
import { useTranslation } from "react-i18next";

interface Template {
  id: string;
  code: string;
  channel: "email" | "in_app" | "sms";
  subject: string | null;
  body: string;
  variables: string[];
  translations: Translations;
  enabled: boolean;
  updated_at: string;
}

export function SystemTemplatesManager() {
  const { t: tx } = useTranslation("admin");
  const qc = useQueryClient();
  const list = useServerFn(listSystemTemplates);
  const upsert = useServerFn(upsertSystemTemplate);
  const remove = useServerFn(deleteSystemTemplate);

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["system_templates"],
    queryFn: () => list(),
  });

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<Template> | null>(null);

  const mUpsert = useMutation({
    mutationFn: async (t: Record<string, unknown>) => upsert({ data: t as never }),
    onSuccess: () => {
      toast.success(tx("systemTemplatesManager.toastTemplateSaved"));
      qc.invalidateQueries({ queryKey: ["system_templates"] });
      setOpen(false);
      setEditing(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const mDelete = useMutation({
    mutationFn: async (id: string) => remove({ data: { id } }),
    onSuccess: () => {
      toast.success(tx("systemTemplatesManager.toastDeleted"));
      qc.invalidateQueries({ queryKey: ["system_templates"] });
    },
  });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display font-semibold">
            {tx("systemTemplatesManager.systemMessages")}
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            {tx("systemTemplatesManager.transactionalTemplatesWelcomePasswor")}
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => {
            setEditing({
              code: "",
              channel: "email",
              subject: "",
              body: "",
              variables: [],
              translations: {},
              enabled: true,
            });
            setOpen(true);
          }}
          className="gap-1.5"
        >
          <Plus className="w-4 h-4" /> {tx("systemTemplatesManager.newTemplate")}
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {isLoading ? (
          <div className="col-span-full p-6 text-center text-base text-muted-foreground">
            <Loader2 className="w-4 h-4 inline animate-spin" />{" "}
            {tx("systemTemplatesManager.loading")}
          </div>
        ) : (rows as Template[]).length === 0 ? (
          <div className="col-span-full p-10 text-center text-base text-muted-foreground  rounded-[12px] border border-dashed border-[var(--control-border-hover)]">
            {tx("systemTemplatesManager.noTemplatesYet")}
          </div>
        ) : (
          (rows as Template[]).map((t) => (
            <div key={t.id} className="layer-2 p-4">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-9 h-9 rounded-[10px] bg-(--brand-soft) text-accent grid place-items-center shrink-0">
                    <MessageSquareText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-mono text-xs truncate">{t.code}</div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <Badge variant="outline" className="text-xs capitalize">
                        {t.channel.replace("_", " ")}
                      </Badge>
                      <Badge variant={t.enabled ? "default" : "secondary"} className="text-xs">
                        {t.enabled ? "Enabled" : "Disabled"}
                      </Badge>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditing(t);
                      setOpen(true);
                    }}
                  >
                    {tx("systemTemplatesManager.edit")}
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="text-destructive"
                    onClick={async () =>
                      (await confirmDialog("Delete template?")) && mDelete.mutate(t.id)
                    }
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
              {t.subject && <div className="text-xs font-medium truncate">{t.subject}</div>}
              <div className="text-xs text-muted-foreground mt-1 line-clamp-2">{t.body}</div>
            </div>
          ))
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing?.id ? "Edit" : "New"} {tx("systemTemplatesManager.systemTemplate")}
            </DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">{tx("systemTemplatesManager.code")}</Label>
                  <Input
                    placeholder="welcome_email"
                    className="font-mono text-xs"
                    value={editing.code ?? ""}
                    onChange={(e) => setEditing({ ...editing, code: e.target.value })}
                  />
                </div>
                <div>
                  <Label className="text-xs">{tx("systemTemplatesManager.channel")}</Label>
                  <SelectMenu
                    className="w-full"
                    value={editing.channel ?? "email"}
                    onChange={(e) =>
                      setEditing({ ...editing, channel: e.target.value as Template["channel"] })
                    }
                  >
                    <option value="email">{tx("systemTemplatesManager.email")}</option>
                    <option value="in_app">{tx("systemTemplatesManager.inApp")}</option>
                    <option value="sms">SMS</option>
                  </SelectMenu>
                </div>
              </div>
              {editing.channel === "email" && (
                <div>
                  <Label className="text-xs">{tx("systemTemplatesManager.subjectEnglish")}</Label>
                  <Input
                    value={editing.subject ?? ""}
                    onChange={(e) => setEditing({ ...editing, subject: e.target.value })}
                  />
                </div>
              )}
              <div>
                <Label className="text-xs">
                  Body (English) — use {"{{variable}}"} placeholders
                </Label>
                <RichTextarea
                  rows={6}
                  value={editing.body ?? ""}
                  onChange={(v) => setEditing({ ...editing, body: v })}
                />
              </div>
              <TranslationsEditor
                translations={editing.translations ?? {}}
                onChange={(t) => setEditing({ ...editing, translations: t })}
                showSubject={editing.channel === "email"}
              />
              <div className="flex items-center gap-2 text-base">
                <Checkbox
                  id="template-enabled"
                  checked={editing.enabled ?? true}
                  onCheckedChange={(v) => setEditing({ ...editing, enabled: v === true })}
                />
                <Label htmlFor="template-enabled" className="font-normal">
                  {tx("systemTemplatesManager.enabled")}
                </Label>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {tx("systemTemplatesManager.cancel")}
            </Button>
            <Button
              onClick={() => editing && mUpsert.mutate(editing as Record<string, unknown>)}
              disabled={mUpsert.isPending}
            >
              {mUpsert.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
