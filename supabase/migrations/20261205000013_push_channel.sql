-- Light Growth Academy: adds "push" as a notification channel.
-- Kept in its own file because a new enum value cannot be used in the same transaction that adds it.
alter type public.notify_channel add value if not exists 'push';
