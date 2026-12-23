import { useBrandName } from "@/hooks/use-brand-name";
import { useEffect, useMemo, useState } from "react";
import { Copy, RefreshCw, Eye, EyeOff, Check, MessageCircle, Globe, Key, Info } from "lucide-react";
import { toast } from "sonner";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FilterChip } from "@/components/ui/filter-chip";
import { useTranslation } from "react-i18next";

const ENDPOINT = "https://crm.oneoftheprojects.com/api/v1/send-message";

function generateToken(workspaceId: string) {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" })).replace(/=+$/, "");
  const payload = btoa(
    JSON.stringify({
      uid: workspaceId.replace(/-/g, "").slice(0, 24),
      role: "user",
      iat: Math.floor(Date.now() / 1000),
    }),
  ).replace(/=+$/, "");
  const rand = crypto.getRandomValues(new Uint8Array(32));
  const sig = btoa(String.fromCharCode(...rand))
    .replace(/=+$/, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  return `${header}.${payload}.${sig}`;
}

type ExampleKey =
  "text" | "image" | "video" | "document" | "audio" | "location" | "template" | "interactive";

const createExamples = (
  brandName: string,
): Record<ExampleKey, { label: string; description: string; body: unknown }> => ({
  text: {
    label: "Text",
    description: "Plain text conversational message",
    body: {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: "9876543210",
      type: "text",
      text: { preview_url: false, body: `Hello from ${brandName}!` },
    },
  },
  image: {
    label: "Image",
    description: "Send an image by public URL with optional caption",
    body: {
      messaging_product: "whatsapp",
      to: "9876543210",
      type: "image",
      image: { link: "https://example.com/image.jpg", caption: "Product preview" },
    },
  },
  video: {
    label: "Video",
    description: "Send a video by public URL",
    body: {
      messaging_product: "whatsapp",
      to: "9876543210",
      type: "video",
      video: { link: "https://example.com/video.mp4", caption: "Watch this" },
    },
  },
  audio: {
    label: "Audio",
    description: "Send an audio note (mp3 / ogg / aac)",
    body: {
      messaging_product: "whatsapp",
      to: "9876543210",
      type: "audio",
      audio: { link: "https://example.com/voice.mp3" },
    },
  },
  document: {
    label: "Document",
    description: "Send a document with filename",
    body: {
      messaging_product: "whatsapp",
      to: "9876543210",
      type: "document",
      document: {
        link: "https://example.com/invoice.pdf",
        filename: "invoice.pdf",
        caption: "Your invoice",
      },
    },
  },
  location: {
    label: "Location",
    description: "Share a location pin",
    body: {
      messaging_product: "whatsapp",
      to: "9876543210",
      type: "location",
      location: {
        latitude: 37.483307,
        longitude: -122.148981,
        name: "Meta HQ",
        address: "1 Hacker Way, Menlo Park, CA",
      },
    },
  },
  template: {
    label: "Template",
    description: "Send a pre-approved Meta template",
    body: {
      messaging_product: "whatsapp",
      to: "9876543210",
      type: "template",
      template: {
        name: "hello_world",
        language: { code: "en_US" },
        components: [
          {
            type: "body",
            parameters: [{ type: "text", text: "John" }],
          },
        ],
      },
    },
  },
  interactive: {
    label: "Interactive",
    description: "Reply buttons (interactive message)",
    body: {
      messaging_product: "whatsapp",
      to: "9876543210",
      type: "interactive",
      interactive: {
        type: "button",
        body: { text: "Are you interested?" },
        action: {
          buttons: [
            { type: "reply", reply: { id: "yes", title: "Yes" } },
            { type: "reply", reply: { id: "no", title: "No" } },
          ],
        },
      },
    },
  },
});

export function WhatsAppConversationalApiPanel() {
  const { t: tx } = useTranslation("whatsapp");
  const brandName = useBrandName();
  const examples = useMemo(() => createExamples(brandName), [brandName]);
  const { data: ws } = useCurrentWorkspace();
  const wsId = ws?.id ?? "workspace";
  const storageKey = `swiftchat:whatsapp-conversational-token:${wsId}`;

  const [token, setToken] = useState<string>("");
  const [reveal, setReveal] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [tab, setTab] = useState<ExampleKey>("text");

  useEffect(() => {
    if (!ws?.id) return;
    const existing = localStorage.getItem(storageKey);
    if (existing) {
      setToken(existing);
    } else {
      const t = generateToken(ws.id);
      localStorage.setItem(storageKey, t);
      setToken(t);
    }
  }, [ws?.id, storageKey]);

  const regenerate = () => {
    if (!ws?.id) return;
    const t = generateToken(ws.id);
    localStorage.setItem(storageKey, t);
    setToken(t);
    toast.success(tx("whatsAppConversationalApiPanel.toastApiTokenRegenerated"));
  };

  const copy = async (value: string, label: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(label);
    setTimeout(() => setCopied(null), 1400);
    toast.success(`${label} copied`);
  };

  const masked = useMemo(
    () => (token ? `${token.slice(0, 12)}${"•".repeat(24)}${token.slice(-8)}` : ""),
    [token],
  );

  const endpointWithToken = `${ENDPOINT}?token=${token || "API_KEY"}`;

  const activeExample = examples[tab];
  const messageObject = activeExample.body;
  const requestBody = { messageObject };
  const requestBodyStr = JSON.stringify(requestBody, null, 2);

  const curlExample = `curl -X POST "${endpointWithToken}" \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(requestBody)}'`;

  const nodeExample = `const res = await fetch("${endpointWithToken}", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(${JSON.stringify(requestBody, null, 2)})
});
const data = await res.json();`;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-bold text-xl flex items-center gap-2">
          <MessageCircle className="w-5 h-5 text-primary" />{" "}
          {tx("whatsAppConversationalApiPanel.conversationalApi")}
        </h2>
        <p className="text-base text-muted-foreground mt-1">
          {tx("whatsAppConversationalApiPanel.sendConversationalMessagesUsingThe")}{" "}
          <code className="text-xs">messageObject</code>.
        </p>
      </div>

      {/* API Key */}
      <section className="layer-2 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Key className="w-4 h-4 text-primary" />
            <h3 className="font-semibold text-base">
              {tx("whatsAppConversationalApiPanel.yourApiKey")}
            </h3>
          </div>
          <Button size="sm" variant="outline" className="rounded-full" onClick={regenerate}>
            <RefreshCw className="w-3.5 h-3.5" /> {tx("whatsAppConversationalApiPanel.regenerate")}
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <code className="flex-1 text-xs font-mono bg-muted rounded-control px-3 py-2 truncate">
            {reveal ? token : masked}
          </code>
          <Button
            size="iconSM"
            variant="outline"
            className="rounded-full shrink-0"
            onClick={() => setReveal((v) => !v)}
            aria-label={reveal ? "Hide token" : "Show token"}
          >
            {reveal ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </Button>
          <Button
            size="iconSM"
            variant="outline"
            className="rounded-full shrink-0"
            onClick={() => copy(token, "API key")}
            aria-label={tx("whatsAppConversationalApiPanel.copyToken")}
          >
            {copied === "API key" ? (
              <Check className="w-4 h-4 text-emerald-500" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground flex items-center gap-1">
          <Info className="w-3 h-3" />{" "}
          {tx("whatsAppConversationalApiPanel.keepThisTokenSecretAnyone")}
        </p>
      </section>

      {/* How To */}
      <section className="space-y-3">
        <h3 className="font-semibold text-base">{tx("whatsAppConversationalApiPanel.howTo")}</h3>

        <Step
          number={1}
          title={tx("whatsAppConversationalApiPanel.apiEndpoint")}
          desc="Send a POST request to the following URL"
        >
          <div className="flex items-center gap-2">
            <Badge variant="success" className="font-bold">
              {tx("whatsAppConversationalApiPanel.post")}
            </Badge>
            <code className="flex-1 text-xs font-mono bg-muted rounded-control px-3 py-2 truncate">
              {endpointWithToken}
            </code>
            <Button
              size="iconSM"
              variant="outline"
              className="rounded-full shrink-0"
              onClick={() => copy(endpointWithToken, "Endpoint")}
            >
              {copied === "Endpoint" ? (
                <Check className="w-4 h-4 text-emerald-500" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </Button>
          </div>
        </Step>

        <Step
          number={2}
          title={tx("whatsAppConversationalApiPanel.messageType")}
          desc="Choose the type of message you want to send"
        >
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(examples) as ExampleKey[]).map((key) => (
              <FilterChip
                key={key}
                active={tab === key}
                variant="solid"
                onClick={() => setTab(key)}
              >
                {examples[key].label}
              </FilterChip>
            ))}
          </div>
          <p className="text-xs text-muted-foreground mt-2">{activeExample.description}</p>
        </Step>

        <Step
          number={3}
          title={tx("whatsAppConversationalApiPanel.requestBody")}
          desc="Send a JSON body with the messageObject key containing the WhatsApp message payload."
        >
          <div className="relative">
            <pre className="text-xs font-mono bg-muted rounded-control px-3 py-3 overflow-x-auto max-h-96">
              {requestBodyStr}
            </pre>
            <Button
              size="iconSM"
              variant="outline"
              onClick={() => copy(requestBodyStr, "Body")}
              className="absolute top-2 right-2 rounded-full"
            >
              {copied === "Body" ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </Button>
          </div>
        </Step>

        <Step
          number={4}
          title={tx("whatsAppConversationalApiPanel.curlExample")}
          desc="Ready-to-run request for your terminal"
        >
          <div className="relative">
            <pre className="text-xs font-mono bg-muted rounded-control px-3 py-3 overflow-x-auto">
              {curlExample}
            </pre>
            <Button
              size="iconSM"
              variant="outline"
              onClick={() => copy(curlExample, "cURL")}
              className="absolute top-2 right-2 rounded-full"
            >
              {copied === "cURL" ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </Button>
          </div>
        </Step>

        <Step
          number={5}
          title={tx("whatsAppConversationalApiPanel.nodeJsExample")}
          desc="Using native fetch"
        >
          <div className="relative">
            <pre className="text-xs font-mono bg-muted rounded-control px-3 py-3 overflow-x-auto">
              {nodeExample}
            </pre>
            <Button
              size="iconSM"
              variant="outline"
              onClick={() => copy(nodeExample, "Node")}
              className="absolute top-2 right-2 rounded-full"
            >
              {copied === "Node" ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </Button>
          </div>
        </Step>
      </section>

      {/* API Responses */}
      <section className="space-y-3">
        <h3 className="font-medium text-base flex items-center gap-2">
          <Globe className="w-4 h-4 text-primary" />{" "}
          {tx("whatsAppConversationalApiPanel.apiResponses")}
        </h3>
        <div className="grid md:grid-cols-2 gap-3">
          <div className="rounded-control border border-emerald-500/30 bg-emerald-500/5 p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold">
                {tx("whatsAppConversationalApiPanel.successResponse")}
              </span>
              <Badge variant="success" className="font-bold">
                200 OK
              </Badge>
            </div>
            <pre className="text-xs font-mono bg-background rounded-control p-2 overflow-x-auto">
              {`{
  "success": true,
  "message": "Message sent successfully!"
}`}
            </pre>
          </div>
          <div className="rounded-control border border-red-500/30 bg-red-500/5 p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold">
                {tx("whatsAppConversationalApiPanel.errorResponse")}
              </span>
              <Badge variant="danger" className="font-bold">
                {tx("whatsAppConversationalApiPanel.text4xx5xx")}
              </Badge>
            </div>
            <pre className="text-xs font-mono bg-background rounded-control p-2 overflow-x-auto">
              {`{
  "success": false,
  "message": "<REASON>"
}`}
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
}

function Step({
  number,
  title,
  desc,
  children,
}: {
  number: number;
  title: string;
  desc: string;
  children: React.ReactNode;
}) {
  return (
    <div className="layer-2 p-4">
      <div className="flex items-start gap-3">
        <div className="w-6 h-6 rounded-control bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center shrink-0">
          {number}
        </div>
        <div className="flex-1 min-w-0">
          <h4 className="text-md font-semibold">{title}</h4>
          <p className="text-xs text-muted-foreground mb-3">{desc}</p>
          {children}
        </div>
      </div>
    </div>
  );
}
