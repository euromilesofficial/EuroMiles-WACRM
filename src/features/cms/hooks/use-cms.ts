/**
 * React Query hooks wrapping every CMS/email server function, matching
 * this repo's real pattern (see src/hooks/use-marketing.ts): useServerFn()
 * to bind a createServerFn, useQuery/useMutation around it, invalidate the
 * relevant query key on success.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  createContentType,
  updateContentType,
  deleteContentType,
  listContentTypes,
  createContentTypeTemplate,
  listContentTypeTemplates,
  deleteContentTypeTemplate,
  createContentTypeFromTemplate,
} from "../content/content-types.functions";
import { createField, updateField, deleteField, reorderFields, listFields } from "../content/fields.functions";
import { getColumnSettings, saveColumnSettings } from "../content/column-settings.functions";
import {
  createEntry,
  updateEntryDraft,
  publishEntry,
  unpublishEntry,
  revertEntryToVersion,
  discardUnpublishedChanges,
  listEntryVersions,
  listEntries,
  deleteEntry,
  restoreEntry,
  forceDeleteEntry,
  duplicateEntry,
  bulkTrashEntries,
  bulkPublishEntries,
  improveFieldText,
  linkTranslation,
  unlinkTranslation,
  listTranslations,
  createTranslation,
  translateWithAi,
  exportContentType,
  importContentTypeEntries,
} from "../content/entries.functions";
import {
  createPage,
  savePageDraft,
  publishPage,
  unpublishPage,
  listPageVersions,
  revertPageToVersion,
  listPages,
  deletePage,
  movePage,
  schedulePagePublish,
  createRedirect,
  listRedirects,
  deleteRedirect,
  createMenu,
  listMenus,
  listMenusForEditor,
  deleteMenu,
  createMenuItem,
  deleteMenuItem,
  createComponent,
  updateComponent,
  listComponents,
  deleteComponent,
  listFormSubmissions,
  deleteFormSubmission,
} from "../pages/pages.functions";
import {
  createSiteLayout,
  saveSiteLayoutDraft,
  publishSiteLayout,
  listSiteLayouts,
  deleteSiteLayout,
} from "../pages/site-layouts.functions";
import {
  createEmailCampaign,
  saveEmailCampaignDraft,
  createEmailCampaignVariant,
  listEmailCampaignVariants,
  updateEmailCampaignVariant,
  deleteEmailCampaignVariant,
  setWinningEmailCampaignVariant,
  listEmailCampaigns,
  deleteEmailCampaign,
  previewEmailCampaignPersonalized,
  generateEmailText,
  updateCampaignAudience,
  sendTestEmail,
  sendEmailCampaign,
  getCampaignDeliveryReport,
} from "../email/campaigns.functions";
import { listTemplates, saveAsTemplate, applyTemplateToPage, applyTemplateToCampaign, deleteTemplate } from "../templates/templates.functions";
import { getDesignTokens, saveDesignTokens } from "../design/design-tokens.functions";

/* ---------- Content types ---------- */

