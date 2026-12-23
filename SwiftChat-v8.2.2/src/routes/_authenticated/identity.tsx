import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Users,
  GitMerge,
  Split,
  Settings2,
  Shield,
  Sparkles,
  Phone,
  Mail,
  User,
  ArrowRight,
  Filter,
} from "lucide-react";
import { ContactMatchingRulesPanel } from "@/components/app/identity/contact-matching-rules-panel";
import { ContactRematchPanel } from "@/components/app/identity/contact-rematch-panel";
import { AppTopbar } from "@/components/app/app-topbar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";
import {
  useDuplicateContacts,
  useIdentityConfig,
  useIdentityMerges,
  useMergeIdentityContacts,
  useSetIdentityConfig,
  useSplitMerge,
} from "@/hooks/use-identity-engine";

export const Route = createFileRoute("/_authenticated/identity")({
  component: IdentityEngineRoute,
});

function IdentityEngineRoute() {
  const { t } = useTranslation("settings");
  return (
    <>
      <AppTopbar title={t("routes.identity.title")} subtitle={t("routes.identity.subtitle")} />
      <div className="p-6 space-y-6 max-w-7xl w-full mx-auto">
        <Tabs defaultValue="duplicates">
          <TabsList>
            <TabsTrigger value="duplicates">
              <Users className="h-4 w-4 mr-1.5" />
              {t("routes.identity.tabs.duplicates")}
            </TabsTrigger>
            <TabsTrigger value="merges">
              <GitMerge className="h-4 w-4 mr-1.5" />
              {t("routes.identity.tabs.merges")}
            </TabsTrigger>
            <TabsTrigger value="matching">
              <Filter className="h-4 w-4 mr-1.5" />
              {t("routes.identity.tabs.matching")}
            </TabsTrigger>
            <TabsTrigger value="config">
              <Settings2 className="h-4 w-4 mr-1.5" />
              {t("routes.identity.tabs.config")}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="duplicates" className="mt-4">
            <DuplicatesPanel />
          </TabsContent>
          <TabsContent value="merges" className="mt-4">
            <MergeHistoryPanel />
          </TabsContent>
          <TabsContent value="matching" className="mt-4 space-y-6">
            <ContactMatchingRulesPanel />
            <ContactRematchPanel />
          </TabsContent>
          <TabsContent value="config" className="mt-4">
            <ConfigPanel />
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Duplicates
// ---------------------------------------------------------------------------

function DuplicatesPanel() {
  const { t } = useTranslation("settings");
  const [window, setWindow] = useState(90);
  const { data: groups, isLoading, refetch } = useDuplicateContacts(window);
  const merge = useMergeIdentityContacts();

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Label className="text-base">{t("routes.identity.duplicates.scanWindow")}</Label>
        <Input
          type="number"
          className="h-9 w-24"
          value={window}
          onChange={(e) => setWindow(Number(e.target.value) || 30)}
        />
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          {t("routes.identity.duplicates.rescan")}
        </Button>
        <Badge variant="secondary" className="ml-auto">
          {t("routes.identity.duplicates.groupsCount", { count: groups?.length ?? 0 })}
        </Badge>
      </div>

      {isLoading ? (
        <p className="text-base text-muted-foreground">{t("routes.identity.duplicates.scanning")}</p>
      ) : !groups || groups.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-base text-muted-foreground">
            <Shield className="mx-auto h-8 w-8 mb-2 opacity-60" />
            {t("routes.identity.duplicates.empty")}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {groups.map((g, idx) => (
            <DuplicateGroupCard
              key={`${g.kind}-${g.key}-${idx}`}
              group={g}
              onMerge={async (primaryId, dupeIds) => {
                try {
                  await merge.mutateAsync({
                    primaryContactId: primaryId,
                    duplicateContactIds: dupeIds,
                    reason: t("routes.identity.duplicates.autoReason", { kind: g.kind }),
                  });
                  toast.success(
                    t("routes.identity.duplicates.mergedToast", { count: dupeIds.length + 1 }),
                  );
                } catch (e) {
                  toast.error(
                    e instanceof Error ? e.message : t("routes.identity.duplicates.mergeFailed"),
                  );
                }
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

type DupGroup = {
  key: string;
  kind: "phone" | "email" | "name";
  confidence: number;
  contacts: Array<{
    id: string;
    display_name?: string | null;
    first_name?: string | null;
    last_name?: string | null;
    phone?: string | null;
    email?: string | null;
    avatar_url?: string | null;
  }>;
};

function DuplicateGroupCard({
  group,
  onMerge,
}: {
  group: DupGroup;
  onMerge: (primaryId: string, dupeIds: string[]) => Promise<void>;
}) {
  const { t } = useTranslation("settings");
  const [primaryId, setPrimaryId] = useState(group.contacts[0]?.id ?? "");
  const Icon = group.kind === "phone" ? Phone : group.kind === "email" ? Mail : User;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Icon className="h-4 w-4 text-muted-foreground" />
          <CardTitle className="text-base font-semibold">
            {group.kind === "phone"
              ? t("routes.identity.duplicates.kinds.phone")
              : group.kind === "email"
                ? t("routes.identity.duplicates.kinds.email")
                : t("routes.identity.duplicates.kinds.name")}
          </CardTitle>
          <code className="text-xs text-muted-foreground truncate max-w-xs">{group.key}</code>
          <Badge
            variant={group.confidence >= 0.9 ? "default" : "secondary"}
            className="ml-auto text-xs"
          >
            {t("routes.identity.duplicates.matchPct", { pct: Math.round(group.confidence * 100) })}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        {group.contacts.map((c) => {
          const isPrimary = c.id === primaryId;
          const name =
            c.display_name ||
            [c.first_name, c.last_name].filter(Boolean).join(" ") ||
            c.email ||
            c.phone ||
            t("routes.identity.duplicates.unknownContact");
          return (
            <button
              key={c.id}
              onClick={() => setPrimaryId(c.id)}
              className={`flex items-center gap-3 w-full text-left rounded-control border p-2.5 hover:bg-muted/40 transition ${
                isPrimary ? "border-primary bg-primary/5" : "border-border"
              }`}
            >
              <Avatar className="h-9 w-9">
                <AvatarImage src={c.avatar_url ?? undefined} />
                <AvatarFallback>{name.slice(0, 2).toUpperCase()}</AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <p className="text-base font-medium truncate">{name}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {c.email ?? "—"} · {c.phone ?? "—"}
                </p>
              </div>
              {isPrimary && <Badge>{t("routes.identity.duplicates.primaryBadge")}</Badge>}
            </button>
          );
        })}
        <div className="flex justify-end pt-1">
          <Button
            size="sm"
            onClick={() =>
              onMerge(
                primaryId,
                group.contacts.filter((c) => c.id !== primaryId).map((c) => c.id),
              )
            }
          >
            <GitMerge className="h-3.5 w-3.5 mr-1.5" />
            {t("routes.identity.duplicates.mergeButton")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Merge history
// ---------------------------------------------------------------------------

function MergeHistoryPanel() {
  const { t, i18n } = useTranslation("settings");
  const { data, isLoading } = useIdentityMerges();
  const split = useSplitMerge();

  if (isLoading) {
    return <p className="text-base text-muted-foreground">{t("routes.identity.merges.loading")}</p>;
  }
  if (!data || data.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-base text-muted-foreground">
          {t("routes.identity.merges.empty")}
        </CardContent>
      </Card>
    );
  }
  return (
    <div className="space-y-2">
      {data.map((m) => (
        <Card key={m.id}>
          <CardContent className="py-3 flex items-center gap-3">
            <div className="text-base">
              <p>
                <code className="text-xs">{m.merged_contact_id.slice(0, 8)}</code>{" "}
                <ArrowRight className="inline h-3 w-3" />{" "}
                <code className="text-xs">{m.primary_contact_id.slice(0, 8)}</code>
              </p>
              <p className="text-xs text-muted-foreground">
                {new Date(m.created_at).toLocaleString(i18n.language || "en")} ·{" "}
                {m.merge_reason ?? t("routes.identity.merges.manualReason")}
              </p>
            </div>
            <div className="ml-auto flex items-center gap-2">
              {m.is_reverted ? (
                <Badge variant="outline">{t("routes.identity.merges.revertedBadge")}</Badge>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    try {
                      await split.mutateAsync(m.id);
                      toast.success(t("routes.identity.merges.revertedToast"));
                    } catch (e) {
                      toast.error(
                        e instanceof Error ? e.message : t("routes.identity.merges.splitFailed"),
                      );
                    }
                  }}
                >
                  <Split className="h-3.5 w-3.5 mr-1.5" />
                  {t("routes.identity.merges.splitBack")}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

function ConfigPanel() {
  const { t } = useTranslation("settings");
  const { data: config } = useIdentityConfig();
  const save = useSetIdentityConfig();
  const cfg = useMemo(() => config ?? null, [config]);

  if (!cfg) {
    return <p className="text-base text-muted-foreground">{t("routes.identity.config.loading")}</p>;
  }

  const patch = async (p: Record<string, unknown>) => {
    try {
      await save.mutateAsync(p);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("routes.identity.config.saveFailed"));
    }
  };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("routes.identity.config.autoCard.title")}</CardTitle>
          <CardDescription>{t("routes.identity.config.autoCard.description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <SwitchRow
            icon={<Phone className="h-4 w-4" />}
            label={t("routes.identity.config.autoCard.phoneLabel")}
            desc={t("routes.identity.config.autoCard.phoneDesc")}
            checked={cfg.auto_merge_on_phone}
            onCheckedChange={(v) => patch({ auto_merge_on_phone: v })}
          />
          <SwitchRow
            icon={<Mail className="h-4 w-4" />}
            label={t("routes.identity.config.autoCard.emailLabel")}
            desc={t("routes.identity.config.autoCard.emailDesc")}
            checked={cfg.auto_merge_on_email}
            onCheckedChange={(v) => patch({ auto_merge_on_email: v })}
          />
          <SwitchRow
            icon={<Shield className="h-4 w-4" />}
            label={t("routes.identity.config.autoCard.manualLabel")}
            desc={t("routes.identity.config.autoCard.manualDesc")}
            checked={cfg.require_manual_approval}
            onCheckedChange={(v) => patch({ require_manual_approval: v })}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            <Sparkles className="h-4 w-4 inline mr-1.5" />
            {t("routes.identity.config.aiCard.title")}
          </CardTitle>
          <CardDescription>{t("routes.identity.config.aiCard.description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <SwitchRow
            icon={<Sparkles className="h-4 w-4" />}
            label={t("routes.identity.config.aiCard.enableLabel")}
            desc={t("routes.identity.config.aiCard.enableDesc")}
            checked={cfg.ai_matching_enabled}
            onCheckedChange={(v) => patch({ ai_matching_enabled: v })}
          />
          <div>
            <Label className="text-base">
              {t("routes.identity.config.aiCard.confidenceLabel")} ·{" "}
              <span className="">{Math.round(cfg.ai_confidence_threshold * 100)}%</span>
            </Label>
            <Slider
              min={50}
              max={99}
              step={1}
              value={[Math.round(cfg.ai_confidence_threshold * 100)]}
              onValueChange={([v]) => patch({ ai_confidence_threshold: (v ?? 85) / 100 })}
              className="mt-2"
            />
          </div>
          <div>
            <Label className="text-base">{t("routes.identity.config.aiCard.scanWindowLabel")}</Label>
            <Input
              type="number"
              value={cfg.duplicate_scan_window_days}
              onChange={(e) => patch({ duplicate_scan_window_days: Number(e.target.value) || 90 })}
              className="mt-2 w-32"
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function SwitchRow({
  icon,
  label,
  desc,
  checked,
  onCheckedChange,
}: {
  icon: React.ReactNode;
  label: string;
  desc: string;
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="text-muted-foreground mt-0.5">{icon}</div>
      <div className="flex-1 min-w-0">
        <p className="text-base font-semibold">{label}</p>
        <p className="text-xs text-muted-foreground">{desc}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}
