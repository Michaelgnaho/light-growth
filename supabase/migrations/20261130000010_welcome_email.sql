-- Light Growth Academy: the WhatsApp group link and a proper welcome email.
--
-- * Saves the community WhatsApp group link (admins can change it later in Admin > Settings).
-- * When a person becomes active (approved by an admin, or approved automatically after confirming
--   their email) they get ONE welcome email, sent from the Academy's official address
--   (set by MAIL_FROM in the app's environment settings).

update public.settings
   set whatsapp_group_url = 'https://chat.whatsapp.com/DUHo5w2vrcn0JxLmFGNBb4?s=cl&p=a&iam=2';

-- ---------------------------------------------------------------- wording
insert into public.notification_templates (key, channel, subject, body) values
  ('welcome', 'email', 'Welcome to Light Growth Academy, {{first_name}}!',
   E'Dear {{first_name}},\n\n' ||
   E'Welcome to Light Growth Academy. Your account has been approved and you are now part of our community. We are so glad you are here.\n\n' ||
   E'YOUR STARTING POINT\n' ||
   E'You begin at Level {{level}}: {{level_name}}. {{level_text}}\n\n' ||
   E'HOW IT WORKS\n' ||
   E'- Every morning at {{release_time}} your tasks for the day appear in the app, and we email you when they do.\n' ||
   E'- Mark each task Done, Partial or Not done within 24 hours. Please be honest. This is about growing, not performing.\n' ||
   E'- You will be paired with a buddy who encourages you and a mentor who guides you. {{mentor_line}}\n\n' ||
   E'{{community_block}}' ||
   E'TIP\n' ||
   E'Open the app in your phone''s browser and choose Add to Home Screen, so it opens full screen like any other app.\n\n' ||
   E'If you ever need help, simply reply to this email and we will be glad to assist.\n\n' ||
   E'Growing in the Word. Walking in the light.\n' ||
   E'The Light Growth Academy Team')
on conflict (key, channel) do update set subject = excluded.subject, body = excluded.body;

-- ---------------------------------------------------------------- trigger
create or replace function public.notify_welcome() returns trigger
language plpgsql security definer set search_path = '' as $$
declare lv public.levels; mentor_name text; wa text; rel time;
begin
  if new.status <> 'active' then return new; end if;
  if tg_op = 'UPDATE' and old.status is distinct from 'pending' then return new; end if;

  select * into lv from public.levels where level = new.level;
  select p.full_name into mentor_name from public.profiles p where p.id = new.mentor_id;
  select nullif(btrim(s.whatsapp_group_url), ''), s.release_time into wa, rel from public.settings s;

  perform public.enqueue_email(new.id, 'welcome',
    jsonb_build_object(
      'level', new.level,
      'level_name', coalesce(lv.name, ''),
      'level_text', coalesce(lv.description, ''),
      'release_time', trim(to_char(date '2000-01-01' + coalesce(rel, time '06:00'), 'FMHH12:MI am')),
      'mentor_line', case when mentor_name is not null then 'Your mentor is ' || mentor_name || '.' else 'We will tell you who they are very soon.' end,
      'community_block', case when wa is not null
        then E'JOIN THE COMMUNITY\nOur WhatsApp group is where we share announcements and encouragement:\n' || wa || E'\n\n'
        else '' end),
    'welcome:' || new.id);
  return new;
end $$;

drop trigger if exists profiles_welcome on public.profiles;
create trigger profiles_welcome
  after insert or update of status on public.profiles
  for each row execute function public.notify_welcome();

-- The welcome email now comes from the trigger above, so approving no longer queues the old short message.
create or replace function public.approve_member(
  p_user uuid, p_level int default 1, p_mentor uuid default null, p_buddy uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from auth.users u where u.id = p_user and u.email_confirmed_at is not null) then
    raise exception 'This member has not verified their email yet';
  end if;
  update public.profiles
     set status = 'active', level = p_level, level_since = current_date, mentor_id = p_mentor
   where id = p_user;
  if p_buddy is not null then perform public.set_buddy(p_user, p_buddy); end if;
  perform public.log_audit('approve_member', 'profiles', p_user::text,
    jsonb_build_object('level', p_level, 'mentor', p_mentor, 'buddy', p_buddy));
end $$;
