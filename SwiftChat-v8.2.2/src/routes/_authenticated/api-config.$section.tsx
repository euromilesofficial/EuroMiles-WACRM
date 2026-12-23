import { Brand } from "@/components/brand";
import type React from "react";
import { createFileRoute, redirect, Link } from "@tanstack/react-router";
import { AppTopbar } from "@/components/app/app-topbar";
import { cn } from "@/lib/utils";
import {
  API_CONFIG_NAV_GROUPS,
  DEFAULT_API_CONFIG_SECTION,
  findApiConfigAncestry,
  getApiConfigGroupIds,
  getApiConfigSection,
  isApiConfigSection,
} from "@/components/app/settings/api-config-sections";
import { Badge } from "@/components/ui/badge";
import { SearchBox } from "@/shared/components/search-box";
import { EmptyState } from "@/shared/components/empty-state";
import { useNavLabel } from "@/lib/i18n/nav-label";
import { WhatsAppRestApiPanel } from "@/components/app/whatsapp/whatsapp-rest-api-panel";
import { WhatsAppConversationalApiPanel } from "@/components/app/whatsapp/whatsapp-conversational-api-panel";
import { WhatsAppTemplateApiPanel } from "@/components/app/whatsapp/whatsapp-template-api-panel";
import { WhatsAppApiDashboardPanel } from "@/components/app/whatsapp/whatsapp-api-dashboard-panel";
import { WhatsAppQrPanel } from "@/components/app/whatsapp/whatsapp-qr-panel";
import { WhatsAppDevicesPanel } from "@/components/app/whatsapp/whatsapp-devices-panel";
import { WhatsAppWarmerPanel } from "@/components/app/whatsapp/whatsapp-warmer-panel";
import { WhatsAppAccountsPanel } from "@/components/app/whatsapp/whatsapp-accounts-panel";
import { WhatsAppTemplatesPanel } from "@/components/app/whatsapp/whatsapp-templates-panel";
import { SyncDashboard } from "@/components/app/whatsapp/sync-dashboard";
import { WhatsAppIntegrationHealth } from "@/components/app/whatsapp/integration-health";
import { AiSettingsPanel } from "@/components/app/ai/ai-settings-panel";
import { InstagramAccountsPanel } from "@/components/app/instagram/instagram-accounts-panel";
import { InstagramChatbotsPanel } from "@/components/app/instagram/instagram-chatbots-panel";
import { InstagramCommentAutomationsPanel } from "@/components/app/instagram/instagram-comment-automations-panel";
import { MetaAppSettingsPanel } from "@/components/app/messenger/meta-app-settings-panel";
import { MessengerAccountsPanel } from "@/components/app/messenger/messenger-accounts-panel";
import { MessengerChatbotsPanel } from "@/components/app/messenger/messenger-chatbots-panel";
import { TelegramAccountsPanel } from "@/components/app/telegram/telegram-accounts-panel";
import { ViberAccountsPanel } from "@/components/app/viber/viber-accounts-panel";
import { LineAccountsPanel } from "@/components/app/line/line-accounts-panel";
import { WeChatAccountsPanel } from "@/components/app/wechat/wechat-accounts-panel";
import { EmailAccountsPanel } from "@/components/app/email/email-accounts-panel";
import { SmsAccountsPanel } from "@/components/app/sms/sms-accounts-panel";
import { WhatsAppFormsPanel } from "@/components/app/whatsapp/whatsapp-forms-panel";
import { WhatsAppWebhookPanel } from "@/components/app/whatsapp/whatsapp-webhook-panel";
import { ApiKeysManager } from "@/components/app/developer/api-keys-manager";
import {
  FacebookCommentsPanel,
  LinkedInCommentsPanel,
  TikTokCommentsPanel,
  YouTubeCommentsPanel,
} from "@/components/app/social-inbox/social-inbox-channel-panel";
import { TikTokDmPanel } from "@/components/app/social-inbox/tiktok-dm-panel";
import { TikTokChatbotPanel } from "@/components/app/social-inbox/tiktok-chatbot-panel";
import { useEffect, useMemo, useState } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Cpu, Mail, MessageSquare, MessagesSquare, Share2, SlidersHorizontal } from "lucide-react";
import { useTranslation } from "react-i18next";

const GROUP_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  "Platform & AI": Cpu,
  WhatsApp: MessageSquare,
  "Meta & Social": Share2,
  "Messaging Channels": MessagesSquare,
  "Email & SMS": Mail,
};