export function useContentTypes(workspaceId: string | undefined) {
  const fn = useServerFn(listContentTypes);
  return useQuery({
    queryKey: ["cms", "content-types", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

export function useCreateContentType() {
  const queryClient = useQueryClient();
  const fn = useServerFn(createContentType);
  return useMutation({
    mutationFn: fn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cms", "content-types"] }),
  });
}

export function useUpdateContentType() {
  const queryClient = useQueryClient();
  const fn = useServerFn(updateContentType);
  return useMutation({ mutationFn: fn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cms", "content-types"] }) });
}

export function useDeleteContentType() {
  const queryClient = useQueryClient();
  const fn = useServerFn(deleteContentType);
  return useMutation({ mutationFn: fn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cms", "content-types"] }) });
}

export function useContentTypeTemplates(workspaceId: string | undefined) {
  const fn = useServerFn(listContentTypeTemplates);
  return useQuery({
    queryKey: ["cms", "content-type-templates", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

export function useCreateContentTypeTemplate() {
  const queryClient = useQueryClient();
  const fn = useServerFn(createContentTypeTemplate);
  return useMutation({ mutationFn: fn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cms", "content-type-templates"] }) });
}

export function useDeleteContentTypeTemplate() {
  const queryClient = useQueryClient();
  const fn = useServerFn(deleteContentTypeTemplate);
  return useMutation({ mutationFn: fn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cms", "content-type-templates"] }) });
}

export function useCreateContentTypeFromTemplate() {
  const queryClient = useQueryClient();
  const fn = useServerFn(createContentTypeFromTemplate);
  return useMutation({ mutationFn: fn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cms", "content-types"] }) });
}

/* ---------- Fields ---------- */

export function useFields(contentTypeId: string | undefined) {
  const fn = useServerFn(listFields);
  return useQuery({
    queryKey: ["cms", "fields", contentTypeId],
    queryFn: () => fn({ data: { contentTypeId: contentTypeId! } }),
    enabled: !!contentTypeId,
  });
}

export function useCreateField() {
  const queryClient = useQueryClient();
  const fn = useServerFn(createField);
  return useMutation({ mutationFn: fn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cms", "fields"] }) });
}

export function useUpdateField() {
  const queryClient = useQueryClient();
  const fn = useServerFn(updateField);
  return useMutation({ mutationFn: fn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cms", "fields"] }) });
}

export function useDeleteField() {
  const queryClient = useQueryClient();
  const fn = useServerFn(deleteField);
  return useMutation({ mutationFn: fn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cms", "fields"] }) });
}

export function useReorderFields() {
  const queryClient = useQueryClient();
  const fn = useServerFn(reorderFields);
  return useMutation({ mutationFn: fn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cms", "fields"] }) });
}

/* ---------- Entries ---------- */

export function useEntries(contentTypeId: string | undefined, state?: "draft" | "published" | "trashed") {
  const fn = useServerFn(listEntries);
  return useQuery({
    queryKey: ["cms", "entries", contentTypeId, state],
    queryFn: () => fn({ data: { contentTypeId: contentTypeId!, state } }),
    enabled: !!contentTypeId,
  });
}

export function useEntryVersions(entryId: string | undefined) {
  const fn = useServerFn(listEntryVersions);
  return useQuery({
    queryKey: ["cms", "entry-versions", entryId],
    queryFn: () => fn({ data: { entryId: entryId! } }),
    enabled: !!entryId,
  });
}

function invalidateEntries(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["cms", "entries"] });
  queryClient.invalidateQueries({ queryKey: ["cms", "entry-versions"] });
}

export function useCreateEntry() {
  const queryClient = useQueryClient();
  const fn = useServerFn(createEntry);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateEntries(queryClient) });
}

export function useUpdateEntryDraft() {
  const queryClient = useQueryClient();
  const fn = useServerFn(updateEntryDraft);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateEntries(queryClient) });
}

export function usePublishEntry() {
  const queryClient = useQueryClient();
  const fn = useServerFn(publishEntry);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateEntries(queryClient) });
}

export function useUnpublishEntry() {
  const queryClient = useQueryClient();
  const fn = useServerFn(unpublishEntry);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateEntries(queryClient) });
}

export function useRevertEntryToVersion() {
  const queryClient = useQueryClient();
  const fn = useServerFn(revertEntryToVersion);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateEntries(queryClient) });
}

export function useDiscardUnpublishedChanges() {
  const queryClient = useQueryClient();
  const fn = useServerFn(discardUnpublishedChanges);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateEntries(queryClient) });
}

export function useDeleteEntry() {
  const queryClient = useQueryClient();
  const fn = useServerFn(deleteEntry);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateEntries(queryClient) });
}

export function useRestoreEntry() {
  const queryClient = useQueryClient();
  const fn = useServerFn(restoreEntry);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateEntries(queryClient) });
}

export function useForceDeleteEntry() {
  const queryClient = useQueryClient();
  const fn = useServerFn(forceDeleteEntry);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateEntries(queryClient) });
}

export function useDuplicateEntry() {
  const queryClient = useQueryClient();
  const fn = useServerFn(duplicateEntry);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateEntries(queryClient) });
}

export function useBulkTrashEntries() {
  const queryClient = useQueryClient();
  const fn = useServerFn(bulkTrashEntries);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateEntries(queryClient) });
}

export function useBulkPublishEntries() {
  const queryClient = useQueryClient();
  const fn = useServerFn(bulkPublishEntries);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateEntries(queryClient) });
}

