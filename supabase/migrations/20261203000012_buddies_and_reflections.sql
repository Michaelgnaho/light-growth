-- 1. Buddy pairs are mutual and locked: pairing A with B pairs B with A, and neither can be paired with
--    anyone else until an admin removes the pairing (clear_buddy).
-- 2. Buddies hear about each other's activity: a written report now emails the buddy too, and the
--    buddy screen shows the last 7 days and the missed-day streak.
-- 3. Reflections: a member can choose to share a written report with the community. Shared reflections
--    are readable by everyone, signed in or not (first name only). Admins can hide any of them.

-- ---------------------------------------------------------------- 1. locked, mutual pairs
create or replace function public.set_buddy(p_a uuid, p_b uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_a = p_b then raise exception 'A member cannot be their own buddy'; end if;
  if exists (select 1 from public.profiles where id in (p_a, p_b) and 'member' <> all (roles)) then
    raise exception 'Only members can be buddies';
  end if;
  if exists (select 1 from public.profiles where id in (p_a, p_b) and buddy_id is not null)
     or exists (select 1 from public.profiles where buddy_id in (p_a, p_b)) then
    raise exception 'One of these people already has a buddy. Remove that pairing first, then pair them again.';
  end if;
  update public.profiles set buddy_id = p_b where id = p_a;
  update public.profiles set buddy_id = p_a where id = p_b;
  perform public.log_audit('set_buddy', 'profiles', p_a::text, jsonb_build_object('buddy', p_b));
end $$;

-- ---------------------------------------------------------------- 2. buddy updates
insert into public.notification_templates (key, channel, subject, body) values
  ('buddy_written_report', 'email', '{{member_name}} wrote their report',
   'Hi {{first_name}}, your buddy {{member_name}} wrote their report for {{day}}. Send them a word of encouragement.')
on conflict do nothing;

create or replace function public.notify_on_written_report() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m public.profiles;
begin
  select * into m from public.profiles where id = new.user_id;
  if m.buddy_id is not null then
    perform public.enqueue_email(m.buddy_id, 'buddy_written_report',
      jsonb_build_object('member_name', m.full_name, 'day', new.day_date),
      'buddy_wr:' || new.id, 'buddy');
  end if;
  return new;
end $$;

drop trigger if exists written_reports_notify on public.written_reports;
create trigger written_reports_notify
  after insert on public.written_reports
  for each row execute function public.notify_on_written_report();

-- The buddy sees effective statuses only (no override details, no report text), plus a short history.
create or replace function public.buddy_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare b public.profiles; md public.member_days; wk numeric;
begin
  select bp.* into b
    from public.profiles me join public.profiles bp on bp.id = me.buddy_id
   where me.id = auth.uid() and me.status = 'active' and bp.status = 'active';
  if not found then return null; end if;

  select * into md from public.member_days
   where user_id = b.id and release_at <= now() order by day_date desc limit 1;
  wk := public.week_avg(b.id, public.community_today());

  return jsonb_build_object(
    'buddy_id', b.id, 'name', b.full_name, 'level', b.level, 'day', md.day_date,
    'today_score', case when md.user_id is null then null
                        else coalesce(md.score, public.live_day_score(md.user_id, md.day_date)) end,
    'week_avg', wk, 'week_grade', public.weekly_grade(wk),
    'missed_streak', public.missed_streak(b.id),
    'wrote_report_today', case when md.user_id is null then false
                               else exists (select 1 from public.written_reports w
                                             where w.user_id = b.id and w.day_date = md.day_date) end,
    'recent', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'day', x.day_date,
                 'score', coalesce(x.score, public.live_day_score(b.id, x.day_date)),
                 'wrote_report', exists (select 1 from public.written_reports w
                                          where w.user_id = b.id and w.day_date = x.day_date))
               order by x.day_date desc)
        from (select * from public.member_days
               where user_id = b.id and release_at <= now()
               order by day_date desc limit 7) x), '[]'::jsonb),
    'tasks', coalesce((
        select jsonb_agg(jsonb_build_object('title', dt.title, 'is_oral', dt.is_oral, 'status', r.status)
                         order by dt.sort_order, dt.title)
        from public.daily_tasks dt
        left join public.task_reports r on r.daily_task_id = dt.id and r.user_id = b.id
        where dt.day_date = md.day_date and dt.level = md.level), '[]'::jsonb));
