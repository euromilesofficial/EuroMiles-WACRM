/* Per-node settings schema, defaults, validation and simulated test output.
   Values are stored in node.config (string | number | boolean). Everything is simulated; nothing is sent. */
import type { NodeKind } from "./model";
import { CHAT_MODELS } from "./agent";

export type FieldType = "text" | "textarea" | "number" | "select" | "toggle";
export interface Field { key: string; label: string; type: FieldType; def: string | number | boolean; options?: string[]; required?: boolean; help?: string }
export interface KindSchema { summary: string; fields: Field[]; branches?: string[]; sensitive?: boolean }

export const SCHEMA: Partial<Record<NodeKind, KindSchema>> = {
  trigger: { summary: "Starts the workflow when this event happens.", fields: [
    { key: "event", label: "Trigger event", type: "select", def: "New lead created", options: ["New lead created", "Form submitted", "Meeting booked", "Contact updated", "Scheduled"], required: true },
    { key: "source", label: "Source app", type: "select", def: "WACRM CRM", options: ["WACRM CRM", "Website form", "Google Calendar", "Schedule"], required: true },
    { key: "filter", label: "Only when (optional)", type: "text", def: "", help: "Example: country = IN" }
  ] },
  cond: { summary: "Routes each record to the Yes or No path.", branches: ["Yes", "No"], fields: [
    { key: "field", label: "Field", type: "select", def: "lead_score", options: ["lead_score", "Lifecycle Stage", "Company size", "Email"], required: true },
    { key: "op", label: "Operator", type: "select", def: ">=", options: [">=", "<=", "equals", "contains", "is empty"], required: true },
    { key: "value", label: "Value", type: "text", def: "70", required: true }
  ] },
  split: { summary: "Sends each record to variant A or B by percentage.", branches: ["A", "B"], fields: [
    { key: "shareA", label: "Variant A share (%)", type: "number", def: 50, required: true }
  ] },
  crm: { summary: "Create, update or find a WACRM record.", sensitive: true, fields: [
    { key: "action", label: "Action", type: "select", def: "Create/Update", options: ["Create/Update", "Find", "Create task"], required: true },
    { key: "object", label: "Object", type: "select", def: "Contact", options: ["Contact", "Deal", "Company", "Lead"], required: true },
    { key: "match", label: "Match on", type: "select", def: "Email", options: ["Email", "Phone", "Record ID"] },
    { key: "mapping", label: "Field mapping", type: "textarea", def: "email = {{ lead.email }}\nname = {{ lead.name }}" }
  ] },
  email: { summary: "Send an email to a contact.", sensitive: true, fields: [
    { key: "template", label: "Template", type: "select", def: "Welcome follow-up", options: ["Welcome follow-up", "Booking confirmation", "Custom"], required: true },
    { key: "to", label: "To", type: "text", def: "{{ contact.email }}", required: true },
    { key: "from", label: "From", type: "text", def: "sales@wacrm.com", required: true },
    { key: "subject", label: "Subject", type: "text", def: "Thanks for your interest", required: true },
    { key: "body", label: "Body", type: "textarea", def: "Hi {{ contact.first_name }}, thanks for getting in touch." },
    { key: "sendMode", label: "Send mode", type: "select", def: "Send", options: ["Send", "Save as draft"] }
  ] },
  slack: { summary: "Post a message to a Slack channel.", sensitive: true, fields: [
    { key: "channel", label: "Channel", type: "select", def: "#sales", options: ["#sales", "#support", "#general"], required: true },
    { key: "message", label: "Message", type: "textarea", def: "New qualified lead: {{ lead.name }}", required: true },
    { key: "mention", label: "Mention (optional)", type: "text", def: "" }
  ] },
  task: { summary: "Assign a follow-up task.", fields: [
    { key: "title", label: "Task title", type: "text", def: "Follow up with {{ lead.name }}", required: true },
    { key: "assignee", label: "Assignee", type: "select", def: "Lead owner", options: ["Lead owner", "Round robin", "Specific user"] },
    { key: "due", label: "Due", type: "select", def: "Tomorrow", options: ["Today", "Tomorrow", "In 3 days", "In 1 week"] }
  ] },
  wait: { summary: "Pause this path before the next step.", fields: [
    { key: "amount", label: "Wait for", type: "number", def: 1, required: true },
    { key: "unit", label: "Unit", type: "select", def: "Hours", options: ["Minutes", "Hours", "Days"] }
  ] },
  sheets: { summary: "Add or update a row in a Google Sheet.", sensitive: true, fields: [
    { key: "spreadsheet", label: "Spreadsheet", type: "text", def: "Leads 2026", required: true },
    { key: "tab", label: "Tab", type: "text", def: "Sheet1", required: true },
    { key: "action", label: "Action", type: "select", def: "Add row", options: ["Add row", "Update row"] },
    { key: "columns", label: "Columns", type: "text", def: "name, email, score", required: true }
  ] },
  calendar: { summary: "Create a calendar event.", sensitive: true, fields: [
    { key: "calendar", label: "Calendar", type: "select", def: "Primary", options: ["Primary", "Sales team"] },
    { key: "title", label: "Event title", type: "text", def: "Demo with {{ lead.name }}", required: true },
    { key: "start", label: "Start", type: "text", def: "{{ booking.start }}", required: true },
    { key: "duration", label: "Duration (minutes)", type: "number", def: 30, required: true }
  ] },
  text: { summary: "Generate text with an AI model.", fields: [
    { key: "model", label: "Model", type: "select", def: "gpt-4o", options: CHAT_MODELS.map((m) => m.id), required: true },
    { key: "prompt", label: "Prompt", type: "textarea", def: "Write a short welcome message for {{ lead.name }}.", required: true },
    { key: "maxLength", label: "Max length (words)", type: "number", def: 120 }
  ] },
  classify: { summary: "Sort text into categories with AI.", fields: [
    { key: "input", label: "Input", type: "text", def: "{{ lead.notes }}", required: true },
    { key: "categories", label: "Categories", type: "text", def: "high, medium, low", required: true }
  ] },
  summarize: { summary: "Summarize text with AI.", fields: [
    { key: "input", label: "Input", type: "text", def: "{{ call.transcript }}", required: true },
    { key: "length", label: "Length", type: "select", def: "Short", options: ["Short", "Medium", "Long"] }
  ] },
  end: { summary: "Finish this path and tag the record.", fields: [
    { key: "tag", label: "Outcome tag", type: "select", def: "None", options: ["None", "Customer", "Lost", "Nurture"] },
    { key: "reason", label: "Reason (optional)", type: "text", def: "" }
  ] }
};

