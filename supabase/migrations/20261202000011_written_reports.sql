-- Written report: each member can write a short report for the day, and mentors read their mentees' reports.
-- While voice notes are off, the written report is also how the oral task is completed:
-- submitting it marks that day's oral task Done (the same rule the spec gives a voice note, 8.1).

-- ---------------------------------------------------------------- table
create table if not exists public.written_reports (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null,
  day_date   date not null,
  body       text not null check (length(btrim(body)) between 10 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, day_date),
  foreign key (user_id, day_date) references public.member_days (user_id, day_date) on delete cascade
);
create index if not exists written_reports_day_idx on public.written_reports (day_date desc);

alter table public.written_reports enable row level security;

-- Own reports, the member's mentor, and admins. Buddies never see the text (spec section 10).
drop policy if exists written_reports_read on public.written_reports;
create policy written_reports_read on public.written_reports for select to authenticated
  using (user_id = auth.uid() or public.is_admin() or public.is_mentor_of(user_id));

-- ---------------------------------------------------------------- submit
create or replace function public.submit_written_report(p_day date, p_body text)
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

  insert into public.written_reports (user_id, day_date, body)
  values (auth.uid(), p_day, body)
  on conflict (user_id, day_date) do update set body = excluded.body, updated_at = now();

  -- Voice notes off: the written report is the oral report, so the oral task counts as Done.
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

-- Oral tasks are never reported with the Done / Partial / Not done buttons any more.
create or replace function public.submit_report(p_daily_task_id uuid, p_status public.report_status)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.daily_tasks; md public.member_days; n int; voice_on boolean;
begin
  select s.voice_notes_enabled into voice_on from public.settings s;
  select * into d from public.daily_tasks where id = p_daily_task_id;
  if not found then raise exception 'Task not found'; end if;
  select * into md from public.member_days
   where user_id = auth.uid() and day_date = d.day_date and level = d.level;
  if not found then raise exception 'This task is not assigned to you' using errcode = '42501'; end if;
  if d.is_oral then
    raise exception '%', case when coalesce(voice_on, false)
      then 'Oral tasks are reported with a voice note'
      else 'Oral tasks are reported by writing your report for the day' end;
  end if;
  if md.closed_at is not null or now() >= md.deadline_at or now() < md.release_at then
    raise exception 'Reporting is closed for this day';
  end if;

  insert into public.task_reports as tr (daily_task_id, user_id, day_date, status, source)
  values (d.id, auth.uid(), d.day_date, p_status, 'member')
  on conflict (daily_task_id, user_id) do update
    set status = excluded.status, source = 'member', reported_at = now(), updated_at = now()
    where tr.source <> 'mentor_override';
  get diagnostics n = row_count;
  if n = 0 then raise exception 'This report was changed by your mentor and can no longer be edited'; end if;
end $$;

revoke execute on function public.submit_written_report(date, text) from public, anon;
grant  execute on function public.submit_written_report(date, text) to authenticated;
