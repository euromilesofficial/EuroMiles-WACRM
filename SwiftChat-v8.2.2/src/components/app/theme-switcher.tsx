import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTheme, type Theme } from "@/shared/providers/theme-provider";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

const OPTIONS: { value: Theme; icon: typeof Sun }[] = [
  { value: "light", icon: Sun },
  { value: "dark", icon: Moon },
  { value: "system", icon: Monitor },
];

export function ThemeSwitcher() {
  const { t } = useTranslation(["shell", "common"]);
  const { theme, resolvedTheme, setTheme } = useTheme();
  const Icon = resolvedTheme === "dark" ? Moon : Sun;
  const labels: Record<Theme, string> = {
    light: t("common:theme.light"),
    dark: t("common:theme.dark"),
    system: t("common:theme.system"),
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="iconMD"
          className="rounded-full [&_svg]:size-5"
          aria-label={t("themeSwitcher.toggleTheme")}
        >
          <Icon className="h-4 w-4 transition-transform" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        {OPTIONS.map(({ value, icon: OptIcon }) => (
          <DropdownMenuItem
            key={value}
            onClick={() => setTheme(value)}
            className={cn("gap-2", theme === value && "bg-muted text-foreground font-medium")}
          >
            <OptIcon className="h-4 w-4" />
            <span className="flex-1">{labels[value]}</span>
            {theme === value && <span className="text-xs text-accent">●</span>}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
