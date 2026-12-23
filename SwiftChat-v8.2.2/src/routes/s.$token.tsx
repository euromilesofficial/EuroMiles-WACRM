import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Star, CheckCircle2, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { sbAny } from "@/lib/supabase/untyped";
import { useTranslation } from "react-i18next";

const getPublicSurvey = createServerFn({ method: "GET" })
  .validator((input: unknown) => z.object({ token: z.string() }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
    const { data: row, error } = await sbAny(supabaseAdmin)
      .from("csat_surveys")
      .select(
        "id, name, description, survey_type, questions, thank_you_message, branding, is_active",
      )
      .eq("public_token", data.token)
      .maybeSingle();
    if (error || !row) throw new Error("Survey not found");
    return row;
  });

export const Route = createFileRoute("/s/$token")({
  head: () => ({
    meta: [{ title: "Share your feedback" }, { name: "robots", content: "noindex" }],
  }),
  component: PublicSurveyPage,
  errorComponent: function RouteErrorComponent() {
    const { t } = useTranslation("public");
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-muted/30">
        <Card className="max-w-md w-full">
          <CardContent className="p-8 text-center">
            <p className="text-lg font-medium">{t("page.surveyUnavailable")}</p>
            <p className="text-base text-muted-foreground mt-2">
              {t("page.thisSurveyLinkIsInvalid")}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  },
  notFoundComponent: function RouteNotFoundComponent() {
    const { t } = useTranslation("public");
    return <div className="p-10 text-center">{t("page.notFound")}</div>;
  },
});

type Question = {
  id: string;
  type: string;
  label: string;
  required?: boolean;
  options?: string[];
  placeholder?: string;
};

