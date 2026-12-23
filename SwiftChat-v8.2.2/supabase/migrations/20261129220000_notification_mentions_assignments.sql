-- Make Profile → Notifications "Mentions" and "Assignments" real.
--
-- 1. tg_notes_mentions_notify wrote to columns that no longer exist
--    (workspace_id, kind), so any CRM note with @mentions failed to save.
-- 2. Inbox internal notes (conversation_notes.mentions) never notified anyone.
-- 3. Assigning a conversation or changing a deal owner never notified anyone.
-- The app shows a desktop alert for these categories when the user's
-- push_mentions / push_assignments preference is on, and the digest e-mail
-- lists unread ones.
-- 4. Schedules the notification digest cron.

create or replace function public.tg_notes_mentions_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare m uuid; org_id uuid;
begin
  if new.mentions is null or array_length(new.mentions, 1) is null then return new; end if;
  select organization_id into org_id from public.workspaces where id = new.workspace_id;
  foreach m in array new.mentions loop
    if m <> coalesce(new.author_id, '00000000-0000-0000-0000-000000000000'::uuid) then
      insert into public.notifications(user_id, organization_id, category, title, body, data)
      values (m, org_id, 'mention', 'You were mentioned in a note', left(new.body, 200),
        jsonb_build_object('note_id', new.id, 'entity_type', new.entity_type,
          'entity_id', new.entity_id, 'author_id', new.author_id, 'workspace_id', new.workspace_id));
    end if;
  end loop;
  return new;
end $$;

create or replace function public.tg_conversation_notes_mentions_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare m uuid; org_id uuid; old_mentions uuid[];
begin
  if new.mentions is null or array_length(new.mentions, 1) is null then return new; end if;
  old_mentions := case when tg_op = 'UPDATE' then coalesce(old.mentions, '{}') else '{}' end;
  select organization_id into org_id from public.workspaces where id = new.workspace_id;
  foreach m in array new.mentions loop
    if m <> coalesce(new.author_id, '00000000-0000-0000-0000-000000000000'::uuid)
       and not (m = any(old_mentions)) then
      insert into public.notifications(user_id, organization_id, category, title, body, action_url, data)
      values (m, org_id, 'mention', 'You were mentioned in a conversation', left(new.body, 200),
        '/inbox?conversationId=' || new.conversation_id::text,
        jsonb_build_object('conversation_note_id', new.id, 'conversation_id', new.conversation_id,
          'author_id', new.author_id, 'workspace_id', new.workspace_id));
    end if;
  end loop;
  return new;
end $$;

drop trigger if exists tg_conversation_notes_mentions_notify on public.conversation_notes;
create trigger tg_conversation_notes_mentions_notify
  after insert or update of mentions on public.conversation_notes
  for each row execute function public.tg_conversation_notes_mentions_notify();

create or replace function public.tg_assignment_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare recipient uuid; org_id uuid; label text; headline text; target text; payload jsonb;
begin
  if tg_table_name = 'conversations' then
    recipient := new.assigned_to;
    if recipient is null or (tg_op = 'UPDATE' and recipient is not distinct from old.assigned_to) then return new; end if;
    select coalesce(nullif(c.name, ''), nullif(c.first_name, ''), c.phone) into label
      from public.contacts c where c.id = new.contact_id;
    headline := 'Conversation assigned to you';
    target := '/inbox?conversationId=' || new.id::text;
    payload := jsonb_build_object('conversation_id', new.id, 'workspace_id', new.workspace_id);
  else
    recipient := new.owner_id;
    if recipient is null or (tg_op = 'UPDATE' and recipient is not distinct from old.owner_id) then return new; end if;
    label := new.title;
    headline := 'Deal assigned to you';
    target := '/deals/' || new.id::text;
    payload := jsonb_build_object('deal_id', new.id, 'workspace_id', new.workspace_id);
  end if;
  -- Don't notify people about what they did themselves.
  if recipient = auth.uid() then return new; end if;
  select organization_id into org_id from public.workspaces where id = new.workspace_id;
  insert into public.notifications(user_id, organization_id, category, title, body, action_url, data)
  values (recipient, org_id, 'assignment', headline, label, target, payload);
  return new;
end $$;

drop trigger if exists tg_conversations_assignment_notify on public.conversations;
create trigger tg_conversations_assignment_notify
  after insert or update of assigned_to on public.conversations
  for each row execute function public.tg_assignment_notify();

drop trigger if exists tg_deals_assignment_notify on public.deals;
create trigger tg_deals_assignment_notify
  after insert or update of owner_id on public.deals
  for each row execute function public.tg_assignment_notify();

-- Daily at 08:00 UTC; the endpoint decides who is due (daily / weekly on
-- Mondays / monthly on the 1st).
do $$
begin
  perform cron.unschedule('notification-digest-daily')
    where exists (select 1 from cron.job where jobname = 'notification-digest-daily');
  perform cron.schedule('notification-digest-daily', '0 8 * * *',
    $c$SELECT public._wa_cron_post('/api/public/hooks/notification-digest');$c$);
end $$;
