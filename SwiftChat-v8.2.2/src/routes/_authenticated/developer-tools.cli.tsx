import { BRAND_NAME } from "@/lib/branding/brand";
import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Copy, Terminal as TerminalIcon } from "lucide-react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/developer-tools/cli")({
  staticData: { breadcrumb: "CLI Tool" },
  head: () => ({ meta: [{ title: `CLI Tool — ${BRAND_NAME} Developer Tools` }] }),
  component: CliPage,
});

const COMMANDS = [
  { cmd: "swiftchat init <name>", desc: "Scaffold a new plugin from a template." },
  { cmd: "swiftchat dev", desc: "Hot-reload against your sandbox workspace." },
  { cmd: "swiftchat build", desc: "Type-check and bundle to dist/." },
  { cmd: "swiftchat test [--watch]", desc: "Run unit and integration tests." },
  { cmd: "swiftchat lint", desc: `Lint manifest.json + source with the ${BRAND_NAME} ruleset.` },
  { cmd: "swiftchat login", desc: `Authenticate the CLI with your ${BRAND_NAME} account.` },
  { cmd: "swiftchat link <workspace>", desc: "Bind the CLI to a workspace and sandbox." },
  { cmd: "swiftchat publish", desc: "Publish a new version to the Marketplace." },
  { cmd: "swiftchat versions", desc: "List published versions for the current plugin." },
  { cmd: "swiftchat rollback <ver>", desc: "Roll a published plugin back to a prior version." },
  { cmd: "swiftchat logs [--tail]", desc: "Stream logs from an installed plugin." },
  { cmd: "swiftchat invoke <api>", desc: "Invoke a REST endpoint against the API base URL." },
  { cmd: "swiftchat webhook replay", desc: "Replay a captured webhook against your local plugin." },
  { cmd: "swiftchat theme <slug>", desc: "Scaffold or preview a theme package." },
];

function CliPage() {
  const { t } = useTranslation("developer");
  return (
    <div className="space-y-6">
      <header>
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 bg-(--brand-soft) text-accent grid place-items-center">
            <TerminalIcon className="w-4 h-4" aria-hidden />
          </div>
          <h2 className="font-display text-xl font-semibold">{t("cliPage.cliTool")}</h2>
          <Badge variant="secondary" className="text-xs">
            {t("cliPage.wacrmCliV140")}
          </Badge>
        </div>
        <p className="text-base text-muted-foreground mt-1">{t("cliPage.oneToolForTheWhole")}</p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("cliPage.install")}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            { label: "npm", code: "npm i -g @swiftchat/cli" },
            { label: "pnpm", code: "pnpm add -g @swiftchat/cli" },
            { label: "bun", code: "bun add -g @swiftchat/cli" },
          ].map((i) => (
            <div key={i.label}>
              <div className="text-xs text-muted-foreground mb-1">{i.label}</div>
              <CopyRow code={i.code} />
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("cliPage.commands")}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <ul className="divide-y divide-border">
            {COMMANDS.map((c) => (
              <li key={c.cmd} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <code className="font-mono text-xs text-accent">{c.cmd}</code>
                  <p className="text-xs text-muted-foreground mt-0.5 truncate">{c.desc}</p>
                </div>
                <CopyBtn text={c.cmd} />
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("cliPage.configuration")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground mb-2">
            {t("cliPage.storePerProjectConfigurationIn")} <code>swiftchat.config.json</code>:
          </p>
          <pre className=" layer-2 font-mono text-xs overflow-x-auto">{`{
  "workspace": "acme",
  "sandbox": "sbx_dev",
  "entry": "src/index.ts",
  "output": "dist/",
  "envFile": ".env.local"
}`}</pre>
        </CardContent>
      </Card>
    </div>
  );
}

function CopyRow({ code }: { code: string }) {
  return (
    <div className="flex items-center gap-2  rounded-[12px] bg-card border px-2.5 py-1.5">
      <code className="font-mono text-xs flex-1 truncate">{code}</code>
      <CopyBtn text={code} />
    </div>
  );
}

function CopyBtn({ text }: { text: string }) {
  const { t } = useTranslation("developer");
  return (
    <Button
      size="sm"
      variant="ghost"
      onClick={() => {
        navigator.clipboard.writeText(text);
        toast.success(t("copyBtn.toastCopied"));
      }}
      aria-label={t("copyBtn.copy")}
    >
      <Copy className="w-3.5 h-3.5" />
    </Button>
  );
}