function PublicSurveyPage() {
  const { t } = useTranslation("public");
  const { token } = Route.useParams();
  const search =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search)
      : new URLSearchParams();
  const fetchFn = useServerFn(getPublicSurvey);
  const {
    data: survey,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["public-survey", token],
    queryFn: () => fetchFn({ data: { token } }),
    retry: false,
  });
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  // Links sent to a specific person carry ?rt=<response_token>; remember that they
  // already answered so a reopened/shared link doesn't invite a second submission.
  const rt = search.get("rt");
  const doneKey = rt ? `survey-done:${token}:${rt}` : null;
  const [submitted, setSubmitted] = useState<{ thank_you: string } | null>(() => {
    if (!doneKey || typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem(doneKey)
        ? {
            thank_you: t("publicSurveyPage.alreadyResponded", {
              defaultValue: "You've already responded to this survey. Thank you!",
            }),
          }
        : null;
    } catch {
      return null;
    }
  });
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  const [closed, setClosed] = useState(false);
  const [website, setWebsite] = useState(""); // honeypot — humans never see or fill it

  if (isLoading)
    return (
      <div className="min-h-screen flex items-center justify-center">
        {t("publicSurveyPage.loading")}
      </div>
    );
  if (isError || !survey)
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-muted/30">
        <Card className="max-w-md w-full">
          <CardContent className="p-8 text-center">
            <p className="text-lg font-medium">{t("publicSurveyPage.surveyUnavailable")}</p>
            <p className="text-base text-muted-foreground mt-2">
              {t("publicSurveyPage.thisSurveyLinkIsInvalid")}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  const s = survey as unknown as {
    id: string;
    name: string;
    description: string | null;
    survey_type: string;
    questions: Question[];
    thank_you_message: string | null;
    is_active?: boolean;
  };

  // The submit endpoint rejects inactive surveys (410 "Survey closed"). Say so up
  // front instead of letting someone fill the whole form and fail on Submit.
  if (s.is_active === false || closed)
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-muted/30">
        <Card className="max-w-md w-full rounded-2xl">
          <CardContent className="p-8 text-center space-y-2">
            <Lock className="w-10 h-10 mx-auto text-muted-foreground" />
            <p className="text-lg font-semibold">{t("publicSurveyPage.thisSurveyIsClosed")}</p>
            <p className="text-base text-muted-foreground">
              {t("publicSurveyPage.isNotAcceptingResponsesRight", { name: s.name })}
            </p>
          </CardContent>
        </Card>
      </div>
    );

  const setAnswer = (id: string, v: unknown) => setAnswers((prev) => ({ ...prev, [id]: v }));

  const submit = async () => {
    if (busy) return;
    const missing = s.questions.filter((q) => q.required && isEmpty(answers[q.id]));
    if (missing.length > 0) {
      setTouched(true);
      toast.error(t("publicSurveyPage.toastPleaseAnswerTheRequiredQuestion"));
      document
        .getElementById(`q-${missing[0].id}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    // Bots fill every field; a filled honeypot gets a silent fake "thank you".
    if (website.trim()) {
      setSubmitted({ thank_you: s.thank_you_message ?? "Thanks for your feedback!" });
      return;
    }
    // Determine primary score for aggregate columns
    const first = s.questions[0];
    let rating: number | null = null;
    let nps: number | null = null;
    let ces: number | null = null;
    if (first) {
      const v = answers[first.id];
      if (first.type === "nps" && typeof v === "number") nps = v;
      else if (first.type === "ces" && typeof v === "number") ces = v;
      else if (typeof v === "number") rating = v;
    }
    // Look for any nps/ces across all questions if not primary
    for (const q of s.questions) {
      const v = answers[q.id];
      if (nps == null && q.type === "nps" && typeof v === "number") nps = v;
      if (ces == null && q.type === "ces" && typeof v === "number") ces = v;
    }
    const commentField = s.questions.find((q) => q.type === "text" || q.type === "long_text");
    const comment = commentField
      ? ((answers[commentField.id] as string | undefined) ?? null)
      : null;

    setBusy(true);
    try {
      const res = await fetch("/api/public/surveys/submit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          public_token: token,
          response_token: search.get("rt") || undefined,
          ticket_id: search.get("tid") || undefined,
          agent_id: search.get("aid") || undefined,
          department_id: search.get("did") || undefined,
          rating,
          nps_score: nps,
          ces_score: ces,
          score_type: s.survey_type,
          comment,
          responses: answers,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 410) {
        // Closed between page load and submit — show the closed card, not a toast.
        setClosed(true);
        return;
      }
      if (!res.ok) throw new Error(json.error ?? "Submit failed");
      if (doneKey) {
        try {
          window.localStorage.setItem(doneKey, "1");
        } catch {
          /* private mode */
        }
      }
      setSubmitted({ thank_you: json.thank_you });
    } catch (e) {
      toast.error(
        e instanceof TypeError
          ? t("publicSurveyPage.networkError", {
              defaultValue: "Couldn't reach the server. Check your connection and try again.",
            })
          : e instanceof Error
            ? e.message
            : "Failed",
      );
    } finally {
      setBusy(false);
    }
  };

  if (submitted)
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-muted/30">
        <Card className="max-w-md w-full">
          <CardContent className="p-8 text-center space-y-3">
            <CheckCircle2 className="w-12 h-12 mx-auto text-primary" />
            <p className="text-lg font-semibold">{t("publicSurveyPage.thankYou")}</p>
            <p className="text-base text-muted-foreground">{submitted.thank_you}</p>
          </CardContent>
        </Card>
      </div>
    );

  const total = s.questions.length;
  const answered = s.questions.filter((q) => !isEmpty(answers[q.id])).length;

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-8 sm:py-14">
      <div className="mx-auto max-w-xl">
        <Card className="overflow-hidden rounded-2xl shadow-sm">
          {/* progress */}
          <div
            className="h-1.5 bg-muted"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={answered}
          >
            <div
              className="h-full bg-primary transition-[width] duration-300"
              style={{ width: `${total ? (answered / total) * 100 : 0}%` }}
            />
          </div>
          <CardHeader className="space-y-1.5 pb-2">
            <CardTitle className="text-xl">{s.name}</CardTitle>
            {s.description && <p className="text-base text-muted-foreground">{s.description}</p>}
            <p className="text-xs text-muted-foreground">
              {t("publicSurveyPage.ofAnsweredTakesUnderA", { answered, total })}
            </p>
          </CardHeader>
          <CardContent className="space-y-7 pt-4">
            {s.questions.map((q, i) => (
              <div key={q.id} id={`q-${q.id}`} className="space-y-3">
                <p className="flex gap-2.5 text-[15px] font-medium leading-snug">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                    {i + 1}
                  </span>
                  <span>
                    {q.label}
                    {q.required && <span className="text-destructive"> *</span>}
                  </span>
                </p>
                <div className="pl-7">
                  <QuestionInput q={q} value={answers[q.id]} onChange={(v) => setAnswer(q.id, v)} />
                  {touched && q.required && isEmpty(answers[q.id]) && (
                    <p className="mt-2 text-xs text-destructive">
                      {t("publicSurveyPage.thisQuestionIsRequired")}
                    </p>
                  )}
                </div>
              </div>
            ))}
            {/* honeypot */}
            <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label>
                Website
                <input
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </label>
            </div>
            <Button className="w-full" onClick={submit} disabled={busy}>
              {busy ? "Submitting…" : "Submit feedback"}
            </Button>
            <p className="text-center text-[11px] text-muted-foreground">
              {t("publicSurveyPage.yourResponseIsAnonymousUnless")}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function isEmpty(v: unknown): boolean {
  return (
    v == null || (typeof v === "string" && v.trim() === "") || (Array.isArray(v) && v.length === 0)
  );
}

const STAR_LABELS = ["Poor", "Fair", "Good", "Very good", "Excellent"];

function StarRating({ value, onChange }: { value: unknown; onChange: (v: unknown) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? (typeof value === "number" ? value : 0);
  return (
    <div>
      <div className="flex gap-1" onMouseLeave={() => setHover(null)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            onMouseEnter={() => setHover(n)}
            onFocus={() => setHover(n)}
            onBlur={() => setHover(null)}
            className="rounded-md p-1 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
          >
            <Star
              className={cn(
                "h-9 w-9 transition-colors",
                shown >= n ? "fill-yellow-400 text-yellow-400" : "text-muted-foreground/40",
              )}
            />
          </button>
        ))}
      </div>
      <p className="mt-1 h-4 text-xs text-muted-foreground">
        {shown ? STAR_LABELS[shown - 1] : "Tap a star to rate"}
      </p>
    </div>
  );
}

function QuestionInput({
  q,
  value,
  onChange,
}: {
  q: Question;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  const { t } = useTranslation("public");
  if (q.type === "stars_5" || q.type === "csat_5") {
    return <StarRating value={value} onChange={onChange} />;
  }
  if (q.type === "stars_10") {
    return (
      <div className="flex gap-1 flex-wrap">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <Button
            key={n}
            type="button"
            size="icon"
            variant={value === n ? "default" : "outline"}
            aria-pressed={value === n}
            onClick={() => onChange(n)}
          >
            {n}
          </Button>
        ))}
      </div>
    );
  }
  if (q.type === "emoji_5") {
    const emojis = ["😡", "😞", "😐", "🙂", "😍"];
    return (
      <div className="flex gap-2">
        {emojis.map((e, i) => (
          <button
            key={i}
            type="button"
            onClick={() => onChange(i + 1)}
            className={`text-3xl p-2 rounded-[12px] pro-control ${value === i + 1 ? "bg-[var(--brand-soft)] ring-2 ring-[var(--brand-primary)]" : "hover:bg-[var(--bg-row-hover)]"}`}
          >
            {e}
          </button>
        ))}
      </div>
    );
  }
  if (q.type === "emoji_3") {
    const emojis = ["😞", "😐", "😍"];
    return (
      <div className="flex gap-2">
        {emojis.map((e, i) => (
          <button
            key={i}
            type="button"
            onClick={() => onChange(i + 1)}
            className={`text-3xl p-2 rounded-[12px] pro-control ${value === i + 1 ? "bg-[var(--brand-soft)] ring-2 ring-[var(--brand-primary)]" : "hover:bg-[var(--bg-row-hover)]"}`}
          >
            {e}
          </button>
        ))}
      </div>
    );
  }
  if (q.type === "nps") {
    return (
      <div>
        <div className="flex gap-1 flex-wrap">
          {Array.from({ length: 11 }, (_, i) => i).map((n) => (
            <Button
              key={n}
              type="button"
              size="icon"
              variant={value === n ? "default" : "outline"}
              aria-pressed={value === n}
              onClick={() => onChange(n)}
            >
              {n}
            </Button>
          ))}
        </div>
        <div className="flex justify-between text-xs text-muted-foreground mt-1">
          <span>{t("questionInput.notAtAllLikely")}</span>
          <span>{t("questionInput.extremelyLikely")}</span>
        </div>
      </div>
    );
  }
  if (q.type === "ces") {
    const labels = [
      "Strongly disagree",
      "Disagree",
      "Somewhat disagree",
      "Neutral",
      "Somewhat agree",
      "Agree",
      "Strongly agree",
    ];
    return (
      <div className="flex gap-1 flex-wrap">
        {labels.map((lbl, i) => (
          <Button
            key={i}
            type="button"
            size="sm"
            variant={value === i + 1 ? "default" : "outline"}
            aria-pressed={value === i + 1}
            onClick={() => onChange(i + 1)}
            title={lbl}
          >
            {i + 1}
          </Button>
        ))}
      </div>
    );
  }
  if (q.type === "yes_no") {
    return (
      <div className="flex gap-2">
        {["yes", "no"].map((v) => (
          <Button
            key={v}
            type="button"
            size="sm"
            variant={value === v ? "default" : "outline"}
            aria-pressed={value === v}
            onClick={() => onChange(v)}
            className="capitalize"
          >
            {v}
          </Button>
        ))}
      </div>
    );
  }
  if (q.type === "single_choice" && q.options) {
    return (
      <div className="flex flex-col gap-2">
        {q.options.map((o) => (
          <label key={o} className="flex items-center gap-2 text-base">
            <input
              type="radio"
              name={`q-${q.id}`}
              className="accent-primary"
              checked={value === o}
              onChange={() => onChange(o)}
            />
            {o}
          </label>
        ))}
      </div>
    );
  }
  if (q.type === "multi_choice" && q.options) {
    const arr = Array.isArray(value) ? (value as string[]) : [];
    return (
      <div className="flex flex-col gap-2">
        {q.options.map((o) => (
          <div key={o} className="flex items-center gap-2 text-base">
            <Checkbox
              id={`mc-${q.id}-${o}`}
              checked={arr.includes(o)}
              onCheckedChange={(v) => {
                onChange(v === true ? [...arr, o] : arr.filter((x) => x !== o));
              }}
            />
            <Label htmlFor={`mc-${q.id}-${o}`} className="font-normal">
              {o}
            </Label>
          </div>
        ))}
      </div>
    );
  }
  // The submit API caps `comment` at 4000 chars (anything longer is rejected with a
  // generic "Invalid input"), so enforce it here and show the remaining budget.
  const MAX = 4000;
  const text = (value as string) ?? "";
  return (
    <div>
      <Textarea
        value={text}
        placeholder={q.placeholder}
        maxLength={MAX}
        onChange={(e) => onChange(e.target.value)}
        rows={q.type === "long_text" ? 5 : 3}
      />
      {text.length > MAX * 0.8 && (
        <p className="mt-1 text-right text-[11px] text-muted-foreground">
          {text.length}/{MAX}
        </p>
      )}
    </div>
  );
}
