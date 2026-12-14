/**
 * Media library — browse/upload/delete/copy-URL for every image uploaded
 * to this workspace's cms-media bucket. There was no "pick an existing
 * asset" screen at all — media fields and builder image widgets could only
 * upload a brand-new file each time (final audit, round 4).
 */
import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AppTopbar } from "@/components/app/app-topbar";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import {
  listCmsMedia,
  deleteCmsMedia,
  uploadCmsImage,
  getCmsMediaMetadata,
  saveCmsMediaMetadata,
  deleteCmsMediaMetadata,
  type CmsMediaAsset,
  type CmsMediaAssetMetadata,
} from "@/features/cms/media-upload";
import { Upload, Trash2, Copy, Pencil } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/cms/media")({
  component: MediaLibraryPage,
});

function useCmsMedia(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ["cms", "media", workspaceId],
    queryFn: () => listCmsMedia(workspaceId!),
    enabled: !!workspaceId,
  });
}

function AssetMetadataButton({ workspaceId, asset }: { workspaceId: string; asset: CmsMediaAsset }) {
  const [open, setOpen] = useState(false);
  const [metadata, setMetadata] = useState<CmsMediaAssetMetadata | null>(null);
  const [saving, setSaving] = useState(false);

  return (
    <Popover
      open={open}
      onOpenChange={async (next) => {
        setOpen(next);
        if (next && !metadata) setMetadata(await getCmsMediaMetadata(workspaceId, asset.path));
      }}
    >
      <PopoverTrigger asChild>
        <Button size="icon" variant="ghost" className="h-6 w-6">
          <Pencil className="h-3.5 w-3.5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 space-y-2">
        <p className="text-xs font-medium text-muted-foreground">Image metadata</p>
        {!metadata ? (
          <p className="text-xs text-muted-foreground">Loading…</p>
        ) : (
          <>
            <div className="space-y-1">
              <Label className="text-xs">Alt text</Label>
              <Input
                value={metadata.altText ?? ""}
                onChange={(e) => setMetadata({ ...metadata, altText: e.target.value })}
                placeholder="Describes the image for accessibility and SEO"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Title</Label>
              <Input value={metadata.title ?? ""} onChange={(e) => setMetadata({ ...metadata, title: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Caption</Label>
              <Input value={metadata.caption ?? ""} onChange={(e) => setMetadata({ ...metadata, caption: e.target.value })} />
            </div>
            <Button
              size="sm"
              className="w-full"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                try {
                  await saveCmsMediaMetadata(workspaceId, asset.path, metadata);
                  toast.success("Saved");
                  setOpen(false);
                } finally {
                  setSaving(false);
                }
              }}
            >
              {saving ? "Saving…" : "Save"}
            </Button>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

function MediaLibraryPage() {
  const { data: workspace } = useCurrentWorkspace();
  const { data: assets, isLoading } = useCmsMedia(workspace?.id);
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["cms", "media", workspace?.id] });

  const handleUpload = async (file: File) => {
    if (!workspace?.id) return;
    setUploading(true);
    try {
      await uploadCmsImage(file, workspace.id);
      await invalidate();
      toast.success("Uploaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <AppTopbar title="Media library" />
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mb-4 flex items-center justify-between">
          <p className="text-sm text-muted-foreground">Images uploaded across this workspace's pages, entries, and emails.</p>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) handleUpload(file);
            }}
          />
          <Button size="sm" disabled={uploading || !workspace?.id} onClick={() => fileInputRef.current?.click()}>
            <Upload className="mr-1.5 h-4 w-4" /> Upload
          </Button>
        </div>

        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : !assets || assets.length === 0 ? (
          <Card className="p-8 text-center text-sm text-muted-foreground">No images uploaded yet.</Card>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {assets.map((asset: CmsMediaAsset) => (
              <Card key={asset.path} className="group relative overflow-hidden">
                <img src={asset.url} alt={asset.name} className="h-32 w-full object-cover" />
                <div className="flex items-center justify-between gap-1 p-2">
                  <span className="truncate text-xs text-muted-foreground" title={asset.name}>
                    {asset.name}
                  </span>
                  <div className="flex shrink-0 gap-1">
                    {workspace?.id && <AssetMetadataButton workspaceId={workspace.id} asset={asset} />}
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6"
                      onClick={() => {
                        navigator.clipboard.writeText(asset.url);
                        toast.success("URL copied");
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6 text-destructive"
                      onClick={async () => {
                        if (!confirm(`Delete "${asset.name}"? This cannot be undone.`)) return;
                        await deleteCmsMedia(asset.path);
                        if (workspace?.id) await deleteCmsMediaMetadata(workspace.id, asset.path);
                        await invalidate();
                        toast.success("Deleted");
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
