import { BRAND_NAME } from "@/lib/branding/brand";
import { createFileRoute, useLocation, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AppTopbar } from "@/components/app/app-topbar";
import { MessageSquare, Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useShareQuoteLink, copyText } from "@/hooks/use-quote-share";
import { useCreateLead } from "@/hooks/use-leads";
import { ContactsPage } from "./contacts.index";
import { LeadsPage } from "./leads.index";
import { useConversations } from "@/hooks/use-conversations";
import { platformBrandingQueryOptions } from "@/hooks/use-platform-branding";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/crm")({
  staticData: { breadcrumb: "CRM" },
  loader: ({ context }) => context.queryClient.ensureQueryData(platformBrandingQueryOptions()),
  head: ({ loaderData: brand }) => ({
    meta: [
      { title: `CRM — Contacts, Leads & Messaging | ${brand?.platformName ?? BRAND_NAME}` },
      {
        name: "description",
        content:
          "One CRM workspace for contacts, leads and customer messaging, with social leads landing straight in your inbox.",
      },
      {
        property: "og:title",
        content: `CRM — Contacts, Leads & Messaging | ${brand?.platformName ?? BRAND_NAME}`,
      },
      {
        property: "og:description",
        content: "Manage contacts, qualify leads and reply to conversations from a single CRM tab.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CrmPage,
});

const TABS = ["contacts", "leads", "messaging"] as const;
type CrmTab = (typeof TABS)[number];

const CONVERSATION_STATUS_KEYS = {
  open: "crmPage.messaging.status.open",
  pending: "crmPage.messaging.status.pending",
  resolved: "crmPage.messaging.status.resolved",
  snoozed: "crmPage.messaging.status.snoozed",
} as const;

function CrmPage() {
  const { t } = useTranslation("crm");
  const location = useLocation();
  const navigate = useNavigate();
  const [tab, setTab] = useState<CrmTab>("contacts");

  useEffect(() => {
    const hash = location.hash?.replace(/^#/, "") as CrmTab;
    if (TABS.includes(hash)) setTab(hash);
  }, [location.hash]);

  const onTabChange = (value: string) => {
    setTab(value as CrmTab);
    navigate({ to: "/crm", hash: value, replace: true });
  };

  const tabsNode = (
    <TabsList>
      <TabsTrigger value="contacts">{t("crmPage.tabs.contacts")}</TabsTrigger>
      <TabsTrigger value="leads">{t("crmPage.tabs.leads")}</TabsTrigger>
      <TabsTrigger value="messaging">{t("crmPage.tabs.messaging")}</TabsTrigger>
    </TabsList>
  );

  return (
    <Tabs value={tab} onValueChange={onTabChange} className="w-full">
      <TabsContent value="contacts" className="mt-0">
        <ContactsPage topbarTabs={tabsNode} />
      </TabsContent>
      <TabsContent value="leads" className="mt-0">
        <LeadsPage topbarTabs={tabsNode} />
      </TabsContent>
      <TabsContent value="messaging" className="mt-0">
        <CrmMessaging tabsNode={tabsNode} />
      </TabsContent>
    </Tabs>
  );
}

const SOCIAL_CHANNELS = new Set(["instagram", "messenger", "telegram", "webchat"]);

function CrmMessaging({ tabsNode }: { tabsNode: ReactNode }) {
  const { t } = useTranslation("crm");
  const { data, isLoading } = useConversations({ filter: "all", sort: "recent" });
  const rows = (data?.pages ?? []).flat().slice(0, 25);
  const [socialOnly, setSocialOnly] = useState(false);
  const visible = socialOnly ? rows.filter((c) => SOCIAL_CHANNELS.has(c.channel)) : rows;

  const createLead = useCreateLead();
  const shareQuote = useShareQuoteLink();
  const navigate = useNavigate();

  const getStatusLabel = (status: string) =>
    status in CONVERSATION_STATUS_KEYS
      ? t(CONVERSATION_STATUS_KEYS[status as keyof typeof CONVERSATION_STATUS_KEYS])
      : status;

  const captureLead = async (c: (typeof rows)[number]) => {
    try {
      const subject = c.subject || t("crmPage.messaging.socialLeadFallback");
      await createLead.mutateAsync({
        first_name: subject.slice(0, 80),
        source: "social",
        status: "new",
        notes: c.last_message_preview
          ? t("crmPage.messaging.capturedNotesWithPreview", {
              channel: c.channel,
              preview: c.last_message_preview.slice(0, 200),
            })
          : t("crmPage.messaging.capturedNotes", { channel: c.channel }),
      });
      // Lead-to-quote: every captured social lead gets a draft quote with a
      // ready public link, so sales can reply with pricing immediately.
      let quoteUrl: string | null = null;
      try {
        const quote = await shareQuote.mutateAsync({
          title: t("crmPage.messaging.quoteTitle", { subject: subject.slice(0, 60) }),
          notes: t("crmPage.messaging.quoteNotes", { channel: c.channel }),
        });
        quoteUrl = quote.url;
      } catch {
        // A quote failure must not lose the lead; surface it separately.
        toast.warning(t("crmPage.messaging.quoteCreateFailed"));
      }

      if (quoteUrl) {
        const url = quoteUrl;
        await copyText(url);
        toast.success(t("crmPage.messaging.leadWithQuoteCreated"), {
          description: url,
          action: {
            label: t("crmPage.messaging.openQuote"),
            onClick: () => window.open(url, "_blank", "noopener"),
          },
        });
      } else {
        toast.success(t("crmPage.messaging.leadCreated"), {
          action: {
            label: t("crmPage.messaging.openLeads"),
            onClick: () => navigate({ to: "/crm", hash: "leads" }),
          },
        });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("crmPage.messaging.leadCreateFailed"));
    }
  };

  return (
    <>
      <AppTopbar
        title={t("crmPage.messaging.title")}
        subtitle={t("crmPage.messaging.subtitle")}
        tabs={tabsNode}
      />
      <div className="p-4 md:p-6">
        <Card className="divide-y">
          <div className="flex flex-wrap items-center justify-between gap-2 p-4">
            <div>
              <h2 className="font-medium">{t("crmPage.messaging.recentTitle")}</h2>
              <p className="text-base text-muted-foreground">
                {t("crmPage.messaging.recentSubtitle")}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant={socialOnly ? "default" : "outline"}
                size="sm"
                onClick={() => setSocialOnly((v) => !v)}
              >
                {t("crmPage.messaging.socialLeadsOnly")}
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link to="/inbox">{t("crmPage.messaging.openInbox")}</Link>
              </Button>
            </div>
          </div>

          {isLoading ? (
            <div className="flex items-center gap-2 p-6 text-base text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />{" "}
              {t("crmPage.messaging.loadingConversations")}
            </div>
          ) : visible.length === 0 ? (
            <div className="p-6 text-base text-muted-foreground">{t("crmPage.messaging.empty")}</div>
          ) : (
            visible.map((c) => (
              <div
                key={c.id}
                className="flex items-center gap-3 p-3 transition-colors hover:bg-muted/50"
              >
                <MessageSquare className="h-4 w-4 shrink-0 text-muted-foreground" />
                <Link
                  to="/inbox"
                  search={{ conversationId: c.id }}
                  className="min-w-0 flex-1 truncate text-base hover:underline"
                >
                  {c.subject ||
                    c.last_message_preview ||
                    t("crmPage.messaging.conversationFallback")}
                </Link>
                <Badge variant="secondary" className="shrink-0 capitalize">
                  {c.channel}
                </Badge>
                <Badge variant="outline" className="hidden shrink-0 capitalize sm:inline-flex">
                  {getStatusLabel(c.status)}
                </Badge>
                <Button
                  size="sm"
                  variant="ghost"
                  className="shrink-0 gap-1"
                  disabled={createLead.isPending}
                  onClick={() => captureLead(c)}
                >
                  <UserPlus className="h-4 w-4" />
                  <span className="hidden sm:inline">{t("crmPage.messaging.addLead")}</span>
                </Button>
              </div>
            ))
          )}
        </Card>
      </div>
    </>
  );
}
