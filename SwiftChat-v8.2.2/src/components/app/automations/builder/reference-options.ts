import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { readActiveWorkspaceId } from "@/lib/tenant/active-tenant";
import { sbAny } from "@/lib/supabase/untyped";

export type RefOption = { value: string; label: string; platform?: string };

/** Reference kinds that resolve to workspace picker options (and human-readable canvas labels). */
export const PICKER_KINDS = new Set([
  "contact",
  "wa_template",
  "campaign",
  "deal",
  "channel",
  "user",
  "pipeline",
  "stage",
  "team",
  "department",
  "ai_provider",
  "chatbot",
  "workflow",
  "booking_event_type",
  "drip_sequence",
  "segment",
  "contact_list",
  "social_channel",
  "social_post",
  "social_library_item",
  "order",
  "invoice",
  "project",
  "csat_survey",
]);

/** Dynamic merge-expression defaults commonly bound to workflow reference fields. */
export const REFERENCE_VARIABLE_HINTS: Record<string, string[]> = {
  contact: ["{{contact.id}}"],
  conversation: ["{{conversation.id}}"],
  deal: ["{{deal.id}}"],
  user: ["{{deal.owner}}", "{{actor.userId}}"],
  campaign: ["{{campaign.id}}"],
  drip_sequence: ["{{sequence_id}}"],
  contact_list: ["{{list_id}}"],
  social_channel: ["{{channel_id}}"],
  social_post: ["{{post_id}}"],
  order: ["{{order.id}}"],
  invoice: ["{{invoice.id}}"],
  project: ["{{project.id}}"],
};

/**
 * Loads human-readable `{ value, label }` options for a workflow reference kind
 * from the active workspace. Returns null for kinds without a dedicated picker.
 */
