import { createFileRoute } from "@tanstack/react-router";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Sparkles, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { AIOmnichannelPanel } from "@/components/app/omnichannel/ai-omnichannel-panel";
import { AppTopbar } from "@/components/app/app-topbar";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SearchBox } from "@/shared/components/search-box";
import { Skeleton } from "@/components/ui/skeleton";
import { pageWindow } from "@/components/ui/pro-pagination";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

const searchSchema = z.object({
  contactId: fallback(z.string(), "").default(""),
});

export const Route = createFileRoute("/_authenticated/omnichannel-ai")({
  validateSearch: zodValidator(searchSchema),
  head: () => ({
    meta: [
      { title: "Omnichannel AI" },
      {
        name: "description",
        content: "AI that understands every customer conversation across every channel.",
      },
    ],
  }),
  component: OmnichannelAIPage,
  errorComponent: ({ error }) => (
    <div role="alert" className="p-6 text-base text-destructive">
      {(error as Error).message}
    </div>
  ),
  notFoundComponent: function RouteNotFoundComponent() {
    const { t } = useTranslation("channels");
    return <div className="p-6 text-base">{t("page.notFound")}</div>;
  },
});

interface ContactRow {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
}

const PAGE_SIZE = 10;

function formatContactName(c: ContactRow) {
  return [c.first_name, c.last_name].filter(Boolean).join(" ") || c.email || c.phone || "Unknown";
}

function getContactInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || "?";
}

