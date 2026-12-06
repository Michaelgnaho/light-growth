-- Light Growth Academy, 5 December 2026
--
-- 1. Tasks can carry a link (a Bible reading, a YouTube video, any web page) that members see on Today.
-- 2. Every member's day starts at the release time in THEIR OWN time zone (06:00 in Toronto is 06:00 in
--    Toronto), and ends 24 hours later. Time zones are checked, so a bad value can never break the sweep.
-- 3. Buddies can message each other inside the app. A member can also choose to show their WhatsApp number
--    to their buddy.
-- 4. Push notifications (web push) for phones and computers, next to email.
-- 5. The two terms/privacy pages are replaced with the revised wording (5 December 2026).

-- ================================================================ 1. task links
alter table public.tasks
  add column if not exists link_url   text,
  add column if not exists link_label text;
alter table public.tasks
  add constraint tasks_link_url_check   check (link_url is null or link_url ~* '^https?://[^[:space:]]+$'),
  add constraint tasks_link_label_check check (link_label is null or length(link_label) <= 60);

alter table public.daily_tasks
  add column if not exists link_url   text,
  add column if not exists link_label text;

create or replace function public.materialize_daily_tasks(p_day date) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.daily_tasks (task_id, level, day_date, title, is_oral, sort_order, link_url, link_label)
  select t.id, t.level, p_day, t.title, t.is_oral, t.sort_order, t.link_url, t.link_label
  from public.tasks t
  where not t.archived
    and public.task_is_due(t.recurrence, t.start_date, t.end_date, p_day)
  on conflict (task_id, day_date) do update
    set title = excluded.title, is_oral = excluded.is_oral,
        sort_order = excluded.sort_order, level = excluded.level
    where not exists (select 1 from public.task_reports r where r.daily_task_id = public.daily_tasks.id);

  -- A link never changes what was reported, so it can be added or fixed even after members have reported.
  update public.daily_tasks d
     set link_url = t.link_url, link_label = t.link_label
    from public.tasks t
   where d.task_id = t.id and d.day_date = p_day
     and (d.link_url is distinct from t.link_url or d.link_label is distinct from t.link_label);

  delete from public.daily_tasks d
  where d.day_date = p_day
    and not exists (select 1 from public.task_reports r where r.daily_task_id = d.id)
    and (d.task_id is null or not exists (
          select 1 from public.tasks t
          where t.id = d.task_id and not t.archived
            and public.task_is_due(t.recurrence, t.start_date, t.end_date, p_day)));
end $$;

-- ================================================================ 2. each member's own morning
-- Only real time zone names are accepted (the sweep does "at time zone <name>" for every member).
create or replace function public.validate_time_zone() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new.time_zone) then
    raise exception 'Unknown time zone: %', new.time_zone using errcode = '22023';
  end if;
  return new;
end $$;

drop trigger if exists profiles_validate_tz on public.profiles;
create trigger profiles_validate_tz
  before insert or update of time_zone on public.profiles
  for each row execute function public.validate_time_zone();

-- Opens day p_day for every active member whose OWN release moment (settings.release_time on p_day in
-- their time zone) is in the past, and less than 24 hours ago. Idempotent. Deadline = release + 24 hours.
create or replace function public.open_day(p_day date) returns int
language plpgsql security definer set search_path = '' as $$
declare s public.settings; n int;
begin
  select * into s from public.settings;

  if not exists (
    select 1 from public.profiles p
    where p.status = 'active' and 'member' = any (p.roles)
      and now() >= ((p_day + s.release_time)::timestamp at time zone p.time_zone)
      and now() <  ((p_day + s.release_time)::timestamp at time zone p.time_zone) + interval '24 hours'
  ) then
    return 0;
  end if;

  perform public.materialize_daily_tasks(p_day);

  insert into public.member_days (user_id, day_date, level, release_at, deadline_at)
  select p.id, p_day, p.level, r.rel, r.rel + interval '24 hours'
  from public.profiles p
  cross join lateral (select ((p_day + s.release_time)::timestamp at time zone p.time_zone) as rel) r
  where p.status = 'active' and 'member' = any (p.roles)
    and now() >= r.rel and now() < r.rel + interval '24 hours'
    and exists (select 1 from public.daily_tasks d where d.day_date = p_day and d.level = p.level)
  on conflict do nothing;
  get diagnostics n = row_count;

  -- One notification per member per day (deduped, so running this again sends nothing new).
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
  where md.day_date = p_day and md.release_at <= now() and md.release_at > now() - interval '24 hours'
    and c.cnt > 0;
  return n;
