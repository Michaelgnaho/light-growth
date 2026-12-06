# Light Growth Academy

A spiritual growth community app: daily tasks, honest reporting within 24 hours, weekly grades, four levels, buddies and mentors.
Next.js 15 (installable PWA) + Supabase (online). **Voice recording is switched off for now** (see the end of this file).

## Set up (about 20 minutes)

You need Node 20+ and a free account at supabase.com. No Docker.

**1. Install**

```bash
npm install
```

**2. Create the online database**

1. At supabase.com click **New project**. Pick a name, a region (London is a sensible choice), and a database password. Save the password.
2. When it is ready, open **Project Settings → API** and copy the **Project URL** and the **anon / publishable key**.

**3. Connect the app**

1. Copy `.env.example` to a new file named `.env.local`.
2. Paste the two values into it.

**4. Send the tables to Supabase**

```bash
npm run db:login     # opens the browser to log in
npm run db:link      # choose your project from the list
npm run db:push      # asks for the database password; creates everything
```

**5. Allow sign-in emails** (Supabase dashboard → Authentication)

- **Providers → Email:** make sure **Confirm email** is on.
- **URL Configuration:** set **Site URL** to `http://localhost:3000` for now, and add `http://localhost:3000/**` to **Redirect URLs**. When you deploy, add your real address too.
- **Emails → Templates:** paste `supabase/templates/confirmation.html` into **Confirm signup** and `supabase/templates/recovery.html` into **Reset password**.

**6. Check and run**

```bash
npm run check        # confirms the keys work and the database is ready
npm run dev          # http://localhost:3000
```

## First admin (SQL Editor). Everything after that is done in the Admin area

In Supabase open **SQL Editor → New query** and run these as needed.

Make yourself admin (register and verify your email in the app first):

```sql
update public.profiles set roles = '{admin,member}', status = 'active' where email = 'you@example.com';
```

Set the release time and time zone:

```sql
update public.settings set community_tz = 'Africa/Lagos', release_time = '06:00';
```

Add tasks (repeat for levels 2 to 4). Tasks repeat daily from the start date. Use `recurrence = 'biweekly'` for every two weeks:

```sql
insert into public.tasks (level, title, sort_order, start_date) values
  (1, 'Morning prayer (10 min)', 1, current_date),
  (1, 'Read one Psalm', 2, current_date);
```

To try the app first, run the example tasks in `supabase/sample-tasks.sql`, then delete them: `delete from public.tasks;`

Approve a member, set level and mentor (make a mentor with `roles = '{mentor}'`):

```sql
update public.profiles
set status = 'active', level = 1, level_since = current_date,
    mentor_id = (select id from public.profiles where email = 'mentor@example.com')
where email = 'new.member@example.com';
```

Pair two buddies:

```sql
update public.profiles
set buddy_id = case email when 'a@example.com' then (select id from public.profiles where email = 'b@example.com')
                          when 'b@example.com' then (select id from public.profiles where email = 'a@example.com') end
where email in ('a@example.com', 'b@example.com');
```

Optional, **test project only**: `supabase/seed-demo.sql` creates demo accounts (password `password123`). Never run it on the project real members use.

## Put it online

1. Push the code to a private GitHub repository (`.env.local` is ignored, so keys stay private).
2. On vercel.com choose **Add New → Project**, import the repository, and add the same two environment variables.
3. Add your Vercel (or custom domain) address to Supabase **Authentication → URL Configuration** (Site URL and Redirect URLs).
4. For real members, set up your own email sender in Supabase (**Authentication → Emails → SMTP Settings**). The built-in one allows very few emails.

## Commands

| Command                                    | What it does                                                       |
| ------------------------------------------ | ------------------------------------------------------------------ |
| `npm run dev` / `build` / `start`          | Next.js                                                            |
| `npm run typecheck`                        | TypeScript check                                                   |
| `npm run check`                            | Checks `.env.local` and that Supabase is reachable and set up      |
| `npm run db:login` / `db:link` / `db:push` | Log in to Supabase, choose your project, send the database changes |

## What is in the project

