-- Light Growth Academy, 6 December 2026
-- "Refresh today's task list" (and the automatic refresh after an admin adds tasks) used to rebuild the task
-- list only. A member whose level had no tasks when the morning started has no day at all, so they kept seeing
-- yesterday ("reporting is closed") until the next 5-minute check. Now the refresh also opens the day for
-- everyone whose morning has already started, in their own time zone, right away.
create or replace function public.admin_resync_day(p_day date default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_day is null then
    perform public.open_all_current_days();
  else
    perform public.materialize_daily_tasks(p_day);
    perform public.open_day(p_day);
  end if;
end $$;
