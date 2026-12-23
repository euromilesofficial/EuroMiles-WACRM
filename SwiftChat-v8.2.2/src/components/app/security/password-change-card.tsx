import { useId, useMemo, useState } from "react";
import { Lock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { useActiveOrganization } from "@/hooks/use-organization";
import { usePasswordPolicy } from "@/hooks/use-security";
import { supabase } from "@/integrations/supabase/client";
import { resolvePasswordRules, validatePasswordChange } from "@/lib/security/password-validation";

export interface PasswordChangeCardProps {
  /** Controls field layout (`stacked` fits narrow forms; `grid` pairs inputs side-by-side). */
  layout?: "stacked" | "grid";
}

function formatRequirementList(items: string[], language: string): string {
  if (items.length === 0) return "";
  if (typeof Intl !== "undefined" && typeof Intl.ListFormat === "function") {
    return new Intl.ListFormat(language || "en", { style: "long", type: "conjunction" }).format(
      items,
    );
  }
  return items.join(", ");
}

/**
 * Shared password update card used across account security views, applying the
 * active organization's `password_policy` rules when configured.
 */
export function PasswordChangeCard({ layout = "stacked" }: PasswordChangeCardProps) {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const { active } = useActiveOrganization();
  const { data: policy } = usePasswordPolicy(active?.id);

  const currentPasswordId = useId();
  const newPasswordId = useId();
  const confirmPasswordId = useId();

  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);

  const rules = useMemo(() => resolvePasswordRules(policy), [policy]);

  const description = useMemo(() => {
    const base = t("settings:routes.security.passwordCard.descriptionWithCount", {
      count: rules.minLength,
    });
    const reqs: string[] = [];
    if (rules.requireUppercase) reqs.push(t("settings:routes.security.passwordCard.reqUppercase"));
    if (rules.requireLowercase) reqs.push(t("settings:routes.security.passwordCard.reqLowercase"));
    if (rules.requireNumber) reqs.push(t("settings:routes.security.passwordCard.reqNumber"));
    if (rules.requireSymbol) reqs.push(t("settings:routes.security.passwordCard.reqSymbol"));

    if (reqs.length === 0) return base;

    return `${base} ${t("settings:routes.security.passwordCard.requirementsHint", {
      requirements: formatRequirementList(reqs, i18n.language),
    })}`;
  }, [i18n.language, rules, t]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const validation = validatePasswordChange(password, confirm, rules);
    if (!validation.ok) {
      const errorMessage =
        validation.issue === "minLength"
          ? t("settings:routes.security.passwordCard.errors.minLength", {
              count: rules.minLength,
            })
          : t(`settings:routes.security.passwordCard.errors.${validation.issue}`);
      toast.error(errorMessage);
      return;
    }

    if (!current) {
      toast.error(t("settings:routes.security.passwordCard.errors.currentRequired"));
      return;
    }
    if (current === password) {
      toast.error(t("settings:routes.security.passwordCard.errors.sameAsCurrent"));
      return;
    }

    setSaving(true);
    try {
      // Re-check the current password so an unattended signed-in browser
      // cannot be used to take over the account.
      const { data: auth } = await supabase.auth.getUser();
      const email = auth.user?.email;
      if (email) {
        const { error: reauthError } = await supabase.auth.signInWithPassword({
          email,
          password: current,
        });
        if (reauthError) {
          toast.error(t("settings:routes.security.passwordCard.errors.currentWrong"));
          return;
        }
      }
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success(t("settings:routes.security.toasts.passwordUpdated"));
      setCurrent("");
      setPassword("");
      setConfirm("");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("settings:routes.security.toasts.updateFailed"),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Lock className="h-5 w-5" /> {t("settings:routes.security.passwordCard.title")}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          noValidate
          onSubmit={handleSubmit}
          className={layout === "grid" ? "space-y-4" : "grid gap-3 max-w-md"}
        >
          <div className="grid gap-2">
            <Label htmlFor={currentPasswordId}>
              {t("settings:routes.security.passwordCard.currentLabel")}
            </Label>
            <PasswordInput
              id={currentPasswordId}
              name="current-password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              required
            />
          </div>
          <div className={layout === "grid" ? "grid gap-3 md:grid-cols-2" : "grid gap-3"}>
            <div className="grid gap-2">
              <Label htmlFor={newPasswordId}>
                {t("settings:routes.security.passwordCard.newLabel")}
              </Label>
              <PasswordInput
                id={newPasswordId}
                name="new-password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={rules.minLength}
                required
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor={confirmPasswordId}>
                {t("settings:routes.security.passwordCard.confirmLabel")}
              </Label>
              <PasswordInput
                id={confirmPasswordId}
                name="confirm-password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                minLength={rules.minLength}
                required
              />
            </div>
          </div>
          <Button type="submit" disabled={saving} className="w-fit">
            {saving
              ? t("settings:routes.security.passwordCard.updating")
              : t("settings:routes.security.passwordCard.submit")}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
