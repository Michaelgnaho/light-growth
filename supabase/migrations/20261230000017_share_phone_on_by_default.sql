-- Showing your WhatsApp number to your buddy is now on for everyone. Members can turn it off under Reminders.
alter table public.profiles alter column share_phone_with_buddy set default true;
update public.profiles set share_phone_with_buddy = true where not share_phone_with_buddy;

-- Keep the Privacy Policy accurate (only touches the matching text, so admin edits elsewhere are kept).
update public.page_content
   set content = jsonb_set(content, '{body}', to_jsonb(replace(content->>'body',
         'Mentors can see only their own mentees by default.',
         'Your buddy can also see your WhatsApp number. This is on by default and you can turn it off at any time under Reminders. Your mentor can see your phone number and email address.' || E'\n\n' ||
         'Mentors can see only their own mentees by default.'))),
       updated_at = now()
 where key = 'privacy' and position('This is on by default' in content->>'body') = 0;
