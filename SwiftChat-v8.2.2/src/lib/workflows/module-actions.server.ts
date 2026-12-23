/**
 * Server-side workflow action executors for Commerce & Billing, Helpdesk & CSAT,
 * Projects & Tasks, and additional Omnichannel messaging providers (TikTok DM,
 * Viber, LINE, WeChat).
 */
import { randomUUID } from "node:crypto";
import { sbAny } from "@/lib/supabase/untyped";

export type ActionExecCtx = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: { from: (table: string) => any };
  workspaceId: string;
  dryRun: boolean;
};

export async function executeUpdateOrderStatus(input: Record<string, unknown>, ctx: ActionExecCtx) {
  const orderId = String(input.order_id ?? "").trim();
  const status = String(input.status ?? "").trim();
  const fulfillment = String(input.fulfillment_status ?? "").trim();
  const trackingNumber = String(input.tracking_number ?? "").trim();
  if (!orderId) throw new Error("Choose an order for this step.");
  if (!status) throw new Error("Choose the target order status.");
  if (ctx.dryRun) {
    return {
      simulated: true,
      order_id: orderId,
      status,
      fulfillment_status: fulfillment || status,
    };
  }

  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { status };
  if (fulfillment) patch.fulfillment_status = fulfillment;
  if (trackingNumber) patch.tracking_number = trackingNumber;
  if (status === "shipped") patch.shipped_at = now;
  else if (status === "delivered") patch.delivered_at = now;
  else if (status === "cancelled") patch.cancelled_at = now;

  const { data, error } = await sbAny(ctx.supabase)
    .from("commerce_orders")
    .update(patch)
    .eq("id", orderId)
    .eq("workspace_id", ctx.workspaceId)
    .select("id, order_number, status, fulfillment_status")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Order not found in this workspace.");
  return data;
}

