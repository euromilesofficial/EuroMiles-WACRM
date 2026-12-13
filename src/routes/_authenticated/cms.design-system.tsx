/**
 * Site-wide design tokens — wires reference/design-system.ts +
 * design-tokens.functions.ts (real cms_design_tokens table, see migration
 * 00000000000008). Applied to every published page via a :root CSS block
 * (see cms-pages/$.ts).
 */
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AppTopbar } from "@/components/app/app-topbar";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useDesignTokens, useSaveDesignTokens } from "@/features/cms/hooks/use-cms";
import { DEFAULT_DESIGN_TOKENS, type CmsDesignTokens } from "@/features/cms/reference/design-system";

export const Route = createFileRoute("/_authenticated/cms/design-system")({
  component: DesignSystemPage,
});

function DesignSystemPage() {
  const { data: workspace } = useCurrentWorkspace();
  const { data: tokens } = useDesignTokens(workspace?.id);
  const save = useSaveDesignTokens();
  const [draft, setDraft] = useState<CmsDesignTokens>(DEFAULT_DESIGN_TOKENS);

  useEffect(() => {
    if (tokens) setDraft(tokens);
  }, [tokens]);

  const setColor = (key: keyof CmsDesignTokens["colors"], value: string) => setDraft((d) => ({ ...d, colors: { ...d.colors, [key]: value } }));

  return (
    <div className="flex h-full flex-col">
      <AppTopbar title="Design system" />
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-xl space-y-6">
          <div>
            <h2 className="mb-3 text-sm font-medium">Brand colors</h2>
            <div className="grid grid-cols-3 gap-3">
              {(["primary", "accent", "neutral"] as const).map((key) => (
                <div key={key} className="space-y-1">
                  <Label className="text-xs capitalize">{key}</Label>
                  <Input type="color" value={draft.colors[key]} onChange={(e) => setColor(key, e.target.value)} />
                </div>
              ))}
            </div>
          </div>

          <div>
            <h2 className="mb-3 text-sm font-medium">Typography</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Heading font</Label>
                <Input
                  value={draft.typography.headingFont}
                  onChange={(e) => setDraft((d) => ({ ...d, typography: { ...d.typography, headingFont: e.target.value } }))}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Body font</Label>
                <Input
                  value={draft.typography.bodyFont}
                  onChange={(e) => setDraft((d) => ({ ...d, typography: { ...d.typography, bodyFont: e.target.value } }))}
                />
              </div>
            </div>
          </div>

          <div>
            <h2 className="mb-3 text-sm font-medium">Spacing & radius</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Base spacing unit (px)</Label>
                <Input
                  type="number"
                  value={draft.spacing.unit}
                  onChange={(e) => setDraft((d) => ({ ...d, spacing: { unit: Number(e.target.value) } }))}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Default corner radius</Label>
                <Select value={draft.radius.default} onValueChange={(v) => setDraft((d) => ({ ...d, radius: { default: v as typeof d.radius.default } }))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(["none", "sm", "md", "lg", "full"] as const).map((r) => (
                      <SelectItem key={r} value={r}>
                        {r}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <Button
            disabled={!workspace?.id}
            onClick={async () => {
              await save.mutateAsync({ data: { workspaceId: workspace!.id, tokens: draft } });
              toast.success("Design tokens saved — applied to every published page");
            }}
          >
            Save
          </Button>
        </div>
      </div>
    </div>
  );
}