end $$;

-- People around the world are on different calendar dates at the same moment, so look at the dates
-- either side of the community date.
create or replace function public.open_all_current_days() returns int
language plpgsql security definer set search_path = '' as $$
declare c date := public.community_today(); i int; n int := 0;
begin
  for i in -2..1 loop
    n := n + public.open_day(c + i);
  end loop;
  return n;
end $$;
revoke execute on function public.open_all_current_days() from public, anon, authenticated;

create or replace function public.open_current_days() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.open_all_current_days();
exception when others then
  null;
end $$;

create or replace function public.run_sweep() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare opened int; closed int; requeued int;
begin
  if not pg_try_advisory_xact_lock(727001) then
    return jsonb_build_object('skipped', true);
  end if;
  opened := public.open_all_current_days();
  closed := public.close_expired_days();
  perform public.enqueue_due_reminders();
  perform public.prepare_due_level_review();
  update public.notifications set status = 'queued'
   where status = 'sending' and claimed_at < now() - interval '10 minutes';
  get diagnostics requeued = row_count;
  return jsonb_build_object('at', now(), 'opened', opened, 'closed', closed, 'requeued', requeued);
end $$;

-- ================================================================ 3. push subscriptions
alter table public.profiles
  add column if not exists notify_push boolean not null default true,
  add column if not exists share_phone_with_buddy boolean not null default false;

create table if not exists public.push_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  endpoint     text not null unique,
  p256dh       text not null,
  auth         text not null,
  user_agent   text,
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
create policy push_subscriptions_own_read on public.push_subscriptions for select to authenticated
  using (user_id = auth.uid());

-- A phone or browser registers itself. If the same device was used by someone else before, it moves to
-- the person who is signed in now (so one person's alerts never go to the next person's phone).
create or replace function public.save_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or length(p_endpoint) > 2000
     or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception 'That notification address is not valid';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, last_seen_at = now();
  -- keep the newest 10 devices per person
  delete from public.push_subscriptions s
   where s.user_id = auth.uid()
     and s.id in (select x.id from public.push_subscriptions x where x.user_id = auth.uid()
                   order by x.last_seen_at desc offset 10);
end $$;

create or replace function public.delete_push_subscription(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
$$;

-- Push only (no email): used by buddy chat. p_pref is the same on/off switch the email helper uses.
create or replace function public.enqueue_push(
  p_user uuid, p_key text, p_payload jsonb, p_dedupe text, p_pref text default null)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, channel, template_key, payload, status, dedupe_key)
  select p.id, 'push'::public.notify_channel, p_key, coalesce(p_payload, '{}'::jsonb),
         'queued'::public.notify_status, p_dedupe
  from public.profiles p
  where p.id = p_user and p.status = 'active' and p.notify_push
    and exists (select 1 from public.push_subscriptions s where s.user_id = p.id)
    and case p_pref
          when 'admin'  then p.notify_admin
          when 'buddy'  then p.notify_buddy
          when 'mentor' then p.notify_mentor
          when 'tasks'  then p.notify_tasks
          else true
        end
  on conflict do nothing;
$$;

