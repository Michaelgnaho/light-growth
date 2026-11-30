-- Light Growth Academy: more ways to repeat a task.
-- Tasks can now run just once, every day, every week or every two weeks.
-- (Kept in its own file: a new enum value must be committed before it is used.)

alter type public.task_recurrence add value if not exists 'once';
alter type public.task_recurrence add value if not exists 'weekly';
