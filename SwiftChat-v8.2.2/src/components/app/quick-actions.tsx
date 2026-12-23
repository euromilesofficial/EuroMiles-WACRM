import { Plus, MessagesSquare, Users, Send, Zap, Sparkles } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
export function QuickActions() {
  const { t } = useTranslation(["shell", "common"]);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="iconMD"
          className="rounded-full [&_svg]:size-5"
          aria-label={t("common:actions.create")}
          title={t("common:actions.create")}
        >
          <Plus className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="text-muted-foreground">
          {t("quickActions.title")}
        </DropdownMenuLabel>
        <DropdownMenuItem asChild>
          <Link to="/inbox" className="gap-2">
            <MessagesSquare className="h-4 w-4" /> {t("quickActions.newConversation")}
            <DropdownMenuShortcut>C</DropdownMenuShortcut>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/contacts" className="gap-2">
            <Users className="h-4 w-4" /> {t("quickActions.addContact")}
            <DropdownMenuShortcut>N</DropdownMenuShortcut>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/campaigns" className="gap-2">
            <Send className="h-4 w-4" /> {t("quickActions.newCampaign")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/automations" className="gap-2">
            <Zap className="h-4 w-4" /> {t("quickActions.newAutomation")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/ai-studio" className="gap-2">
            <Sparkles className="h-4 w-4 text-accent" /> {t("quickActions.askAiStudio")}
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
