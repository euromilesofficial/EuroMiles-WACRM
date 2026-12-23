import { confirmDialog } from "@/components/ui/confirm-dialog-host";
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { toast } from "sonner";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { AppTopbar } from "@/components/app/app-topbar";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useTenantTimezone } from "@/hooks/use-timezone";
import { formatInTimezone } from "@/lib/datetime/timezone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/shared/components/empty-state";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { BookUser, Plus, MoreHorizontal, Trash2, Pencil, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { sbAny } from "@/lib/supabase/untyped";

export const Route = createFileRoute("/_authenticated/phonebook")({
  component: PhonebookPage,
});

type Phonebook = {
  id: string;
  workspace_id: string;
  name: string;
  description: string | null;
  contact_count: number;
  created_at: string;
};

type Contact = {
  id: string;
  phonebook_id: string;
  name: string;
  mobile_number: string;
  variable_1: string | null;
  variable_2: string | null;
  variable_3: string | null;
  variable_4: string | null;
  variable_5: string | null;
  created_at: string;
};

function formatRelativeTime(iso: string, locale: string): string {
  const date = new Date(iso);
  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  if (!Number.isFinite(diffSeconds)) return "";
  const absSeconds = Math.abs(diffSeconds);
  const rtf = new Intl.RelativeTimeFormat(locale || "en", { numeric: "auto" });
  if (absSeconds < 60) return rtf.format(diffSeconds, "second");
  const diffMinutes = Math.round(diffSeconds / 60);
  if (Math.abs(diffMinutes) < 60) return rtf.format(diffMinutes, "minute");
  const diffHours = Math.round(diffSeconds / 3600);
  if (Math.abs(diffHours) < 24) return rtf.format(diffHours, "hour");
  const diffDays = Math.round(diffSeconds / 86400);
  if (Math.abs(diffDays) < 30) return rtf.format(diffDays, "day");
  const diffMonths = Math.round(diffDays / 30);
  if (Math.abs(diffMonths) < 12) return rtf.format(diffMonths, "month");
  return rtf.format(Math.round(diffDays / 365), "year");
}

const createPhonebookSchema = (t: TFunction<["crm", "common"]>) =>
  z.object({
    name: z.string().trim().min(1, t("phonebook.validation.nameRequired")).max(80),
    description: z.string().max(300).optional(),
  });
type PhonebookFormInput = z.infer<ReturnType<typeof createPhonebookSchema>>;

const createContactSchema = (t: TFunction<["crm", "common"]>) =>
  z.object({
    name: z.string().trim().min(1, t("phonebook.validation.nameRequired")).max(100),
    mobile_number: z
      .string()
      .trim()
      .min(5, t("phonebook.validation.mobileRequired"))
      .max(20)
      .regex(/^[0-9+\-\s]+$/, t("phonebook.validation.mobilePattern")),
    variable_1: z.string().max(200).optional(),
    variable_2: z.string().max(200).optional(),
    variable_3: z.string().max(200).optional(),
    variable_4: z.string().max(200).optional(),
    variable_5: z.string().max(200).optional(),
  });
type ContactFormInput = z.infer<ReturnType<typeof createContactSchema>>;

function PhonebookPage() {
  const { t, i18n } = useTranslation(["crm", "common"]);
  const locale = i18n.language || "en";
  const numFmt = new Intl.NumberFormat(locale);
  const { active } = useCurrentWorkspace();
  const tz = useTenantTimezone();
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | "all">("all");
  const [search, setSearch] = useState("");
  const [pbDialogOpen, setPbDialogOpen] = useState(false);
  const [contactDialogOpen, setContactDialogOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);

  const phonebooksQuery = useQuery({
    queryKey: ["phonebooks", active?.id],
    enabled: !!active?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("phonebooks")
        .select("*")
        .eq("workspace_id", active!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Phonebook[];
    },
  });

  const contactsQuery = useQuery({
    queryKey: ["phonebook-contacts", active?.id, selectedId],
    enabled: !!active?.id,
    queryFn: async () => {
      let q = supabase
        .from("phonebook_contacts")
        .select("*")
        .eq("workspace_id", active!.id)
        .order("created_at", { ascending: false });
      if (selectedId !== "all") q = q.eq("phonebook_id", selectedId);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as Contact[];
    },
  });

  const phonebooks = phonebooksQuery.data ?? [];
  const contacts = contactsQuery.data ?? [];

  const filteredContacts = useMemo(() => {
    const s = search.trim().toLowerCase();
    if (!s) return contacts;
    return contacts.filter(
      (c) => c.name.toLowerCase().includes(s) || c.mobile_number.toLowerCase().includes(s),
    );
  }, [contacts, search]);

  const pbById = useMemo(() => Object.fromEntries(phonebooks.map((p) => [p.id, p])), [phonebooks]);

  /* ---------- Mutations ---------- */
  const createPhonebook = useMutation({
    mutationFn: async (payload: PhonebookFormInput) => {
      const { error } = await sbAny(supabase)
        .from("phonebooks")
        .insert({
          workspace_id: active!.id,
          name: payload.name,
          description: payload.description ?? null,
        });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t("phonebook.toasts.phonebookCreated"));
      setPbDialogOpen(false);
      qc.invalidateQueries({ queryKey: ["phonebooks"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deletePhonebook = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sbAny(supabase).from("phonebooks").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t("phonebook.toasts.phonebookDeleted"));
      setSelectedId("all");
      qc.invalidateQueries({ queryKey: ["phonebooks"] });
      qc.invalidateQueries({ queryKey: ["phonebook-contacts"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const upsertContact = useMutation({
    mutationFn: async (input: ContactFormInput & { phonebook_id: string; id?: string }) => {
      const payload = {
        workspace_id: active!.id,
        phonebook_id: input.phonebook_id,
        name: input.name,
        mobile_number: input.mobile_number,
        variable_1: input.variable_1 || null,
        variable_2: input.variable_2 || null,
        variable_3: input.variable_3 || null,
        variable_4: input.variable_4 || null,
        variable_5: input.variable_5 || null,
      };
      if (input.id) {
        const { error } = await sbAny(supabase)
          .from("phonebook_contacts")
          .update(payload)
          .eq("id", input.id);
        if (error) throw error;
      } else {
        const { error } = await sbAny(supabase).from("phonebook_contacts").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success(
        editingContact ? t("phonebook.toasts.contactUpdated") : t("phonebook.toasts.contactAdded"),
      );
      setContactDialogOpen(false);
      setEditingContact(null);
      qc.invalidateQueries({ queryKey: ["phonebook-contacts"] });
      qc.invalidateQueries({ queryKey: ["phonebooks"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteContact = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sbAny(supabase).from("phonebook_contacts").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t("phonebook.toasts.contactDeleted"));
      qc.invalidateQueries({ queryKey: ["phonebook-contacts"] });
      qc.invalidateQueries({ queryKey: ["phonebooks"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <>
      <AppTopbar
        title={t("phonebook.title")}
        subtitle={t("phonebook.subtitle")}
        actions={
          <Dialog open={pbDialogOpen} onOpenChange={setPbDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="light" size="sm" className="rounded-full">
                <Plus className="h-4 w-4" /> {t("phonebook.actions.newPhonebook")}
              </Button>
            </DialogTrigger>
            <PhonebookDialog
              onSubmit={(v) => createPhonebook.mutate(v)}
              submitting={createPhonebook.isPending}
            />
          </Dialog>
        }
      />

      <main className="p-6 max-w-7xl w-full mx-auto grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-6">
        {/* Left: Phonebooks list */}
        <div className="rounded-control border border-[var(--control-border)] bg-card h-fit overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--hairline)] flex items-center justify-between gap-2">
            <h2 className="text-md font-semibold flex items-center gap-2">
              <BookUser className="h-4 w-4" /> {t("phonebook.sidebar.title")}
            </h2>
            <Badge variant="secondary" className="rounded-full text-xs tabular-nums">
              {t("phonebook.sidebar.totalCount", {
                count: phonebooks.length,
                formattedCount: numFmt.format(phonebooks.length),
              })}
            </Badge>
          </div>
          <div className="p-2 space-y-1">
            <button
              onClick={() => setSelectedId("all")}
              className={cn(
                "w-full text-left px-3 py-2 rounded-control text-base flex items-center justify-between hover:bg-muted transition-colors",
                selectedId === "all" && "bg-muted font-medium",
              )}
            >
              <span>{t("phonebook.sidebar.allContacts")}</span>
              <Badge variant="outline" className="rounded-full tabular-nums">
                {numFmt.format(phonebooks.reduce((s, p) => s + p.contact_count, 0))}
              </Badge>
            </button>
            {phonebooksQuery.isLoading && (
              <p className="px-3 py-4 text-base text-muted-foreground">
                {t("common:actions.loading")}
              </p>
            )}
            {!phonebooksQuery.isLoading && phonebooks.length === 0 && (
              <p className="px-3 py-4 text-base text-muted-foreground">
                {t("phonebook.sidebar.empty")}
              </p>
            )}
            {phonebooks.map((p) => (
              <div
                key={p.id}
                className={cn(
                  "group flex items-center gap-1 pr-1 rounded-control hover:bg-muted transition-colors",
                  selectedId === p.id && "bg-muted",
                )}
              >
                <button
                  onClick={() => setSelectedId(p.id)}
                  className="flex-1 text-left px-3 py-2 text-base min-w-0"
                >
                  <div className="font-medium truncate">{p.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {formatRelativeTime(p.created_at, locale)}
                  </div>
                </button>
                <Badge variant="outline" className="rounded-full tabular-nums">
                  {numFmt.format(p.contact_count)}
                </Badge>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="iconSM"
                      className="opacity-0 group-hover:opacity-100 rounded-full"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      className="text-destructive"
                      onClick={async () => {
                        if (
                          await confirmDialog(
                            t("phonebook.confirmDeletePhonebook", { name: p.name }),
                          )
                        ) {
                          deletePhonebook.mutate(p.id);
                        }
                      }}
                    >
                      <Trash2 className="h-4 w-4 mr-2" /> {t("common:actions.delete")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Contacts table. min-w-0 lets the grid column shrink so the table scrolls inside the card instead of pushing the page wider. */}
        <div className="rounded-control border border-[var(--control-border)] bg-card min-w-0 overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--hairline)] flex items-center justify-between gap-3 flex-wrap">
            <div className="text-base font-semibold flex items-center gap-2">
              <Users className="h-4 w-4" /> {t("phonebook.contactsCard.title")}
              <Badge variant="secondary" className="rounded-full text-xs tabular-nums">
                {numFmt.format(filteredContacts.length)}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <ExpandableSearch
                value={search}
                onChange={setSearch}
                placeholder={t("phonebook.contactsCard.searchPlaceholder")}
              />
              <Select value={selectedId} onValueChange={(v) => setSelectedId(v as string)}>
                <SelectTrigger className="h-9 w-auto rounded-full px-3.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("phonebook.contactsCard.allPhonebooks")}</SelectItem>
                  {phonebooks.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Dialog
                open={contactDialogOpen}
                onOpenChange={(o) => {
                  setContactDialogOpen(o);
                  if (!o) setEditingContact(null);
                }}
              >
                <DialogTrigger asChild>
                  <Button
                    size="sm"
                    disabled={phonebooks.length === 0}
                    className="h-9 rounded-full px-4 text-nowrap"
                  >
                    <Plus className="h-4 w-4" /> {t("phonebook.actions.addContact")}
                  </Button>
                </DialogTrigger>
                <ContactDialog
                  key={editingContact?.id ?? "new"}
                  phonebooks={phonebooks}
                  defaultPhonebookId={selectedId !== "all" ? selectedId : phonebooks[0]?.id}
                  editing={editingContact}
                  submitting={upsertContact.isPending}
                  onSubmit={(v) =>
                    upsertContact.mutate({
                      ...v,
                      id: editingContact?.id,
                    })
                  }
                />
              </Dialog>
            </div>
          </div>

          {contactsQuery.isLoading ? (
            <div className="p-10 text-center text-base text-muted-foreground">
              {t("common:actions.loading")}
            </div>
          ) : filteredContacts.length === 0 ? (
            <EmptyState
              icon={Users}
              variant={search.trim() ? "filter" : "default"}
              title={
                phonebooks.length === 0
                  ? t("phonebook.table.emptyNoPhonebooks")
                  : t("phonebook.table.emptyNoContacts")
              }
              action={
                search.trim() ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-9 rounded-full px-4"
                    onClick={() => setSearch("")}
                  >
                    {t("common:actions.clear", { defaultValue: "Clear" })}
                  </Button>
                ) : phonebooks.length === 0 ? (
                  <Button
                    size="sm"
                    className="h-9 rounded-full px-5"
                    onClick={() => setPbDialogOpen(true)}
                  >
                    <Plus className="h-4 w-4" /> {t("phonebook.actions.newPhonebook")}
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    className="h-9 rounded-full px-5"
                    onClick={() => setContactDialogOpen(true)}
                  >
                    <Plus className="h-4 w-4" /> {t("phonebook.actions.addContact")}
                  </Button>
                )
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-[var(--bg-layer-1)] dark:bg-[var(--bg-group-header)]">
                  <TableRow className="border-b border-[var(--hairline)] hover:bg-transparent">
                    <TableHead className="text-nowrap">{t("phonebook.table.name")}</TableHead>
                    <TableHead className="text-nowrap">{t("phonebook.table.phonebook")}</TableHead>
                    <TableHead className="text-nowrap">
                      {t("phonebook.table.mobileNumber")}
                    </TableHead>
                    <TableHead className="text-nowrap">
                      {t("phonebook.table.variable", { number: 1 })}
                    </TableHead>
                    <TableHead className="text-nowrap">
                      {t("phonebook.table.variable", { number: 2 })}
                    </TableHead>
                    <TableHead className="text-nowrap">
                      {t("phonebook.table.variable", { number: 3 })}
                    </TableHead>
                    <TableHead className="text-nowrap">
                      {t("phonebook.table.variable", { number: 4 })}
                    </TableHead>
                    <TableHead className="text-nowrap">
                      {t("phonebook.table.variable", { number: 5 })}
                    </TableHead>
                    <TableHead className="text-nowrap">{t("phonebook.table.date")}</TableHead>
                    <TableHead className="w-10"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredContacts.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium">{c.name}</TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="rounded-full">
                          {pbById[c.phonebook_id]?.name ?? "—"}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs">{c.mobile_number}</TableCell>
                      <TableCell className="text-base">{c.variable_1 ?? "—"}</TableCell>
                      <TableCell className="text-base">{c.variable_2 ?? "—"}</TableCell>
                      <TableCell className="text-base">{c.variable_3 ?? "—"}</TableCell>
                      <TableCell className="text-base">{c.variable_4 ?? "—"}</TableCell>
                      <TableCell className="text-base">{c.variable_5 ?? "—"}</TableCell>
                      <TableCell className="text-base text-muted-foreground whitespace-nowrap">
                        {formatInTimezone(
                          c.created_at,
                          tz,
                          {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          },
                          locale,
                        )}
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="iconSM" className="rounded-full">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onClick={() => {
                                setEditingContact(c);
                                setContactDialogOpen(true);
                              }}
                            >
                              <Pencil className="h-4 w-4 mr-2" /> {t("common:actions.edit")}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-destructive"
                              onClick={async () => {
                                if (await confirmDialog(t("phonebook.confirmDeleteContact"))) {
                                  deleteContact.mutate(c.id);
                                }
                              }}
                            >
                              <Trash2 className="h-4 w-4 mr-2" /> {t("common:actions.delete")}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </main>
    </>
  );
}

/* ---------- Dialogs ---------- */

function PhonebookDialog({
  onSubmit,
  submitting,
}: {
  onSubmit: (v: PhonebookFormInput) => void;
  submitting: boolean;
}) {
  const { t } = useTranslation(["crm", "common"]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{t("phonebook.phonebookDialog.title")}</DialogTitle>
      </DialogHeader>
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label>{t("phonebook.phonebookDialog.nameLabel")}</Label>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("phonebook.phonebookDialog.namePlaceholder")}
            maxLength={80}
          />
        </div>
        <div className="space-y-1.5">
          <Label>{t("phonebook.phonebookDialog.descriptionLabel")}</Label>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={300}
            rows={3}
          />
        </div>
      </div>
      <DialogFooter>
        <Button
          className="rounded-full"
          disabled={submitting}
          onClick={() => {
            const parsed = createPhonebookSchema(t).safeParse({ name, description });
            if (!parsed.success) {
              toast.error(parsed.error.issues[0].message);
              return;
            }
            onSubmit(parsed.data);
          }}
        >
          {submitting ? t("phonebook.phonebookDialog.creating") : t("common:actions.create")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function ContactDialog({
  phonebooks,
  defaultPhonebookId,
  editing,
  submitting,
  onSubmit,
}: {
  phonebooks: Phonebook[];
  defaultPhonebookId: string | undefined;
  editing: Contact | null;
  submitting: boolean;
  onSubmit: (v: ContactFormInput & { phonebook_id: string }) => void;
}) {
  const { t } = useTranslation(["crm", "common"]);
  const [phonebookId, setPhonebookId] = useState(editing?.phonebook_id ?? defaultPhonebookId ?? "");
  const [form, setForm] = useState({
    name: editing?.name ?? "",
    mobile_number: editing?.mobile_number ?? "",
    variable_1: editing?.variable_1 ?? "",
    variable_2: editing?.variable_2 ?? "",
    variable_3: editing?.variable_3 ?? "",
    variable_4: editing?.variable_4 ?? "",
    variable_5: editing?.variable_5 ?? "",
  });

  const update = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [k]: e.target.value });

  return (
    <DialogContent className="max-w-2xl">
      <DialogHeader>
        <DialogTitle>
          {editing ? t("phonebook.contactDialog.titleEdit") : t("phonebook.contactDialog.titleAdd")}
        </DialogTitle>
      </DialogHeader>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5 col-span-2">
          <Label>{t("phonebook.contactDialog.phonebookLabel")}</Label>
          <Select value={phonebookId} onValueChange={setPhonebookId}>
            <SelectTrigger>
              <SelectValue placeholder={t("phonebook.contactDialog.phonebookPlaceholder")} />
            </SelectTrigger>
            <SelectContent>
              {phonebooks.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>{t("phonebook.contactDialog.nameLabel")}</Label>
          <Input value={form.name} onChange={update("name")} maxLength={100} />
        </div>
        <div className="space-y-1.5">
          <Label>{t("phonebook.contactDialog.mobileLabel")}</Label>
          <Input
            value={form.mobile_number}
            onChange={update("mobile_number")}
            placeholder="+91 98xxxxxxxx"
            maxLength={20}
          />
        </div>
        {([1, 2, 3, 4, 5] as const).map((n) => (
          <div key={n} className="space-y-1.5">
            <Label>{t("phonebook.table.variable", { number: n })}</Label>
            <Input
              value={form[`variable_${n}` as const]}
              onChange={update(`variable_${n}` as const)}
              maxLength={200}
            />
          </div>
        ))}
      </div>
      <DialogFooter>
        <Button
          className="rounded-full"
          disabled={submitting}
          onClick={() => {
            if (!phonebookId) {
              toast.error(t("phonebook.validation.phonebookRequired"));
              return;
            }
            const parsed = createContactSchema(t).safeParse(form);
            if (!parsed.success) {
              toast.error(parsed.error.issues[0].message);
              return;
            }
            onSubmit({ ...parsed.data, phonebook_id: phonebookId });
          }}
        >
          {submitting
            ? t("common:actions.saving")
            : editing
              ? t("common:actions.save")
              : t("phonebook.actions.addContact")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
