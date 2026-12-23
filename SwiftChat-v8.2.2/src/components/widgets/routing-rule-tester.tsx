import { useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TimezoneSelect } from "./timezone-select";
import { DateTimePicker } from "@/shared/components/date-time-picker";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Check, X, Trophy, EyeOff, Bot, FlaskConical } from "lucide-react";
import { evaluateRoutingRules, type VisitorSample } from "@/lib/widgets/rule-evaluator";
import type { RoutingRule } from "@/lib/widgets/widgets.functions";
import { useTranslation } from "react-i18next";

const SAMPLES: { label: string; sample: VisitorSample }[] = [
  {
    label: "Home page (English)",
    sample: { url: "https://acme.com/", language: "en", now: new Date().toISOString() },
  },
  {
    label: "Pricing page (English)",
    sample: { url: "https://acme.com/pricing", language: "en", now: new Date().toISOString() },
  },
  {
    label: "Blog article (Spanish)",
    sample: {
      url: "https://acme.com/blog/hello-world",
      language: "es",
      now: new Date().toISOString(),
    },
  },
  {
    label: "Checkout (French)",
    sample: {
      url: "https://acme.com/checkout?step=2",
      language: "fr",
      now: new Date().toISOString(),
    },
  },
  {
    label: "After hours (2am UTC)",
    sample: {
      url: "https://acme.com/",
      language: "en",
      now: new Date(new Date().setUTCHours(2, 0, 0, 0)).toISOString(),
    },
  },
];

interface Props {
  rules: RoutingRule[];
  chatbots: { id: string; name: string }[];
}

export function RoutingRuleTester({ rules, chatbots }: Props) {
  const { t } = useTranslation("helpdesk");
  const [visitor, setVisitor] = useState<VisitorSample>(SAMPLES[0].sample);
  const botName = useMemo(() => new Map(chatbots.map((b) => [b.id, b.name])), [chatbots]);
  const result = useMemo(() => evaluateRoutingRules(rules, visitor), [rules, visitor]);

  const setSample = (label: string) => {
    const s = SAMPLES.find((x) => x.label === label);
    if (s) setVisitor({ ...s.sample, now: new Date().toISOString() });
  };

  return (
    <Card className="p-6">
      <div className="mb-4 flex items-center gap-2">
        <FlaskConical className="size-5 text-primary" />
        <div>
          <h3 className="font-bold text-lg">{t("routingRuleTester.testRoutingRules")}</h3>
          <p className="text-muted-foreground text-base">
            {t("routingRuleTester.simulateAVisitorToSee")}
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>{t("routingRuleTester.presetScenario")}</Label>
            <Select onValueChange={setSample}>
              <SelectTrigger>
                <SelectValue placeholder={t("routingRuleTester.loadASampleVisitor")} />
              </SelectTrigger>
              <SelectContent>
                {SAMPLES.map((s) => (
                  <SelectItem key={s.label} value={s.label}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{t("routingRuleTester.visitorUrl")}</Label>
            <Input
              value={visitor.url}
              onChange={(e) => setVisitor({ ...visitor, url: e.target.value })}
              placeholder="https://acme.com/pricing"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>{t("routingRuleTester.browserLanguage")}</Label>
              <Input
                value={visitor.language}
                onChange={(e) => setVisitor({ ...visitor, language: e.target.value })}
                placeholder={t("routingRuleTester.en")}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("routingRuleTester.timezone")}</Label>
              <TimezoneSelect
                value={visitor.timezone || "UTC"}
                onChange={(v) => setVisitor({ ...visitor, timezone: v })}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>{t("routingRuleTester.simulatedTime")}</Label>
            <DateTimePicker
              value={new Date(visitor.now)}
              onChange={(d) => setVisitor({ ...visitor, now: (d ?? new Date()).toISOString() })}
              clearable={false}
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setVisitor({ ...visitor, now: new Date().toISOString() })}
          >
            {t("routingRuleTester.useCurrentTime")}
          </Button>
        </div>

        <div className="space-y-3">
          <Card
            className={`p-4 ${result.winner ? "border-primary bg-primary/5" : "border-dashed"}`}
          >
            <div className="flex items-center gap-2">
              <Trophy
                className={`size-4 ${result.winner ? "text-primary" : "text-muted-foreground"}`}
              />
              <span className="font-bold text-base">{t("routingRuleTester.result")}</span>
            </div>
            {result.winner ? (
              <div className="mt-2 space-y-1 text-base">
                <div>
                  {t("routingRuleTester.rule")}{" "}
                  <span className="font-medium">{result.winner.ruleName}</span>{" "}
                  {t("routingRuleTester.wins")}
                </div>
                {result.winner.action.hideWidget ? (
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <EyeOff className="size-3.5" />{" "}
                    {t("routingRuleTester.widgetHiddenForThisVisitor")}
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-muted-foreground">
                    <Bot className="size-3.5" />
                    {t("routingRuleTester.routeTo")}{" "}
                    {result.winner.action.chatbotId
                      ? (botName.get(result.winner.action.chatbotId) ?? "Unknown")
                      : "Default chatbot"}
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-2 text-muted-foreground text-base">
                {t("routingRuleTester.noRuleMatchedFallsBack")}
              </p>
            )}
          </Card>

          <div className="space-y-2">
            {result.rules.length === 0 && (
              <p className="text-muted-foreground text-base">
                {t("routingRuleTester.addARoutingRuleTo")}
              </p>
            )}
            {result.rules.map((r) => (
              <div
                key={r.ruleId}
                className={`rounded-[12px] border p-3.5 text-base ${
                  r.winner
                    ? "border-[var(--brand-border)] bg-[var(--brand-soft)]/50"
                    : "border-[var(--hairline)] bg-[var(--bg-layer-1)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium">{r.ruleName}</span>
                  {r.winner ? (
                    <Badge>{t("routingRuleTester.winner")}</Badge>
                  ) : r.matched ? (
                    <Badge variant="secondary">{t("routingRuleTester.matches")}</Badge>
                  ) : (
                    <Badge variant="outline">{t("routingRuleTester.skipped")}</Badge>
                  )}
                </div>
                <ul className="mt-2 space-y-1">
                  {r.conditions.length === 0 && (
                    <li className="text-muted-foreground text-xs">
                      {t("routingRuleTester.noConditionsRuleNeverMatches")}
                    </li>
                  )}
                  {r.conditions.map((c) => (
                    <li key={c.index} className="flex items-start gap-2 text-xs">
                      {c.matched ? (
                        <Check className="mt-0.5 size-3.5 text-emerald-600" />
                      ) : (
                        <X className="mt-0.5 size-3.5 text-muted-foreground" />
                      )}
                      <span className={c.matched ? "" : "text-muted-foreground"}>{c.reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}