-- Every email that has a switch (tasks, buddy, mentor, admin) now also goes out as a push, each with its
-- own on/off: "Send me emails" for the email, "Push notifications" for the push.
create or replace function public.enqueue_email(
  p_user uuid, p_key text, p_payload jsonb, p_dedupe text, p_pref text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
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
  perform public.enqueue_push(p_user, p_key, p_payload, p_dedupe, p_pref);
end $$;

-- Reminders and alerts (the generic queue) also go out as a push.
create or replace function public.enqueue_notification(p_user uuid, p_key text, p_payload jsonb, p_dedupe text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, channel, template_key, payload, status, dedupe_key)
  select p.id, v.channel, p_key, coalesce(p_payload, '{}'::jsonb),
         (case when v.channel = 'in_app' then 'delivered' else 'queued' end)::public.notify_status,
         p_dedupe
  from public.profiles p
  cross join lateral (values
    ('email'::public.notify_channel,    p.notify_email),
    ('whatsapp'::public.notify_channel, p.notify_whatsapp and p.phone is not null and coalesce(
        (select c.granted from public.consents c
          where c.user_id = p.id and c.consent_type = 'reminders'
          order by c.created_at desc, c.id desc limit 1), false)),
    ('in_app'::public.notify_channel,   true)
  ) as v(channel, allowed)
  where p.id = p_user and v.allowed
  on conflict do nothing;
  perform public.enqueue_push(p_user, p_key, p_payload, p_dedupe);
end $$;

-- The dispatcher sends emails and pushes.
create or replace function public.claim_notifications(p_limit int default 50)
returns setof public.notifications
language sql security definer set search_path = '' as $$
  update public.notifications n
     set status = 'sending', attempts = n.attempts + 1, claimed_at = now()
   where n.id in (select q.id from public.notifications q
                   where q.status = 'queued' and q.channel in ('email', 'push') and q.next_attempt_at <= now()
                   order by q.created_at limit p_limit for update skip locked)
  returning n.*;
$$;

revoke execute on function
  public.enqueue_push(uuid, text, jsonb, text, text),
  public.enqueue_email(uuid, text, jsonb, text, text),
  public.enqueue_notification(uuid, text, jsonb, text),
  public.claim_notifications(int)
from public, anon, authenticated;
revoke execute on function
  public.save_push_subscription(text, text, text, text), public.delete_push_subscription(text)
from public, anon;
grant execute on function
  public.save_push_subscription(text, text, text, text), public.delete_push_subscription(text)
to authenticated;

-- Short wording for push (title = subject, body = body). Anything not listed here falls back to the email subject.
insert into public.notification_templates (key, channel, subject, body) values
  ('tasks_released',      'push', 'Your tasks for today are ready',  '{{count}} task(s) are waiting for you. Tap to open.'),
  ('reminder',            'push', 'Time to report your tasks',       '{{remaining}} task(s) left, about {{hours_left}} hours to report.'),
  ('buddy_report',        'push', '{{member_name}} reported',        '"{{task}}" marked {{status}}. Send a word of encouragement.'),
  ('buddy_written_report','push', '{{member_name}} wrote a report',  'Send them a word of encouragement.'),
  ('buddy_message',       'push', '{{member_name}}',                 '{{preview}}'),
  ('mentor_all_done',     'push', '{{member_name}} is done for today','{{summary}}'),
  ('missed_day',          'push', '{{member_name}} did not report',  'Please reach out with care.'),
  ('red_alert',           'push', 'Red alert: {{member_name}}',      '{{streak}} days in a row without a report.'),
  ('admin_new_member',    'push', 'New member: {{member_name}}',     'Open Members to see them.'),
  ('admin_review_ready',  'push', 'Level review ready',              '{{count}} member(s) are suggested for promotion.'),
  ('extension_granted',   'push', 'You have extra time',             '24 more hours to report for {{day}}.'),
  ('override_made',       'push', 'A report was updated',            'Your mentor changed "{{task}}" to {{new_status}}.'),
  ('level_review_result', 'push', 'You moved up a level',            'You are now on Level {{new_level}}.'),
  ('approved',            'push', 'Welcome to Light Growth Academy', 'Your account is approved. Open the app to see today''s tasks.'),
  ('welcome',             'push', 'Welcome to Light Growth Academy', 'We are glad you are here. Tap to open the app.')
on conflict (key, channel) do nothing;

-- ================================================================ 4. buddy chat
create table if not exists public.buddy_messages (
  id           uuid primary key default gen_random_uuid(),
  sender_id    uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  body         text not null check (length(btrim(body)) between 1 and 2000),
  created_at   timestamptz not null default now(),
  read_at      timestamptz,
  check (sender_id <> recipient_id)
);
create index if not exists buddy_messages_sender_idx    on public.buddy_messages (sender_id, created_at desc);
create index if not exists buddy_messages_recipient_idx on public.buddy_messages (recipient_id, created_at desc);
alter table public.buddy_messages enable row level security;

-- Only the two people in a conversation can read it. Admins cannot. Writes go through send_buddy_message().
create policy buddy_messages_read on public.buddy_messages for select to authenticated
  using (sender_id = auth.uid() or recipient_id = auth.uid());

do $$ begin
  alter publication supabase_realtime add table public.buddy_messages;
exception when undefined_object or duplicate_object then null;
end $$;

create or replace function public.send_buddy_message(p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me public.profiles; b public.profiles; msg text := btrim(coalesce(p_body, '')); mid uuid;
begin
  if not public.is_active_user() then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into me from public.profiles where id = auth.uid();
  if me.buddy_id is null then raise exception 'You do not have a buddy yet'; end if;
  select * into b from public.profiles where id = me.buddy_id and status = 'active';
  if not found then raise exception 'Your buddy is not available right now'; end if;
  if length(msg) < 1 then raise exception 'Write a message first'; end if;
  if length(msg) > 2000 then raise exception 'That message is too long (2000 characters at most)'; end if;
  if (select count(*) from public.buddy_messages m
       where m.sender_id = me.id and m.created_at > now() - interval '1 minute') >= 20 then
    raise exception 'You are sending messages very quickly. Please wait a moment.';
  end if;

  insert into public.buddy_messages (sender_id, recipient_id, body)
  values (me.id, b.id, msg) returning id into mid;

  perform public.enqueue_push(b.id, 'buddy_message',
    jsonb_build_object('member_name', me.full_name, 'preview', left(msg, 140)),
    'buddy_msg:' || mid, 'buddy');
  return mid;
end $$;

create or replace function public.mark_buddy_messages_read() returns void
language sql security definer set search_path = '' as $$
  update public.buddy_messages set read_at = now()
   where recipient_id = auth.uid() and read_at is null;
$$;

create or replace function public.buddy_unread_count() returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.buddy_messages where recipient_id = auth.uid() and read_at is null;
$$;

revoke execute on function
  public.send_buddy_message(text), public.mark_buddy_messages_read(), public.buddy_unread_count()
from public, anon;
grant execute on function
  public.send_buddy_message(text), public.mark_buddy_messages_read(), public.buddy_unread_count()
to authenticated;

-- The buddy overview now also carries the buddy's country, time zone and (only if they chose to show it)
-- their WhatsApp number.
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
    'country', b.country, 'time_zone', b.time_zone,
    'whatsapp', case when b.share_phone_with_buddy then b.phone else null end,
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

-- The welcome email now says the morning release is in the member's own time zone.
update public.notification_templates
   set body = replace(body, 'Every morning at {{release_time}} your tasks for the day appear',
                            'Every morning at {{release_time}}, wherever you are in the world, your tasks for the day appear')
 where key = 'welcome' and channel = 'email';

-- ================================================================ 5. revised Terms of Use and Privacy Policy
insert into public.page_content (key, content) values
  ('terms',   jsonb_build_object('title', 'Terms of Use',   'updated', '5 December 2026', 'body', $lga$## 1. Welcome

Light Growth Academy (“the Academy”, “we”, “us”) is a spiritual growth community led by Pst. Hezekiah Tiamiyu. By registering for or using the Academy, including this website and any app, you agree to these Terms of Use and to our Privacy Policy. If you do not agree, please do not register or use the service.

## 2. Who can join

- You must be 18 years or older. By registering, you confirm that you are, and you are responsible for the accuracy of that confirmation. We may close the account of anyone who is found to be under 18.
- If you are under 18, you must have the consent of your parent or guardian who must be responsible for your use of the academy's software and/or systems.
- You must give true and complete information when you register, and keep it up to date.
- You are responsible for keeping your password private and for everything done through your account. Tell us at once at hello@lightgrowthacademy.com if you think someone else has used it.
- One person, one account. Please do not share your account or create more than one.
- New accounts may need to be approved by an Academy admin before you can use the service. We may decline an application.

## 3. How the Academy works

- Members receive spiritual tasks for their level and report on each one as Done, Partial or Not done within the time given. A task you have not reported on when the time ends is recorded as Not done, unless an extension has been granted.
- Your reports produce daily scores, weekly grades and monthly averages. Levels are reviewed on set review dates, and admins approve promotions. The rules are explained to members and may be improved over time.
- Grades and levels measure consistency inside the Academy. They are not a judgment of your faith or of your standing with God.
- If you think a score, grade or level is wrong, email us and a person will review it. The final decision on levels rests with the Academy’s admins.
- Mentors and admins may grant extensions, within the limits we set.

## 4. Honest reporting

The Academy only works when reports are honest. Report truthfully on what you actually did. A truthful Not done is always welcome. Mentors and admins may correct a report if they have good reason to believe it is not accurate. They will give you a reason, and you may ask an admin to review it. Repeated dishonest reporting may lead to a conversation with your mentor and, if it continues, to action under section 10.

## 5. Reflections and your content

- You may share written reflections and voice notes (together, “reflections”).
- Reflections are shared with other members of the Academy so that we can learn from one another. Please write or record only what you are comfortable sharing.
- Everything on the platform belongs to the Academy, including the tasks, resources, designs, software, records and the content of the reflections shared on it. To the extent you hold any rights in your reflections, you transfer them to us. Where the law does not allow that, you give us a free, permanent, worldwide licence to store, use, edit, copy, publish and share them in any way, including in our teaching, publications and promotion. We will not publish your full name, contact details or other personal data alongside a reflection unless you agree. Your personal data remains yours and is protected by our Privacy Policy.
- You are responsible for what you share. Please do not post anything unlawful, hateful, defamatory, sexually inappropriate or private about other people, or anything that infringes someone else’s rights.
- We may remove a reflection that breaks these terms or that may cause harm.

## 6. Respect and conduct

Treat your buddy, your mentor, the admins and your fellow members with kindness and respect. You agree not to:

- harass, insult, threaten or shame anyone;
- share other members’ information or reflections outside the Academy without their permission;
- pretend to be someone else, or give false information;
- try to get into other people’s accounts, or to interfere with, damage or overload the service;
- use the service for advertising, selling, recruiting for other groups, or any unlawful purpose;
- try to change your scores or levels in ways other than honest reporting.

What you learn about other members through the Academy is confidential. Please keep it within the Academy.

## 7. Messages and reminders

By joining, you agree that we may send you reminders, alerts and service messages by email, within the app and by WhatsApp. You can change your reminder settings at any time. Your buddy and mentor may be told when you have not reported for a day or more, as explained in our Privacy Policy.

## 8. Resources

Books, sermons, recordings and other materials on the Academy are provided for your personal spiritual growth. They remain the property of Pst. Hezekiah Tiamiyu and the Academy, or of their respective owners. You may use them for your own personal, non-commercial use. Please do not sell them, copy them for commercial use, upload them to other websites or pass them off as your own. Links to sermons or other content may take you to websites we do not control, which have their own terms and privacy policies.

## 9. Pastoral care and your wellbeing

The Academy offers spiritual encouragement, accountability and guidance. Our mentors and admins are spiritual leaders and fellow believers, not professional counsellors, doctors or lawyers. What we offer is not a substitute for professional medical, psychological, legal or financial help. If you are in crisis or in danger, please contact the emergency services or a qualified professional straight away. If you tell a leader something that suggests you or someone else may be at serious risk of harm, they may involve other leaders or appropriate help to keep people safe.

## 10. Suspension and ending

- You may stop using the Academy at any time, and you may ask us to delete your data, as explained in the Privacy Policy.
- We may warn, suspend or remove an account that breaks these terms, is abusive, or misuses the service. In serious cases we may act without warning. If you think we have made a mistake, email us and an admin who was not involved will review it.
- Your right to use the Academy ends when your account is closed. Sections that by their nature should continue, such as those on content, resources and liability, continue after that.

## 11. Availability and changes

We work to keep the service running, but we cannot promise it will always be available or error-free. We may change, pause or improve any part of it. We may update these terms. When we make an important change, we will tell you through the app or by email. If you keep using the Academy after the change, you accept the new terms. If you do not agree, you can stop using it.

## 12. Our responsibility

The Academy is provided as it is, to help you in your spiritual growth, and we cannot guarantee any particular result. To the extent the law allows, we are not liable for indirect or consequential loss arising from your use of the service, or for anything caused by other members’ actions or by events outside our control. Nothing in these terms limits any right or liability that cannot lawfully be limited.

## 13. Privacy

Our Privacy Policy explains how we collect, use and protect your personal data under the Nigeria Data Protection Act 2023. It forms part of these terms.

## 14. Governing law and disputes

These terms are governed by the laws of the Federal Republic of Nigeria. We would like to resolve any problem by talking first, so please email us before taking other steps. If we cannot resolve it, the courts of Nigeria have jurisdiction. If any part of these terms is found to be unenforceable, the rest stays in force.

## 15. Contact

For any question about these terms, email us at hello@lightgrowthacademy.com.
$lga$::text)),
  ('privacy', jsonb_build_object('title', 'Privacy Policy', 'updated', '5 December 2026', 'body', $lga$## 1. Who we are

Light Growth Academy (“the Academy”, “we”, “us”) is a spiritual growth community led by Pst. Hezekiah Tiamiyu. The Academy is based mainly in Nigeria and runs this website and its related services. We decide how and why your personal data is used, which makes us the “data controller” under the Nigeria Data Protection Act 2023 (the “NDPA”). You can contact us about anything in this policy by email at hello@lightgrowthacademy.com, or by sending us a message through your account.

## 2. The short version

- We collect only what we need to run the Academy.
- Information about your spiritual practice reveals your religious belief, which the NDPA treats as sensitive. We use it only with your clear consent, and you can withdraw that consent at any time.
- Your reflections, whether written or recorded as voice notes, are shared with the other members of the Academy. Everything else is visible only to the people listed in section 6.
- We do not sell your information, and we do not share it with advertisers.
- You can ask to see, correct, export or delete your information at any time.

## 3. What we collect

**Information you give us**

- Your name, email address, WhatsApp or mobile number, country and time zone, and optionally your church or who invited you.
- Your password, stored in a protected, scrambled form that we cannot read.
- Your reports on daily tasks (Done, Partial or Not done) and the written reflections and voice notes you choose to share.
- Your reminder preferences and your consent choices.

**Information the system creates**

- Your daily scores, weekly grades, monthly averages, level and level history.
- Records of missed days and alerts, extensions granted, and any change a mentor makes to a report, with the reason.
- A log of reminders and messages sent to you.

**Technical information**

- Basic information needed to keep the service secure and working, such as your IP address, device and browser type, and login times.

We do not collect payment details. We do not use voice notes to identify you by your voice.

## 4. Why we use your information, and our legal basis

| What we do | Why | Legal basis |
|---|
| Create and manage your account | To let you join and use the Academy | Contract, and our legitimate interest in running the Academy |
| Assign tasks, record reports, calculate scores, grades and levels | To provide the Academy | Your consent |
| Share your progress with your buddy and mentor, share your reflections with members, and use reflections in our teaching and promotion | To provide accountability and community | Your consent |
| Send reminders and alerts | To help you stay on track and to let your buddy and mentor care for you | Your consent |
| Keep the service secure, prevent misuse and fix problems | To protect members and the service | Our legitimate interest |
| Keep records and meet legal duties | To comply with the law | Legal obligation |

We ask for your consent separately for each of the main purposes when you register, and we keep a record of it.

## 5. Sensitive information: your religious belief

Information about your spiritual practice reveals your religious belief. The NDPA lists religious or other beliefs as sensitive personal data and allows us to process it only on strict conditions. We rely on your consent, given freely and for the specific purposes described in this policy. You can withdraw it at any time (see section 15). If you withdraw consent to the core service, we can no longer provide the Academy to you, but nothing else changes for you.

Please do not share in your reflections anything you would not want other members to see, such as other people’s private details or medical information.

## 6. Who can see what

| Information | You | Your buddy | Your mentor | Admins | Other members |
|---|
| Your account details | Yes | Name only | Yes | Yes | Name only |
| Your daily and weekly scores and level | Yes | Yes | Yes | Yes | No |
| The status of each of your tasks | Yes | Yes | Yes | Yes | No |
| Your reflections (written and voice notes) | Yes | Yes | Yes | Yes | Yes |
| Changes a mentor made to your report, with the reason | Yes | No | Yes | Yes | No |

Mentors can see only their own mentees by default. Our leaders are bound by confidentiality, and may use your information only to serve you within the Academy.

## 7. Reflections and voice notes

Reflections are shared with the community by design, so that members can learn from one another. Anyone who is a member can read or hear them, and could copy or pass on what they see, which we cannot fully control. You can delete your own reflections at any time.

Voice notes work in the same way. We may also use the content of reflections in our teaching, publications and promotion. When we do, we will not publish your full name, contact details or other personal data alongside them unless you agree. You give your consent to all of this when you register.

## 8. Reminders and messages

We send reminders and alerts by email, within the app and by WhatsApp. You agree to this when you register. Messages sent through WhatsApp are delivered using Meta’s systems, and your phone number is shared with them for that purpose. They have their own privacy policies.

You can change or turn off any channel in your settings. We send you only messages that are part of the Academy you signed up for, and we do not send third-party marketing.

## 9. Automatic scoring and levels

Your daily score, weekly grade and monthly average are calculated automatically from your reports using fixed rules. Level promotions are decided on the review dates and approved by an admin. Grades and levels are used only inside the Academy and do not have a legal or similarly significant effect on you. The NDPA gives you the right not to be subject to a decision based only on automated processing in certain cases. If you believe a score or grade is wrong, ask us and a person will review it.

## 10. Who we share your information with

We do not sell your information. We share it only with:

- **Service providers** who help us run the Academy and act on our instructions under written agreements: web hosting and database providers, an email delivery service, file storage, and our messaging provider.
- **Other people in the Academy**, as described in section 6.
- **Authorities or advisers** where the law requires it, or to protect someone from serious harm.

## 11. Transfers outside Nigeria

Some of our providers may store or process information outside Nigeria. Where we send personal data to another country, we make sure it is protected to the standard the NDPA requires, for example by choosing providers in countries recognised as providing adequate protection, or by signing contracts that bind them to protect your data.

## 12. How long we keep your information

- **While you are a member:** we keep your records so that your history stays complete.
- **If you leave or ask us to delete your account:** we delete or anonymise your personal data within 30 days, except for limited records we must keep by law or need to protect ourselves in a dispute.
- **Inactive accounts:** if you have not used your account for 24 months, we will contact you, and then delete it if we hear nothing.
- **Reflections and voice notes:** deleted when you delete them or when your account is deleted.
- **Backups:** deleted from our backups within 90 days.
- **Message and security logs:** kept for up to 12 months.

## 13. How we protect your information

We use encrypted connections (HTTPS), protected passwords, role-based access so that people see only what they should, private storage for any files, regular backups, and records of important actions. Only leaders who need access to do their job are given it. No online service is completely secure.

If a personal data breach is likely to put people at risk, we will notify the Nigeria Data Protection Commission within 72 hours of becoming aware of it. If the breach is likely to put you at high risk, we will also tell you without undue delay, in plain language, and explain what you can do to protect yourself.

## 14. Your rights

Under the NDPA, you can ask us to:

- Tell you what information we hold about you, and give you a copy.
- Correct information that is wrong or incomplete.
- Delete your information.
- Restrict how we use it, or object to our use of it.
- Give you your information in a format you can take elsewhere.
- Withdraw your consent at any time.
- Review an automated decision with a person.

We will respond within one month. We will not treat you differently for using these rights. Members who live outside Nigeria have the same rights. Where the law of your country gives you more protection, we will follow it as well.

## 15. Withdrawing consent

You can withdraw consent for any part of what we do at any time, in your account settings or by emailing hello@lightgrowthacademy.com. Withdrawing consent does not affect what we did before. If you withdraw consent to the core service, we will close your account and delete your information as described in section 12.

## 16. Children

The Academy is for people aged 18 and over. The NDPA requires a parent or guardian’s consent before a child’s data is processed, so you must not register if you are under 18. By registering, you confirm that you are 18 or older. If we learn that someone under 18 has registered, we may close the account and delete the information. If you think a child has registered, please email us at hello@lightgrowthacademy.com.

## 17. Cookies

We use only the cookies that are strictly necessary to keep you signed in and to keep the service secure. We do not use advertising or tracking cookies. If this changes, we will ask for your consent first.

## 18. Changes to this policy

When we change this policy, we will update this page and the date at the top. If the change is important or needs your consent, we will tell you and ask again.

## 19. Complaints

If you are unhappy with how we use your information, please email us first at hello@lightgrowthacademy.com so that we can put it right. You also have the right to complain to the Nigeria Data Protection Commission (ndpc.gov.ng), which regulates data protection in Nigeria.
$lga$::text))
on conflict (key) do update set content = excluded.content, updated_at = now();
