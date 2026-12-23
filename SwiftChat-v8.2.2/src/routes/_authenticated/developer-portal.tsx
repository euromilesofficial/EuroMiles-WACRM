import {
  BRAND_NAME,
  BRAND_SLUG,
  BRAND_API_HOST,
  BRAND_ENV_PREFIX,
  SDK_CLIENT_NAME,
} from "@/lib/branding/brand";
import { useBrandName } from "@/hooks/use-brand-name";
import { requireWorkspaceRole } from "@/lib/rbac";
import { AppTopbar } from "@/components/app/app-topbar";
import { DeveloperOrgSwitcher } from "@/components/app/developer/developer-org-switcher";
/**
 * Developer Portal — one polished, searchable hub that ties together every
 * developer surface (API keys, OpenAPI reference, webhooks, SDKs, changelog,
 * errors, support). Uses a left-nav layout with keyboard-searchable sections.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import {
  Book,
  Code2,
  KeyRound,
  Rocket,
  Terminal,
  Webhook,
  Download,
  FileJson,
  History,
  LayoutDashboard,
  AppWindow,
  Activity,
  AlertTriangle,
  LifeBuoy,
  Copy,
  Check,
  ExternalLink,
  ChevronRight,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SearchBox } from "@/shared/components/search-box";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { SelectMenu } from "@/components/ui/select-menu";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/developer-portal")({
  staticData: { breadcrumb: "Developer Portal" },
  beforeLoad: requireWorkspaceRole("owner", "admin"),
  component: DeveloperPortal,
  head: () => ({
    meta: [
      { title: `Developer Portal · ${BRAND_NAME} API` },
      {
        name: "description",
        content: `${BRAND_NAME} Developer Portal — REST API reference, SDKs, webhooks, OpenAPI spec, Postman collection, changelog, and support.`,
      },
    ],
  }),
});

type SectionId =
  | "overview"
  | "quickstart"
  | "auth"
  | "reference"
  | "explorer"
  | "webhooks"
  | "sdks"
  | "examples"
  | "changelog"
  | "dashboard"
  | "apps"
  | "usage"
  | "errors"
  | "support";

interface Section {
  id: SectionId;
  label: string;
  icon: typeof Rocket;
  group: "Get started" | "Reference" | "Guides" | "Resources" | "Your account";
  keywords: string;
}

const SECTIONS: Section[] = [
  {
    id: "overview",
    label: "Overview",
    icon: Book,
    group: "Get started",
    keywords: "home welcome introduction",
  },
  {
    id: "quickstart",
    label: "Quick Start",
    icon: Rocket,
    group: "Get started",
    keywords: "getting started first call curl",
  },
  {
    id: "auth",
    label: "Authentication",
    icon: KeyRound,
    group: "Get started",
    keywords: "api key bearer oauth token scopes",
  },
  {
    id: "reference",
    label: "API Reference",
    icon: Code2,
    group: "Reference",
    keywords: "openapi endpoints rest crud",
  },
  {
    id: "explorer",
    label: "API Explorer",
    icon: Terminal,
    group: "Reference",
    keywords: "try it playground interactive",
  },
  {
    id: "webhooks",
    label: "Webhooks",
    icon: Webhook,
    group: "Guides",
    keywords: "events signatures hmac retries",
  },
  {
    id: "sdks",
    label: "SDKs & Downloads",
    icon: Download,
    group: "Resources",
    keywords: "javascript typescript python postman openapi",
  },
  {
    id: "examples",
    label: "Code Examples",
    icon: FileJson,
    group: "Resources",
    keywords: "snippets curl node python",
  },
  {
    id: "changelog",
    label: "Changelog",
    icon: History,
    group: "Resources",
    keywords: "releases updates notes versions",
  },
  {
    id: "dashboard",
    label: "Developer Dashboard",
    icon: LayoutDashboard,
    group: "Your account",
    keywords: "keys webhooks logs",
  },
  {
    id: "apps",
    label: "Applications",
    icon: AppWindow,
    group: "Your account",
    keywords: "oauth clients apps",
  },
  {
    id: "usage",
    label: "API Usage",
    icon: Activity,
    group: "Your account",
    keywords: "analytics traffic latency rate limit",
  },
  {
    id: "errors",
    label: "Error Reference",
    icon: AlertTriangle,
    group: "Resources",
    keywords: "status codes 400 401 403 404 429 500",
  },
  {
    id: "support",
    label: "Support",
    icon: LifeBuoy,
    group: "Resources",
    keywords: "help contact community sla",
  },
];

function DeveloperPortal() {
  const { t: tx } = useTranslation("developer");
  const brandName = useBrandName();
  const [active, setActive] = useState<SectionId>("overview");
  const [q, setQ] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return SECTIONS;
    return SECTIONS.filter(
      (sec) => sec.label.toLowerCase().includes(s) || sec.keywords.includes(s),
    );
  }, [q]);

  const grouped = useMemo(() => {
    const g = new Map<string, Section[]>();
    filtered.forEach((s) => {
      if (!g.has(s.group)) g.set(s.group, []);
      g.get(s.group)!.push(s);
    });
    return Array.from(g.entries());
  }, [filtered]);

  return (
    <>
      <AppTopbar
        title={tx("developerPortal.developerPortal")}
        subtitle={tx("developerPortal.restApiSdksWebhooksAnd")}
        actions={<DeveloperOrgSwitcher />}
      />
      <main className="p-6 max-w-7xl mx-auto w-full grid grid-cols-1 md:grid-cols-[276px_minmax(0,1fr)] items-start gap-6">
        {/* Left nav */}
        <aside
          className="layer-2 flex w-full flex-col overflow-hidden md:sticky md:top-[calc(var(--topbar-height,3.75rem)+1.5rem)] md:max-h-[calc(100dvh-var(--topbar-height,3.75rem)-3rem)]"
          aria-label={tx("developerPortal.developerPortal")}
        >
          <div className="flex items-center gap-2.5 border-b border-[var(--hairline)] px-4 py-3.5 shrink-0">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] badge-soft-brand">
              <Code2 className="size-4" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-base font-semibold text-foreground">
                {tx("developerPortal.developerPortal")}
              </div>
              <div className="truncate text-xs text-muted-foreground">{brandName} API v1</div>
            </div>
          </div>
          <div className="border-b border-[var(--hairline)] px-3 py-2.5 shrink-0">
            <SearchBox
              ref={searchRef}
              size="sm"
              value={q}
              onValueChange={setQ}
              placeholder={tx("developerPortal.searchDocs")}
              aria-label={tx("developerPortal.searchDocs")}
              className="[&_input]:rounded-[8px]"
            />
          </div>
          <nav className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-3">
            {grouped.map(([group, items]) => (
              <div key={group} className="space-y-0.5">
                <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase  text-muted-foreground/75">
                  {group}
                </div>
                {items.map((s) => {
                  const isSelected = active === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setActive(s.id)}
                      aria-current={isSelected ? "page" : undefined}
                      className={cn(
                        "group flex w-full items-center gap-2.5 rounded-[8px] border px-3 py-2 text-left text-[13px] transition-colors cursor-pointer",
                        isSelected
                          ? "border-[var(--brand-border)] bg-[var(--brand-soft)] font-semibold text-foreground"
                          : "border-transparent font-medium text-foreground/80 hover:bg-[var(--bg-row-hover)] hover:text-foreground",
                      )}
                    >
                      <s.icon
                        className={cn(
                          "size-4 shrink-0 transition-colors",
                          isSelected
                            ? "text-[var(--brand-primary)]"
                            : "text-muted-foreground/80 group-hover:text-foreground",
                        )}
                      />
                      <span className="flex-1 truncate">{s.label}</span>
                      {isSelected && (
                        <span
                          aria-hidden="true"
                          className="size-1.5 shrink-0 rounded-full bg-[var(--brand-primary)]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
            {grouped.length === 0 && (
              <div className="px-3 py-6 text-center text-xs text-muted-foreground">
                {tx("developerPortal.noMatches")}
              </div>
            )}
          </nav>
        </aside>

        {/* Content */}
        <div className="min-w-0">
          <SectionRenderer id={active} />
        </div>
      </main>
    </>
  );
}

/* ---------------- Section renderer ---------------- */

function SectionRenderer({ id }: { id: SectionId }) {
  switch (id) {
    case "overview":
      return <OverviewSection />;
    case "quickstart":
      return <QuickStartSection />;
    case "auth":
      return <AuthSection />;
    case "reference":
      return <ReferenceSection />;
    case "explorer":
      return <ExplorerSection />;
    case "webhooks":
      return <WebhooksSection />;
    case "sdks":
      return <SdksSection />;
    case "examples":
      return <ExamplesSection />;
    case "changelog":
      return <ChangelogSection />;
    case "dashboard":
      return <DashboardSection />;
    case "apps":
      return <AppsSection />;
    case "usage":
      return <UsageSection />;
    case "errors":
      return <ErrorsSection />;
    case "support":
      return <SupportSection />;
  }
}

/* ---------------- Shared UI ---------------- */

function SectionHeader({
  eyebrow,
  title,
  description,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="mb-8">
      {eyebrow && (
        <div className="uppercase text-[11px] text-primary/80 font-semibold mb-2">{eyebrow}</div>
      )}
      <h1 className="text-3xl font-bold">{title}</h1>
      {description && <p className="text-muted-foreground mt-2 max-w-2xl">{description}</p>}
    </div>
  );
}

function CodeBlock({ code, lang }: { code: string; lang?: string }) {
  const { t: tx } = useTranslation("developer");
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    toast.success(tx("codeBlock.toastCopiedToClipboard"));
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="group relative rounded-control border bg-zinc-950 dark:bg-zinc-950 my-3 overflow-hidden">
      {lang && (
        <div className="flex items-center justify-between px-4 py-1.5 border-b border-zinc-800 bg-zinc-900/50">
          <span className="uppercase text-[11px] text-zinc-400 font-mono">{lang}</span>
          <Button
            size="sm"
            variant="ghost"
            onClick={copy}
            className="text-zinc-400 hover:text-zinc-100"
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          </Button>
        </div>
      )}
      <pre className="p-4 text-xs text-zinc-100 overflow-x-auto font-mono leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function LinkCard({
  to,
  icon: Icon,
  title,
  desc,
}: {
  to: string;
  icon: typeof Rocket;
  title: string;
  desc: string;
}) {
  return (
    <Link to={to} className="block">
      <Card className="h-full pro-control hover:bg-[var(--bg-row-hover)]">
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between">
            <Icon className="h-5 w-5 text-primary" />
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </div>
        </CardHeader>
        <CardContent>
          <div className="font-semibold text-base">{title}</div>
          <div className="text-xs text-muted-foreground mt-1">{desc}</div>
        </CardContent>
      </Card>
    </Link>
  );
}

/* ---------------- Sections ---------------- */

function OverviewSection() {
  const { t: tx } = useTranslation("developer");
  const brandName = useBrandName();
  return (
    <div>
      <SectionHeader
        eyebrow="Welcome"
        title={`Build with the ${brandName} API`}
        description={tx("overviewSection.everythingYouNeedToIntegrate")}
      />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <Card>
          <CardContent className="pt-6">
            <div className="text-3xl font-bold text-primary">120+</div>
            <div className="text-base text-muted-foreground mt-1">
              {tx("overviewSection.apiEndpoints")}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-3xl font-bold text-emerald-600">99.99%</div>
            <div className="text-base text-muted-foreground mt-1">
              {tx("overviewSection.gatewayUptime")}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-3xl font-bold text-amber-600">
              {tx("overviewSection.text120ms")}
            </div>
            <div className="text-base text-muted-foreground mt-1">
              {tx("overviewSection.medianP50Latency")}
            </div>
          </CardContent>
        </Card>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-8">
        <LinkCard
          to="/developer"
          icon={KeyRound}
          title={tx("overviewSection.manageApiKeys")}
          desc="Create, rotate, and scope keys."
        />
        <LinkCard
          to="/developer/webhooks"
          icon={Webhook}
          title={tx("overviewSection.configureWebhooks")}
          desc="Receive events in real time."
        />
        <LinkCard
          to="/developer/oauth"
          icon={AppWindow}
          title={tx("overviewSection.oauthApplications")}
          desc="Build integrations with OAuth 2.0."
        />
        <LinkCard
          to="/developer/api-analytics"
          icon={Activity}
          title={tx("overviewSection.apiAnalytics")}
          desc="Monitor traffic and errors."
        />
      </div>
      <h2 className="text-lg font-semibold mb-3">{tx("overviewSection.popularResources")}</h2>
      <ul className="space-y-2 text-base">
        <li className="flex items-center gap-2">
          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />{" "}
          {tx("overviewSection.sendYourFirstWhatsappMessage")}
        </li>
        <li className="flex items-center gap-2">
          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />{" "}
          {tx("overviewSection.verifyWebhookSignaturesHmacSha256")}
        </li>
        <li className="flex items-center gap-2">
          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />{" "}
          {tx("overviewSection.syncContactsWithBulkOperations")}
        </li>
        <li className="flex items-center gap-2">
          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />{" "}
          {tx("overviewSection.oauth20AuthorizationCode")}
        </li>
      </ul>
    </div>
  );
}

function QuickStartSection() {
  const { t: tx } = useTranslation("developer");
  return (
    <div>
      <SectionHeader
        eyebrow="Get started"
        title={tx("quickStartSection.quickStart")}
        description={tx("quickStartSection.sendYourFirstAuthenticatedRequest")}
      />
      <ol className="space-y-6">
        <li>
          <h3 className="font-semibold text-base flex items-center gap-2">
            <span className="h-10 w-10 rounded-full bg-primary text-primary-foreground text-xs grid place-items-center">
              1
            </span>
            {tx("quickStartSection.createAnApiKey")}
          </h3>
          <p className="text-base text-muted-foreground mt-2 ml-8">
            {tx("quickStartSection.headTo")}{" "}
            <Link to="/developer" className="text-primary hover:underline">
              {tx("quickStartSection.developerApiKeys")}
            </Link>{" "}
            {tx("quickStartSection.andClick")} <em>{tx("quickStartSection.generateKey")}</em>
            {tx("quickStartSection.copyTheValueItS")}
          </p>
        </li>
        <li>
          <h3 className="font-semibold text-base flex items-center gap-2">
            <span className="h-10 w-10 rounded-full bg-primary text-primary-foreground text-xs grid place-items-center">
              2
            </span>
            {tx("quickStartSection.makeATestRequest")}
          </h3>
          <div className="ml-8">
            <CodeBlock
              lang="bash"
              code={`curl https://${BRAND_API_HOST}/v1/contacts \\
  -H "Authorization: Bearer wd_live_xxxxxxxxxxxxxxxx" \\
  -H "Accept: application/json"`}
            />
          </div>
        </li>
        <li>
          <h3 className="font-semibold text-base flex items-center gap-2">
            <span className="h-10 w-10 rounded-full bg-primary text-primary-foreground text-xs grid place-items-center">
              3
            </span>
            {tx("quickStartSection.sendAWhatsappMessage")}
          </h3>
          <div className="ml-8">
            <CodeBlock
              lang="bash"
              code={`curl https://${BRAND_API_HOST}/v1/messages \\
  -X POST \\
  -H "Authorization: Bearer wd_live_xxxxxxxxxxxxxxxx" \\
  -H "Content-Type: application/json" \\
  -d '{
    "to": "+1234567890",
    "type": "text",
    "text": { "body": "Hello from ${BRAND_NAME}!" }
  }'`}
            />
          </div>
        </li>
        <li>
          <h3 className="font-semibold text-base flex items-center gap-2">
            <span className="h-10 w-10 rounded-full bg-primary text-primary-foreground text-xs grid place-items-center">
              4
            </span>
            {tx("quickStartSection.wireUpWebhooks")}
          </h3>
          <p className="text-base text-muted-foreground mt-2 ml-8">
            {tx("quickStartSection.registerAnEndpointToReceive")}{" "}
            <span className="text-primary">{tx("quickStartSection.webhooks")}</span> guide.
          </p>
        </li>
      </ol>
    </div>
  );
}

function AuthSection() {
  const { t: tx } = useTranslation("developer");
  return (
    <div>
      <SectionHeader
        eyebrow="Guide"
        title={tx("authSection.authentication")}
        description={tx("authSection.twoSupportedAuthStrategiesApi")}
      />

      <h2 className="text-lg font-semibold mt-6 mb-2">{tx("authSection.apiKeysBearerTokens")}</h2>
      <p className="text-base text-muted-foreground mb-3">
        {tx("authSection.everyRequestMustIncludeAn")}{" "}
        <code className="bg-muted px-1.5 py-0.5 rounded text-xs">
          {tx("authSection.authorization")}
        </code>{" "}
        {tx("authSection.headerKeysAreScopedExpirable")}
      </p>
      <CodeBlock
        lang="http"
        code={`GET /v1/contacts HTTP/1.1
Host: ${BRAND_API_HOST}
Authorization: Bearer wd_live_xxxxxxxxxxxxxxxx
Accept: application/json`}
      />

      <div className="grid md:grid-cols-3 gap-3 my-4">
        <div className="border rounded-control p-3 bg-muted/30">
          <div className="font-semibold text-base">{tx("authSection.scopes")}</div>
          <div className="text-xs text-muted-foreground mt-1">
            {tx("authSection.leastPrivilegeReadWriteAdmin")}
          </div>
        </div>
        <div className="border rounded-control p-3 bg-muted/30">
          <div className="font-semibold text-base">{tx("authSection.rotation")}</div>
          <div className="text-xs text-muted-foreground mt-1">
            {tx("authSection.rotateAnytimeOldKeyRemains")}
          </div>
        </div>
        <div className="border rounded-control p-3 bg-muted/30">
          <div className="font-semibold text-base">{tx("authSection.ipAllowlist")}</div>
          <div className="text-xs text-muted-foreground mt-1">
            {tx("authSection.restrictToCidrRangesFor")}
          </div>
        </div>
      </div>

      <h2 className="text-lg font-semibold mt-8 mb-2">{tx("authSection.oauth20Pkce")}</h2>
      <p className="text-base text-muted-foreground mb-3">
        {tx("authSection.forThirdPartyAppsActing")}
      </p>
      <CodeBlock
        lang="text"
        code={`Authorize:  GET  https://${BRAND_API_HOST}/oauth/authorize
Token:      POST https://${BRAND_API_HOST}/oauth/token
UserInfo:   GET  https://${BRAND_API_HOST}/oauth/userinfo
Revoke:     POST https://${BRAND_API_HOST}/oauth/revoke
Discovery:  GET  https://${BRAND_API_HOST}/.well-known/openid-configuration`}
      />
    </div>
  );
}

function ReferenceSection() {
  const { t: tx } = useTranslation("developer");
  const resources = [
    {
      name: "Contacts",
      methods: "GET · POST · PATCH · DELETE",
      desc: "Manage CRM contacts, custom fields, and tags.",
    },
    { name: "Messages", methods: "GET · POST", desc: "Send and retrieve WhatsApp messages." },
    {
      name: "Conversations",
      methods: "GET · PATCH",
      desc: "Threaded inbox with agent assignment.",
    },
    {
      name: "Deals",
      methods: "GET · POST · PATCH · DELETE",
      desc: "Pipeline stages, deal lifecycle, forecasting.",
    },
    {
      name: "Campaigns",
      methods: "GET · POST",
      desc: "Marketing campaigns and audience targeting.",
    },
    {
      name: "Workflows",
      methods: "GET · POST · PATCH",
      desc: "Trigger and inspect automation runs.",
    },
    {
      name: "Webhooks",
      methods: "GET · POST · DELETE",
      desc: "Register endpoints for real-time events.",
    },
    { name: "Templates", methods: "GET · POST", desc: "Approved WhatsApp message templates." },
  ];
  return (
    <div>
      <SectionHeader
        eyebrow="Reference"
        title={tx("referenceSection.apiReference")}
        description={tx("referenceSection.completeRestReferenceAllEndpoints")}
      />
      <div className="flex gap-2 mb-4">
        <Button variant="outline" size="sm" asChild>
          <a href="/openapi.json" target="_blank" rel="noreferrer">
            <FileJson className="h-3.5 w-3.5 mr-1.5" />
            {tx("referenceSection.openapiJson")}
          </a>
        </Button>
        <Button variant="outline" size="sm">
          <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
          {tx("referenceSection.viewOnGithub")}
        </Button>
      </div>
      <div className="border rounded-control divide-y">
        {resources.map((r) => (
          <div
            key={r.name}
            className="p-4 hover:bg-muted/40 transition-colors flex items-center justify-between gap-4"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="font-mono font-semibold text-base">
                  /v1/{r.name.toLowerCase()}
                </span>
                <Badge variant="secondary" className="text-xs font-mono">
                  {r.methods}
                </Badge>
              </div>
              <div className="text-xs text-muted-foreground">{r.desc}</div>
            </div>
            <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground mt-4">
        {tx("referenceSection.allEndpointsSupportFilteringSorting")}{" "}
        <code className="bg-muted px-1 rounded">{tx("referenceSection.pageCursor")}</code>.
      </p>
    </div>
  );
}

function ExplorerSection() {
  const { t: tx } = useTranslation("developer");
  const brandName = useBrandName();
  const [method, setMethod] = useState("GET");
  const [path, setPath] = useState("/v1/contacts");
  const [token, setToken] = useState("");
  const [body, setBody] = useState("");
  const [response, setResponse] = useState<{ status: number; ms: number; text: string } | null>(
    null,
  );
  const [loading, setLoading] = useState(false);

  const run = async () => {
    setLoading(true);
    const t = Date.now();
    try {
      const url = `https://${BRAND_API_HOST}${path}`;
      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: ["POST", "PATCH", "PUT"].includes(method) && body ? body : undefined,
      });
      const text = await res.text();
      setResponse({ status: res.status, ms: Date.now() - t, text: prettifyJson(text) });
    } catch (e) {
      setResponse({ status: 0, ms: Date.now() - t, text: `Error: ${(e as Error).message}` });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <SectionHeader
        eyebrow="Try it live"
        title={tx("explorerSection.apiExplorer")}
        description={`Send authenticated requests to your ${brandName} workspace from the browser.`}
      />
      <Card>
        <CardContent className="pt-6 space-y-3">
          <div className="flex items-center gap-2">
            <SelectMenu
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="h-9 w-[120px] rounded-full font-mono"
            >
              {["GET", "POST", "PATCH", "PUT", "DELETE"].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </SelectMenu>
            <Input
              value={path}
              onChange={(e) => setPath(e.target.value)}
              placeholder="/v1/contacts"
              className="h-9 font-mono text-base"
            />
            <Button
              size="sm"
              className="h-9 rounded-full shrink-0"
              onClick={run}
              disabled={loading}
            >
              {loading ? "Sending" : "Send"}
            </Button>
          </div>
          <Input
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder={tx("explorerSection.bearerTokenWdLive")}
            type="password"
            className="font-mono text-base"
          />
          {["POST", "PATCH", "PUT"].includes(method) && (
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={tx("explorerSection.nameJane")}
              rows={4}
              className="w-full font-mono"
            />
          )}
        </CardContent>
      </Card>
      {response && (
        <div className="mt-4">
          <div className="flex items-center gap-3 mb-2">
            <Badge
              variant={response.status >= 200 && response.status < 300 ? "default" : "destructive"}
            >
              {response.status || "ERR"}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {tx("explorerSection.ms", { ms: response.ms })}
            </span>
          </div>
          <CodeBlock lang="json" code={response.text} />
        </div>
      )}
    </div>
  );
}

function prettifyJson(s: string): string {
  try {
    return JSON.stringify(JSON.parse(s), null, 2);
  } catch {
    return s;
  }
}

function WebhooksSection() {
  const { t: tx } = useTranslation("developer");
  return (
    <div>
      <SectionHeader
        eyebrow="Guide"
        title={tx("webhooksSection.webhooks")}
        description={tx("webhooksSection.receiveRealTimeEventsWith")}
      />
      <h2 className="text-lg font-semibold mt-4 mb-2">{tx("webhooksSection.verifyASignature")}</h2>
      <CodeBlock
        lang="typescript"
        code={`import { createHmac, timingSafeEqual } from "node:crypto";

export function verify(rawBody: string, header: string, secret: string) {
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(header.replace(/^sha256=/, ""));
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}`}
      />

      <h2 className="text-lg font-semibold mt-6 mb-2">{tx("webhooksSection.availableEvents")}</h2>
      <div className="grid grid-cols-2 gap-2 text-xs font-mono">
        {[
          "message.received",
          "message.sent",
          "message.delivered",
          "message.read",
          "conversation.opened",
          "conversation.closed",
          "conversation.assigned",
          "contact.created",
          "contact.updated",
          "deal.created",
          "deal.stage_changed",
          "campaign.completed",
          "workflow.finished",
          "webhook.test",
        ].map((e) => (
          <div key={e} className="border rounded px-2 py-1.5 bg-muted/40">
            {e}
          </div>
        ))}
      </div>

      <h2 className="text-lg font-semibold mt-6 mb-2">{tx("webhooksSection.retryPolicy")}</h2>
      <p className="text-base text-muted-foreground">
        {tx("webhooksSection.failedDeliveriesAreRetriedUp")}
      </p>
    </div>
  );
}

function SdksSection() {
  const { t: tx } = useTranslation("developer");
  const sdks = [
    {
      name: "JavaScript / TypeScript",
      version: "v1.4.0",
      install: `npm install @${BRAND_SLUG}/sdk`,
    },
    { name: "Python", version: "v1.2.1", install: `pip install ${BRAND_SLUG}` },
    { name: "Ruby", version: "v0.9.0", install: `gem install ${BRAND_SLUG}` },
    { name: "PHP", version: "v1.0.0", install: `composer require ${BRAND_SLUG}/${BRAND_SLUG}-php` },
    { name: "Go", version: "v0.7.0", install: `go get github.com/${BRAND_SLUG}/${BRAND_SLUG}-go` },
  ];
  return (
    <div>
      <SectionHeader
        eyebrow="Resources"
        title={tx("sdksSection.sdksDownloads")}
        description={tx("sdksSection.officialClientLibrariesAndImportable")}
      />
      <div className="grid gap-3">
        {sdks.map((s) => (
          <Card key={s.name}>
            <CardContent className="pt-4 flex items-center justify-between gap-4">
              <div>
                <div className="font-semibold text-base flex items-center gap-2">
                  {s.name}{" "}
                  <Badge variant="secondary" className="text-xs">
                    {s.version}
                  </Badge>
                </div>
                <code className="text-xs text-muted-foreground">{s.install}</code>
              </div>
              <Button variant="outline" size="sm">
                <Download className="h-3.5 w-3.5 mr-1.5" />
                {tx("sdksSection.download")}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
      <Separator className="my-6" />
      <div className="grid md:grid-cols-2 gap-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <FileJson className="h-4 w-4" /> {tx("sdksSection.postmanCollection")}
            </CardTitle>
            <CardDescription>{tx("sdksSection.importIntoPostmanWithPre")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm" className="w-full">
              <Download className="h-3.5 w-3.5 mr-1.5" />
              {tx("sdksSection.downloadJson")}
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <FileJson className="h-4 w-4" /> {tx("sdksSection.openapiSpecification")}
            </CardTitle>
            <CardDescription>{tx("sdksSection.openapi31GenerateClients")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm" className="w-full" asChild>
              <a href="/openapi.json" target="_blank" rel="noreferrer">
                <Download className="h-3.5 w-3.5 mr-1.5" />
                openapi.json
              </a>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ExamplesSection() {
  const { t: tx } = useTranslation("developer");
  return (
    <div>
      <SectionHeader
        eyebrow="Snippets"
        title={tx("examplesSection.codeExamples")}
        description={tx("examplesSection.copyPasteReadyExamplesIn")}
      />
      <Tabs defaultValue="node">
        <TabsList>
          <TabsTrigger value="node">Node.js</TabsTrigger>
          <TabsTrigger value="python">{tx("examplesSection.python")}</TabsTrigger>
          <TabsTrigger value="curl">cURL</TabsTrigger>
          <TabsTrigger value="php">{tx("examplesSection.php")}</TabsTrigger>
        </TabsList>
        <TabsContent value="node">
          <CodeBlock
            lang="javascript"
            code={`import { ${SDK_CLIENT_NAME} } from "@${BRAND_SLUG}/sdk";
const client = new ${SDK_CLIENT_NAME}({ apiKey: process.env.${BRAND_ENV_PREFIX}_API_KEY });

// Send a message
const msg = await client.messages.send({
  to: "+1234567890",
  type: "text",
  text: { body: "Hello!" },
});

// List contacts
const contacts = await client.contacts.list({ limit: 25 });`}
          />
        </TabsContent>
        <TabsContent value="python">
          <CodeBlock
            lang="python"
            code={`from ${BRAND_SLUG} import ${SDK_CLIENT_NAME}
client = ${SDK_CLIENT_NAME}(api_key=os.environ["${BRAND_ENV_PREFIX}_API_KEY"])

msg = client.messages.send(
    to="+1234567890",
    type="text",
    text={"body": "Hello!"},
)
contacts = client.contacts.list(limit=25)`}
          />
        </TabsContent>
        <TabsContent value="curl">
          <CodeBlock
            lang="bash"
            code={`curl https://${BRAND_API_HOST}/v1/messages \\
  -X POST \\
  -H "Authorization: Bearer $${BRAND_ENV_PREFIX}_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"to":"+1234567890","type":"text","text":{"body":"Hello!"}}'`}
          />
        </TabsContent>
        <TabsContent value="php">
          <CodeBlock
            lang="php"
            code={`$client = new ${SDK_CLIENT_NAME}\\Client(getenv('${BRAND_ENV_PREFIX}_API_KEY'));

$msg = $client->messages->send([
  'to' => '+1234567890',
  'type' => 'text',
  'text' => ['body' => 'Hello!'],
]);`}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ChangelogSection() {
  const { t: tx } = useTranslation("developer");
  const releases = [
    {
      v: "1.14.0",
      date: "Jul 18, 2026",
      tag: "minor",
      notes: [
        "Bulk operations now support up to 500 records per call",
        "OAuth 2.0: added Client Credentials grant type",
        "Webhook signatures include a versioned prefix (sha256=)",
      ],
    },
    {
      v: "1.13.0",
      date: "Jul 04, 2026",
      tag: "minor",
      notes: [
        "New /v1/workflows endpoint for triggering automations",
        "Deprecated /v1/legacy/contacts — remove by Q4 2026",
      ],
    },
    {
      v: "1.12.2",
      date: "Jun 21, 2026",
      tag: "patch",
      notes: [
        "Fixed pagination cursor encoding on /v1/deals",
        "Improved p95 latency for /v1/messages (280ms → 145ms)",
      ],
    },
    {
      v: "1.12.0",
      date: "Jun 07, 2026",
      tag: "minor",
      notes: [
        "Sparse fieldsets (?fields=id,name) on all list endpoints",
        "IP allowlists for API keys (CIDR notation)",
      ],
    },
  ];
  return (
    <div>
      <SectionHeader
        eyebrow="Release notes"
        title={tx("changelogSection.changelog")}
        description={tx("changelogSection.whatShippedWhenAndWhy")}
      />
      <div className="space-y-6">
        {releases.map((r) => (
          <div key={r.v} className="relative pl-6 border-l-2 border-primary/20">
            <div className="absolute -left-1.5 top-1 h-3 w-3 rounded-full bg-primary" />
            <div className="flex items-center gap-2 mb-1">
              <span className="font-mono font-bold text-base">v{r.v}</span>
              <Badge
                variant={r.tag === "minor" ? "default" : "secondary"}
                className="uppercase text-[11px]"
              >
                {r.tag}
              </Badge>
              <span className="text-xs text-muted-foreground">{r.date}</span>
            </div>
            <ul className="text-base space-y-1 text-muted-foreground">
              {r.notes.map((n, i) => (
                <li key={i} className="flex gap-2">
                  <span className="text-primary">▸</span>
                  {n}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

function DashboardSection() {
  const { t: tx } = useTranslation("developer");
  const brandName = useBrandName();
  return (
    <div>
      <SectionHeader
        eyebrow="Your account"
        title={tx("dashboardSection.developerDashboard")}
        description={`Everything you've built with the ${brandName} API.`}
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <LinkCard
          to="/developer"
          icon={KeyRound}
          title={tx("dashboardSection.apiKeys")}
          desc="Manage, rotate, and scope keys."
        />
        <LinkCard
          to="/developer/webhooks"
          icon={Webhook}
          title={tx("dashboardSection.webhooks")}
          desc="Endpoints, delivery logs, replay."
        />
        <LinkCard
          to="/developer/oauth"
          icon={AppWindow}
          title={tx("dashboardSection.oauthApps")}
          desc="Client credentials & consent."
        />
        <LinkCard
          to="/developer/api-analytics"
          icon={Activity}
          title={tx("dashboardSection.analytics")}
          desc="Requests, latency, error rates."
        />
      </div>
    </div>
  );
}

function AppsSection() {
  const { t: tx } = useTranslation("developer");
  return (
    <div>
      <SectionHeader
        eyebrow="Your account"
        title={tx("appsSection.applicationManagement")}
        description={tx("appsSection.oauth20ClientsFor")}
      />
      <Card>
        <CardContent className="pt-6">
          <p className="text-base text-muted-foreground mb-4">
            {tx("appsSection.registerAPublicOrConfidential")}
          </p>
          <Button asChild>
            <Link to="/developer/oauth">
              {tx("appsSection.manageOauthApps")} <ChevronRight className="h-4 w-4 ml-1" />
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function UsageSection() {
  const { t: tx } = useTranslation("developer");
  return (
    <div>
      <SectionHeader
        eyebrow="Your account"
        title={tx("usageSection.apiUsage")}
        description={tx("usageSection.realTimeUsageMetricsRate")}
      />
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-6">
        {[
          { label: "Requests today", value: "24,318" },
          { label: "Success rate", value: "99.87%" },
          { label: "p50 latency", value: "112ms" },
          { label: "Rate limit", value: "1000 / min" },
        ].map((m) => (
          <Card key={m.label}>
            <CardContent className="pt-4">
              <div className="text-2xl font-bold">{m.value}</div>
              <div className="text-xs text-muted-foreground mt-1">{m.label}</div>
            </CardContent>
          </Card>
        ))}
      </div>
      <Button asChild variant="outline">
        <Link to="/developer/api-analytics">
          {tx("usageSection.openFullAnalytics")} <ChevronRight className="h-4 w-4 ml-1" />
        </Link>
      </Button>
    </div>
  );
}

function ErrorsSection() {
  const { t: tx } = useTranslation("developer");
  const errors = [
    { code: 400, name: "bad_request", msg: "Malformed request payload or query parameters." },
    { code: 401, name: "unauthorized", msg: "Missing, invalid, or expired credentials." },
    { code: 403, name: "forbidden", msg: "Authenticated but not permitted for this resource." },
    { code: 404, name: "not_found", msg: "Resource does not exist or has been deleted." },
    {
      code: 409,
      name: "conflict",
      msg: "Resource conflict — often a duplicate key or version mismatch.",
    },
    { code: 422, name: "validation_error", msg: "Request understood, but semantically invalid." },
    {
      code: 429,
      name: "rate_limited",
      msg: "You've exceeded your plan's rate limit. Retry-After header included.",
    },
    {
      code: 500,
      name: "internal_error",
      msg: "Something went wrong on our side. Retry with backoff.",
    },
    {
      code: 503,
      name: "service_unavailable",
      msg: "Temporarily unavailable — usually a deployment or upstream issue.",
    },
  ];
  return (
    <div>
      <SectionHeader
        eyebrow="Reference"
        title={tx("errorsSection.errorReference")}
        description={tx("errorsSection.everyResponseUsesAConsistent")}
      />
      <CodeBlock
        lang="json"
        code={`{
  "error": {
    "code": "validation_error",
    "message": "Field 'to' must be a valid E.164 phone number.",
    "field": "to",
    "request_id": "req_01HXK4T7Z"
  }
}`}
      />
      <div className="border rounded-control divide-y mt-4">
        {errors.map((e) => (
          <div key={e.code} className="p-3 flex items-center gap-4">
            <Badge
              variant={e.code >= 500 ? "destructive" : e.code >= 400 ? "secondary" : "default"}
              className="font-mono w-14 justify-center"
            >
              {e.code}
            </Badge>
            <div className="min-w-0">
              <div className="font-mono text-xs font-semibold">{e.name}</div>
              <div className="text-xs text-muted-foreground">{e.msg}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SupportSection() {
  const { t: tx } = useTranslation("developer");
  const brandName = useBrandName();
  return (
    <div>
      <SectionHeader
        eyebrow="Help"
        title={tx("supportSection.supportResources")}
        description={tx("supportSection.getHelpFastFromCommunity")}
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{tx("supportSection.communityDiscord")}</CardTitle>
            <CardDescription>
              {tx("supportSection.chatWith8000Developers", { brandName })}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm">
              <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
              {tx("supportSection.joinDiscord")}
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{tx("supportSection.statusPage")}</CardTitle>
            <CardDescription>{tx("supportSection.realTimeUptimeAndIncident")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm">
              <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
              {tx("supportSection.statusIo", { BRAND_SLUG })}
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{tx("supportSection.contactEngineering")}</CardTitle>
            <CardDescription>{tx("supportSection.enterprisePlans247Support")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm">
              {tx("supportSection.openATicket")}
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{tx("supportSection.featureRequests")}</CardTitle>
            <CardDescription>{tx("supportSection.voteOnThePublicRoadmap")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" size="sm">
              <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
              {tx("supportSection.viewRoadmap")}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
