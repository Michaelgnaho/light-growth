-- Light Growth Academy: email notifications, WhatsApp group link, and the new task repeat options.
--
-- Who gets what (everything by email; each group can be switched off in the app under Reminders):
--   * Admins   : a new person registered, a level review is ready, a member has a red alert
--   * Buddies  : their buddy reported on a task (Done / Partial / Not done)
--   * Mentors  : one of their members has reported on all of the day's tasks
--   * Members  : today's tasks have been released
-- Rows are queued in public.notifications; the app's /api/notifications/dispatch route sends them.

-- ---------------------------------------------------------------- preferences and settings
alter table public.profiles
  add column if not exists notify_admin  boolean not null default true,
  add column if not exists notify_buddy  boolean not null default true,
  add column if not exists notify_mentor boolean not null default true,
  add column if not exists notify_tasks  boolean not null default true;

alter table public.settings add column if not exists whatsapp_group_url text;

-- Links shown to people who are still waiting for approval. Readable by visitors too.
create or replace function public.community_links() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('whatsapp_group_url', nullif(btrim(s.whatsapp_group_url), '')) from public.settings s;
$$;
revoke execute on function public.community_links() from public;
grant execute on function public.community_links() to anon, authenticated;

-- ---------------------------------------------------------------- email queue helpers
-- Queue ONE email for ONE person. p_pref: 'admin' | 'buddy' | 'mentor' | 'tasks' (their on/off switch).
create or replace function public.enqueue_email(
  p_user uuid, p_key text, p_payload jsonb, p_dedupe text, p_pref text default null)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, channel, template_key, payload, status, dedupe_key)
  select p.id, 'email'::public.notify_channel, p_key, coalesce(p_payload, '{}'::jsonb),
         'queued'::public.notify_status, p_dedupe
  from public.profiles p
  where p.id = p_user and p.status = 'active' and p.notify_email
    and case p_pref
          when 'admin'  then p.notify_admin
          when 'buddy'  then p.notify_buddy
          when 'mentor' then p.notify_mentor
          when 'tasks'  then p.notify_tasks
          else true
        end
  on conflict do nothing;
$$;

create or replace function public.notify_admins(p_key text, p_payload jsonb, p_dedupe text)
returns void language sql security definer set search_path = '' as $$
  select public.enqueue_email(a.id, p_key, p_payload, p_dedupe, 'admin')
  from public.profiles a
  where a.status = 'active' and 'admin' = any (a.roles);
$$;

revoke execute on function
  public.enqueue_email(uuid, text, jsonb, text, text),
  public.notify_admins(text, jsonb, text)
from public, anon, authenticated;

-- The dispatcher only sends email, so only claim email rows.
create or replace function public.claim_notifications(p_limit int default 50)
returns setof public.notifications
language sql security definer set search_path = '' as $$
  update public.notifications n
     set status = 'sending', attempts = n.attempts + 1, claimed_at = now()
   where n.id in (select q.id from public.notifications q
                   where q.status = 'queued' and q.channel = 'email' and q.next_attempt_at <= now()
                   order by q.created_at limit p_limit for update skip locked)
  returning n.*;
$$;

-- ---------------------------------------------------------------- email wording
insert into public.notification_templates (key, channel, subject, body) values
  ('tasks_released',  'email', 'Your Academy tasks for today are ready',
   E'Hi {{first_name}},\n\nYour {{count}} task(s) for today are ready:\n\n{{task_list}}\n\nOpen the app and report as you go. You have 24 hours.'),
  ('buddy_report',    'email', '{{member_name}} reported: {{status}}',
   E'Hi {{first_name}},\n\nYour buddy {{member_name}} marked "{{task}}" as {{status}} for {{day}}.\n\nA kind word to your buddy goes a long way.'),
  ('mentor_all_done', 'email', '{{member_name}} has reported on all of today''s tasks',
   E'Hi {{first_name}},\n\n{{member_name}} has reported on every task for {{day}}: {{summary}}.'),
  ('admin_new_member','email', 'New member: {{member_name}}',
   E'Hi {{first_name}},\n\n{{member_name}} ({{email}}) has just registered.\n\n{{note}}'),
  ('admin_review_ready','email', 'Level review ready: {{count}} suggested for promotion',
   E'Hi {{first_name}},\n\nA level review for {{date}} has been prepared. {{count}} member(s) are suggested for promotion.\n\nOpen Level reviews in the admin area to decide who moves up.')
