import { Info } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

/** ⓘ next to a language / currency / timezone label: explains the lists come from Platform Settings. */
export function PlatformLocaleInfo() {
  const { t } = useTranslation("common");
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={t("platformLocaleHint")}
            className="inline-flex align-middle text-muted-foreground hover:text-foreground"
          >
            <Info className="h-3.5 w-3.5" />
          </button>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs text-xs leading-relaxed">
          {t("platformLocaleHint")}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
