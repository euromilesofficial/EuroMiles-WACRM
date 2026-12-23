import {
  LogOut,
  Settings,
  User as UserIcon,
  CreditCard,
  LifeBuoy,
  ShieldCheck,
  Bell,
  Building2,
  ChevronsUpDown,
} from "lucide-react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/use-auth";
import { useMyProfile } from "@/hooks/use-profile";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useActiveOrganization } from "@/hooks/use-organization";
import { useOrgRole } from "@/hooks/use-permissions";
import { usePlatformRole } from "@/shared/hooks/use-platform-role";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { docsUrl } from "@/lib/docs/links";
import { useTranslation } from "react-i18next";
import { LanguageSubmenu } from "./language-menu";

export function UserMenu() {
  const { t } = useTranslation("shell");
  const { user } = useAuth();
  const { data: profile } = useMyProfile();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { role } = usePlatformRole();
  const { active: activeOrg } = useActiveOrganization();
  const { data: orgRole } = useOrgRole(activeOrg?.id);
  const { data: planName } = useQuery({
    queryKey: ["user-menu", "org-plan", activeOrg?.id],
    enabled: !!activeOrg?.id,
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await supabase
        .from("subscriptions")
        .select("plan:plan_id(name)")
        .eq("organization_id", activeOrg!.id)
        .maybeSingle();
      return (data?.plan as { name?: string } | null)?.name ?? null;
    },
  });

  const name =
    profile?.display_name ||
    profile?.full_name ||
    (user?.user_metadata as { full_name?: string } | undefined)?.full_name ||
    user?.email?.split("@")[0] ||
    t("userMenu.defaultUser");
  const initial = name.slice(0, 1).toUpperCase();
  const avatarUrl = profile?.avatar_url ?? undefined;
  const rawRole = orgRole?.role ?? "member";
  const roleLabel =
    rawRole === "owner"
      ? t("userMenu.roles.owner")
      : rawRole === "admin"
        ? t("userMenu.roles.admin")
        : rawRole === "member"
          ? t("userMenu.roles.member")
          : String(rawRole);
  const resolvedPlan = planName ?? t("userMenu.freePlan");

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        data-ui="button"
        className="btn-ghost pro-control control-focus flex items-center gap-2 rounded-full pl-2 pr-3 py-2"
      >
        <Avatar className="h-9 w-9 ring-1 ring-[var(--header-border,var(--border))]">
          <AvatarImage src={avatarUrl} alt={name} />
          <AvatarFallback className="bg-gradient-accent text-base font-semibold text-accent-foreground">
            {initial}
          </AvatarFallback>
        </Avatar>
        <div className="hidden md:block text-left leading-tight">
          <div className="truncate max-w-[10rem] text-base font-medium text-[var(--header-foreground,var(--foreground))]">
            {name}
          </div>
          <div className="truncate max-w-[10rem] text-xs text-muted-foreground">{user?.email}</div>
        </div>
        <ChevronsUpDown
          className="hidden md:block h-4 w-4 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="min-w-0 py-2 normal-case">
          <div className="min-w-0 text-base font-semibold text-foreground">
            <div className="truncate">{name}</div>
            <div className="truncate text-xs font-normal text-muted-foreground">{user?.email}</div>
            {activeOrg && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12px] font-medium capitalize">
                <span className="rounded-full bg-(--brand-soft) px-2 py-0.5 text-(--brand-primary)">
                  {roleLabel}
                </span>
                <span className="rounded-full bg-muted px-2 py-0.5 text-foreground">
                  {t("userMenu.planLabel", { plan: resolvedPlan })}
                </span>
              </div>
            )}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/profile" className="gap-2">
            <UserIcon className="h-4 w-4" /> {t("mobileNav.profile")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/settings" className="gap-2">
            <Settings className="h-4 w-4" /> {t("mobileNav.settings")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/billing" className="gap-2">
            <CreditCard className="h-4 w-4" /> {t("mobileNav.billing")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/organization" className="gap-2">
            <Building2 className="h-4 w-4" /> {t("userMenu.organization")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/settings/notifications" className="gap-2">
            <Bell className="h-4 w-4" /> {t("notifications.title")}
          </Link>
        </DropdownMenuItem>
        {role === "superadmin" && (
          <DropdownMenuItem asChild>
            <Link to="/admin" className="gap-2">
              <ShieldCheck className="h-4 w-4" /> {t("userMenu.superAdmin")}
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <LanguageSubmenu />
        <DropdownMenuItem asChild>
          <a href={docsUrl("support")} target="_blank" rel="noreferrer" className="gap-2">
            <LifeBuoy className="h-4 w-4" /> {t("mobileNav.help")}
          </a>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={signOut}
          className="gap-2 text-destructive focus:text-destructive"
        >
          <LogOut className="h-4 w-4" /> {t("mobileNav.signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
