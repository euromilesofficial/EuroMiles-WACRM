import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Building2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AuthShell } from "@/components/auth/auth-shell";
import { usePlatformBranding } from "@/hooks/use-platform-branding";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createMyOrganization, ensureMyOrganization } from "@/lib/tenant/provision.functions";
import { writeActiveOrgId } from "@/lib/tenant/active-tenant";
import { useTranslation } from "react-i18next";

/**
 * Where a signed-in user lands with no organization.
 *
 * This only happens after they delete the last one they had: a first-time user
 * is still provisioned automatically. It lives outside `_authenticated`,
 * because that layout requires an organization to exist.
 */
export const Route = createFileRoute("/onboarding/organization")({
  ssr: false,
  head: () => ({
    meta: [{ title: "Create an organization" }, { name: "robots", content: "noindex" }],
  }),
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/auth", search: { next: location.href } });

    // Don't strand someone here who does have an organization (e.g. they were
    // invited to one, or came back to a stale tab).
    const existing = await ensureMyOrganization().catch(() => null);
    if (existing?.organizationId) {
      writeActiveOrgId(existing.organizationId);
      throw redirect({ to: "/dashboard" });
    }
  },
  component: CreateOrganizationPage,
});

function CreateOrganizationPage() {
  const navigate = useNavigate();
  const brand = usePlatformBranding();
  const { t } = useTranslation("auth");
  const createOrg = useServerFn(createMyOrganization);
  const [name, setName] = useState("");

  const create = useMutation({
    mutationFn: async () => createOrg({ data: { name: name.trim() } }),
    onSuccess: ({ organizationId }) => {
      writeActiveOrgId(organizationId);
      navigate({ to: "/dashboard", replace: true });
    },
    onError: (error: Error) => toast.error(error.message || t("createOrg.failed")),
  });

  return (
    <AuthShell
      displayName={brand.platformName}
      displayLogo={brand.logoUrl || undefined}
      displayDarkLogo={brand.logoDarkUrl || brand.logoUrl || undefined}
      heroTitle={<span>{t("createOrg.title")}</span>}
      heroSubtitle={t("createOrg.description")}
    >
      <div className="text-center">
        <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-[12px] bg-[var(--brand-soft)] text-primary">
          <Building2 className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="font-display text-[26px] font-semibold text-foreground">
          {t("createOrg.title")}
        </h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
          {t("createOrg.description")}
        </p>
      </div>

      <form
        className="mt-6 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!create.isPending && name.trim()) create.mutate();
        }}
      >
        <div>
          <Label htmlFor="org-name" className="text-xs font-medium text-foreground">
            {t("createOrg.nameLabel")}
          </Label>
          <Input
            id="org-name"
            autoFocus
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("createOrg.namePlaceholder")}
            className="mt-1.5 h-11"
          />
        </div>
        <Button
          type="submit"
          className="w-full h-11 font-medium"
          disabled={create.isPending || !name.trim()}
        >
          {create.isPending ? t("createOrg.creating") : t("createOrg.submit")}
        </Button>
      </form>

      <button
        type="button"
        className="mt-5 w-full text-center text-xs text-muted-foreground hover:text-foreground"
        onClick={() => void supabase.auth.signOut().then(() => navigate({ to: "/auth" }))}
      >
        {t("createOrg.signOut")}
      </button>
    </AuthShell>
  );
}