end $$;

-- ---------------------------------------------------------------- 3. shared reflections
alter table public.written_reports
  add column if not exists shared boolean not null default false,
  add column if not exists hidden boolean not null default false;
create index if not exists written_reports_shared_idx on public.written_reports (updated_at desc) where shared and not hidden;

drop function if exists public.submit_written_report(date, text);
create or replace function public.submit_written_report(p_day date, p_body text, p_share boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare md public.member_days; voice_on boolean; o record; body text := btrim(coalesce(p_body, ''));
begin
  if not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;
  select s.voice_notes_enabled into voice_on from public.settings s;
  select * into md from public.member_days where user_id = auth.uid() and day_date = p_day;
  if not found then raise exception 'There are no tasks assigned to you for that day' using errcode = '42501'; end if;
  if md.closed_at is not null or now() >= md.deadline_at or now() < md.release_at then
    raise exception 'Reporting is closed for this day';
  end if;
  if length(body) < 10 then raise exception 'Please write a little more (at least 10 characters)'; end if;
  if length(body) > 5000 then raise exception 'Your report is too long (5000 characters at most)'; end if;

  insert into public.written_reports (user_id, day_date, body, shared)
  values (auth.uid(), p_day, body, coalesce(p_share, false))
  on conflict (user_id, day_date) do update
    set body = excluded.body, shared = excluded.shared, updated_at = now();

  if not coalesce(voice_on, false) then
    for o in select id from public.daily_tasks where day_date = p_day and level = md.level and is_oral loop
      insert into public.task_reports as tr (daily_task_id, user_id, day_date, status, source)
      values (o.id, auth.uid(), p_day, 'done', 'member')
      on conflict (daily_task_id, user_id) do update
        set status = 'done', source = 'member', reported_at = now(), updated_at = now()
        where tr.source <> 'mentor_override';
    end loop;
  end if;
end $$;

-- Readable by everyone, including visitors who are not signed in. First name only.
create or replace function public.public_reflections(p_limit int default 30, p_before timestamptz default null)
returns table (id uuid, first_name text, member_level int, day_date date, body text, posted_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select w.id, split_part(btrim(p.full_name), ' ', 1), p.level, w.day_date, w.body, w.updated_at
    from public.written_reports w
    join public.profiles p on p.id = w.user_id
   where w.shared and not w.hidden and p.status = 'active'
     and (p_before is null or w.updated_at < p_before)
   order by w.updated_at desc
   limit least(greatest(p_limit, 1), 100);
$$;

-- Moderation (spec 7.6): admins see every shared reflection and can hide or show it again.
create or replace function public.admin_reflections(p_limit int default 100)
returns table (id uuid, full_name text, day_date date, body text, hidden boolean, posted_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select w.id, p.full_name, w.day_date, w.body, w.hidden, w.updated_at
      from public.written_reports w join public.profiles p on p.id = w.user_id
     where w.shared
     order by w.updated_at desc
     limit least(greatest(p_limit, 1), 300);
end $$;

create or replace function public.admin_set_reflection_hidden(p_id uuid, p_hidden boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.written_reports set hidden = p_hidden where id = p_id;
  perform public.log_audit(case when p_hidden then 'hide_reflection' else 'show_reflection' end,
                           'written_reports', p_id::text, '{}');
end $$;

revoke execute on function
  public.submit_written_report(date, text, boolean), public.public_reflections(int, timestamptz),
  public.admin_reflections(int), public.admin_set_reflection_hidden(uuid, boolean),
  public.set_buddy(uuid, uuid), public.buddy_overview(), public.notify_on_written_report()
from public, anon;
grant execute on function
  public.submit_written_report(date, text, boolean), public.admin_reflections(int),
  public.admin_set_reflection_hidden(uuid, boolean), public.set_buddy(uuid, uuid), public.buddy_overview()
to authenticated;
grant execute on function public.public_reflections(int, timestamptz) to anon, authenticated;
