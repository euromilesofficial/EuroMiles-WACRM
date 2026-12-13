/**
 * Captured leads from any page's form widgets (round 5 — "Lead forms"
 * template category). src/routes/api/public/cms-forms/submit.ts is the
 * only writer; this is the only reader until a workspace wires the
 * cms.form.submitted webhook into its own CRM pipeline.
 */
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AppTopbar } from "@/components/app/app-topbar";
import { useCurrentWorkspace } from "@/hooks/use-workspace";
import { useFormSubmissions, useDeleteFormSubmission } from "@/features/cms/hooks/use-cms";
import { Trash2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/cms/form-submissions")({
  component: FormSubmissionsPage,
});

function FormSubmissionsPage() {
  const { data: workspace } = useCurrentWorkspace();
  const { data: submissions, isLoading } = useFormSubmissions(workspace?.id);
  const deleteSubmission = useDeleteFormSubmission();

  return (
    <div className="flex h-full flex-col">
      <AppTopbar title="Form submissions" />
      <div className="flex-1 overflow-y-auto p-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Leads captured from your pages</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : !submissions || submissions.length === 0 ? (
              <p className="text-sm text-muted-foreground">No submissions yet — they'll show up here as soon as a visitor fills in a form on one of your pages.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Page</TableHead>
                    <TableHead>Submitted</TableHead>
                    <TableHead>Data</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {submissions.map((s: any) => (
                    <TableRow key={s.id}>
                      <TableCell>{s.cms_pages?.title ?? s.page_id ?? "—"}</TableCell>
                      <TableCell>{new Date(s.created_at).toLocaleString()}</TableCell>
                      <TableCell className="max-w-md truncate text-xs text-muted-foreground">
                        {Object.entries(s.data ?? {})
                          .map(([k, v]) => `${k}: ${v}`)
                          .join(", ")}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          onClick={async () => {
                            await deleteSubmission.mutateAsync({ data: { id: s.id } });
                            toast.success("Deleted");
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