/* Fields and defaults merged with what is stored, so seeded and new nodes look the same. */
export function effectiveConfig(kind: NodeKind, cfg: Record<string, string | number | boolean>): Record<string, string | number | boolean> {
  const s = SCHEMA[kind];
  const out: Record<string, string | number | boolean> = { ...(s ? Object.fromEntries(s.fields.map((f) => [f.key, f.def])) : {}), ...cfg };
  if (s?.sensitive && out.approval === undefined) out.approval = true;
  if (out.errorPolicy === undefined) out.errorPolicy = "Stop workflow";
  return out;
}

export function missingRequired(kind: NodeKind, cfg: Record<string, string | number | boolean>): string[] {
  const s = SCHEMA[kind];
  if (!s) return [];
  const eff = effectiveConfig(kind, cfg);
  return s.fields.filter((f) => f.required && String(eff[f.key] ?? "").trim() === "").map((f) => f.label);
}

export function needsApprovalOff(kind: NodeKind, cfg: Record<string, string | number | boolean>): boolean {
  return !!SCHEMA[kind]?.sensitive && effectiveConfig(kind, cfg).approval === false;
}

/* Simulated test output for one node. Shows the shape the real step would return. */
export function simulateNode(kind: NodeKind, title: string, cfg: Record<string, string | number | boolean>): { output: Record<string, unknown>; branch?: string } {
  const e = effectiveConfig(kind, cfg);
  const sim = { simulated: true };
  switch (kind) {
    case "trigger": return { output: { ...sim, event: e.event, source: e.source, lead: { id: "LD-7842", name: "Alex Morgan", email: "alex@acme.com" } } };
    case "cond": {
      const value = e.field === "lead_score" ? 92 : "Customer";
      const ok = e.op === ">=" ? Number(value) >= Number(e.value) : e.op === "<=" ? Number(value) <= Number(e.value) : e.op === "equals" ? String(value) === String(e.value) : String(value).includes(String(e.value));
      return { output: { ...sim, [String(e.field)]: value, operator: e.op, compared: String(e.value) }, branch: ok ? "Yes" : "No" };
    }
    case "split": { const a = Math.min(100, Math.max(0, Number(e.shareA))); return { output: { ...sim, variant: "A", share_a: a }, branch: "A" }; }
    case "crm": return { output: { ...sim, action: e.action, object: e.object, record_id: "sim_contact_0192", note: "No CRM write happened" } };
    case "email": return { output: { ...sim, template: e.template, to: e.to, subject: e.subject, send_mode: e.sendMode, delivered: false } };
    case "slack": return { output: { ...sim, channel: e.channel, message: e.message, posted: false } };
    case "task": return { output: { ...sim, title: e.title, assignee: e.assignee, due: e.due, created: false } };
    case "wait": return { output: { ...sim, waited: `${e.amount} ${e.unit}`, resumes: "simulated, no real wait" } };
    case "sheets": return { output: { ...sim, spreadsheet: e.spreadsheet, tab: e.tab, action: e.action, row_written: false } };
    case "calendar": return { output: { ...sim, calendar: e.calendar, title: e.title, start: e.start, event_created: false } };
    case "text": return { output: { ...sim, model: e.model, text: "Simulated text. No model was called.", max_length: e.maxLength } };
    case "classify": return { output: { ...sim, input: e.input, category: "high", categories: e.categories } };
    case "summarize": return { output: { ...sim, input: e.input, summary: "Simulated summary. No model was called.", length: e.length } };
    case "end": return { output: { ...sim, tag: e.tag, reason: e.reason, title } };
    default: return { output: { ...sim, note: "No test output defined for this node" } };
  }
}
