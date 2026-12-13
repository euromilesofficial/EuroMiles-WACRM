-- render.ts's form_text/form_email/form_textarea/form_select/
-- form_checkbox/form_radio/form_submit widgets have rendered real <input>/
-- <textarea>/<button type="submit"> markup since they were added (final
-- audit round 4), but nothing ever wrapped them in a <form> element with
-- a real action, and no table or route existed to receive a submission —
-- the "Lead forms" template category (round 5) would have shipped
-- visually complete but functionally inert. Pages are served as static,
-- unhydrated HTML (src/routes/api/public/cms-pages/$.ts serves the cached
-- html_content directly), so submission has to work via a plain HTML POST,
-- no client JS required.
--
-- Insert happens through a service-role client in the public submit route
-- (src/routes/api/public/cms-forms/submit.ts), not through an authenticated
-- workspace member — there is no logged-in user on the public side of a
-- lead form — so there is deliberately no public/anon INSERT policy here.
-- Only workspace members can ever read submissions back out.
CREATE TABLE IF NOT EXISTS public.cms_form_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  page_id uuid REFERENCES public.cms_pages(id) ON DELETE SET NULL,
  data jsonb NOT NULL,
  ip_address text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.cms_form_submissions ENABLE ROW LEVEL SECURITY;

GRANT SELECT, DELETE ON public.cms_form_submissions TO authenticated;
GRANT ALL ON public.cms_form_submissions TO service_role;

CREATE POLICY "cms_form_submissions readable by workspace member" ON public.cms_form_submissions
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));

CREATE POLICY "cms_form_submissions deletable by workspace member" ON public.cms_form_submissions
  FOR DELETE TO authenticated
  USING (public.is_workspace_member(workspace_id, auth.uid()));

CREATE INDEX IF NOT EXISTS cms_form_submissions_workspace_idx ON public.cms_form_submissions(workspace_id, created_at DESC);
CREATE INDEX IF NOT EXISTS cms_form_submissions_page_idx ON public.cms_form_submissions(page_id);
