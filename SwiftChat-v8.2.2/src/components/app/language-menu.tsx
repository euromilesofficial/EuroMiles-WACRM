import { Check, ChevronDown, Languages } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useMemberUiLanguage, useUiLanguage } from "@/lib/i18n/use-ui-language";

/**
 * "Language ›" submenu for the signed-in user menu. Lists only languages that
 * ship interface translations. Hidden when Platform Settings → Localization
 * turns off "Let members pick their language", or only English exists.
 */
export function LanguageSubmenu() {
  const { t } = useTranslation("common");
  const { enabled, current, options, setLanguage } = useMemberUiLanguage();
  if (!enabled) return null;
  const currentLabel = options.find((o) => o.code === current)?.label;
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger className="gap-2">
        <Languages className="h-4 w-4" />
        <span className="flex-1">{t("language.label")}</span>
        <span className="text-xs text-muted-foreground">{currentLabel}</span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        {options.map((o) => (
          <DropdownMenuItem
            key={o.code}
            lang={o.code}
            className="gap-2"
            onSelect={() => void setLanguage(o.code)}
          >
            <Check className={`h-4 w-4 ${o.code === current ? "" : "invisible"}`} />
            {o.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

/** Compact language button for pages without the user menu (sign-in etc.). */
export function LanguageButton({
  className,
  variant = "light",
}: {
  className?: string;
  variant?: "light" | "ghost";
}) {
  const { t } = useTranslation("common");
  const { enabled, current, options, apply } = useUiLanguage();
  if (!enabled) return null;
  const currentLabel = options.find((o) => o.code === current)?.label ?? current;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant={variant === "light" ? "white" : "ghost"}
          size="sm"
          className={cn(
            "group h-9 rounded-full px-3.5 text-xs font-medium text-foreground/85 hover:text-foreground gap-2",
            className,
          )}
          aria-label={t("language.label")}
        >
          <Languages className="h-3.5 w-3.5 shrink-0 text-accent" />
          <span className="truncate">{currentLabel}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-180" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel>{t("language.interface")}</DropdownMenuLabel>
        {options.map((o) => {
          const active = o.code === current;
          return (
            <DropdownMenuItem
              key={o.code}
              lang={o.code}
              className={cn("gap-2.5", active && "bg-muted/60 font-medium")}
              onSelect={() => void apply(o.code)}
            >
              <Check
                className={cn("h-4 w-4 shrink-0 text-accent", active ? "opacity-100" : "opacity-0")}
              />
              <span className="flex-1 truncate">{o.label}</span>
              <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono uppercase text-[11px] text-muted-foreground">
                {o.code}
              </span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
