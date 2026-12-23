import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useBookingTheme } from "./theme";
import { useTranslation } from "react-i18next";

export function ThemeToggle({ defaultTheme = "light" }: { defaultTheme?: "light" | "dark" }) {
  const { t } = useTranslation("booking");
  const { theme, toggle } = useBookingTheme(defaultTheme);
  return (
    <Button
      size="iconSM"
      variant="outline"
      className="rounded-full"
      onClick={toggle}
      aria-label={t("themeToggle.toggleTheme")}
    >
      {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  );
}
