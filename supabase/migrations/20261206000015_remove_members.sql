-- Light Growth Academy, 6 December 2026
-- Lets an admin REMOVE a person for good (not only suspend them).
--
-- Deleting a person deletes their login and, by cascade, everything of theirs: reports, scores,
-- reflections, voice-note records, chat messages, notification settings and consents. A few places
-- only remember "who did this" (a mentor's override, who granted extra time, who decided a level
-- review). Those must not block the removal, so the person is simply forgotten there.

alter table public.overrides
  alter column mentor_id drop not null,
  drop constraint overrides_mentor_id_fkey,
  drop constraint overrides_reversed_by_fkey,
  add constraint overrides_mentor_id_fkey   foreign key (mentor_id)   references public.profiles (id) on delete set null,
  add constraint overrides_reversed_by_fkey foreign key (reversed_by) references public.profiles (id) on delete set null;

alter table public.extensions
  alter column granted_by drop not null,
  drop constraint extensions_granted_by_fkey,
  add constraint extensions_granted_by_fkey foreign key (granted_by) references public.profiles (id) on delete set null;

alter table public.level_review_items
  drop constraint level_review_items_decided_by_fkey,
  add constraint level_review_items_decided_by_fkey foreign key (decided_by) references public.profiles (id) on delete set null;

-- Step 1 (called by the server before it deletes anything): is this allowed? Returns the person's name.
create or replace function public.admin_check_member_removal(p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.profiles;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  select * into t from public.profiles where id = p_user;
  if not found then raise exception 'That person was not found'; end if;
  if p_user = auth.uid() then raise exception 'You cannot remove your own account'; end if;
  if 'admin' = any (t.roles) and t.status = 'active'
     and not exists (select 1 from public.profiles o
                      where o.id <> p_user and o.status = 'active' and 'admin' = any (o.roles)) then
    raise exception 'You cannot remove the last admin';
  end if;
  return t.full_name;
end $$;

-- Step 2 (after the person is gone): write it in the activity log. Only a name, no contact details.
create or replace function public.log_member_removal(p_user uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if exists (select 1 from public.profiles where id = p_user) then
    raise exception 'That person has not been removed';
  end if;
  perform public.log_audit('remove_member', 'profiles', p_user::text, jsonb_build_object('name', left(coalesce(p_name, ''), 120)));
end $$;

revoke execute on function public.admin_check_member_removal(uuid), public.log_member_removal(uuid, text) from public, anon;
grant  execute on function public.admin_check_member_removal(uuid), public.log_member_removal(uuid, text) to authenticated;
