import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Badge } from "@/components/ui/badge";
import { FileText, MessageSquare, Paperclip, Phone, User } from "lucide-react";
import { useAdvancedSearch, type SearchHit, type SearchKind } from "@/hooks/use-inbox-organization";

const KIND_META: Record<
  SearchKind,
  {
    labelKey:
      | "advancedSearch.kinds.conversation"
      | "advancedSearch.kinds.message"
      | "advancedSearch.kinds.contact"
      | "advancedSearch.kinds.attachment";
    icon: typeof MessageSquare;
    groupKey:
      | "advancedSearch.groups.conversations"
      | "advancedSearch.groups.messages"
      | "advancedSearch.groups.customers"
      | "advancedSearch.groups.attachments";
  }
> = {
  conversation: {
    labelKey: "advancedSearch.kinds.conversation",
    icon: MessageSquare,
    groupKey: "advancedSearch.groups.conversations",
  },
  message: {
    labelKey: "advancedSearch.kinds.message",
    icon: FileText,
    groupKey: "advancedSearch.groups.messages",
  },
  contact: {
    labelKey: "advancedSearch.kinds.contact",
    icon: User,
    groupKey: "advancedSearch.groups.customers",
  },
  attachment: {
    labelKey: "advancedSearch.kinds.attachment",
    icon: Paperclip,
    groupKey: "advancedSearch.groups.attachments",
  },
};

export function AdvancedSearchDialog({
  open,
  onOpenChange,
  onSelectHit,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSelectHit?: (hit: SearchHit) => void;
}) {
  const { t } = useTranslation("inbox");
  const [q, setQ] = useState("");
  const { data: hits = [], isFetching } = useAdvancedSearch(q);

  const grouped: Partial<Record<SearchKind | "other", SearchHit[]>> = {};
  for (const h of hits) {
    const key: SearchKind | "other" = h.kind in KIND_META ? h.kind : "other";
    (grouped[key] ??= []).push(h);
  }

  const isPhoneQuery = /^\+?\d[\d\s\-()]{2,}$/.test(q.trim());

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder={t("advancedSearch.placeholder")} value={q} onValueChange={setQ} />
      <CommandList>
        {q.trim().length < 2 ? (
          <CommandEmpty>{t("advancedSearch.minChars")}</CommandEmpty>
        ) : isFetching && hits.length === 0 ? (
          <CommandEmpty>{t("advancedSearch.searching")}</CommandEmpty>
        ) : hits.length === 0 ? (
          <CommandEmpty>
            {t("advancedSearch.noMatches", { query: q })}
            {isPhoneQuery && (
              <div className="text-xs text-muted-foreground mt-1">
                {t("advancedSearch.phoneTip")}
              </div>
            )}
          </CommandEmpty>
        ) : (
          (Object.entries(grouped) as Array<[SearchKind | "other", SearchHit[]]>).map(
            ([groupKey, entries], idx) => (
              <div key={groupKey}>
                {idx > 0 && <CommandSeparator />}
                <CommandGroup
                  heading={
                    groupKey === "other"
                      ? t("advancedSearch.groups.other")
                      : t(KIND_META[groupKey].groupKey)
                  }
                >
                  {entries.map((h) => {
                    const Icon = KIND_META[h.kind].icon;
                    return (
                      <CommandItem
                        key={`${h.kind}-${h.id}`}
                        value={`${h.kind}-${h.id}-${h.title ?? ""}`}
                        onSelect={() => {
                          onSelectHit?.(h);
                          onOpenChange(false);
                        }}
                        className="gap-2"
                      >
                        <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <div className="flex-1 min-w-0">
                          <div className="truncate text-base">
                            {h.title || t("advancedSearch.untitled")}
                          </div>
                          {h.snippet && (
                            <div className="truncate text-base text-muted-foreground">
                              {h.snippet}
                            </div>
                          )}
                        </div>
                        <Badge variant="outline" className="text-xs shrink-0">
                          {t(KIND_META[h.kind].labelKey)}
                        </Badge>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              </div>
            ),
          )
        )}
        {isPhoneQuery && q.trim().length >= 2 && (
          <div className="px-3 py-1.5 text-xs text-muted-foreground flex items-center gap-1 border-t border-border">
            <Phone className="h-3 w-3" /> {t("advancedSearch.phoneLookupActive")}
          </div>
        )}
      </CommandList>
    </CommandDialog>
  );
}