| Path                                           | What                                                                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `app/`, `components/`, `lib/`, `middleware.ts` | Web app: register, log in, reset password, Today, My buddy, Reminders (Reflections returns when voice is on) |
| `supabase/migrations/`                         | Schema, all business rules, permissions, storage, the scheduled sweep, voice switch, starting data           |
| `supabase/templates/`                          | Email templates for verification and password reset                                                          |
| `supabase/sample-tasks.sql`, `seed-demo.sql`   | Optional example tasks; optional demo accounts (test project only)                                           |
| `supabase/tests/scenario.sql`                  | Optional rules test (needs `psql` and a scratch database)                                                    |
| `brand/`                                       | Logo pack: svg, png, pdf, favicon                                                                            |
| `docs/`                                        | Functional specification and invitation                                                                      |

## Voice notes: off for now

While off, oral tasks are reported with the normal Done / Partial / Not done buttons, and the Reflections tab and the voice consent box are hidden. Nothing is lost: the recording code and storage are still there.
To switch voice on later, run once in the SQL Editor:

```sql
update public.settings set voice_notes_enabled = true;
```

Before then, test recording on a real iPhone and a real Android phone.

## Defaults to confirm with the client

Release time and time zone (06:00 Africa/Lagos for now) · weeks run Monday to Sunday · grades and bands round to a whole number first · "Growing in all 3 months or at least 2 of 3" is stored as at least 2 of the previous 3 calendar months · books are members-only by default · admins and mentors join the daily tasks only if they also have the `member` role.

## Email notifications

Everything is sent by email. People choose what they receive under **Reminders** in the app.

| Who     | Gets an email when                                                        |
| ------- | ------------------------------------------------------------------------- |
| Admins  | a new person registers, a level review is ready, a member has a red alert |
| Buddies | their buddy reports on a task                                             |
| Mentors | one of their members has reported on all of the day's tasks               |
| Members | the day's tasks are released                                              |

The database queues each email. A small route in the app, `/api/notifications/dispatch`, sends them. To switch it on:

1. Run the new migrations: `npm run db:push`.
2. In Vercel (Settings, Environment Variables) add everything marked "Email notifications" in `.env.example`: `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `NEXT_PUBLIC_SITE_URL`. Redeploy.
3. Make Supabase call the route every minute. In the SQL Editor run this once, with your own site address and the same secret you used for `CRON_SECRET`:

```sql
create extension if not exists pg_net;
select cron.unschedule(jobid) from cron.job where jobname = 'lga-dispatch';
select cron.schedule('lga-dispatch', '* * * * *', $$
  select net.http_get(
    url     := 'https://lightgrowthacademy.com/api/notifications/dispatch',
    headers := jsonb_build_object('Authorization', 'Bearer PASTE-YOUR-CRON_SECRET-HERE')
  );
$$);
```

To test by hand: `curl -H "Authorization: Bearer YOUR_SECRET" https://lightgrowthacademy.com/api/notifications/dispatch`. It answers with how many emails it sent. Failed emails retry with a growing delay and stop after 5 tries (see the `notifications` table, column `error`).

## Welcome email

When someone becomes active (approved by an admin, or automatically after they confirm their email) they get one welcome email from `MAIL_FROM` (hello@lightgrowthacademy.com). It explains their level, how the daily tasks work, their buddy and mentor, and has the WhatsApp group link. The wording lives in the `notification_templates` table (key `welcome`). Replies go to the hello@ mailbox. Make sure `SMTP_USER` is that mailbox, or one allowed to send as it.

## WhatsApp group link

In **Admin, Settings, Joining the Academy** paste the group's invite link. People waiting for approval (and people who have just registered) then see a Join the WhatsApp group button.

## Push notifications

Phones and computers get a notification when tasks are released, at reminder times, when a buddy reports or writes, and for the staff alerts (new member, level review, red alert). Each person turns it on for their own device under **Reminders**, and a small card on the main pages asks once. It works in Chrome, Edge, Firefox and Safari. **On an iPhone the app must first be added to the Home Screen** (iOS 16.4 or newer).

To switch it on:

