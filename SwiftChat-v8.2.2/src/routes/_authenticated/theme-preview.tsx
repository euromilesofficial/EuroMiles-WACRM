import { createFileRoute } from "@tanstack/react-router";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/theme-preview")({
  head: () => ({
    meta: [
      { title: "Theme Preview" },
      { name: "description", content: "Visual audit of input, border, and surface tokens." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ThemePreview,
});

const TOKENS = [
  { name: "--background", cls: "bg-background text-foreground" },
  { name: "--card", cls: "bg-card text-card-foreground" },
  { name: "--popover", cls: "bg-popover text-popover-foreground" },
  { name: "--muted", cls: "bg-muted text-muted-foreground" },
  { name: "--accent", cls: "bg-accent text-accent-foreground" },
  { name: "--primary", cls: "bg-primary text-primary-foreground" },
  { name: "--secondary", cls: "bg-secondary text-secondary-foreground" },
  { name: "--sidebar", cls: "bg-sidebar text-sidebar-foreground" },
];

const BORDERS = [
  { name: "--border", cls: "border-border" },
  { name: "--border-strong", cls: "border-border-strong" },
  { name: "--input", cls: "border-input" },
  { name: "--ring", cls: "border-ring" },
  { name: "--primary", cls: "border-primary" },
];

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

function ThemePreview() {
  const { t: tx } = useTranslation("features");
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">{tx("themePreview.themePreview")}</h1>
        <p className="text-base text-muted-foreground">
          {tx("themePreview.validate")} <code className="text-xs">{tx("themePreview.input")}</code>,{" "}
          <code className="text-xs">{tx("themePreview.border")}</code>
          {tx("themePreview.andSurfaceTokensAcrossThe")}
        </p>
      </div>

      <Section
        title={tx("themePreview.surfaceTokens")}
        description={tx("themePreview.backgroundsPairedWithTheirForeground")}
      >
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {TOKENS.map((t) => (
            <div
              key={t.name}
              className={`rounded-control border border-border p-4 text-base ${t.cls}`}
            >
              <div className="font-medium">{t.name}</div>
              <div className="opacity-70">{tx("themePreview.aaTextSample")}</div>
            </div>
          ))}
        </div>
      </Section>

      <Section
        title={tx("themePreview.borderTokens")}
        description={tx("themePreview.borderSwatchesOnCardMuted")}
      >
        {(["bg-background", "bg-card", "bg-muted"] as const).map((surface) => (
          <div
            key={surface}
            className={`grid grid-cols-2 gap-3 rounded-control p-3 md:grid-cols-5 ${surface}`}
          >
            {BORDERS.map((b) => (
              <div key={b.name} className={`rounded-control border-2 p-3 text-xs ${b.cls}`}>
                <div className="font-mono">{b.name}</div>
                <div className="text-muted-foreground">{tx("themePreview.on", { surface })}</div>
              </div>
            ))}
          </div>
        ))}
      </Section>

      <Section
        title={tx("themePreview.formControls")}
        description={tx("themePreview.everyFieldUsesBorderInput")}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="tp-name">{tx("themePreview.fullName")}</Label>
            <Input id="tp-name" placeholder={tx("themePreview.janeDoe")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="tp-email">{tx("themePreview.email")}</Label>
            <Input id="tp-email" type="email" placeholder="jane@example.com" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="tp-disabled">{tx("themePreview.disabled")}</Label>
            <Input id="tp-disabled" disabled defaultValue="Read-only value" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="tp-select">{tx("themePreview.select")}</Label>
            <Select>
              <SelectTrigger id="tp-select">
                <SelectValue placeholder={tx("themePreview.chooseAnOption")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="a">{tx("themePreview.optionA")}</SelectItem>
                <SelectItem value="b">{tx("themePreview.optionB")}</SelectItem>
                <SelectItem value="c">{tx("themePreview.optionC")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="tp-textarea">{tx("themePreview.message")}</Label>
            <Textarea
              id="tp-textarea"
              placeholder={tx("themePreview.longFormTextSample")}
              rows={4}
            />
          </div>
        </div>

        <Separator />

        <div className="flex flex-wrap items-center gap-6">
          <label className="flex items-center gap-2 text-base">
            <Checkbox defaultChecked /> {tx("themePreview.checkbox")}
          </label>
          <label className="flex items-center gap-2 text-base">
            <Switch defaultChecked /> {tx("themePreview.switch")}
          </label>
          <RadioGroup defaultValue="one" className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-base">
              <RadioGroupItem value="one" /> {tx("themePreview.one")}
            </label>
            <label className="flex items-center gap-2 text-base">
              <RadioGroupItem value="two" /> {tx("themePreview.two")}
            </label>
          </RadioGroup>
        </div>
      </Section>

      <Section title={tx("themePreview.buttons")}>
        <div className="flex flex-wrap gap-3">
          <Button>{tx("themePreview.primary")}</Button>
          <Button variant="secondary">{tx("themePreview.secondary")}</Button>
          <Button variant="outline">{tx("themePreview.outline")}</Button>
          <Button variant="ghost">{tx("themePreview.ghost")}</Button>
          <Button variant="destructive">{tx("themePreview.destructive")}</Button>
          <Button variant="link">{tx("themePreview.link")}</Button>
          <Button disabled>{tx("themePreview.disabled")}</Button>
        </div>
      </Section>

      <Section
        title={tx("themePreview.elevationSurfaces")}
        description={tx("themePreview.layeredCardsUsingBorderSurface")}
      >
        <div className="grid gap-3 md:grid-cols-4">
          {[0, 1, 2, 3].map((n) => (
            <div key={n} className={`elevation-${n} rounded-control p-4 text-base`}>
              <div className="font-medium">{tx("themePreview.elevation", { n })}</div>
              <div className="text-muted-foreground">{tx("themePreview.nestedSurfaceSample")}</div>
              <Input className="mt-3" placeholder={tx("themePreview.nestedInput")} />
            </div>
          ))}
        </div>
      </Section>

      <Section
        title={tx("themePreview.dataTable")}
        description={tx("themePreview.verifiesRowDividersUseBorder")}
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{tx("themePreview.name")}</TableHead>
              <TableHead>{tx("themePreview.status")}</TableHead>
              <TableHead>{tx("themePreview.plan")}</TableHead>
              <TableHead className="text-right">{tx("themePreview.mrr")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[
              { n: "Acme Inc.", s: "active", p: "Pro", m: "$1,200" },
              { n: "Globex", s: "trial", p: "Starter", m: "$0" },
              { n: "Umbrella", s: "paused", p: "Enterprise", m: "$8,400" },
            ].map((r) => (
              <TableRow key={r.n}>
                <TableCell>{r.n}</TableCell>
                <TableCell>
                  <Badge variant="secondary">{r.s}</Badge>
                </TableCell>
                <TableCell>{r.p}</TableCell>
                <TableCell className="text-right">{r.m}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>
    </div>
  );
}
