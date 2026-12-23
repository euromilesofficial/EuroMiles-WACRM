import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SegmentedControl } from "@/shared/components/segmented-control";
import type { AudienceContact } from "@/hooks/use-audience";

export interface AudienceResultsTableProps {
  rows: AudienceContact[];
  total: number;
  loading?: boolean;
  selected: Set<string>;
  onSelectedChange: (next: Set<string>) => void;
}

export function AudienceResultsTable({
  rows,
  total,
  loading,
  selected,
  onSelectedChange,
}: AudienceResultsTableProps) {
  const { t, i18n } = useTranslation(["crm", "common"]);
  const locale = i18n.language || "en";
  const [sortKey, setSortKey] = useState<"name" | "clv" | "created">("created");
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));

  const sorted = useMemo(() => {
    const copy = [...rows];
    if (sortKey === "name")
      copy.sort((a, b) => (a.display_name ?? "").localeCompare(b.display_name ?? "", locale));
    else if (sortKey === "clv")
      copy.sort((a, b) => (b.customer_lifetime_value ?? 0) - (a.customer_lifetime_value ?? 0));
    return copy;
  }, [rows, sortKey, locale]);

  const toggleAll = () => {
    if (allSelected) onSelectedChange(new Set());
    else onSelectedChange(new Set(rows.map((r) => r.id)));
  };
  const toggleOne = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelectedChange(next);
  };

  return (
    <div className="layer-2 overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b bg-muted/40 text-xs">
        <div className="flex items-center gap-3">
          <Checkbox
            checked={allSelected}
            onCheckedChange={toggleAll}
            aria-label={t("audienceTable.selectAllAria")}
          />
          <span className="text-muted-foreground">
            {selected.size > 0
              ? `${t("audienceTable.selectedPrefix", {
                  count: selected.size,
                  formattedCount: new Intl.NumberFormat(locale).format(selected.size),
                })} `
              : ""}
            {t("audienceTable.matchSummary", {
              shown: new Intl.NumberFormat(locale).format(rows.length),
              total: new Intl.NumberFormat(locale).format(total),
            })}
          </span>
        </div>
        <SegmentedControl
          size="sm"
          ariaLabel={t("audienceTable.sort.ariaLabel")}
          value={sortKey}
          onChange={setSortKey}
          options={[
            { value: "created", label: t("audienceTable.sort.newest") },
            { value: "name", label: t("audienceTable.sort.name") },
            { value: "clv", label: t("audienceTable.sort.value") },
          ]}
        />
      </div>
      <ScrollArea className="h-[520px]">
        {loading && (
          <div className="p-6 text-center text-base text-muted-foreground">
            {t("common:actions.loading")}
          </div>
        )}
        {!loading && rows.length === 0 && (
          <div className="p-10 text-center text-base text-muted-foreground">
            {t("audienceTable.empty")}
          </div>
        )}
        <ul className="divide-y">
          {sorted.map((r) => {
            const name =
              r.display_name ||
              [r.first_name, r.last_name].filter(Boolean).join(" ") ||
              t("audienceTable.unnamed");
            const isSel = selected.has(r.id);
            return (
              <li
                key={r.id}
                className={`flex items-center gap-3 px-3 py-2 hover:bg-muted/50 cursor-pointer ${isSel ? "bg-primary/5" : ""}`}
                onClick={() => toggleOne(r.id)}
              >
                <Checkbox
                  checked={isSel}
                  onCheckedChange={() => toggleOne(r.id)}
                  onClick={(e) => e.stopPropagation()}
                  aria-label={t("audienceTable.selectRowAria", { name })}
                />
                <Avatar className="h-9 w-9">
                  {r.avatar_url ? <AvatarImage src={r.avatar_url} /> : null}
                  <AvatarFallback className="text-xs">
                    {name.slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-base font-medium truncate">{name}</span>
                    <Badge variant="outline" className="text-xs px-1 py-0">
                      {r.lifecycle_stage}
                    </Badge>
                    {r.lead_status && (
                      <Badge variant="secondary" className="text-xs px-1 py-0">
                        {r.lead_status}
                      </Badge>
                    )}
                    {r.do_not_contact && (
                      <Badge variant="destructive" className="text-xs px-1 py-0">
                        {t("audienceTable.dnc")}
                      </Badge>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground truncate">
                    {r.phone || r.whatsapp || "—"} · {r.email || "—"}
                    {r.address?.country ? ` · ${r.address.city ?? ""} ${r.address.country}` : ""}
                    {r.locale ? ` · ${r.locale}` : ""}
                  </div>
                  {r.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {r.tags.slice(0, 4).map((tag) => (
                        <Badge key={tag} variant="outline" className="text-xs px-1 py-0">
                          {tag}
                        </Badge>
                      ))}
                      {r.tags.length > 4 && (
                        <span className="text-xs text-muted-foreground">
                          +{r.tags.length - 4}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                {r.customer_lifetime_value != null && (
                  <div className="text-xs font-mono text-muted-foreground">
                    ${new Intl.NumberFormat(locale).format(Number(r.customer_lifetime_value))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </ScrollArea>
    </div>
  );
}