export async function loadReferenceOptions(
  kind: string,
  workspaceId: string,
): Promise<RefOption[] | null> {
  if (!workspaceId || !PICKER_KINDS.has(kind)) return null;
  const db = sbAny(supabase);
  const byName = (rows: { id: string; label: string }[]) =>
    rows.map((r) => ({ value: r.id, label: r.label || r.id }));

  switch (kind) {
    case "contact": {
      const { data } = await db
        .from("contacts")
        .select("id, name, first_name, last_name, phone")
        .eq("workspace_id", workspaceId)
        .order("name")
        .limit(500);
      return byName(
        (
          (data ?? []) as Array<{
            id: string;
            name?: string | null;
            first_name?: string | null;
            last_name?: string | null;
            phone?: string | null;
          }>
        ).map((c) => ({
          id: c.id,
          label: c.name || [c.first_name, c.last_name].filter(Boolean).join(" ") || c.phone || c.id,
        })),
      );
    }
    case "wa_template": {
      const { data } = await db
        .from("wa_templates")
        .select("id, name, language, status")
        .eq("workspace_id", workspaceId)
        .order("name");
      return ((data ?? []) as Array<{ id: string; name: string; language: string; status: string }>)
        .filter((t) => String(t.status).toUpperCase() === "APPROVED")
        .map((t) => ({ value: t.id, label: `${t.name} (${t.language})` }));
    }
    case "campaign": {
      const { data } = await db
        .from("campaigns")
        .select("id, name")
        .eq("workspace_id", workspaceId)
        .is("archived_at", null)
        .order("created_at", { ascending: false })
        .limit(200);
      return byName(
        ((data ?? []) as Array<{ id: string; name: string }>).map((c) => ({
          id: c.id,
          label: c.name,
        })),
      );
    }
    case "deal": {
      const { data } = await db
        .from("deals")
        .select("id, title")
        .eq("workspace_id", workspaceId)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(200);
      return byName(
        ((data ?? []) as Array<{ id: string; title: string }>).map((d) => ({
          id: d.id,
          label: d.title,
        })),
      );
    }
    case "channel": {
      const { data } = await db
        .from("channel_accounts")
        .select("id, display_name, provider, phone_number")
        .eq("workspace_id", workspaceId)
        .order("created_at");
      return (
        (data ?? []) as Array<{
          id: string;
          display_name?: string | null;
          phone_number?: string | null;
          provider?: string | null;
        }>
      ).map((c) => ({
        value: c.id,
        label: `${c.display_name || c.phone_number || c.id} · ${c.provider ?? ""}`,
      }));
    }
    case "user": {
      const { data: members } = await db
        .from("workspace_members")
        .select("user_id")
        .eq("workspace_id", workspaceId)
        .eq("status", "active");
      const ids = ((members ?? []) as Array<{ user_id: string }>).map((m) => m.user_id);
      if (ids.length === 0) return [];
      const { data: people } = await db
        .from("profiles")
        .select("id, display_name, full_name, email")
        .in("id", ids);
      return (
        (people ?? []) as Array<{
          id: string;
          display_name?: string | null;
          full_name?: string | null;
          email?: string | null;
        }>
      ).map((p) => ({
        value: p.id,
        label: p.display_name || p.full_name || p.email || p.id,
      }));
    }
    case "pipeline": {
      const { data } = await db
        .from("deal_pipelines")
        .select("id, name")
        .eq("workspace_id", workspaceId)
        .is("deleted_at", null)
        .order("position");
      return byName(
        ((data ?? []) as Array<{ id: string; name: string }>).map((p) => ({
          id: p.id,
          label: p.name,
        })),
      );
    }
    case "stage": {
      const { data } = await db
        .from("deal_stages")
        .select("id, name")
        .eq("workspace_id", workspaceId)
        .eq("is_active", true)
        .order("position");
      return byName(
        ((data ?? []) as Array<{ id: string; name: string }>).map((s) => ({
          id: s.id,
          label: s.name,
        })),
      );
    }
    case "team":
    case "department": {
      const { data } = await db
        .from("departments")
        .select("id, name")
        .eq("workspace_id", workspaceId)
        .eq("is_active", true)
        .order("name");
      return byName(
        ((data ?? []) as Array<{ id: string; name: string }>).map((d) => ({
          id: d.id,
          label: d.name,
        })),
      );
    }
    case "ai_provider": {
      const { data } = await db
        .from("ai_providers")
        .select("id, name, kind")
        .eq("workspace_id", workspaceId)
        .eq("enabled", true)
        .order("priority");
      return ((data ?? []) as Array<{ id: string; name: string; kind: string }>).map((p) => ({
        value: p.id,
        label: `${p.name} (${p.kind})`,
      }));
    }
    case "chatbot": {
      const { data } = await db
        .from("chatbots")
        .select("id, name")
        .eq("workspace_id", workspaceId)
        .is("deleted_at", null)
        .order("name");
      return byName(
        ((data ?? []) as Array<{ id: string; name: string }>).map((c) => ({
          id: c.id,
          label: c.name,
        })),
      );
    }
    case "workflow": {
      const { data } = await db
        .from("automations")
        .select("id, name, status")
        .eq("workspace_id", workspaceId)
        .is("archived_at", null)
        .order("name");
      return ((data ?? []) as Array<{ id: string; name: string; status: string }>).map((w) => ({
        value: w.id,
        label: `${w.name} (${w.status})`,
      }));
    }
    case "booking_event_type": {
      const { data } = await db
        .from("booking_event_types")
        .select("id, name, duration_minutes")
        .eq("workspace_id", workspaceId)
        .eq("is_active", true)
        .order("name");
      return ((data ?? []) as Array<{ id: string; name: string; duration_minutes: number }>).map(
        (b) => ({
          value: b.id,
          label: `${b.name} (${b.duration_minutes}m)`,
        }),
      );
    }
    case "drip_sequence": {
      const { data } = await db
        .from("drip_sequences")
        .select("id, name, status")
        .eq("workspace_id", workspaceId)
        .neq("status", "archived")
        .order("name");
      return ((data ?? []) as Array<{ id: string; name: string; status: string }>).map((d) => ({
        value: d.id,
        label: `${d.name} (${d.status})`,
      }));
    }
    case "segment": {
      const { data } = await db
        .from("customer_segments")
        .select("id, name")
        .eq("workspace_id", workspaceId)
        .order("name");
      return byName(
        ((data ?? []) as Array<{ id: string; name: string }>).map((s) => ({
          id: s.id,
          label: s.name,
        })),
      );
    }
    case "contact_list": {
      const { data } = await db
        .from("contact_lists")
        .select("id, name")
        .eq("workspace_id", workspaceId)
        .order("name");
      return byName(
        ((data ?? []) as Array<{ id: string; name: string }>).map((l) => ({
          id: l.id,
          label: l.name,
        })),
      );
    }
    case "social_channel": {
      const { data } = await db
        .from("social_channels")
        .select("id, name, platform, status")
        .eq("workspace_id", workspaceId)
        .order("name");
      return (
        (data ?? []) as Array<{ id: string; name: string; platform: string; status: string }>
      ).map((c) => ({
        value: c.id,
        label: `${c.name} · ${c.platform} (${c.status})`,
        platform: c.platform,
      }));
    }
    case "social_post": {
      const { data } = await db
        .from("social_posts")
        .select("id, caption, status, content_type")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false })
        .limit(100);
      return (
        (data ?? []) as Array<{
          id: string;
          caption: string | null;
          status: string;
          content_type: string;
        }>
      ).map((p) => {
        const snippet = (p.caption ?? "").trim().slice(0, 42) || p.content_type;
        return {
          value: p.id,
          label: `${snippet}${(p.caption ?? "").trim().length > 42 ? "…" : ""} · ${p.status}`,
        };
      });
    }
    case "social_library_item": {
      const { data } = await db
        .from("social_post_library")
        .select("id, name, content_type")
        .eq("workspace_id", workspaceId)
        .order("updated_at", { ascending: false })
        .limit(100);
      return ((data ?? []) as Array<{ id: string; name: string; content_type: string }>).map(
        (item) => ({
          value: item.id,
          label: `${item.name} (${item.content_type})`,
        }),
      );
    }
    case "order": {
      const { data } = await db
        .from("commerce_orders")
        .select("id, order_number, total, currency, status")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false })
        .limit(100);
      return (
        (data ?? []) as Array<{
          id: string;
          order_number: string;
          total: number;
          currency: string;
          status: string;
        }>
      ).map((o) => ({
        value: o.id,
        label: `#${o.order_number} · ${o.total} ${o.currency} (${o.status})`,
      }));
    }
    case "invoice": {
      const { data } = await db
        .from("invoices")
        .select("id, invoice_number, amount_due, currency, status")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false })
        .limit(100);
      return (
        (data ?? []) as Array<{
          id: string;
          invoice_number: string;
          amount_due: number;
          currency: string;
          status: string;
        }>
      ).map((inv) => ({
        value: inv.id,
        label: `${inv.invoice_number} · ${inv.amount_due} ${inv.currency} (${inv.status})`,
      }));
    }
    case "project": {
      const { data } = await db
        .from("pm_projects")
        .select("id, name, status")
        .eq("workspace_id", workspaceId)
        .order("name")
        .limit(100);
      return ((data ?? []) as Array<{ id: string; name: string; status: string }>).map((p) => ({
        value: p.id,
        label: `${p.name} (${p.status})`,
      }));
    }
    case "csat_survey": {
      const { data } = await db
        .from("csat_surveys")
        .select("id, name, channel")
        .eq("workspace_id", workspaceId)
        .order("name")
        .limit(50);
      return ((data ?? []) as Array<{ id: string; name: string; channel: string }>).map((s) => ({
        value: s.id,
        label: `${s.name} (${s.channel})`,
      }));
    }
    default:
      return null;
  }
}

export function useReferenceOptions(kind: string | undefined, enabled = true) {
  const workspaceId = readActiveWorkspaceId() ?? "";
  const validKind = Boolean(kind && PICKER_KINDS.has(kind));
  return useQuery({
    queryKey: ["wf-ref-options", kind, workspaceId],
    queryFn: () => loadReferenceOptions(kind!, workspaceId),
    enabled: enabled && validKind && !!workspaceId,
    staleTime: 60_000,
  });
}
