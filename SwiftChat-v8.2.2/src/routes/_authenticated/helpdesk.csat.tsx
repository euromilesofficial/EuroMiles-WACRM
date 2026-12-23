import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listCsatSurveys, saveCsatSurvey, csatSummary } from "@/lib/helpdesk/helpdesk.functions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Plus,
  Star,
  TrendingUp,
  Pencil,
  Mail,
  MessageCircle,
  Smartphone,
  Gauge,
  ThumbsUp,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/helpdesk/csat")({
  component: CsatPage,
});

type Survey = {
  id: string;
  name: string;
  question: string;
  scale: string;
  channel: string;
  is_active: boolean;
};

const SCALE_META: Record<string, { label: string; icon: typeof Star }> = {
  stars_5: { label: "5-star CSAT", icon: Star },
  nps_10: { label: "NPS (0–10)", icon: Gauge },
  thumbs: { label: "Thumbs up/down", icon: ThumbsUp },
};
const CHANNEL_META: Record<string, { label: string; icon: typeof Mail }> = {
  email: { label: "Email", icon: Mail },
  whatsapp: { label: "WhatsApp", icon: MessageCircle },
  in_app: { label: "In-app", icon: Smartphone },
};

function CsatPage() {
  const { t } = useTranslation("helpdesk");
  const fmtZoned = useZonedDateFormatter();
  const listFn = useServerFn(listCsatSurveys);
  const saveFn = useServerFn(saveCsatSurvey);
  const summaryFn = useServerFn(csatSummary);
  const qc = useQueryClient();
  const { data: surveys = [] } = useQuery({
    queryKey: ["helpdesk-csat-surveys"],
    queryFn: () => listFn(),
  });
  const { data: summary } = useQuery({
    queryKey: ["helpdesk-csat-summary"],
    queryFn: () => summaryFn(),
  });
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<Survey> | null>(null);

  const save = useMutation({
    mutationFn: () =>
      saveFn({
        data: {
          id: editing?.id,
          name: editing?.name ?? "",
          question: editing?.question ?? "How would you rate this support experience?",
          scale: (editing?.scale ?? "stars_5") as never,
          channel: (editing?.channel ?? "email") as never,
          is_active: editing?.is_active ?? true,
          send_on: "resolved" as const,
          delay_minutes: 0,
        } as never,
      }),
    onSuccess: () => {
      toast.success(t("csatPage.toastSaved"));
      setOpen(false);
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["helpdesk-csat-surveys"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const s = summary as
    | {
        total: number;
        csat_avg: number;
        nps: number;
        recent: Array<{
          rating: number;
          score_type: string;
          comment: string | null;
          submitted_at: string;
          sentiment: string | null;
        }>;
      }
    | undefined;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">{t("csatPage.responses30d")}</div>
            <div className="text-2xl font-semibold flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-primary" />
              {s?.total ?? 0}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">{t("csatPage.csatAvg")}</div>
            <div className="text-2xl font-semibold flex items-center gap-2">
              <Star className="h-5 w-5 text-yellow-500" />
              {s?.csat_avg ?? 0}/5
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">NPS</div>
            <div
              className={`text-2xl font-semibold ${(s?.nps ?? 0) >= 30 ? "text-green-600" : (s?.nps ?? 0) < 0 ? "text-red-600" : ""}`}
            >
              {s?.nps ?? 0}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-between items-center">
        <h2 className="text-lg font-semibold">{t("csatPage.surveys")}</h2>
        <Button
          onClick={() => {
            setEditing({
              name: "",
              question: "How would you rate this support experience?",
              scale: "stars_5",
              channel: "email",
              is_active: true,
            });
            setOpen(true);
          }}
        >
          <Plus className="h-4 w-4 " /> {t("csatPage.newSurvey")}
        </Button>
      </div>
      <Card>
        <CardContent className="p-0 divide-y">
          {(surveys as Survey[]).length === 0 ? (
            <div className="p-8 text-base text-muted-foreground text-center">
              {t("csatPage.noCsatSurveysConfigured")}
            </div>
          ) : (
            (surveys as Survey[]).map((sv) => {
              const scale = SCALE_META[sv.scale] ?? { label: sv.scale, icon: Star };
              const channel = CHANNEL_META[sv.channel] ?? { label: sv.channel, icon: Mail };
              const ScaleIcon = scale.icon;
              const ChannelIcon = channel.icon;
              return (
                <div
                  key={sv.id}
                  className="flex flex-wrap items-center gap-x-5 gap-y-3 p-4 sm:flex-nowrap"
                >
                  <div className="min-w-0 flex-1 basis-full sm:basis-0">
                    <div className="font-medium">{sv.name}</div>
                    <div className="truncate text-xs text-muted-foreground">{sv.question}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <ScaleIcon className="h-3.5 w-3.5" /> {scale.label}
                    </span>
                    <span aria-hidden className="h-3.5 w-px bg-border" />
                    <span className="inline-flex items-center gap-1.5">
                      <ChannelIcon className="h-3.5 w-3.5" /> {channel.label}
                    </span>
                  </div>
                  <Badge variant={sv.is_active ? "success" : "neutral"} dot>
                    {sv.is_active ? "Active" : "Paused"}
                  </Badge>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 shrink-0 gap-1.5 rounded-full"
                    onClick={() => {
                      setEditing(sv);
                      setOpen(true);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" /> {t("csatPage.edit")}
                  </Button>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("csatPage.recentResponses")}</CardTitle>
        </CardHeader>
        <CardContent className="p-0 divide-y">
          {(s?.recent ?? []).length === 0 ? (
            <div className="p-6 text-base text-muted-foreground">{t("csatPage.noResponsesYet")}</div>
          ) : (
            (s?.recent ?? []).map((r, i) => (
              <div key={i} className="p-4 text-base">
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{r.score_type}</Badge>
                  <span className="font-medium">{r.rating}</span>
                  {r.sentiment && (
                    <Badge variant="secondary" className="text-xs">
                      {r.sentiment}
                    </Badge>
                  )}
                  <span className="ml-auto text-xs text-muted-foreground">
                    {fmtZoned(new Date(r.submitted_at), {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </span>
                </div>
                {r.comment && <div className="text-muted-foreground mt-1">{r.comment}</div>}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Edit survey" : "New survey"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>{t("csatPage.name")}</Label>
              <Input
                value={editing?.name ?? ""}
                onChange={(e) => setEditing((v) => ({ ...v, name: e.target.value }))}
              />
            </div>
            <div>
              <Label>{t("csatPage.question")}</Label>
              <Input
                value={editing?.question ?? ""}
                onChange={(e) => setEditing((v) => ({ ...v, question: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>{t("csatPage.scale")}</Label>
                <Select
                  value={editing?.scale ?? "stars_5"}
                  onValueChange={(v) => setEditing((s) => ({ ...s, scale: v }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="stars_5">{t("csatPage.text5StarCsat")}</SelectItem>
                    <SelectItem value="nps_10">NPS (0-10)</SelectItem>
                    <SelectItem value="thumbs">{t("csatPage.thumbsUpDown")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{t("csatPage.channel")}</Label>
                <Select
                  value={editing?.channel ?? "email"}
                  onValueChange={(v) => setEditing((s) => ({ ...s, channel: v }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="email">{t("csatPage.email")}</SelectItem>
                    <SelectItem value="whatsapp">WhatsApp</SelectItem>
                    <SelectItem value="in_app">{t("csatPage.inApp")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                id="active"
                checked={editing?.is_active ?? true}
                onCheckedChange={(v) => setEditing((s) => ({ ...s, is_active: v }))}
              />
              <Label htmlFor="active">{t("csatPage.active")}</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              {t("csatPage.cancel")}
            </Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending || !editing?.name}>
              {t("csatPage.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