1. Run `npm run db:push` (new migrations `20261205000013` and `20261205000014`).
2. Make a key pair once, on your computer: `npx web-push generate-vapid-keys`.
3. In Vercel add: `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (the public key), `VAPID_PRIVATE_KEY` (the private key, keep it secret) and `VAPID_SUBJECT` (`mailto:hello@lightgrowthacademy.com`). Redeploy. Do not change these keys later, or everyone has to turn notifications on again.
4. The same once-a-minute dispatcher job that sends emails (see above) also sends the pushes. Nothing more to set up.

## Buddies

* Every member has one buddy, permanently. The pairing is mutual and only an admin can remove it (Members, open a person, **Remove pairing**). Pairing someone who already has a buddy is refused until the old pairing is removed.
* The Members list shows each person's country, time zone and their local time right now. When pairing, people in the same country are listed first, and the admin is asked to confirm if the two are in different countries.
* Buddies can message each other in the app (**My buddy, Message**). Messages arrive live, send a push notification, and can only be read by the two buddies (not by admins).
* A member can choose to show their WhatsApp number to their buddy (**Reminders, Show my WhatsApp number to my buddy**, off by default). Their buddy then also sees a WhatsApp button.

## Each person's own morning

Tasks are released at the time set in Admin, Settings in **each member's own time zone** (their time zone is chosen when they register, and they can change it under Reminders). They have 24 hours from then to report. Someone in Toronto gets their tasks at 06:00 Toronto time, not at 06:00 Lagos time. The day's date and the tasks are the same for everyone; only the moment they appear differs.

## Task links

In **Admin, Tasks** each task can carry a link (a Bible reading, a YouTube video, any web page) and an optional button text. Members see it as a button on the task. When adding several tasks at once you can give one task its own link by typing it after a `|` on the same line.

## Level reviews and removing members

* **Admin, Level reviews** lists every review (they are prepared automatically on the review day set in Settings, or by hand with "Prepare review"). Open one to promote or decline members one by one, in groups, or all at once. This page was missing before and the menu link showed "page could not be found".
* **Admin, Members, open a person, Remove member** deletes a person for good: their login, reports, scores, reflections, voice recordings, chat messages and settings. Suspend is still there for a temporary block. You cannot remove yourself or the last admin. It is recorded in the Activity log (name only). Run `npm run db:push` for migration `20261206000015`.

## Not built yet

Mentor area, My Progress, public About and Resources pages, legal pages, and sending reminders by WhatsApp (the queue rows exist, but only email is sent).

## Added in December 2026

Run `npm run db:push` to apply `20261202000011_written_reports.sql`.

- **Written report.** On Today, every member can write a report for the day (10 to 5000 characters, editable until the deadline). While voice notes are off, submitting it is how the oral task is completed (counts as Done); the Done / Partial / Not done buttons no longer apply to oral tasks. Only the member, their mentor and admins can read it; buddies cannot.
- **Mentor area** (`/mentor`, tab shown to users with the `mentor` role; mentors log in straight to it). Mentees with today's score, weekly grade and missed-day streak, alerts, the latest written reports, per-mentee page (`/mentor/<id>`) with the day's task reports, override with compulsory reason, and extra time. The "also show other members' scores" switch lives on the same page.
- **Public site** (spec 4.1, 4.4, 4.5, 4.6): full homepage, `/meet-pst-kiah`, `/resources` (book cards with search and categories, PDF downloads counted per item and public or members-only, sermon links opening in a new tab), `/privacy`, `/terms`, shared header and footer.
- **Admin > Content and Resources.** Edit homepage text, levels, Meet Pst. Kiah (photo, story, quote, video, gallery), contact and social links, Privacy and Terms; upload books and covers, add sermon links, reorder, hide, delete, check sermon links. Downloads need `SUPABASE_SERVICE_ROLE_KEY` in Vercel (already used for emails).
- **Install on this device** button on the homepage, login page and Reminders page (browser install dialog on Android and desktop; Share, Add to Home Screen steps on iPhone).
- The default Privacy and Terms text is a starting template. Have a qualified person review it before launch.

## Buddies and Reflections (3 Dec 2026)

Run `npm run db:push` for `20261203000012_buddies_and_reflections.sql`.

- **Buddies are mutual and locked.** Pairing A with B pairs B with A. Neither can be paired with anyone else until an admin removes the pairing (Members > the person > Buddy > No buddy). The database refuses a second pairing and says why.
- **Buddy updates.** A buddy gets an email when their buddy reports a task or writes their report, and the My buddy screen shows today's tasks, the last 7 days, whether a report was written, and a missed-day warning. Buddies still cannot read each other's report text.
- **Reflections are public** at `/reflections`, readable without logging in. Members choose to share a written report with a tick box on Today (off by default); only their first name and level are shown. Admins can hide any reflection under Admin > Reflections.
