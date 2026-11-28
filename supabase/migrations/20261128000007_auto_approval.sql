-- Light Growth Academy: members can sign in straight after registering (no admin approval).
--
-- * New accounts are approved automatically (settings.approval_mode = 'auto'). An admin can switch back
--   to manual approval at any time in Admin > Settings.
-- * If "Confirm email" is OFF in Supabase, the account is active the moment it is created.
--   If it is ON, the account becomes active when the member clicks the link in their email.
-- * Today's tasks are opened for the new member immediately, so they do not wait for the 5-minute sweep.

alter table public.settings alter column approval_mode set default 'auto';
update public.settings set approval_mode = 'auto';

-- Internal helper: open today's (and the still-open previous day's) task list for everyone who is active.
-- Idempotent. Never raises, so it can never block a sign-up; the 5-minute sweep catches up if it fails.
create or replace function public.open_current_days() returns void
language plpgsql security definer set search_path = '' as $$
declare d date := public.community_today();
begin
  perform public.open_day(d);
  perform public.open_day(d - 1);
exception when others then
  null;
end $$;
revoke execute on function public.open_current_days() from public, anon, authenticated;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m      jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  tz     text  := coalesce(nullif(m->>'time_zone', ''), 'Africa/Lagos');
  pv     text  := coalesce(nullif(m->>'policy_version', ''), 'v1');
  k      text;
  auto   boolean;
  active boolean;
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = tz) then
    tz := 'Africa/Lagos';
  end if;

  select s.approval_mode = 'auto' into auto from public.settings s;
  -- Already-verified accounts (Confirm email off, or social sign-in) are activated now.
  -- Otherwise handle_email_confirmed activates them when the email link is clicked.
  active := coalesce(auto, false) and new.email_confirmed_at is not null;

  insert into public.profiles (id, full_name, email, phone, country, time_zone, referral_source, status, level_since)
  values (new.id,
          coalesce(nullif(btrim(m->>'full_name'), ''), split_part(new.email, '@', 1)),
          new.email, nullif(m->>'phone', ''), nullif(m->>'country', ''), tz,
          nullif(m->>'referral_source', ''),
          case when active then 'active' else 'pending' end::public.account_status,
          case when active then current_date end);

  foreach k in array array['terms_privacy', 'data_sharing', 'reminders', 'voice_sharing'] loop
    if (m->'consents'->>k) = 'true' then
      insert into public.consents (user_id, consent_type, policy_version, granted)
      values (new.id, k, pv, true);
    end if;
  end loop;

  if active then perform public.open_current_days(); end if;
  return new;
end $$;

create or replace function public.handle_email_confirmed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null
     and (select s.approval_mode from public.settings s) = 'auto' then
    update public.profiles set status = 'active', level_since = current_date
     where id = new.id and status = 'pending';
    if found then perform public.open_current_days(); end if;
  end if;
  return new;
end $$;
