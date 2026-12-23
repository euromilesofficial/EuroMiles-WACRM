import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Upload } from "lucide-react";
import { parseCsv, csvRowToContactInput, useBulkCreateContacts } from "@/hooks/use-contacts";

export function ContactImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { t, i18n } = useTranslation(["crm", "common"]);
  const numFmt = new Intl.NumberFormat(i18n.language || "en");
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<Record<string, string>[] | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [importing, setImporting] = useState(false);
  const bulkCreate = useBulkCreateContacts();

  const onPick = (f: File) => {
    setFileName(f.name);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const rows = parseCsv(String(reader.result ?? ""));
        setPreview(rows);
      } catch {
        toast.error(t("contactImport.toasts.parseFailed"));
      }
    };
    reader.readAsText(f);
  };

  const runImport = async () => {
    if (!preview || importing) return;
    setImporting(true);
    try {
      const inputs = preview.map((r) => csvRowToContactInput(r));
      const { inserted, failed, errors } = await bulkCreate.mutateAsync(inputs);
      if (inserted) {
        toast.success(
          failed
            ? t("contactImport.toasts.importedWithFailed", {
                count: inserted,
                formattedInserted: numFmt.format(inserted),
                formattedFailed: numFmt.format(failed),
              })
            : t("contactImport.toasts.imported", {
                count: inserted,
                formattedInserted: numFmt.format(inserted),
              }),
        );
      }
      if (failed && !inserted) {
        toast.error(
          t("contactImport.toasts.failedWithReason", {
            reason: errors[0] ?? t("contactImport.toasts.unknownError"),
          }),
        );
      }
      setPreview(null);
      setFileName("");
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("contactImport.toasts.failed"));
    } finally {
      setImporting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v && importing) return;
        onOpenChange(v);
      }}
    >
      <DialogContent
        className="max-w-2xl"
        onEscapeKeyDown={(e) => {
          if (importing) e.preventDefault();
        }}
        onPointerDownOutside={(e) => {
          if (importing) e.preventDefault();
        }}
        onInteractOutside={(e) => {
          if (importing) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t("contactImport.title")}</DialogTitle>
          <DialogDescription>{t("contactImport.description")}</DialogDescription>
        </DialogHeader>

        <div className="border-2 border-dashed rounded-control p-6 text-center">
          <Upload className="w-6 h-6 mx-auto mb-2 text-muted-foreground" />
          <p className="text-base text-muted-foreground mb-3">
            {fileName || t("contactImport.dropHint")}
          </p>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && onPick(e.target.files[0])}
          />
          <Button variant="secondary" onClick={() => inputRef.current?.click()}>
            {t("contactImport.chooseFile")}
          </Button>
        </div>

        {preview && preview.length > 0 && (
          <div className="max-h-64 overflow-auto border rounded-control">
            <table className="w-full text-xs">
              <thead className="bg-muted/50 sticky top-0">
                <tr>
                  {Object.keys(preview[0])
                    .slice(0, 6)
                    .map((h) => (
                      <th key={h} className="text-left px-2 py-1.5 font-medium">
                        {h}
                      </th>
                    ))}
                </tr>
              </thead>
              <tbody>
                {preview.slice(0, 20).map((r, i) => (
                  <tr key={i} className="border-t border-border">
                    {Object.keys(preview[0])
                      .slice(0, 6)
                      .map((h) => (
                        <td key={h} className="px-2 py-1 truncate max-w-[140px]">
                          {r[h]}
                        </td>
                      ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="text-xs text-muted-foreground p-2">
              {t("contactImport.previewRows", {
                count: preview.length,
                shown: numFmt.format(20),
                total: numFmt.format(preview.length),
              })}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={importing}>
            {t("common:actions.cancel")}
          </Button>
          <Button onClick={runImport} disabled={!preview || importing}>
            {importing
              ? t("contactImport.importing")
              : t("contactImport.submit", { total: numFmt.format(preview?.length ?? 0) })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
