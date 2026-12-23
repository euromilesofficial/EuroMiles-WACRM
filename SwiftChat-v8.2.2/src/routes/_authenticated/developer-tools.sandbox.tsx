import { BRAND_NAME } from "@/lib/branding/brand";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  FlaskConical,
  RotateCcw,
  Database,
  Users,
  MessageSquare,
  Boxes,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/developer-tools/sandbox")({
  staticData: { breadcrumb: "Testing Sandbox" },
  head: () => ({ meta: [{ title: `Testing Sandbox — ${BRAND_NAME} Developer Tools` }] }),
  component: SandboxPage,
});

const SEEDS = [
  { id: "contacts", label: "500 contacts", icon: Users, on: true },
  {
    id: "conversations",
    label: "120 conversations across channels",
    icon: MessageSquare,
    on: true,
  },
  { id: "deals", label: "40 deals in the pipeline", icon: Boxes, on: true },
  { id: "campaigns", label: "6 campaigns (2 live)", icon: Boxes, on: false },
];

function SandboxPage() {
  const { t } = useTranslation("developer");
  const [seeds, setSeeds] = useState<Record<string, boolean>>(
    Object.fromEntries(SEEDS.map((s) => [s.id, s.on])),
  );
  const [status, setStatus] = useState<"idle" | "resetting">("idle");
  const [sandboxId] = useState("sbx_" + Math.random().toString(36).slice(2, 10));

  function reset() {
    setStatus("resetting");
    setTimeout(() => {
      setStatus("idle");
      toast.success(t("sandboxPage.toastSandboxResetWithFreshSeed"));
    }, 900);
  }

  return (
    <div className="space-y-6">
      <header>
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 bg-(--brand-soft) text-accent grid place-items-center">
            <FlaskConical className="w-4 h-4" aria-hidden />
          </div>
          <h2 className="font-display text-xl font-semibold">{t("sandboxPage.testingSandbox")}</h2>
          <Badge variant="success">
            <CheckCircle2 className="w-3 h-3 " />
            {t("sandboxPage.ready")}
          </Badge>
        </div>
        <p className="text-base text-muted-foreground mt-1">
          {t("sandboxPage.isolatedWorkspaceForPluginDevelopmen")}
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <Stat label={t("sandboxPage.sandboxId")} value={sandboxId} mono />
        <Stat label={t("sandboxPage.region")} value="eu-west-1" />
        <Stat label={t("sandboxPage.retention")} value="7 days idle" />
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-base">{t("sandboxPage.seedData")}</CardTitle>
            <p className="text-xs text-muted-foreground">
              {t("sandboxPage.toggleDatasetsYourPluginNeeds")}
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={reset} disabled={status === "resetting"}>
            <RotateCcw
              className={`w-3.5 h-3.5 mr-1.5 ${status === "resetting" ? "animate-spin" : ""}`}
            />
            {status === "resetting" ? "Resetting" : "Reset sandbox"}
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          <ul className="divide-y divide-border">
            {SEEDS.map((s) => (
              <li key={s.id} className="flex items-center justify-between px-4 py-2.5">
                <div className="flex items-center gap-3">
                  <s.icon className="w-4 h-4 text-muted-foreground" aria-hidden />
                  <span className="text-base">{s.label}</span>
                </div>
                <div className="inline-flex items-center gap-2">
                  <Checkbox
                    checked={seeds[s.id]}
                    onCheckedChange={(v) => setSeeds((prev) => ({ ...prev, [s.id]: v === true }))}
                    aria-label={s.label}
                  />
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Database className="w-4 h-4" /> {t("sandboxPage.environment")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <pre className=" layer-2 font-mono text-xs overflow-x-auto">{`SWIFTCHAT_API_BASE=https://sandbox.swiftchat.dev/api/v1
SWIFTCHAT_SANDBOX_ID=${sandboxId}
SWIFTCHAT_LOG_LEVEL=debug`}</pre>
          <p className="text-xs text-muted-foreground mt-2">
            {t("sandboxPage.bindYourCliToThis")}{" "}
            <code>{t("sandboxPage.wacrmLink", { sandboxId })}</code>.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="layer-2 p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`mt-1 text-lg font-semibold ${mono ? "font-mono" : "font-display"}`}>
        {value}
      </div>
    </div>
  );
}
