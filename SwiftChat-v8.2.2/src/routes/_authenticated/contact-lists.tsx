import { createFileRoute } from "@tanstack/react-router";
import { AppTopbar } from "@/components/app/app-topbar";
import { ListChecks, Plus, Trash2, Users } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  useContactLists,
  useUpsertContactList,
  useDeleteContactList,
  useMarketingExtrasRealtime,
} from "@/hooks/use-marketing-extras";
import type { ContactListRow } from "@/hooks/use-marketing-extras";
import { useSegments } from "@/hooks/use-marketing";
import { ContactListMembersSheet } from "@/components/app/marketing/contact-list-members-sheet";
import { SelectMenu } from "@/components/ui/select-menu";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/shared/components/empty-state";

export const Route = createFileRoute("/_authenticated/contact-lists")({
  component: ContactListsPage,
});

const LIST_TYPE_KEYS = {
  static: "contactLists.types.static",
  dynamic: "contactLists.types.dynamic",
} as const;

function ContactListsPage() {
  const { t, i18n } = useTranslation(["crm", "common"]);
  const numFmt = new Intl.NumberFormat(i18n.language || "en");
  useMarketingExtrasRealtime();
  const { data: lists, isLoading } = useContactLists();
  const { data: segments } = useSegments();
  const upsert = useUpsertContactList();
  const del = useDeleteContactList();
  const [creating, setCreating] = useState(false);
  const [manage, setManage] = useState<ContactListRow | null>(null);
  const [form, setForm] = useState({
    name: "",
    description: "",
    type: "static" as "static" | "dynamic",
    segment_id: "" as string,
  });

  return (
    <>
      <AppTopbar
        title={t("contactLists.title")}
        subtitle={t("contactLists.subtitle")}
        actions={
          <Button size="sm" onClick={() => setCreating((v) => !v)}>
            <Plus className="w-4 h-4" /> {t("contactLists.actions.newList")}
          </Button>
        }
      />
      <main className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        {creating && (
          <Card className="p-4 space-y-3">
            <div className="font-medium">{t("contactLists.createCard.title")}</div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Input
                placeholder={t("contactLists.createCard.namePlaceholder")}
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
              <SelectMenu
                value={form.type}
                onChange={(e) =>
                  setForm((f) => ({ ...f, type: e.target.value as "static" | "dynamic" }))
                }
              >
                <option value="static">{t("contactLists.createCard.typeStatic")}</option>
                <option value="dynamic">{t("contactLists.createCard.typeDynamic")}</option>
              </SelectMenu>
              <Input
                className="md:col-span-2"
                placeholder={t("contactLists.createCard.descriptionPlaceholder")}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
              {form.type === "dynamic" && (
                <SelectMenu
                  className="md:col-span-2"
                  value={form.segment_id}
                  onChange={(e) => setForm((f) => ({ ...f, segment_id: e.target.value }))}
                >
                  <option value="">{t("contactLists.createCard.chooseSegment")}</option>
                  {(segments ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({numFmt.format(s.member_count)})
                    </option>
                  ))}
                </SelectMenu>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setCreating(false)}>
                {t("common:actions.cancel")}
              </Button>
              <Button
                size="sm"
                disabled={!form.name || upsert.isPending}
                onClick={async () => {
                  await upsert.mutateAsync({
                    name: form.name,
                    description: form.description || null,
                    type: form.type,
                    segment_id: form.type === "dynamic" ? form.segment_id || null : null,
                  });
                  setForm({ name: "", description: "", type: "static", segment_id: "" });
                  setCreating(false);
                }}
              >
                {t("common:actions.create")}
              </Button>
            </div>
          </Card>
        )}

        {isLoading ? (
          <div className="text-base text-muted-foreground">{t("common:actions.loading")}</div>
        ) : !lists || lists.length === 0 ? (
          <Card>
            <EmptyState icon={ListChecks} title={t("contactLists.emptyTitle")} />
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {lists.map((l) => (
              <Card key={l.id} className="p-4">
                <div className="flex items-start gap-2">
                  <div className="w-9 h-9 rounded-[12px] bg-[var(--brand-soft)] text-brand grid place-items-center">
                    <ListChecks className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{l.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {t("contactLists.memberCount", {
                        count: l.member_count,
                        formattedCount: numFmt.format(l.member_count),
                      })}{" "}
                      · <span className="capitalize">{t(LIST_TYPE_KEYS[l.type])}</span>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setManage(l)}
                    className="text-muted-foreground hover:text-primary"
                    aria-label={t("contactLists.actions.manageMembers")}
                  >
                    <Users className="w-4 h-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => del.mutate(l.id)}
                    className="text-muted-foreground hover:text-destructive"
                    aria-label={t("contactLists.actions.deleteList")}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
                {l.description && (
                  <div className="text-xs text-muted-foreground mt-2 line-clamp-2">
                    {l.description}
                  </div>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setManage(l)}
                  className="mt-3 w-full"
                >
                  {t("contactLists.actions.manageMembers")}
                </Button>
              </Card>
            ))}
          </div>
        )}
      </main>
      <ContactListMembersSheet
        list={manage}
        open={!!manage}
        onOpenChange={(v) => !v && setManage(null)}
      />
    </>
  );
}