export async function executeCreatePaymentLink(input: Record<string, unknown>, ctx: ActionExecCtx) {
  const amount = Number(input.amount);
  const currency =
    String(input.currency ?? "USD")
      .trim()
      .toUpperCase() || "USD";
  const description = String(input.description ?? "").trim() || null;
  const contactId = String(input.contact_id ?? "").trim() || null;
  const orderId = String(input.order_id ?? "").trim() || null;
  const provider = String(input.provider ?? "stripe").trim() || "stripe";
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Payment amount must be a positive number.");
  }

  const token = `pl_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const publicUrl = `/pay/${token}`;
  if (ctx.dryRun) {
    return { simulated: true, token, url: publicUrl, amount, currency };
  }

  const { data, error } = await sbAny(ctx.supabase)
    .from("commerce_payment_links")
    .insert({
      workspace_id: ctx.workspaceId,
      amount,
      currency,
      description,
      contact_id: contactId,
      order_id: orderId,
      provider,
      status: "active",
      token,
      url: publicUrl,
      allow_partial: Boolean(input.allow_partial),
    })
    .select("id, token, url, amount, currency, status")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Failed to create payment link.");
  const row = data as { id: string; token: string; url: string; amount: number; currency: string };
  return {
    payment_link_id: row.id,
    token: row.token,
    url: row.url ?? publicUrl,
    amount: row.amount,
    currency: row.currency,
  };
}

export async function executeSendInvoiceReminder(
  input: Record<string, unknown>,
  ctx: ActionExecCtx,
) {
  const invoiceId = String(input.invoice_id ?? "").trim();
  const customNote = String(input.message ?? "").trim();
  if (!invoiceId) throw new Error("Choose an invoice for this step.");
  if (ctx.dryRun) return { simulated: true, invoice_id: invoiceId, notified: true };

  const db = sbAny(ctx.supabase);
  const { data: inv, error: invErr } = await db
    .from("invoices")
    .select("id, invoice_number, amount_due, currency, contact_id, due_date")
    .eq("id", invoiceId)
    .eq("workspace_id", ctx.workspaceId)
    .maybeSingle();
  if (invErr) throw new Error(invErr.message);
  if (!inv) throw new Error("Invoice not found in this workspace.");

  const row = inv as {
    id: string;
    invoice_number: string;
    amount_due: number;
    currency: string;
    contact_id?: string | null;
    due_date?: string | null;
  };
  await db
    .from("invoices")
    .update({ sent_at: new Date().toISOString() })
    .eq("id", row.id)
    .eq("workspace_id", ctx.workspaceId);

  let emailed = false;
  if (row.contact_id) {
    const { data: contact } = await db
      .from("contacts")
      .select("email, name")
      .eq("id", row.contact_id)
      .eq("workspace_id", ctx.workspaceId)
      .maybeSingle();
    const to = String((contact as { email?: string | null } | null)?.email ?? "").trim();
    if (to.includes("@")) {
      const { data: acc } = await db
        .from("email_accounts")
        .select("from_email, from_name, reply_to, api_key_ciphertext")
        .eq("workspace_id", ctx.workspaceId)
        .eq("provider", "resend")
        .eq("status", "connected")
        .maybeSingle();
      const emailAcc = acc as {
        from_email?: string | null;
        from_name?: string | null;
        reply_to?: string | null;
        api_key_ciphertext?: string | null;
      } | null;
      if (emailAcc?.api_key_ciphertext && emailAcc.from_email) {
        const { sendResendEmail } = await import("@/lib/email/send.server");
        const body =
          customNote ||
          `Friendly reminder: Invoice ${row.invoice_number} for ${row.amount_due} ${row.currency}${row.due_date ? ` (due ${row.due_date})` : ""} is awaiting payment.`;
        await sendResendEmail({
          apiKeyCipher: emailAcc.api_key_ciphertext,
          fromEmail: emailAcc.from_email,
          fromName: emailAcc.from_name ?? null,
          to,
          subject: `Payment reminder · Invoice ${row.invoice_number}`,
          text: body,
          replyTo: emailAcc.reply_to ?? null,
          brand: await (
            await import("@/lib/email/brand.server")
          ).loadEmailBrand(db, ctx.workspaceId),
        });
        emailed = true;
      }
    }
  }

  await db.from("notifications").insert({
    workspace_id: ctx.workspaceId,
    type: "billing",
    title: `Invoice reminder: ${row.invoice_number}`,
    body: `${row.amount_due} ${row.currency}${emailed ? " (emailed customer)" : ""}`,
  });

  return {
    invoice_id: row.id,
    invoice_number: row.invoice_number,
    amount_due: row.amount_due,
    notified: true,
    emailed,
  };
}

export async function executeUpdateInvoiceStatus(
  input: Record<string, unknown>,
  ctx: ActionExecCtx,
) {
  const invoiceId = String(input.invoice_id ?? "").trim();
  const status = String(input.status ?? "").trim();
  if (!invoiceId) throw new Error("Choose an invoice for this step.");
  if (!status) throw new Error("Choose the target invoice status.");
  if (ctx.dryRun) return { simulated: true, invoice_id: invoiceId, status };

  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { status };
  if (status === "paid") patch.paid_at = now;
  else if (status === "sent") patch.sent_at = now;
  else if (status === "void") patch.voided_at = now;

  const { data, error } = await sbAny(ctx.supabase)
    .from("invoices")
    .update(patch)
    .eq("id", invoiceId)
    .eq("workspace_id", ctx.workspaceId)
    .select("id, invoice_number, status")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Invoice not found in this workspace.");
  return data;
}

export async function executeCreateHelpdeskTicket(
  input: Record<string, unknown>,
  ctx: ActionExecCtx,
) {
  const subject = String(input.subject ?? "").trim();
  const contactId = String(input.contact_id ?? "").trim();
  const priority = String(input.priority ?? "normal").trim() || "normal";
  const channel = String(input.channel ?? "whatsapp").trim() || "whatsapp";
  const ticketType = String(input.ticket_type ?? "support").trim() || "support";
  const description = String(input.description ?? "").trim();
  if (!subject) throw new Error("Ticket subject is required.");
  if (!contactId) throw new Error("Choose a contact for this ticket.");
  if (ctx.dryRun) {
    return { simulated: true, ticket_id: "sim_ticket", conversation_id: "sim_ticket", priority };
  }

  const db = sbAny(ctx.supabase);
  const { data: conv, error } = await db
    .from("conversations")
    .insert({
      workspace_id: ctx.workspaceId,
      contact_id: contactId,
      channel,
      subject,
      description: description || null,
      priority,
      ticket_type: ticketType,
      status: "open",
    })
    .select("id, ticket_number, priority, status")
    .single();
  if (error || !conv) throw new Error(error?.message ?? "Failed to create helpdesk ticket.");
  const row = conv as { id: string; ticket_number?: number | null };
  return { ticket_id: row.id, conversation_id: row.id, ticket_number: row.ticket_number ?? null };
}

export async function executeSetTicketPriority(
  input: Record<string, unknown>,
  conversationId: string,
  ctx: ActionExecCtx,
) {
  const priority = String(input.priority ?? "").trim();
  if (!conversationId) throw new Error("Choose a ticket or conversation for this step.");
  if (!["low", "normal", "high", "urgent"].includes(priority)) {
    throw new Error("Choose a valid ticket priority.");
  }
  const escalation =
    input.escalation_level !== undefined && input.escalation_level !== ""
      ? Number(input.escalation_level)
      : undefined;
  const teamId = String(input.team_id ?? "").trim();

  if (ctx.dryRun) {
    return {
      simulated: true,
      ticket_id: conversationId,
      priority,
      escalation_level: escalation ?? null,
    };
  }

  const patch: Record<string, unknown> = { priority };
  if (escalation !== undefined && Number.isFinite(escalation)) patch.escalation_level = escalation;
  if (teamId) patch.assigned_team_id = teamId;

  const { data, error } = await sbAny(ctx.supabase)
    .from("conversations")
    .update(patch)
    .eq("id", conversationId)
    .eq("workspace_id", ctx.workspaceId)
    .select("id, priority, escalation_level")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Ticket conversation not found in this workspace.");
  return { ticket_id: conversationId, ...data };
}

export async function executeResolveTicket(
  input: Record<string, unknown>,
  conversationId: string,
  ctx: ActionExecCtx,
) {
  if (!conversationId) throw new Error("Choose a ticket or conversation to resolve.");
  const note = String(input.note ?? "").trim();
  if (ctx.dryRun) return { simulated: true, ticket_id: conversationId, status: "resolved" };

  const db = sbAny(ctx.supabase);
  const { data, error } = await db
    .from("conversations")
    .update({ status: "resolved", resolved_at: new Date().toISOString() })
    .eq("id", conversationId)
    .eq("workspace_id", ctx.workspaceId)
    .select("id, status")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Ticket conversation not found in this workspace.");

  if (note) {
    await db.from("conversation_notes").insert({
      workspace_id: ctx.workspaceId,
      conversation_id: conversationId,
      body: note,
    });
  }
  return { ticket_id: conversationId, status: "resolved" };
}

export async function executeSendCsatSurvey(
  input: Record<string, unknown>,
  conversationId: string,
  ctx: ActionExecCtx,
) {
  const surveyId = String(input.survey_id ?? "").trim();
  const customMessage = String(input.message ?? "").trim();
  if (!conversationId) throw new Error("Choose a ticket or conversation for the CSAT survey.");
  if (ctx.dryRun) return { simulated: true, survey_id: surveyId || "default", sent: true };

  const db = sbAny(ctx.supabase);
  let surveyQuery = db
    .from("csat_surveys")
    .select("id, name, question, public_token")
    .eq("workspace_id", ctx.workspaceId);
  surveyQuery = surveyId
    ? surveyQuery.eq("id", surveyId)
    : surveyQuery.eq("is_active", true).limit(1);
  const { data: surveyRow } = await surveyQuery.maybeSingle();
  const survey = surveyRow as {
    id?: string;
    name?: string;
    question?: string;
    public_token?: string | null;
  } | null;

  const surveyBody =
    customMessage ||
    `${survey?.question ?? "How would you rate our support today?"}${survey?.public_token ? `\n/csat/${survey.public_token}` : ""}`;

  const { data: conv } = await db
    .from("conversations")
    .select("id, channel, contact_id")
    .eq("id", conversationId)
    .eq("workspace_id", ctx.workspaceId)
    .maybeSingle();
  if (!conv) throw new Error("Conversation not found in this workspace.");

  const { data: msg, error: msgErr } = await db
    .from("messages")
    .insert({
      workspace_id: ctx.workspaceId,
      conversation_id: conversationId,
      direction: "outbound",
      message_type: "text",
      body: surveyBody,
      status: "sent",
      metadata: { csat_survey_id: survey?.id ?? null },
    })
    .select("id")
    .single();
  if (msgErr) throw new Error(msgErr.message);

  return {
    survey_id: survey?.id ?? null,
    conversation_id: conversationId,
    message_id: (msg as { id?: string } | null)?.id ?? null,
    sent: true,
  };
}

export async function executeCompleteTask(input: Record<string, unknown>, ctx: ActionExecCtx) {
  const taskId = String(input.task_id ?? "").trim();
  if (!taskId) throw new Error("Provide a task ID to mark completed.");
  if (ctx.dryRun) return { simulated: true, task_id: taskId, status: "done" };

  const { data, error } = await sbAny(ctx.supabase)
    .from("tasks")
    .update({ status: "done", completed_at: new Date().toISOString() })
    .eq("id", taskId)
    .eq("workspace_id", ctx.workspaceId)
    .select("id, title, status, completed_at")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Task not found in this workspace.");
  return { task_id: taskId, status: "done" };
}

export async function executeCreateProjectTask(input: Record<string, unknown>, ctx: ActionExecCtx) {
  const projectId = String(input.project_id ?? "").trim();
  const title = String(input.title ?? "").trim();
  const description = String(input.description ?? "").trim() || null;
  const priority = String(input.priority ?? "medium").trim() || "medium";
  const assigneeId = String(input.assignee_id ?? "").trim() || null;
  const contactId = String(input.contact_id ?? "").trim() || null;
  if (!projectId) throw new Error("Choose a project for this step.");
  if (!title) throw new Error("Project task title is required.");
  if (ctx.dryRun) {
    return { simulated: true, task_id: "sim_pm_task", project_id: projectId, title };
  }

  const dueDays =
    input.due_in_days !== undefined && input.due_in_days !== ""
      ? Number(input.due_in_days)
      : undefined;
  const dueDate =
    dueDays !== undefined && Number.isFinite(dueDays)
      ? new Date(Date.now() + Math.max(0, dueDays) * 86_400_000).toISOString().slice(0, 10)
      : null;

  const { data, error } = await sbAny(ctx.supabase)
    .from("pm_tasks")
    .insert({
      workspace_id: ctx.workspaceId,
      project_id: projectId,
      title,
      description,
      status: "todo",
      priority,
      assignee_id: assigneeId,
      due_date: dueDate,
      contact_id: contactId,
    })
    .select("id, project_id, title, status")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Failed to create project task.");
  const row = data as { id: string; project_id: string };
  return { task_id: row.id, project_id: row.project_id };
}

export async function executeSendTikTokDm(
  input: Record<string, unknown>,
  conversationId: string,
  ctx: ActionExecCtx,
) {
  const body = String(input.body ?? "").trim();
  if (!body) throw new Error("Write a message body for TikTok DM.");
  if (!conversationId) throw new Error("Choose a TikTok DM conversation for this step.");
  if (ctx.dryRun) return { simulated: true, channel: "tiktok", body };

  const db = sbAny(ctx.supabase);
  const { data: conv, error: convErr } = await db
    .from("conversations")
    .select("id, workspace_id, metadata")
    .eq("id", conversationId)
    .eq("workspace_id", ctx.workspaceId)
    .maybeSingle();
  if (convErr) throw new Error(convErr.message);
  if (!conv) throw new Error("TikTok DM conversation not found in this workspace.");

  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  const { deliverTikTokDmReply } = await import("@/lib/tiktok-dm/reply.server");
  const res = await deliverTikTokDmReply({
    admin: supabaseAdmin as never,
    conv: conv as { id: string; workspace_id: string; metadata: Record<string, unknown> | null },
    msg: { body, reply_to_id: null },
  });

  await db.from("messages").insert({
    workspace_id: ctx.workspaceId,
    conversation_id: conversationId,
    direction: "outbound",
    message_type: "text",
    body,
    status: "sent",
    provider_message_id: res.providerMessageId,
  });

  return { channel: "tiktok", message_id: res.providerMessageId, status: "sent" };
}
