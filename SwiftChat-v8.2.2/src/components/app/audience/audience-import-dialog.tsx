import { useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Upload, FileText } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { parseCSV, useImportContacts } from "@/hooks/use-audience";

export function AudienceImportDialog({ trigger }: { trigger?: React.ReactNode }) {
  const { t, i18n } = useTranslation(["crm", "common"]);
  const locale = i18n.language || "en";
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [filename, setFilename] = useState<string>("");
  const inputRef = useRef<HTMLInputElement>(null);
  const importMut = useImportContacts();

  const onFile = async (file: File) => {
    const text = await file.text();
    const parsed = parseCSV(text);
    setRows(parsed);
    setFilename(file.name);
  };

  const doImport = () => {
    importMut.mutate(rows, {
      onSuccess: (n) => {
        toast.success(t("audienceImport.toasts.imported", { count: n }));
        setOpen(false);
        setRows([]);
        setFilename("");
      },
      onError: (e) => toast.error((e as Error).message || t("common:status.somethingWrong")),
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="outline" size="sm" className="h-8 rounded-full px-3 gap-1.5 text-xs">
            <Upload className="h-3.5 w-3.5" /> {t("audienceImport.trigger")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("audienceImport.title")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-base">
          <p className="text-muted-foreground">
            <Trans
              t={t}
              i18nKey="audienceImport.columnsHelp"
              components={{
                cols: (
                  <code className="text-xs">
                    {
                      "display_name, first_name, last_name, email, phone, whatsapp, tags (pipe-separated), lifecycle_stage, lead_status, customer_status, country, city, language, timezone"
                    }
                  </code>
                ),
                phoneCol: <code>{"phone"}</code>,
              }}
            />
          </p>
          <div
            className="border-2 border-dashed rounded-control p-6 text-center cursor-pointer hover:bg-muted/50"
            onClick={() => inputRef.current?.click()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) void onFile(f);
            }}
            onDragOver={(e) => e.preventDefault()}
          >
            <FileText className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
            {filename ? (
              <p className="text-base">
                <Trans
                  t={t}
                  i18nKey="audienceImport.rowsDetected"
                  count={rows.length}
                  values={{
                    filename,
                    formattedCount: new Intl.NumberFormat(locale).format(rows.length),
                  }}
                  components={{ b: <strong /> }}
                />
              </p>
            ) : (
              <p className="text-base text-muted-foreground">{t("audienceImport.dropzonePrompt")}</p>
            )}
          </div>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onFile(f);
            }}
          />
          {rows.length > 0 && (
            <div className="text-xs text-muted-foreground">
              {t("audienceImport.preview", {
                items: rows
                  .slice(0, 3)
                  .map((r) => r.display_name || r.email || r.phone)
                  .join(", "),
              })}
              {rows.length > 3
                ? `  ${t("audienceImport.previewMore", { count: rows.length - 3 })}`
                : ""}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" className="rounded-full" onClick={() => setOpen(false)}>
            {t("common:actions.cancel")}
          </Button>
          <Button
            className="rounded-full"
            disabled={rows.length === 0 || importMut.isPending}
            onClick={doImport}
          >
            {importMut.isPending
              ? t("audienceImport.importing")
              : t("audienceImport.importRows", {
                  count: rows.length,
                  formattedCount: new Intl.NumberFormat(locale).format(rows.length),
                })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