on conflict do nothing;

-- ---------------------------------------------------------------- task repeat rules
-- once = on the first day only; daily; weekly = every 7 days from the first day; biweekly = every 14 days.
create or replace function public.task_is_due(p_rec public.task_recurrence, p_start date, p_end date, p_day date)
returns boolean language sql immutable set search_path = '' as $$
  select p_start <= p_day
     and (p_end is null or p_end >= p_day)
     and case p_rec::text
           when 'once'   then p_day = p_start
           when 'daily'  then true
           when 'weekly' then (p_day - p_start) % 7 = 0
           else               (p_day - p_start) % 14 = 0
         end;
$$;

create or replace function public.materialize_daily_tasks(p_day date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.daily_tasks (task_id, level, day_date, title, is_oral, sort_order)
  select t.id, t.level, p_day, t.title, t.is_oral, t.sort_order
  from public.tasks t
  where not t.archived
    and public.task_is_due(t.recurrence, t.start_date, t.end_date, p_day)
  on conflict (task_id, day_date) do update
    set title = excluded.title, is_oral = excluded.is_oral,
        sort_order = excluded.sort_order, level = excluded.level
    where not exists (select 1 from public.task_reports r where r.daily_task_id = public.daily_tasks.id);

  delete from public.daily_tasks d
  where d.day_date = p_day
    and not exists (select 1 from public.task_reports r where r.daily_task_id = d.id)
    and (d.task_id is null or not exists (
          select 1 from public.tasks t
          where t.id = d.task_id and not t.archived
            and public.task_is_due(t.recurrence, t.start_date, t.end_date, p_day)));
end $$;

-- ---------------------------------------------------------------- members: "today's tasks are ready"
create or replace function public.open_day(p_day date) returns int
language plpgsql security definer set search_path = '' as $$
declare s public.settings; rel timestamptz; n int;
begin
  select * into s from public.settings;
  rel := ((p_day + s.release_time)::timestamp at time zone s.community_tz);
  if now() < rel or now() >= rel + interval '24 hours' then
    return 0;
  end if;
  perform public.materialize_daily_tasks(p_day);
  insert into public.member_days (user_id, day_date, level, release_at, deadline_at)
  select p.id, p_day, p.level, rel, rel + interval '24 hours'
  from public.profiles p
  where p.status = 'active' and 'member' = any (p.roles)
    and exists (select 1 from public.daily_tasks d where d.day_date = p_day and d.level = p.level)
  on conflict do nothing;
  get diagnostics n = row_count;

  -- One email per member per day (deduped, so running this again sends nothing new).
  if p_day = public.community_today() then
    perform public.enqueue_email(md.user_id, 'tasks_released',
             jsonb_build_object('day', p_day, 'count', c.cnt, 'task_list', c.titles),
             'tasks_released:' || p_day, 'tasks')
    from public.member_days md
    cross join lateral (
      select count(*)::int as cnt,
             string_agg('- ' || d.title, E'\n' order by d.sort_order, d.title) as titles
      from public.daily_tasks d
      where d.day_date = md.day_date and d.level = md.level
    ) c
    where md.day_date = p_day and c.cnt > 0;
  end if;
  return n;
end $$;

-- ---------------------------------------------------------------- buddies and mentors
-- A member's own report (button press or voice note) tells their buddy, and tells their mentor
-- the first time every task of the day has a report.
create or replace function public.notify_on_report() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m public.profiles; t public.daily_tasks; total int; reported int; summary text; label text;
begin
  if new.source not in ('member', 'voice_note') then return new; end if;
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then return new; end if;

  select * into m from public.profiles where id = new.user_id;
  select * into t from public.daily_tasks where id = new.daily_task_id;
  if m.id is null or t.id is null then return new; end if;

  label := case new.status when 'done' then 'Done' when 'partial' then 'Partial' else 'Not done' end;

  if m.buddy_id is not null then
    perform public.enqueue_email(m.buddy_id, 'buddy_report',
      jsonb_build_object('member_name', m.full_name, 'task', t.title, 'status', label, 'day', new.day_date),
      'buddy_report:' || new.id || ':' || new.status, 'buddy');
  end if;

  if m.mentor_id is not null then
    select count(*) into total from public.daily_tasks d
     where d.day_date = new.day_date and d.level = t.level;
    select count(*),
           (count(*) filter (where r.status = 'done'))::text || ' Done, '
        || (count(*) filter (where r.status = 'partial'))::text || ' Partial, '
        || (count(*) filter (where r.status = 'not_done'))::text || ' Not done'
      into reported, summary
      from public.task_reports r
      join public.daily_tasks d on d.id = r.daily_task_id
     where r.user_id = new.user_id and r.day_date = new.day_date and d.level = t.level;
    if total > 0 and reported >= total then
      perform public.enqueue_email(m.mentor_id, 'mentor_all_done',
        jsonb_build_object('member_name', m.full_name, 'day', new.day_date, 'summary', summary),
        'mentor_all_done:' || new.user_id || ':' || new.day_date, 'mentor');
    end if;
  end if;
  return new;
end $$;

drop trigger if exists task_reports_notify on public.task_reports;
create trigger task_reports_notify
  after insert or update on public.task_reports
  for each row execute function public.notify_on_report();

-- ---------------------------------------------------------------- admins
create or replace function public.notify_on_new_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
declare auto boolean;
begin
  select s.approval_mode = 'auto' into auto from public.settings s;
  perform public.notify_admins('admin_new_member',
    jsonb_build_object('member_name', new.full_name, 'email', new.email,
      'note', case when coalesce(auto, false)
                   then 'They are approved automatically once they confirm their email. Please give them a mentor and a buddy in Members.'
                   else 'They are waiting for your approval. Open Members and choose Pending.' end),
    'admin_new_member:' || new.id);
  return new;
end $$;

drop trigger if exists profiles_created_notify on public.profiles;
create trigger profiles_created_notify
  after insert on public.profiles
  for each row execute function public.notify_on_new_profile();

-- Red alerts reach admins through the new on/off switch; buddy and mentor alerts are unchanged.
create or replace function public.register_missed_day(p_user uuid, p_day date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  streak int; k public.alert_kind; m public.profiles; payload jsonb; tkey text;
begin
  streak := public.missed_streak(p_user, p_day);
  if    streak = 1 then k := 'missed_day';
  elsif streak = 3 then k := 'red_alert';
  else  return;
  end if;

  insert into public.alerts (user_id, kind, day_date, streak)
  values (p_user, k, p_day, streak) on conflict do nothing;
  if not found then return; end if;

  select * into m from public.profiles where id = p_user;
  tkey    := k::text;
  payload := jsonb_build_object('member_name', m.full_name, 'day', p_day, 'streak', streak);

  perform public.enqueue_notification(r, tkey, payload, tkey || ':' || p_user || ':' || p_day)
    from unnest(array[m.buddy_id, m.mentor_id]) as r where r is not null;

  if k = 'red_alert' then
    perform public.notify_admins(tkey, payload, tkey || ':' || p_user || ':' || p_day);
  end if;
end $$;

-- A new level review tells the admins how many people are suggested.
create or replace function public.build_level_review(p_date date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare rid uuid; s public.settings; n int;
begin
  select * into s from public.settings;
  insert into public.level_reviews (review_date) values (p_date)
  on conflict (review_date) do nothing returning id into rid;
  if rid is null then
    select id into rid from public.level_reviews where review_date = p_date;
    return rid;
  end if;

  insert into public.level_review_items (review_id, user_id, from_level, to_level, growing_months, month_averages)
  select rid, p.id, p.level, p.level + 1, m.growing, m.avgs
  from public.profiles p
  cross join lateral (
    select count(*) filter (where a.avg_score >= s.growing_threshold)::int as growing,
           coalesce(jsonb_object_agg(to_char(a.month_start, 'YYYY-MM'), a.avg_score), '{}'::jsonb) as avgs
    from (
      select date_trunc('month', md.day_date)::date as month_start, round(avg(md.score), 2) as avg_score
      from public.member_days md
      where md.user_id = p.id and md.score is not null
        and md.day_date >= (date_trunc('month', p_date::timestamp) - interval '3 months')::date
        and md.day_date <  date_trunc('month', p_date::timestamp)::date
      group by 1
    ) a
  ) m
  where p.status = 'active' and 'member' = any (p.roles) and p.level < 4 and m.growing >= 2;
  get diagnostics n = row_count;

  if n > 0 then
    perform public.notify_admins('admin_review_ready',
      jsonb_build_object('count', n, 'date', p_date), 'admin_review_ready:' || rid);
  end if;
  return rid;
end $$;
