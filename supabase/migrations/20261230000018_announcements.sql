-- Admin announcements: one email to all members, all mentors, or members on chosen levels.
create table public.announcements (
  id          uuid primary key default gen_random_uuid(),
  subject     text not null,
  body        text not null,
  audience    text not null check (audience in ('members', 'mentors', 'levels')),
  levels      int[] not null default '{}',
  recipients  int not null default 0,
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
-- Only the functions below read or write this table.
alter table public.announcements enable row level security;

insert into public.notification_templates (key, channel, subject, body) values
  ('announcement', 'email', '{{subject}}', E'Hi {{first_name}},\n\n{{message}}')
on conflict do nothing;

-- Who would get it: active accounts in the audience that have emails switched on.
create or replace function public.announcement_audience(p_audience text, p_levels int[])
returns setof uuid language sql stable security definer set search_path = '' as $$
  select p.id from public.profiles p
   where p.status = 'active' and p.notify_email
     and case p_audience
           when 'members' then 'member' = any (p.roles)
           when 'mentors' then 'mentor' = any (p.roles)
           when 'levels'  then 'member' = any (p.roles) and p.level = any (p_levels)
           else false
         end;
$$;
revoke execute on function public.announcement_audience(text, int[]) from public, anon, authenticated;

create or replace function public.announcement_count(p_audience text, p_levels int[] default '{}')
returns int language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return (select count(*)::int from public.announcement_audience(p_audience, p_levels));
end $$;

create or replace function public.send_announcement(
  p_subject text, p_body text, p_audience text, p_levels int[] default '{}')
returns int language plpgsql security definer set search_path = '' as $$
declare
  subj text := btrim(coalesce(p_subject, ''));
  msg  text := btrim(coalesce(p_body, ''));
  lv   int[] := case when p_audience = 'levels' then coalesce(p_levels, '{}') else '{}' end;
  aid  uuid; n int;
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_audience not in ('members', 'mentors', 'levels') then raise exception 'Choose who should get this'; end if;
  if p_audience = 'levels' and cardinality(lv) = 0 then raise exception 'Choose at least one level'; end if;
  if subj = '' or length(subj) > 150 then raise exception 'Enter a subject of up to 150 characters'; end if;
  if msg = '' or length(msg) > 10000 then raise exception 'Enter a message of up to 10,000 characters'; end if;

  -- Guards against a double tap sending the same thing twice.
  if exists (select 1 from public.announcements a
              where a.subject = subj and a.body = msg and a.audience = p_audience and a.levels = lv
                and a.created_at > now() - interval '5 minutes') then
    raise exception 'This announcement was already sent a moment ago';
  end if;

  insert into public.announcements (subject, body, audience, levels, created_by)
  values (subj, msg, p_audience, lv, auth.uid()) returning id into aid;

  insert into public.notifications (user_id, channel, template_key, payload, status, dedupe_key)
  select r, 'email'::public.notify_channel, 'announcement',
         jsonb_build_object('subject', subj, 'message', msg), 'queued'::public.notify_status,
         'announcement:' || aid
    from public.announcement_audience(p_audience, lv) as r
  on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'No one in that group can receive email'; end if;

  update public.announcements set recipients = n where id = aid;
  perform public.log_audit('announcement.send', 'announcements', aid::text,
    jsonb_build_object('subject', subj, 'audience', p_audience, 'levels', lv, 'recipients', n));
  return n;
end $$;

create or replace function public.announcement_history()
returns table (id uuid, subject text, body text, audience text, levels int[], recipients int,
               sent int, failed int, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select a.id, a.subject, a.body, a.audience, a.levels, a.recipients,
           count(n.id) filter (where n.status in ('sent', 'delivered'))::int,
           count(n.id) filter (where n.status = 'failed')::int,
           a.created_at
      from public.announcements a
      left join public.notifications n on n.dedupe_key = 'announcement:' || a.id and n.channel = 'email'
     group by a.id
     order by a.created_at desc
     limit 30;
end $$;

revoke execute on function
  public.announcement_count(text, int[]), public.send_announcement(text, text, text, int[]), public.announcement_history()
from public, anon;
grant execute on function
  public.announcement_count(text, int[]), public.send_announcement(text, text, text, int[]), public.announcement_history()
to authenticated;
