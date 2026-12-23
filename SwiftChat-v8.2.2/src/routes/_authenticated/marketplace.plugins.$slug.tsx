import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getPluginBySlug,
  uninstallPlugin,
  reviewPlugin,
  listMyInstalledPlugins,
  hasPluginLicense,
} from "@/lib/plugins/plugins.functions";
import { AppTopbar } from "@/components/app/app-topbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Star, Package, ExternalLink, Shield, CheckCircle2, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { BuyNowButton } from "@/components/app/marketplace/buy-now-button";
import { capturePluginPayPalOrder as capturePayPal } from "@/lib/marketplace/plugin-checkout.functions";
import { useEffect } from "react";
import { useZonedDateFormatter } from "@/hooks/use-timezone";
import { pluginManager } from "@/lib/plugins/manager";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/marketplace/plugins/$slug")({
  staticData: { breadcrumb: "Plugin Details" },
  component: PluginDetail,
});

function PluginDetail() {
  const { t } = useTranslation("features");
  const { slug } = useParams({ from: "/_authenticated/marketplace/plugins/$slug" });
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["plugin", slug],
    queryFn: () => getPluginBySlug({ data: { slug } }),
  });
  const { data: installed } = useQuery({
    queryKey: ["plugin-installed"],
    queryFn: () => listMyInstalledPlugins({}),
  });
  const pluginId = data?.plugin?.id as string | undefined;
  const { data: license } = useQuery({
    queryKey: ["plugin-license", pluginId],
    enabled: Boolean(pluginId),
    queryFn: () => hasPluginLicense({ data: { pluginId: pluginId! } }),
  });
  const formatZoned = useZonedDateFormatter();
  const install = useMutation({
    mutationFn: (pluginId: string) => pluginManager.install(pluginId),
    onSuccess: () => {
      toast.success(t("pluginDetail.toastPluginInstalled"));
      qc.invalidateQueries({ queryKey: ["plugin-installed"] });
      qc.invalidateQueries({ queryKey: ["installed-plugin-slugs"] });
    },
    onError: (e: any) => toast.error(e.message ?? "Install failed"),
  });
  const uninstall = useMutation({
    mutationFn: (pluginId: string) => uninstallPlugin({ data: { pluginId } }),
    onSuccess: () => {
      toast.success(t("pluginDetail.toastPluginRemoved"));
      qc.invalidateQueries({ queryKey: ["plugin-installed"] });
      qc.invalidateQueries({ queryKey: ["installed-plugin-slugs"] });
    },
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") === "success") {
      toast.success(t("pluginDetail.toastPaymentReceivedYourLicenseIs"));
      qc.invalidateQueries({ queryKey: ["plugin-installed"] });
      qc.invalidateQueries({ queryKey: ["installed-plugin-slugs"] });
      qc.invalidateQueries({ queryKey: ["plugin-license"] });
    } else if (params.get("checkout") === "paypal" && params.get("token")) {
      // Back from PayPal: capture the approved order, then the license exists.
      const orderId = params.get("token")!;
      window.history.replaceState(null, "", window.location.pathname);
      toast.promise(capturePayPal({ data: { orderId } }), {
        loading: "Confirming your PayPal payment…",
        success: () => {
          qc.invalidateQueries({ queryKey: ["plugin-license"] });
          qc.invalidateQueries({ queryKey: ["plugin-installed"] });
          qc.invalidateQueries({ queryKey: ["installed-plugin-slugs"] });
          return "Payment received. Your license is active — press Install plugin.";
        },
        error: (e: unknown) => (e as Error)?.message ?? "Could not confirm the PayPal payment.",
      });
    } else if (params.get("checkout") === "cancelled") {
      toast.info(t("pluginDetail.toastCheckoutCancelled"));
    }
  }, [qc]);

  if (isLoading || !data)
    return <div className="p-6 text-muted-foreground">{t("pluginDetail.loading")}</div>;
  const { plugin, versions, reviews } = data;
  const latest = versions[0];
  const runnableRelease = versions.find((version) => version.is_stable && version.entry_url);
  const installation = (installed?.installations ?? []).find(
    (item) => item.plugin_id === plugin.id,
  );
  const isInstalled = Boolean(
    installation?.status === "active" && installation.version_id && runnableRelease,
  );

  return (
    <>
      <AppTopbar
        title={
          <span className="flex items-center gap-2">
            <Button asChild variant="ghost" size="icon" className="h-8 w-8 rounded-full">
              <Link to="/marketplace/plugins" aria-label={t("pluginDetail.backToMarketplace")}>
                <ArrowLeft className="size-4" />
              </Link>
            </Button>
            {plugin.name}
          </span>
        }
        subtitle={plugin.tagline}
      />
      <main className="container mx-auto max-w-6xl p-6 space-y-6">
        <Card>
          <CardContent className="p-6 flex flex-col md:flex-row gap-6">
            {plugin.icon_url ? (
              <img src={plugin.icon_url} alt="" className="size-24 rounded-control object-cover" />
            ) : (
              <div className="size-24 rounded-control bg-muted flex items-center justify-center">
                <Package className="size-10" />
              </div>
            )}
            <div className="flex-1 space-y-3">
              <div>
                <h1 className="font-display text-2xl font-semibold">{plugin.name}</h1>
                {plugin.tagline && (
                  <p className="mt-0.5 text-base text-muted-foreground">{plugin.tagline}</p>
                )}
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("pluginDetail.by")} {plugin.publisher_name ?? "Community"} · v
                  {latest?.version ?? "—"} · {plugin.install_count.toLocaleString()}{" "}
                  {t("pluginDetail.installs")}
                </p>
              </div>
              <div className="flex items-center gap-3">
                {plugin.is_verified && (
                  <Badge variant="secondary">
                    <Shield className="size-3 " />
                    {t("pluginDetail.verified")}
                  </Badge>
                )}
                <div className="flex items-center gap-1 text-amber-500">
                  <Star className="size-4 fill-current" />
                  <span className="text-base font-semibold">
                    {Number(plugin.rating_avg ?? 0).toFixed(1)}
                  </span>
                  <span className="text-muted-foreground text-base">
                    {t("pluginDetail.reviews", { rating_count: plugin.rating_count })}
                  </span>
                </div>
                <Badge variant="outline" className="capitalize">
                  {plugin.pricing_model.replace("_", " ")}
                  {plugin.price_cents > 0 ? ` · $${(plugin.price_cents / 100).toFixed(2)}` : ""}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!license?.licensed && (
                  <BuyNowButton
                    pluginId={plugin.id}
                    priceCents={plugin.price_cents}
                    currency={plugin.currency}
                    pricingModel={plugin.pricing_model}
                    disabled={!runnableRelease}
                    disabledReason={
                      runnableRelease ? undefined : "This plugin has no runnable release yet."
                    }
                    onFreeGranted={() => {
                      qc.invalidateQueries({ queryKey: ["plugin-installed"] });
                      qc.invalidateQueries({ queryKey: ["installed-plugin-slugs"] });
                      qc.invalidateQueries({ queryKey: ["plugin-license"] });
                    }}
                  />
                )}
                {isInstalled ? (
                  <Button
                    variant="outline"
                    onClick={() => uninstall.mutate(plugin.id)}
                    disabled={uninstall.isPending}
                  >
                    <CheckCircle2 className="size-4 mr-2 text-green-500" />{" "}
                    {t("pluginDetail.installedRemove")}
                  </Button>
                ) : installation ? (
                  <Button
                    variant="outline"
                    onClick={() => uninstall.mutate(plugin.id)}
                    disabled={uninstall.isPending}
                  >
                    {t("pluginDetail.removeIncompleteInstall")}
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    onClick={() => install.mutate(plugin.id)}
                    disabled={install.isPending || !runnableRelease || !license?.licensed}
                    title={
                      license && !license.licensed
                        ? plugin.price_cents > 0
                          ? "Buy a license first"
                          : "Press Get for free first"
                        : undefined
                    }
                  >
                    {install.isPending ? "Installing" : "Install plugin"}
                  </Button>
                )}

                {plugin.homepage_url && (
                  <a href={plugin.homepage_url} target="_blank" rel="noreferrer">
                    <Button variant="ghost">
                      <ExternalLink className="size-4 mr-2" />
                      {t("pluginDetail.website")}
                    </Button>
                  </a>
                )}
              </div>
              {isInstalled && (
                <div className="flex flex-wrap items-center gap-2 rounded-control border border-success/30 bg-success/10 px-3 py-2 text-sm">
                  <CheckCircle2 className="size-4 text-success" />
                  <span>
                    Active in this workspace since{" "}
                    {installation?.installed_at
                      ? formatZoned(new Date(installation.installed_at), { dateStyle: "medium" })
                      : "today"}
                    .
                  </span>
                  <Link
                    to="/settings/plugin-management"
                    className="font-medium text-primary hover:underline"
                  >
                    Manage in Plugin Management →
                  </Link>
                </div>
              )}
              {!runnableRelease && (
                <p className="text-base text-amber-700 dark:text-amber-400" role="status">
                  {t("pluginDetail.thisListingHasNoRunnable")}
                </p>
              )}
              {installation && !isInstalled && (
                <p className="text-base text-amber-700 dark:text-amber-400">
                  {t("pluginDetail.aPreviousInstallRecordExists")}
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {Array.isArray((plugin as any).screenshots) && (plugin as any).screenshots.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>{t("pluginDetail.screenshots")}</CardTitle>
            </CardHeader>
            <CardContent>
              <ScrollArea orientation="horizontal" type="hover" className="w-full">
                <div className="flex w-max gap-3 pb-2">
                  {((plugin as any).screenshots as string[]).map((src, i) => (
                    <a key={i} href={src} target="_blank" rel="noreferrer" className="shrink-0">
                      <img
                        src={src}
                        alt={`${plugin.name} screenshot ${i + 1}`}
                        className="h-56 rounded-control border object-cover hover:opacity-90 transition-opacity"
                      />
                    </a>
                  ))}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>{t("pluginDetail.aboutThisPlugin")}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap text-base">{plugin.description ?? "—"}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("pluginDetail.requestedPermissions")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5">
              {(latest?.permissions ?? []).length === 0 ? (
                <p className="text-base text-muted-foreground">
                  {t("pluginDetail.noSpecialPermissionsRequired")}
                </p>
              ) : (
                (latest?.permissions ?? []).map((p: string) => (
                  <div key={p} className="flex items-center gap-2 text-base">
                    <Shield className="size-3.5 text-muted-foreground" />
                    {p}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>
              {t("pluginDetail.guideTitle", { defaultValue: "How to get started" })}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="grid gap-4 md:grid-cols-4">
              {[
                {
                  done: Boolean(installation),
                  title: plugin.price_cents > 0 ? "Buy or install" : "Install",
                  body:
                    plugin.price_cents > 0
                      ? "Buy a license, then press Install plugin. Free plans install directly."
                      : "Press Install plugin. It is added to this workspace only.",
                },
                {
                  done: isInstalled,
                  title: "Review permissions",
                  body: "Check the requested permissions above. The plugin can only use what is listed.",
                },
                {
                  done: false,
                  title: "Configure",
                  body: "Open Plugin Management to enable it, set its options and choose who can use it.",
                  link: true,
                },
                {
                  done: false,
                  title: "Use and review",
                  body: "Use it in the app, then leave a review below to help other workspaces.",
                },
              ].map((step, i) => (
                <li key={step.title} className="flex gap-3">
                  <span
                    className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-semibold ${
                      step.done ? "bg-success/15 text-success" : "bg-(--brand-soft) text-primary"
                    }`}
                  >
                    {step.done ? <CheckCircle2 className="size-4" /> : i + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="font-medium">{step.title}</p>
                    <p className="mt-0.5 text-sm text-muted-foreground">{step.body}</p>
                    {step.link && (
                      <Link
                        to="/settings/plugin-management"
                        className="mt-1 inline-block text-sm text-primary hover:underline"
                      >
                        Plugin Management →
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </ol>
            {!runnableRelease && (
              <p className="mt-4 rounded-control border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning">
                Install is not possible yet: the publisher has not released a stable version.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("pluginDetail.details", { defaultValue: "Details" })}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-base md:grid-cols-4">
              {(
                [
                  ["Category", (plugin as any).category],
                  ["Publisher", plugin.publisher_name ?? "Community"],
                  ["Latest version", latest ? `v${latest.version}` : "—"],
                  [
                    "Last updated",
                    (plugin as any).updated_at
                      ? formatZoned(new Date((plugin as any).updated_at), { dateStyle: "medium" })
                      : "—",
                  ],
                  ["Installs", plugin.install_count.toLocaleString()],
                  [
                    "Pricing",
                    plugin.price_cents > 0
                      ? `$${(plugin.price_cents / 100).toFixed(2)} ·${plugin.pricing_model.replace("_", " ")}`
                      : "Free",
                  ],
                  [
                    "Released",
                    (plugin as any).created_at
                      ? formatZoned(new Date((plugin as any).created_at), { dateStyle: "medium" })
                      : "—",
                  ],
                  ["Source", (plugin as any).repo_url ? "Repository" : "—"],
                ] as Array<[string, string]>
              ).map(([k, v]) => (
                <div key={k} className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className="truncate font-medium capitalize">
                    {k === "Source" && (plugin as any).repo_url ? (
                      <a
                        href={(plugin as any).repo_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary hover:underline"
                      >
                        {v}
                      </a>
                    ) : (
                      v || "—"
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            {Array.isArray((plugin as any).tags) && (plugin as any).tags.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {((plugin as any).tags as string[]).map((tag) => (
                  <Badge key={tag} variant="secondary" className="font-normal">
                    #{tag}
                  </Badge>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("pluginDetail.versions")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {versions.length === 0 && (
              <p className="text-base text-muted-foreground">
                {t("pluginDetail.noVersions", {
                  defaultValue: "No releases published yet.",
                })}
              </p>
            )}
            {versions.map((v: any) => (
              <div
                key={v.id}
                className="flex items-start justify-between border-b pb-3 last:border-0 last:pb-0"
              >
                <div>
                  <div className="font-medium">
                    v{v.version}
                    {!v.is_stable && (
                      <Badge variant="outline" className="ml-2">
                        {t("pluginDetail.beta")}
                      </Badge>
                    )}
                  </div>
                  <p className="text-base text-muted-foreground whitespace-pre-wrap mt-1">
                    {v.changelog ?? "—"}
                  </p>
                </div>
                <span className="text-xs text-muted-foreground">
                  {formatZoned(new Date(v.published_at), { dateStyle: "medium" })}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <ReviewSection
          pluginId={plugin.id}
          reviews={reviews}
          onReviewed={() => qc.invalidateQueries({ queryKey: ["plugin", slug] })}
        />
      </main>
    </>
  );
}

function ReviewSection({
  pluginId,
  reviews,
  onReviewed,
}: {
  pluginId: string;
  reviews: any[];
  onReviewed: () => void;
}) {
  const { t } = useTranslation("features");
  const formatZoned = useZonedDateFormatter();
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const submit = useMutation({
    mutationFn: () =>
      reviewPlugin({
        data: { pluginId, rating, title: title || undefined, body: body || undefined },
      }),
    onSuccess: () => {
      toast.success(t("reviewSection.toastReviewPosted"));
      setTitle("");
      setBody("");
      onReviewed();
    },
    onError: (e: any) => toast.error(e.message ?? "Failed to post review"),
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("reviewSection.reviews")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="border rounded-control p-4 space-y-3">
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} onClick={() => setRating(n)} aria-label={`${n} stars`}>
                <Star
                  className={`size-6 ${n <= rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground"}`}
                />
              </button>
            ))}
          </div>
          <Input
            placeholder={t("reviewSection.titleOptional")}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <Textarea
            placeholder={t("reviewSection.shareYourExperience")}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <Button onClick={() => submit.mutate()} disabled={submit.isPending}>
            {t("reviewSection.postReview")}
          </Button>
        </div>
        {reviews.length === 0 ? (
          <p className="text-base text-muted-foreground">{t("reviewSection.beTheFirstToReview")}</p>
        ) : (
          reviews.map((r: any) => (
            <div key={r.id} className="border-b pb-3 last:border-0">
              <div className="flex items-center gap-2">
                <div className="flex text-amber-500">
                  {Array.from({ length: r.rating }).map((_, i) => (
                    <Star key={i} className="size-3.5 fill-current" />
                  ))}
                </div>
                {r.title && <span className="font-semibold text-base">{r.title}</span>}
                <span className="text-xs text-muted-foreground ml-auto">
                  {formatZoned(new Date(r.created_at), { dateStyle: "medium" })}
                </span>
              </div>
              {r.body && <p className="text-base text-muted-foreground mt-1">{r.body}</p>}
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