export function useImproveFieldText() {
  const fn = useServerFn(improveFieldText);
  return useMutation({ mutationFn: fn });
}

export function useTranslations(entryId: string | undefined) {
  const fn = useServerFn(listTranslations);
  return useQuery({
    queryKey: ["cms", "entry-translations", entryId],
    queryFn: () => fn({ data: { entryId: entryId! } }),
    enabled: !!entryId,
  });
}

function invalidateTranslations(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["cms", "entry-translations"] });
  invalidateEntries(queryClient);
}

export function useLinkTranslation() {
  const queryClient = useQueryClient();
  const fn = useServerFn(linkTranslation);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateTranslations(queryClient) });
}

export function useUnlinkTranslation() {
  const queryClient = useQueryClient();
  const fn = useServerFn(unlinkTranslation);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateTranslations(queryClient) });
}

export function useCreateTranslation() {
  const queryClient = useQueryClient();
  const fn = useServerFn(createTranslation);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateTranslations(queryClient) });
}

export function useTranslateWithAi() {
  const queryClient = useQueryClient();
  const fn = useServerFn(translateWithAi);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateTranslations(queryClient) });
}

export function useExportContentType() {
  const fn = useServerFn(exportContentType);
  return useMutation({ mutationFn: fn });
}

export function useImportContentTypeEntries() {
  const queryClient = useQueryClient();
  const fn = useServerFn(importContentTypeEntries);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateEntries(queryClient) });
}

export function useColumnSettings(page: string | undefined) {
  const fn = useServerFn(getColumnSettings);
  return useQuery({
    queryKey: ["cms", "column-settings", page],
    queryFn: () => fn({ data: { page: page! } }),
    enabled: !!page,
  });
}

export function useSaveColumnSettings() {
  const queryClient = useQueryClient();
  const fn = useServerFn(saveColumnSettings);
  return useMutation({
    mutationFn: fn,
    onSuccess: (_result, variables) => queryClient.invalidateQueries({ queryKey: ["cms", "column-settings", variables.data.page] }),
  });
}

/* ---------- Pages ---------- */

export function usePages(workspaceId: string | undefined) {
  const fn = useServerFn(listPages);
  return useQuery({
    queryKey: ["cms", "pages", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

function invalidatePages(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["cms", "pages"] });
}

export function useCreatePage() {
  const queryClient = useQueryClient();
  const fn = useServerFn(createPage);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidatePages(queryClient) });
}

export function useSavePageDraft() {
  const queryClient = useQueryClient();
  const fn = useServerFn(savePageDraft);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidatePages(queryClient) });
}

export function usePublishPage() {
  const queryClient = useQueryClient();
  const fn = useServerFn(publishPage);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidatePages(queryClient) });
}

export function useUnpublishPage() {
  const queryClient = useQueryClient();
  const fn = useServerFn(unpublishPage);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidatePages(queryClient) });
}

export function usePageVersions(pageId: string | undefined) {
  const fn = useServerFn(listPageVersions);
  return useQuery({
    queryKey: ["cms", "page-versions", pageId],
    queryFn: () => fn({ data: { pageId: pageId! } }),
    enabled: !!pageId,
  });
}

export function useRevertPageToVersion() {
  const queryClient = useQueryClient();
  const fn = useServerFn(revertPageToVersion);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidatePages(queryClient) });
}

export function useDeletePage() {
  const queryClient = useQueryClient();
  const fn = useServerFn(deletePage);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidatePages(queryClient) });
}

export function useMovePage() {
  const queryClient = useQueryClient();
  const fn = useServerFn(movePage);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidatePages(queryClient) });
}

export function useSchedulePagePublish() {
  const queryClient = useQueryClient();
  const fn = useServerFn(schedulePagePublish);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidatePages(queryClient) });
}

/* ---------- Redirects ---------- */

