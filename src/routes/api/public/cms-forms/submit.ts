/**
 * Receives a plain HTML POST from a lead-form widget rendered by
 * render.ts's renderColumn() (form_text/form_email/form_textarea/
 * form_select/form_checkbox/form_radio widgets, wrapped in a real <form>
 * only once that fix landed — round 5). Pages are served as static,
 * unhydrated HTML (see cms-pages/$.ts), so this has to work with zero
 * client JS: a native form POST, a redirect back, nothing else.
 *
 * Uses the admin client (same convention as cms-scheduled-publish.ts and
 * cms-media/$.ts) because there is no logged-in workspace member on the
 * public side of a lead form — the insert is necessarily unauthenticated,
 * which is exactly why cms_form_submissions has no public INSERT policy
 * at all; this route is the only writer.
 *
 * Rate-limited per (IP, page) using the same in-memory limiter the public
 * chat widget already uses (checkWidgetRate) — not a new scheme — since an
 * unauthenticated POST endpoint with no CAPTCHA is an easy spam target.
 */
import { createFileRoute } from "@tanstack/react-router";
import { checkWidgetRate } from "@/lib/widget/widget-runtime.server";

export const Route = createFileRoute("/api/public/cms-forms/submit")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const redirectTo = (status: number, extra?: string) => {
          const referer = request.headers.get("referer");
          let location = "/";
          if (referer) {
            try {
              const url = new URL(referer);
              url.searchParams.set(extra ?? "submitted", "1");
              location = url.toString();
            } catch {
              location = "/";
            }
          }
          return new Response(null, { status, headers: { Location: location } });
        };

        let form: FormData;
        try {
          form = await request.formData();
        } catch {
          return new Response("Invalid form submission", { status: 400 });
        }

        const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
        const pageIdForRateLimit = String(form.get("page_id") ?? "");
        if (!checkWidgetRate(`cms-form:${ip}:${pageIdForRateLimit}`, 10)) {
          return new Response("Too many submissions — try again in a minute.", { status: 429 });
        }

        // Honeypot — a real visitor never fills a visually-hidden field.
        if (String(form.get("_hp") ?? "").trim() !== "") {
          return redirectTo(303);
        }

        const pageId = String(form.get("page_id") ?? "").trim();
        if (!pageId) {
          return new Response("Missing page_id", { status: 400 });
        }

        const data: Record<string, string> = {};
        for (const [key, value] of form.entries()) {
          if (key === "page_id" || key === "_hp") continue;
          data[key] = String(value);
        }
        if (Object.keys(data).length === 0) {
          return new Response("Empty submission", { status: 400 });
        }

        const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");

        const { data: page, error: pageError } = await supabaseAdmin
          .from("cms_pages")
          .select("id, workspace_id")
          .eq("id", pageId)
          .maybeSingle();
        if (pageError || !page) {
          return new Response("Unknown page", { status: 404 });
        }

        const { error: insertError } = await supabaseAdmin.from("cms_form_submissions").insert({
          workspace_id: page.workspace_id,
          page_id: page.id,
          data,
          ip_address: request.headers.get("x-forwarded-for") ?? null,
          user_agent: request.headers.get("user-agent") ?? null,
        });
        if (insertError) {
          return new Response("Could not save submission", { status: 500 });
        }

        const { emitCmsWebhookEvent } = await import("@/features/cms/reference/webhook-model");
        await emitCmsWebhookEvent(supabaseAdmin, page.workspace_id, "cms.form.submitted", { pageId: page.id, data });

        return redirectTo(303);
      },
    },
  },
});
