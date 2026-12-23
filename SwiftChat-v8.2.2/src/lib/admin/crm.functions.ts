/**
 * Super Admin — Cross-Tenant CRM & Sales Control Plane.
 *
 * Governs Leads, Deals Pipeline, Quotes, Invoices, Products Catalog,
 * Public Digital Cards (vCards), Bookings, and Commerce Orders across workspaces.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  requireAdminRead,
  requireAdminWrite,
  resolveWorkspaceNameMap,
  safeAdminQuery,
  workspaceLabel,
} from "./server/operations-shared.server";

export interface CrmLeadItem {
  id: string;
  workspaceId: string;
  workspaceName: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  companyName: string | null;
  status: string;
  rating: string | null;
  score: number | null;
  source: string | null;
  disqualifyReason: string | null;
  createdAt: string;
}

export interface CrmDealItem {
  id: string;
  workspaceId: string;
  workspaceName: string;
  title: string;
  stageName: string | null;
  amount: number;
  currency: string;
  status: string;
  priority: string;
  probability: number | null;
  expectedCloseDate: string | null;
  lossReason: string | null;
  createdAt: string;
}

export interface CrmSalesDocItem {
  id: string;
  kind: "quote" | "invoice";
  workspaceId: string;
  workspaceName: string;
  docNumber: string;
  title: string | null;
  total: number;
  amountPaid: number | null;
  currency: string;
  status: string;
  dueDate: string | null;
  createdAt: string;
}

export interface CrmProductItem {
  id: string;
  workspaceId: string;
  workspaceName: string;
  name: string;
  sku: string | null;
  price: number;
  currency: string;
  status: string;
  isActive: boolean;
  stockQuantity: number | null;
  productType: string | null;
  createdAt: string;
}

export interface CrmVcardItem {
  id: string;
  workspaceId: string;
  workspaceName: string;
  fullName: string;
  slug: string;
  company: string | null;
  isPublic: boolean;
  viewCount: number;
  revokedAt: string | null;
  revokedReason: string | null;
  createdAt: string;
}

export interface CrmAdminOverview {
  kpis: {
    contactsTotal: number;
    leadsTotal: number;
    openPipelineValue: number;
    openDealsCount: number;
    wonDealsCount: number;
    invoicesTotalValue: number;
    quotesCount: number;
    productsCount: number;
    publicVcardsCount: number;
    bookingsCount: number;
    ordersCount: number;
  };
  deals: CrmDealItem[];
  leads: CrmLeadItem[];
  docs: CrmSalesDocItem[];
  products: CrmProductItem[];
  vcards: CrmVcardItem[];
  tableNotices: string[];
}

export const getCrmAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<CrmAdminOverview> => {
    const admin = await requireAdminRead(context.supabase, context.userId);
    const tableNotices: string[] = [];

    const [
      contactsRes,
      bookingsRes,
      ordersRes,
      leadRows,
      dealRows,
      stageRows,
      quoteRows,
      invoiceRows,
      productRows,
      vcardRows,
    ] = await Promise.all([
      admin.from("contacts").select("id", { count: "exact", head: true }).is("deleted_at", null),
      admin.from("booking_appointments").select("id", { count: "exact", head: true }),
      admin.from("commerce_orders").select("id", { count: "exact", head: true }),
      safeAdminQuery<{
        id: string;
        workspace_id: string;
        full_name: string | null;
        first_name: string | null;
        last_name: string | null;
        email: string | null;
        phone: string | null;
        company_name: string | null;
        status: string;
        rating: string | null;
        score: number | null;
        source: string | null;
        disqualify_reason: string | null;
        created_at: string;
      }>(
        "leads",
        () =>
          admin
            .from("leads")
            .select(
              "id, workspace_id, full_name, first_name, last_name, email, phone, company_name, status, rating, score, source, disqualify_reason, created_at",
            )
            .is("deleted_at", null)
            .order("created_at", { ascending: false })
            .limit(200),
        tableNotices,
      ),
      safeAdminQuery<{
        id: string;
        workspace_id: string;
        title: string;
        stage_id: string | null;
        amount: number | null;
        currency: string | null;
        status: string;
        priority: string | null;
        probability: number | null;
        expected_close_date: string | null;
        loss_reason: string | null;
        created_at: string;
      }>(
        "deals",
        () =>
          admin
            .from("deals")
            .select(
              "id, workspace_id, title, stage_id, amount, currency, status, priority, probability, expected_close_date, loss_reason, created_at",
            )
            .is("deleted_at", null)
            .order("created_at", { ascending: false })
            .limit(200),
        tableNotices,
      ),
      safeAdminQuery<{ id: string; name: string }>(
        "deal_stages",
        () => admin.from("deal_stages").select("id, name").limit(300),
        tableNotices,
      ),
      safeAdminQuery<{
        id: string;
        workspace_id: string;
        quote_number: string | null;
        title: string | null;
        total: number | null;
        currency: string | null;
        status: string;
        valid_until: string | null;
        created_at: string;
      }>(
        "quotes",
        () =>
          admin
            .from("quotes")
            .select(
              "id, workspace_id, quote_number, title, total, currency, status, valid_until, created_at",
            )
            .is("deleted_at", null)
            .order("created_at", { ascending: false })
            .limit(150),
        tableNotices,
      ),
      safeAdminQuery<{
        id: string;
        workspace_id: string;
        invoice_number: string | null;
        total: number | null;
        amount_paid: number | null;
        currency: string | null;
        status: string;
        due_date: string | null;
        created_at: string;
      }>(
        "invoices",
        () =>
          admin
            .from("invoices")
            .select(
              "id, workspace_id, invoice_number, total, amount_paid, currency, status, due_date, created_at",
            )
            .is("deleted_at", null)
            .order("created_at", { ascending: false })
            .limit(150),
        tableNotices,
      ),
      safeAdminQuery<{
        id: string;
        workspace_id: string;
        name: string;
        sku: string | null;
        price: number | null;
        currency: string | null;
        status: string;
        is_active: boolean | null;
        stock_quantity: number | null;
        product_type: string | null;
        created_at: string;
      }>(
        "products",
        () =>
          admin
            .from("products")
            .select(
              "id, workspace_id, name, sku, price, currency, status, is_active, stock_quantity, product_type, created_at",
            )
            .is("deleted_at", null)
            .order("created_at", { ascending: false })
            .limit(200),
        tableNotices,
      ),
      safeAdminQuery<{
        id: string;
        workspace_id: string;
        full_name: string | null;
        slug: string;
        company: string | null;
        is_public: boolean | null;
        view_count: number | null;
        revoked_at: string | null;
        revoked_reason: string | null;
        created_at: string;
      }>(
        "vcards",
        () =>
          admin
            .from("vcards")
            .select(
              "id, workspace_id, full_name, slug, company, is_public, view_count, revoked_at, revoked_reason, created_at",
            )
            .order("created_at", { ascending: false })
            .limit(150),
        tableNotices,
      ),
    ]);

    const wsMap = await resolveWorkspaceNameMap(
      admin,
      [
        ...leadRows.map((r) => r.workspace_id),
        ...dealRows.map((r) => r.workspace_id),
        ...quoteRows.map((r) => r.workspace_id),
        ...invoiceRows.map((r) => r.workspace_id),
        ...productRows.map((r) => r.workspace_id),
        ...vcardRows.map((r) => r.workspace_id),
      ],
      tableNotices,
    );

    const stageMap = new Map(stageRows.map((s) => [s.id, s.name]));

    const leads: CrmLeadItem[] = leadRows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      workspaceName: workspaceLabel(wsMap, r.workspace_id),
      fullName:
        r.full_name ||
        [r.first_name, r.last_name].filter(Boolean).join(" ") ||
        r.email ||
        r.company_name ||
        "Unnamed lead",
      email: r.email,
      phone: r.phone,
      companyName: r.company_name,
      status: r.status,
      rating: r.rating,
      score: r.score,
      source: r.source,
      disqualifyReason: r.disqualify_reason,
      createdAt: r.created_at,
    }));

    const deals: CrmDealItem[] = dealRows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      workspaceName: workspaceLabel(wsMap, r.workspace_id),
      title: r.title,
      stageName: r.stage_id ? (stageMap.get(r.stage_id) ?? null) : null,
      amount: Number(r.amount ?? 0),
      currency: r.currency || "USD",
      status: r.status,
      priority: r.priority || "normal",
      probability: r.probability,
      expectedCloseDate: r.expected_close_date,
      lossReason: r.loss_reason,
      createdAt: r.created_at,
    }));

    const docs: CrmSalesDocItem[] = [
      ...invoiceRows.map((r) => ({
        id: r.id,
        kind: "invoice" as const,
        workspaceId: r.workspace_id,
        workspaceName: workspaceLabel(wsMap, r.workspace_id),
        docNumber: r.invoice_number || `INV-${r.id.slice(0, 6)}`,
        title: null,
        total: Number(r.total ?? 0),
        amountPaid: r.amount_paid != null ? Number(r.amount_paid) : null,
        currency: r.currency || "USD",
        status: r.status,
        dueDate: r.due_date,
        createdAt: r.created_at,
      })),
      ...quoteRows.map((r) => ({
        id: r.id,
        kind: "quote" as const,
        workspaceId: r.workspace_id,
        workspaceName: workspaceLabel(wsMap, r.workspace_id),
        docNumber: r.quote_number || `QTE-${r.id.slice(0, 6)}`,
        title: r.title,
        total: Number(r.total ?? 0),
        amountPaid: null,
        currency: r.currency || "USD",
        status: r.status,
        dueDate: r.valid_until,
        createdAt: r.created_at,
      })),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const products: CrmProductItem[] = productRows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      workspaceName: workspaceLabel(wsMap, r.workspace_id),
      name: r.name,
      sku: r.sku,
      price: Number(r.price ?? 0),
      currency: r.currency || "USD",
      status: r.status,
      isActive: r.is_active !== false && r.status === "active",
      stockQuantity: r.stock_quantity,
      productType: r.product_type,
      createdAt: r.created_at,
    }));

    const vcards: CrmVcardItem[] = vcardRows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      workspaceName: workspaceLabel(wsMap, r.workspace_id),
      fullName: r.full_name || r.slug,
      slug: r.slug,
      company: r.company,
      isPublic: Boolean(r.is_public),
      viewCount: Number(r.view_count ?? 0),
      revokedAt: r.revoked_at,
      revokedReason: r.revoked_reason,
      createdAt: r.created_at,
    }));

    const openDeals = deals.filter((d) => d.status === "open");
    const openPipelineValue = openDeals.reduce((sum, d) => sum + d.amount, 0);
    const invoicesTotalValue = invoiceRows.reduce((sum, r) => sum + Number(r.total ?? 0), 0);

    return {
      kpis: {
        contactsTotal: contactsRes.count ?? 0,
        leadsTotal: leads.length,
        openPipelineValue,
        openDealsCount: openDeals.length,
        wonDealsCount: deals.filter((d) => d.status === "won").length,
        invoicesTotalValue,
        quotesCount: quoteRows.length,
        productsCount: products.length,
        publicVcardsCount: vcards.filter((v) => v.isPublic && !v.revokedAt).length,
        bookingsCount: bookingsRes.count ?? 0,
        ordersCount: ordersRes.count ?? 0,
      },
      deals,
      leads,
      docs,
      products,
      vcards,
      tableNotices,
    };
  });

export const mutateCrmRecordAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v: unknown) =>
    z
      .object({
        entity: z.enum(["lead", "deal", "invoice", "quote", "product", "vcard"]),
        id: z.string().uuid(),
        action: z.string().min(1).max(40),
        reason: z.string().max(300).optional(),
      })
      .parse(v),
  )
  .handler(async ({ data, context }) => {
    const admin = await requireAdminWrite(context.supabase, context.userId);
    const now = new Date().toISOString();

    if (data.entity === "lead") {
      const patch =
        data.action === "qualify"
          ? {
              status: "qualified",
              qualified_at: now,
              disqualified_at: null,
              disqualify_reason: null,
            }
          : data.action === "disqualify"
            ? {
                status: "unqualified",
                disqualified_at: now,
                disqualify_reason: data.reason || "Disqualified by Super Admin",
              }
            : { status: "new", disqualified_at: null, disqualify_reason: null };
      const { error } = await admin
        .from("leads")
        .update({ ...patch, updated_at: now })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    if (data.entity === "deal") {
      const patch =
        data.action === "won"
          ? { status: "won", actual_close_date: now.slice(0, 10) }
          : data.action === "lost"
            ? { status: "lost", loss_reason: data.reason || "Closed by Super Admin" }
            : { status: "open", loss_reason: null };
      const { error } = await admin
        .from("deals")
        .update({ ...patch, updated_at: now })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    if (data.entity === "invoice") {
      const patch =
        data.action === "void"
          ? { status: "void", voided_at: now }
          : data.action === "paid"
            ? { status: "paid", paid_at: now }
            : { status: "sent", voided_at: null };
      const { error } = await admin
        .from("invoices")
        .update({ ...patch, updated_at: now })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    if (data.entity === "quote") {
      const patch =
        data.action === "accept"
          ? { status: "accepted", accepted_at: now }
          : data.action === "reject"
            ? { status: "rejected", rejected_at: now }
            : { status: "expired" };
      const { error } = await admin
        .from("quotes")
        .update({ ...patch, updated_at: now })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    if (data.entity === "product") {
      const active = data.action === "activate";
      const { error } = await admin
        .from("products")
        .update({ status: active ? "active" : "inactive", is_active: active, updated_at: now })
        .eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true };
    }

    // vcard
    const revoke = data.action === "revoke";
    const { error } = await admin
      .from("vcards")
      .update(
        revoke
          ? {
              is_public: false,
              revoked_at: now,
              revoked_by: context.userId,
              revoked_reason: data.reason || "Revoked by Super Admin",
              updated_at: now,
            }
          : {
              is_public: true,
              revoked_at: null,
              revoked_by: null,
              revoked_reason: null,
              updated_at: now,
            },
      )
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