export function useRedirects(workspaceId: string | undefined) {
  const fn = useServerFn(listRedirects);
  return useQuery({
    queryKey: ["cms", "redirects", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

export function useCreateRedirect() {
  const queryClient = useQueryClient();
  const fn = useServerFn(createRedirect);
  return useMutation({ mutationFn: fn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cms", "redirects"] }) });
}

export function useDeleteRedirect() {
  const queryClient = useQueryClient();
  const fn = useServerFn(deleteRedirect);
  return useMutation({ mutationFn: fn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cms", "redirects"] }) });
}

/* ---------- Menus ---------- */

export function useMenus(workspaceId: string | undefined) {
  const fn = useServerFn(listMenus);
  return useQuery({
    queryKey: ["cms", "menus", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

/** The real nav_menu widget's `navMenus` prop source — pre-nested {type, label, url, children}, matching navMenuInspectors.jsx's expectations exactly. */
export function useMenusForEditor(workspaceId: string | undefined) {
  const fn = useServerFn(listMenusForEditor);
  return useQuery({
    queryKey: ["cms", "menus-for-editor", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

export function useFormSubmissions(workspaceId: string | undefined) {
  const fn = useServerFn(listFormSubmissions);
  return useQuery({
    queryKey: ["cms", "form-submissions", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

export function useDeleteFormSubmission() {
  const fn = useServerFn(deleteFormSubmission);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cms", "form-submissions"] }),
  });
}

function invalidateMenus(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["cms", "menus"] });
}

export function useCreateMenu() {
  const queryClient = useQueryClient();
  const fn = useServerFn(createMenu);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateMenus(queryClient) });
}

export function useDeleteMenu() {
  const queryClient = useQueryClient();
  const fn = useServerFn(deleteMenu);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateMenus(queryClient) });
}

export function useCreateMenuItem() {
  const queryClient = useQueryClient();
  const fn = useServerFn(createMenuItem);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateMenus(queryClient) });
}

export function useDeleteMenuItem() {
  const queryClient = useQueryClient();
  const fn = useServerFn(deleteMenuItem);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateMenus(queryClient) });
}

/* ---------- Reusable components ---------- */

export function useComponents(workspaceId: string | undefined) {
  const fn = useServerFn(listComponents);
  return useQuery({
    queryKey: ["cms", "components", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

function invalidateComponents(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["cms", "components"] });
}

export function useCreateComponent() {
  const queryClient = useQueryClient();
  const fn = useServerFn(createComponent);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateComponents(queryClient) });
}

export function useUpdateComponent() {
  const queryClient = useQueryClient();
  const fn = useServerFn(updateComponent);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateComponents(queryClient) });
}

export function useDeleteComponent() {
  const queryClient = useQueryClient();
  const fn = useServerFn(deleteComponent);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateComponents(queryClient) });
}

/* ---------- Site layouts (header/footer/mega-menu) ---------- */

export function useSiteLayouts(workspaceId: string | undefined, type?: "header" | "footer" | "megamenu") {
  const fn = useServerFn(listSiteLayouts);
  return useQuery({
    queryKey: ["cms", "site-layouts", workspaceId, type],
    queryFn: () => fn({ data: { workspaceId: workspaceId!, type } }),
    enabled: !!workspaceId,
  });
}

function invalidateSiteLayouts(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["cms", "site-layouts"] });
}

export function useCreateSiteLayout() {
  const queryClient = useQueryClient();
  const fn = useServerFn(createSiteLayout);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateSiteLayouts(queryClient) });
}

export function useSaveSiteLayoutDraft() {
  const queryClient = useQueryClient();
  const fn = useServerFn(saveSiteLayoutDraft);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateSiteLayouts(queryClient) });
}

export function usePublishSiteLayout() {
  const queryClient = useQueryClient();
  const fn = useServerFn(publishSiteLayout);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateSiteLayouts(queryClient) });
}

export function useDeleteSiteLayout() {
  const queryClient = useQueryClient();
  const fn = useServerFn(deleteSiteLayout);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateSiteLayouts(queryClient) });
}

/* ---------- Email campaigns ---------- */

export function useEmailCampaigns(workspaceId: string | undefined) {
  const fn = useServerFn(listEmailCampaigns);
  return useQuery({
    queryKey: ["cms", "email-campaigns", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

function invalidateCampaigns(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: ["cms", "email-campaigns"] });
}

export function useCreateEmailCampaign() {
  const queryClient = useQueryClient();
  const fn = useServerFn(createEmailCampaign);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateCampaigns(queryClient) });
}