export const Route = createFileRoute("/_authenticated/api-config/$section")({
  beforeLoad: ({ params }) => {
    if (!isApiConfigSection(params.section)) {
      throw redirect({
        to: "/api-config/$section",
        params: { section: DEFAULT_API_CONFIG_SECTION },
      });
    }
  },
  head: ({ params }) => {
    const section = getApiConfigSection(params.section);
    const title = `${section?.label ?? "API Configurations"} — API Configurations`;
    const description =
      section?.description ?? "Configure channels, providers and API access for your workspace.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  component: ApiConfigPage,
});

function ProviderRegistryPanel() {
  const { t } = useTranslation("developer");
  const providers = [
    {
      name: "Meta WhatsApp Cloud API",
      status: "Enabled",
      enabled: true,
      desc: "Official Cloud API — configure accounts in the WhatsApp Accounts tab.",
    },
    {
      name: "Twilio WhatsApp",
      status: "Reserved",
      enabled: false,
      desc: "Provider slot ready for a future implementation.",
    },
    {
      name: "360dialog",
      status: "Reserved",
      enabled: false,
      desc: "Provider slot ready for a future implementation.",
    },
    {
      name: "Mock provider",
      status: "Testing only",
      enabled: false,
      desc: "Simulates delivery for local development.",
    },
  ];
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-bold text-xl">{t("providerRegistryPanel.providerRegistry")}</h2>
        <p className="text-base text-muted-foreground mt-1">
          <Brand /> {t("providerRegistryPanel.routesEveryConversationThroughA")}
        </p>
      </div>
      <ul className="layer-2 divide-y divide-[var(--hairline)] overflow-hidden">
        {providers.map((p) => (
          <li key={p.name} className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div className="min-w-0">
              <div className="font-semibold text-base">{p.name}</div>
              <div className="text-xs text-muted-foreground mt-0.5">{p.desc}</div>
            </div>
            <Badge variant={p.enabled ? "success" : "secondary"} dot={p.enabled}>
              {p.status}
            </Badge>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ApiKeysPanel() {
  const { t } = useTranslation("developer");
  return (
    <div className="space-y-4">
      <h2 className="font-bold text-xl">{t("apiKeysPanel.apiKeys")}</h2>
      <p className="text-base text-muted-foreground">
        {t("apiKeysPanel.generateKeysForProgrammaticAccess")}
      </p>
      <ApiKeysManager />
    </div>
  );
}

/** Panel renderer per section id — keys must match API_CONFIG_SECTIONS. */
const PANELS: Record<string, React.ComponentType> = {
  ai: AiSettingsPanel,
  "wa-health": WhatsAppIntegrationHealth,
  whatsapp: WhatsAppAccountsPanel,
  "wa-webhook": WhatsAppWebhookPanel,
  "wa-qr": WhatsAppQrPanel,
  "wa-devices": WhatsAppDevicesPanel,
  "wa-warmer": WhatsAppWarmerPanel,
  instagram: InstagramAccountsPanel,
  "instagram-bot": InstagramChatbotsPanel,
  "instagram-comments": InstagramCommentAutomationsPanel,
  "meta-app": MetaAppSettingsPanel,
  messenger: MessengerAccountsPanel,
  "messenger-bot": MessengerChatbotsPanel,
  "facebook-comments": FacebookCommentsPanel,
  youtube: YouTubeCommentsPanel,
  linkedin: LinkedInCommentsPanel,
  tiktok: TikTokCommentsPanel,
  "tiktok-dm": TikTokDmPanel,
  "tiktok-bot": TikTokChatbotPanel,
  telegram: TelegramAccountsPanel,
  viber: ViberAccountsPanel,
  line: LineAccountsPanel,
  wechat: WeChatAccountsPanel,
  email: EmailAccountsPanel,
  sms: SmsAccountsPanel,
  "wa-forms": WhatsAppFormsPanel,
  "wa-rest": WhatsAppRestApiPanel,
  "wa-conversational": WhatsAppConversationalApiPanel,
  "wa-template-api": WhatsAppTemplateApiPanel,
  "wa-api-dashboard": WhatsAppApiDashboardPanel,
  templates: WhatsAppTemplatesPanel,
  sync: SyncDashboard,
  provider: ProviderRegistryPanel,
  api: ApiKeysPanel,
} as unknown as Record<string, React.ComponentType>;

function ApiConfigPage() {
  const { t } = useTranslation("developer");
  const navLabel = useNavLabel();
  const { section } = Route.useParams();
  const current = getApiConfigSection(section);
  const Panel = PANELS[section] ?? PANELS[DEFAULT_API_CONFIG_SECTION];
  const activeGroup = findApiConfigAncestry(section)?.groupLabel ?? "";
  // Accordion: keep the active top-level group expanded by default.
  const [openGroup, setOpenGroup] = useState(activeGroup);
  const [query, setQuery] = useState("");
  useEffect(() => setOpenGroup(activeGroup), [activeGroup]);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredGroups = useMemo(() => {
    const resolveItems = (ids: string[]) =>
      ids.map((id) => getApiConfigSection(id)).filter((s): s is NonNullable<typeof s> => !!s);

    return API_CONFIG_NAV_GROUPS.map((group) => {
      const groupTitle = navLabel(group.label);
      const groupMatches =
        !!normalizedQuery &&
        (group.label.toLowerCase().includes(normalizedQuery) ||
          groupTitle.toLowerCase().includes(normalizedQuery));

      if (group.subgroups) {
        const subgroups = group.subgroups
          .map((sg) => {
            const sgTitle = navLabel(sg.label);
            const sgMatches =
              groupMatches ||
              (!!normalizedQuery &&
                (sg.label.toLowerCase().includes(normalizedQuery) ||
                  sgTitle.toLowerCase().includes(normalizedQuery)));
            const allItems = resolveItems(sg.sectionIds);
            const items =
              !normalizedQuery || sgMatches
                ? allItems
                : allItems.filter((s) => {
                    const label = navLabel(s.label).toLowerCase();
                    return (
                      s.label.toLowerCase().includes(normalizedQuery) ||
                      label.includes(normalizedQuery) ||
                      s.description.toLowerCase().includes(normalizedQuery) ||
                      s.id.toLowerCase().includes(normalizedQuery)
                    );
                  });
            return { label: sg.label, items };
          })
          .filter((sg) => sg.items.length > 0);
        return { label: group.label, subgroups, items: [] as ReturnType<typeof resolveItems> };
      }

      const allItems = resolveItems(group.sectionIds ?? []);
      const items =
        !normalizedQuery || groupMatches
          ? allItems
          : allItems.filter((s) => {
              const label = navLabel(s.label).toLowerCase();
              return (
                s.label.toLowerCase().includes(normalizedQuery) ||
                label.includes(normalizedQuery) ||
                s.description.toLowerCase().includes(normalizedQuery) ||
                s.id.toLowerCase().includes(normalizedQuery)
              );
            });
      return { label: group.label, subgroups: null, items };
    }).filter((g) => (g.subgroups ? g.subgroups.length > 0 : g.items.length > 0));
  }, [navLabel, normalizedQuery]);

  const renderSectionLink = (s: NonNullable<ReturnType<typeof getApiConfigSection>>) => {
    const active = section === s.id;
    return (
      <Link
        key={s.id}
        to="/api-config/$section"
        params={{ section: s.id }}
        className={cn(
          "group flex w-full items-center gap-2.5 rounded-[8px] border px-3 py-2 text-left text-[13px] transition-colors",
          active
            ? "border-[var(--brand-border)] bg-[var(--brand-soft)] font-semibold text-foreground"
            : "border-transparent font-medium text-foreground/80 hover:bg-[var(--bg-row-hover)] hover:text-foreground",
        )}
        aria-current={active ? "page" : undefined}
      >
        <s.icon
          className={cn(
            "size-4 shrink-0 transition-colors",
            active
              ? "text-[var(--brand-primary)]"
              : "text-muted-foreground/80 group-hover:text-foreground",
          )}
        />
        <span className="flex-1 truncate">{navLabel(s.label)}</span>
        {active && (
          <span
            aria-hidden="true"
            className="size-1.5 shrink-0 rounded-full bg-[var(--brand-primary)]"
          />
        )}
      </Link>
    );
  };

  const renderGroupBody = (g: (typeof filteredGroups)[number]) => {
    if (g.subgroups) {
      return (
        <div className="space-y-3 pl-1 pt-0.5">
          {g.subgroups.map((sg) => (
            <div key={sg.label} className="space-y-1">
              <div className="px-2.5 pt-1 text-[11px] font-semibold uppercase  text-muted-foreground/75">
                {navLabel(sg.label)}
              </div>
              <div className="space-y-0.5">{sg.items.map(renderSectionLink)}</div>
            </div>
          ))}
        </div>
      );
    }
    return <div className="space-y-0.5 pl-1 pt-0.5">{g.items.map(renderSectionLink)}</div>;
  };

  const totalSectionsCount = useMemo(
    () => API_CONFIG_NAV_GROUPS.reduce((sum, g) => sum + getApiConfigGroupIds(g).length, 0),
    [],
  );

  const renderAccordionGroup = (
    group: (typeof API_CONFIG_NAV_GROUPS)[number],
    resolved: (typeof filteredGroups)[number],
    count: number,
    isActiveGroup: boolean,
  ) => {
    const GroupIcon = GROUP_ICONS[group.label] ?? Cpu;
    return (
      <AccordionItem
        key={group.label}
        value={group.label}
        className={cn(
          "overflow-hidden rounded-[8px] border border-[var(--hairline)] transition-colors",
          isActiveGroup
            ? "bg-[var(--bg-layer-1)]/35"
            : "bg-transparent hover:border-[var(--control-border)]",
        )}
      >
        <AccordionTrigger
          className={cn(
            "px-3 py-2.5 text-[13px] font-semibold hover:bg-[var(--bg-row-hover)] hover:no-underline [&>svg]:size-3.5 transition-colors",
            isActiveGroup
              ? "bg-[var(--bg-layer-1)]/55 text-foreground"
              : "text-foreground/80 hover:text-foreground data-[state=open]:bg-[var(--bg-layer-1)]/45 data-[state=open]:text-foreground",
          )}
        >
          <span className="flex min-w-0 flex-1 items-center gap-2 pr-1">
            <GroupIcon
              className={cn(
                "size-4 shrink-0",
                isActiveGroup ? "text-[var(--brand-primary)]" : "text-muted-foreground/80",
              )}
            />
            <span className="truncate text-[13.5px]">{navLabel(group.label)}</span>
            <span className="ml-auto rounded-full border border-[var(--hairline)] bg-[var(--bg-layer-2)]/85 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
              {count}
            </span>
          </span>
        </AccordionTrigger>
        <AccordionContent className="border-t border-[var(--hairline)] bg-transparent px-1.5 py-1.5">
          {renderGroupBody(resolved)}
        </AccordionContent>
      </AccordionItem>
    );
  };

  return (
    <>
      <AppTopbar
        title={current ? navLabel(current.label) : t("apiConfigPage.apiConfigurations")}
        subtitle={
          current?.description ??
          t("apiConfigPage.defaultSubtitle", "Channels, providers and API access")
        }
      />
      <main className="p-6 max-w-7xl mx-auto w-full grid grid-cols-1 md:grid-cols-[276px_minmax(0,1fr)] items-start gap-6">
        <nav
          className="layer-2 flex w-full flex-col overflow-hidden md:sticky md:top-[calc(var(--topbar-height,3.75rem)+1.5rem)] md:h-[calc(100dvh-var(--topbar-height,3.75rem)-3rem)] md:min-h-[540px] md:max-h-[820px]"
          aria-label={t("apiConfigPage.apiConfigurations")}
        >
          <div className="flex items-center justify-between gap-2 border-b border-[var(--hairline)] px-4 py-3.5 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] badge-soft-brand">
                <SlidersHorizontal className="size-4" />
              </span>
              <span className="truncate uppercase text-[11px] font-bold text-foreground">
                {t("apiConfigPage.sectionsTitle", "Sections")}
              </span>
            </div>
            <Badge variant="secondary" size="xs" className="tabular-nums shrink-0">
              {totalSectionsCount}
            </Badge>
          </div>

          <div className="border-b border-[var(--hairline)] px-3 py-2.5 shrink-0">
            <SearchBox
              size="sm"
              value={query}
              onValueChange={setQuery}
              placeholder={t("apiConfigPage.searchSections")}
              aria-label={t("apiConfigPage.searchSections")}
              className="[&_input]:rounded-[8px]"
            />
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-2.5">
            {filteredGroups.length === 0 ? (
              <EmptyState
                variant="compact"
                title={t("apiConfigPage.noMatchingSections")}
                className="py-8 px-2"
              />
            ) : normalizedQuery ? (
              <Accordion
                type="multiple"
                value={filteredGroups.map((g) => g.label)}
                className="space-y-1.5"
              >
                {filteredGroups.map((resolved) => {
                  const group = API_CONFIG_NAV_GROUPS.find((g) => g.label === resolved.label);
                  if (!group) return null;
                  const count = resolved.subgroups
                    ? resolved.subgroups.reduce((n, sg) => n + sg.items.length, 0)
                    : resolved.items.length;
                  return renderAccordionGroup(group, resolved, count, true);
                })}
              </Accordion>
            ) : (
              <Accordion
                type="single"
                collapsible
                value={openGroup}
                onValueChange={setOpenGroup}
                className="space-y-1.5"
              >
                {API_CONFIG_NAV_GROUPS.map((group) => {
                  const ids = getApiConfigGroupIds(group);
                  const resolved = filteredGroups.find((fg) => fg.label === group.label);
                  if (!resolved) return null;
                  return renderAccordionGroup(group, resolved, ids.length, ids.includes(section));
                })}
              </Accordion>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-[var(--hairline)] bg-[var(--bg-layer-1)]/60 px-4 py-2.5 text-xs text-muted-foreground shrink-0">
            <span className="truncate font-medium text-foreground/85">
              {activeGroup ? navLabel(activeGroup) : t("apiConfigPage.sectionsTitle", "Sections")}
            </span>
            <span className="shrink-0 tabular-nums">
              {t("apiConfigPage.groupsSummary", "{{groups}} groups · {{sections}} items", {
                groups: API_CONFIG_NAV_GROUPS.length,
                sections: totalSectionsCount,
              })}
            </span>
          </div>
        </nav>

        <div className="layer-2 min-w-0 w-full p-6">
          <Panel />
        </div>
      </main>
    </>
  );
}