function OmnichannelAIPage() {
  const { t } = useTranslation("channels");
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { active } = useCurrentWorkspace();
  const workspaceId = active?.id;

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [contacts, setContacts] = useState<ContactRow[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ContactRow | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPage(1);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    setLoading(true);
    const from = (page - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    let q = supabase
      .from("contacts")
      .select("id, first_name, last_name, email, phone", { count: "exact" })
      .eq("workspace_id", workspaceId)
      .order("updated_at", { ascending: false });

    if (debouncedQuery) {
      const escaped = debouncedQuery.replace(/[,%()]/g, " ").trim();
      if (escaped) {
        q = q.or(
          `first_name.ilike.%${escaped}%,last_name.ilike.%${escaped}%,email.ilike.%${escaped}%,phone.ilike.%${escaped}%`,
        );
      }
    }

    q.range(from, to).then(({ data, count }) => {
      if (cancelled) return;
      const rows = (data ?? []) as ContactRow[];
      setContacts(rows);
      setTotalCount(count ?? rows.length);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [workspaceId, page, debouncedQuery]);

  // Keep deep-linked contact selected even when it sits on a different page.
  useEffect(() => {
    if (!workspaceId || !search.contactId) return;
    if (selected?.id === search.contactId) return;
    const hit = contacts.find((r) => r.id === search.contactId);
    if (hit) {
      setSelected(hit);
      return;
    }
    let cancelled = false;
    supabase
      .from("contacts")
      .select("id, first_name, last_name, email, phone")
      .eq("workspace_id", workspaceId)
      .eq("id", search.contactId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled && data) setSelected(data as ContactRow);
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, search.contactId, contacts, selected?.id]);

  const pick = (c: ContactRow) => {
    setSelected(c);
    navigate({ search: { contactId: c.id } });
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const fromIdx = totalCount === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const toIdx = Math.min(totalCount, page * PAGE_SIZE);

  return (
    <>
      <AppTopbar
        title={t("omnichannelAIPage.omnichannelAi")}
        subtitle={t("omnichannelAIPage.oneAiBrainThatUnderstands")}
      />
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col min-h-0 px-4 py-4 md:px-6 md:py-5">
        <div className="grid flex-1 min-h-0 grid-cols-1 gap-4 lg:h-[calc(100dvh-7.25rem)] lg:min-h-[540px] lg:max-h-[820px] lg:grid-cols-[336px_minmax(0,1fr)]">
          <Card className="flex flex-col min-h-[420px] lg:min-h-0 overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--hairline)] px-4 py-3.5">
              <div className="flex items-center gap-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] badge-soft-brand">
                  <Users className="size-4" />
                </span>
                <span className="text-base font-semibold">{t("omnichannelAIPage.customers")}</span>
              </div>
              <Badge variant="secondary" size="xs" className="tabular-nums">
                {totalCount.toLocaleString()}
              </Badge>
            </div>

            <div className="border-b border-[var(--hairline)] px-3 py-2.5">
              <SearchBox
                size="sm"
                value={query}
                onValueChange={setQuery}
                placeholder={t("omnichannelAIPage.searchCustomer")}
              />
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
              {loading ? (
                <div className="space-y-1.5 p-1">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <Skeleton key={idx} className="h-12 w-full rounded-[12px]" />
                  ))}
                </div>
              ) : contacts.length === 0 ? (
                <div className="flex h-full min-h-[200px] items-center justify-center px-4 text-center text-xs text-muted-foreground">
                  {debouncedQuery
                    ? t("omnichannelAIPage.noCustomersMatch")
                    : t("omnichannelAIPage.noCustomers")}
                </div>
              ) : (
                contacts.map((c) => {
                  const name = formatContactName(c);
                  const subtitle = c.email || c.phone || null;
                  const isActive = selected?.id === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => pick(c)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-[12px] border px-3 py-2 text-left transition-colors cursor-pointer",
                        isActive
                          ? "border-[var(--brand-border)] bg-[var(--brand-soft)] text-foreground"
                          : "border-transparent hover:bg-[var(--bg-row-hover)] text-foreground",
                      )}
                    >
                      <span
                        className={cn(
                          "flex size-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                          isActive
                            ? "bg-brand text-white"
                            : "bg-[var(--bg-layer-1)] text-muted-foreground border border-[var(--hairline)]",
                        )}
                      >
                        {getContactInitials(name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium leading-tight">
                          {name}
                        </span>
                        {subtitle && (
                          <span className="mt-0.5 block truncate text-[11.5px] text-muted-foreground">
                            {subtitle}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-[var(--hairline)] bg-[var(--bg-layer-1)]/60 px-3 py-2.5">
              <span className="text-[11.5px] text-muted-foreground tabular-nums">
                {t("omnichannelAIPage.showingRange", {
                  from: fromIdx,
                  to: toIdx,
                  total: totalCount,
                })}
              </span>
              <nav aria-label="Customer pagination" className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label={t("omnichannelAIPage.previousPage")}
                  className="atlas-page-btn !h-7 !min-w-7 !px-1.5"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="size-3.5" />
                </button>
                {pageWindow(page, totalPages).map((p, idx) =>
                  p === "gap" ? (
                    <span
                      key={`gap-${idx}`}
                      className="px-1 text-[11px] text-muted-foreground"
                      aria-hidden
                    >
                      …
                    </span>
                  ) : (
                    <button
                      key={p}
                      type="button"
                      aria-current={p === page ? "page" : undefined}
                      className={cn(
                        "atlas-page-btn !h-7 !min-w-7 !px-1.5 !text-xs tabular-nums",
                        p === page && "is-active",
                      )}
                      onClick={() => setPage(p)}
                    >
                      {p}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  aria-label={t("omnichannelAIPage.nextPage")}
                  className="atlas-page-btn !h-7 !min-w-7 !px-1.5"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  <ChevronRight className="size-3.5" />
                </button>
              </nav>
            </div>
          </Card>

          <div className="min-h-0 flex flex-col">
            {workspaceId && selected ? (
              <AIOmnichannelPanel
                key={selected.id}
                workspaceId={workspaceId}
                contactId={selected.id}
                contactName={formatContactName(selected)}
              />
            ) : (
              <Card className="flex h-full min-h-[360px] flex-col items-center justify-center gap-2 p-8 text-center">
                <span className="flex size-11 items-center justify-center rounded-[14px] badge-soft-brand">
                  <Sparkles className="size-5" />
                </span>
                <p className="text-base font-medium text-foreground">
                  {t("omnichannelAIPage.omnichannelAi")}
                </p>
                <p className="max-w-sm text-xs text-muted-foreground">
                  {t("omnichannelAIPage.selectACustomerToSee")}
                </p>
              </Card>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