export function useSaveEmailCampaignDraft() {
  const queryClient = useQueryClient();
  const fn = useServerFn(saveEmailCampaignDraft);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateCampaigns(queryClient) });
}

export function useCreateEmailCampaignVariant() {
  const queryClient = useQueryClient();
  const fn = useServerFn(createEmailCampaignVariant);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateCampaigns(queryClient) });
}

export function useEmailCampaignVariants(campaignId: string | undefined) {
  const fn = useServerFn(listEmailCampaignVariants);
  return useQuery({
    queryKey: ["cms", "email-campaign-variants", campaignId],
    queryFn: () => fn({ data: { campaignId: campaignId! } }),
    enabled: !!campaignId,
  });
}

export function useUpdateEmailCampaignVariant() {
  const fn = useServerFn(updateEmailCampaignVariant);
  return useMutation({ mutationFn: fn });
}

export function useDeleteEmailCampaignVariant() {
  const fn = useServerFn(deleteEmailCampaignVariant);
  return useMutation({ mutationFn: fn });
}

export function useSetWinningEmailCampaignVariant() {
  const fn = useServerFn(setWinningEmailCampaignVariant);
  return useMutation({ mutationFn: fn });
}

export function useDeleteEmailCampaign() {
  const queryClient = useQueryClient();
  const fn = useServerFn(deleteEmailCampaign);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateCampaigns(queryClient) });
}

export function usePreviewEmailCampaignPersonalized() {
  const fn = useServerFn(previewEmailCampaignPersonalized);
  return useMutation({ mutationFn: fn });
}

export function useGenerateEmailText() {
  const fn = useServerFn(generateEmailText);
  return useMutation({ mutationFn: fn });
}

export function useUpdateCampaignAudience() {
  const queryClient = useQueryClient();
  const fn = useServerFn(updateCampaignAudience);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateCampaigns(queryClient) });
}

export function useSendTestEmail() {
  const fn = useServerFn(sendTestEmail);
  return useMutation({ mutationFn: fn });
}

export function useSendEmailCampaign() {
  const queryClient = useQueryClient();
  const fn = useServerFn(sendEmailCampaign);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateCampaigns(queryClient) });
}

export function useCampaignDeliveryReport(campaignId: string | undefined) {
  const fn = useServerFn(getCampaignDeliveryReport);
  return useQuery({
    queryKey: ["cms", "campaign-delivery-report", campaignId],
    queryFn: () => fn({ data: { id: campaignId! } }),
    enabled: !!campaignId,
  });
}

/* ---------- Templates ---------- */

export function useTemplates(workspaceId: string | undefined, kind: "page" | "email") {
  const fn = useServerFn(listTemplates);
  return useQuery({
    queryKey: ["cms", "templates", workspaceId, kind],
    queryFn: () => fn({ data: { workspaceId: workspaceId!, kind } }),
    enabled: !!workspaceId,
  });
}

export function useSaveAsTemplate() {
  const queryClient = useQueryClient();
  const fn = useServerFn(saveAsTemplate);
  return useMutation({ mutationFn: fn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cms", "templates"] }) });
}

export function useApplyTemplateToPage() {
  const queryClient = useQueryClient();
  const fn = useServerFn(applyTemplateToPage);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidatePages(queryClient) });
}

export function useApplyTemplateToCampaign() {
  const queryClient = useQueryClient();
  const fn = useServerFn(applyTemplateToCampaign);
  return useMutation({ mutationFn: fn, onSuccess: () => invalidateCampaigns(queryClient) });
}

export function useDeleteTemplate() {
  const queryClient = useQueryClient();
  const fn = useServerFn(deleteTemplate);
  return useMutation({ mutationFn: fn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cms", "templates"] }) });
}

/* ---------- Design tokens ---------- */

export function useDesignTokens(workspaceId: string | undefined) {
  const fn = useServerFn(getDesignTokens);
  return useQuery({
    queryKey: ["cms", "design-tokens", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

export function useSaveDesignTokens() {
  const queryClient = useQueryClient();
  const fn = useServerFn(saveDesignTokens);
  return useMutation({ mutationFn: fn, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["cms", "design-tokens"] }) });
}
