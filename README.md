# BTM Team Log

The BTM team's daily log. Each person writes a line or two a day about what they're working on for BTM.
Deepak and the Directors open one page to see the team's day, week, and anything overdue.

- **Website:** https://dkumarbtm-gif.github.io/btm-team-log/ (until the one-time setup below is done, it
  says "BTM Team Log isn't set up yet").
- **Code:** https://github.com/dkumarbtm-gif/btm-team-log. The repo is **public** because GitHub Pages is
  free only for public repos. It holds code only: no one's log, no passwords, no secret keys.
- **Cost:** free. GitHub Pages (public repo), Supabase's free plan, and an app registration in BTM's
  own Microsoft 365.
- This is a separate app from Deepak's personal tracker (`~/Projects/BTM Daily Tracker`). They share
  nothing.

## Who can get in

All three of these must be true:

1. They sign in with **Microsoft**, using a BTM account (the app is registered in BTM's Microsoft 365 as
   "this organization only").
2. Their email ends in **@btm-financial.com**.
3. An admin has added them on the **People** page, and they're switched on.

Anyone else who signs in sees a short note telling them why they can't get in, and can read nothing.
The database itself enforces this (the rules in `supabase/migrations/`), not just the web page.

## Roles

Everyone is a **member**. **Admin**, **Director** and **Project Manager** are extras on top, and one person can
be more than one of them.

| Role | Can do |
|---|---|
| Member | Write, change and delete their own lines, with their own projects and details. See only their own log. Update the status of tasks given to them, and comment on their own lines. |
| Team leader | Everything a member can, plus see their own team's logs and summaries (a **My team** section: Dashboard, Team today, Team week, Overdue, and each team member's page). Assign their team tasks, comment on their team's lines, and change or withdraw an open task given to someone on their team. Anyone chosen as someone's team leader is one. |
| Project Manager | Everything a member can, plus give and manage the tasks of everyone in the departments an admin chose for them, on the **Task overview**: priority, ETA, owner, status and blockers. Sees those people's **assigned tasks only**, never their daily log, projects or pages. |
| Director | Everything a member can, plus see everyone's log (Dashboard, Team today, Team week, Overdue, each person's page) and read every comment. Comments only on their own lines, and doesn't assign tasks. |
| Admin | Everything a Director can, plus assign tasks to anyone, comment on anyone's line, change or withdraw open tasks, add people (with their department and team leader), send invites, switch people off, and make people admin or Director. Can't change anyone's own lines. |
| Owner | dkumar@btm-financial.com. Always an admin, and can't be switched off, demoted or removed. |

## Signing in

Open the website and click **Sign in with Microsoft** (the dark button under the big "log your day, see
the team" headline). The page goes to Microsoft: pick your BTM account (or sign in to it), and it
brings you straight back, signed in. There's no separate password for this app.

What you see first depends on who you are. Directors, admins and the owner (everyone who sees everyone) land
on the **Dashboard**, their side menu starts with the Team group (Dashboard, Task overview, Team today, Team week,
Overdue) above Me, and every summary opens on the **Month**, with the switch reading **Month · Week**. Team leaders and
members land on **My day**, keep the menu as it is (Me, then My team for leaders) and see the **Week** first.
A page named in the address is always opened as asked.

The sign-in page itself doesn't load any video. After someone signs in, the intro video (the same one as the
Dashboard's **Watch how it works**) opens in a pop-up once for that person in that browser (remembered per
email in the browser), for members, team leaders, Directors and admins alike. **Watch the intro**, in the side
panel under the person's name, opens it again any time. It is only a pop-up over the page that is already
there: close it with Close, Escape or a click outside and focus goes back to the page. A browser that blocks
storage never gets it by itself (the link still works). The video is an unlisted YouTube video, so anyone who
has its address can watch it.

## For admins

- **Add someone:** People → their name, their BTM email (the address they sign in to Microsoft with),
  their **Department** (pick one already used, or type a new name) and their **Team leader** (anyone
  switched on who has signed in) → **Add person**. Adding someone sends nothing. As the owner, you can
  tick **Admin** or **Director** right there; people added by other admins start as members. Each row on
  People shows the department, and you can change it there.
- **Preview the invite and test it:** **Preview the invite email** (top of People) shows the branded
  email addressed to you. **Send a test to me** sends it to your own inbox, marked [Test], so you can see
  it in Outlook before inviting anyone. The same button is in every invite.
- **Invite them:** click **Send invite** on their row. You see the exact branded email first (the BTM
  header, a **Sign in to BTM Team Log** button, how to sign in, and your Sales Desk signature with your
  photo, name and job title from **My profile**). It goes only when you click **Send from my Outlook**:
  it's sent from your own mailbox through Microsoft, with a copy in Sent. The first time, the page goes
  to Microsoft to ask you to allow "send mail as you" for BTM Team Log and comes back to the start page:
  open the invite again and click **Send from my Outlook**. The row then shows "Invited" and the date. **Open a
  plain email instead** gives you a simple ready-made email in your mail app. Nothing is ever sent by
  itself.
- **Make someone admin or Director:** tick the Admin or Director box on their row. You (the owner) can
  do this any time; other admins only once the person has signed in for the first time (before that
  the boxes are greyed out for them). Untick it to take it away. It takes effect straight away.
- **Set someone's team leader:** pick a name in their **Team leader** box on People (each person has one
  leader, or none). Only people who are switched on and have signed in at least once can be picked.
  The leader then sees that person's log and summary, read-only, under **My team**.
- **Make someone a Project Manager:** pick a department in their **Project Manager of** box on People, and
  add more if they run several. The **×** on a department takes it away. The same first sign-in rule as
  Admin and Director applies. A department marked "(nobody in it)" has no one in it any more: people belong
  to a department through the **Department** box on their own row.
- **Switch someone off:** untick **On**. They can no longer get in, and their history stays visible to
  Directors, admins and their team leader, marked "Off". Tick it again to switch them back on.
- **Remove someone:** only for people added by mistake who have never logged anything (**Remove**
  appears only for them). Anyone with history is switched off instead, so nothing is lost.

## How the log works

- **One line each:** 3 to 120 characters, BTM work only. Say what you're working on, not the details.
- **Status:** Done, In progress, Planned or Waiting. New lines start as Done.
- **Project:** optional, and your own: pick one of your projects or type a new name, which joins your list.
  **My projects** (under Me) lets you rename, retire or bring them back, and under **Details** add a short
  description (up to 300 characters) and up to 5 links (a label and an https:// address; they open in a
  new tab). Retired projects stay on old lines. Anyone who can see your lines sees your projects' names,
  descriptions and links. For the owner, the Daily Tracker import fills each project's description and
  link where they're still empty, and never again once you've saved that project's details (even cleared them).
- **Details:** optional, under the line: **Add details** in Log task (up to 1,000 characters, several
  lines). A **Details** link on the line opens them, for everyone who can see the line.
- **Target date:** optional, for lines that aren't done. A line that isn't done and is past its target
  date is **overdue**.
- **India time:** every date is the India date. A new day starts at midnight India time for everyone.
- **The 7-day window:** you can add lines for today and the 6 days before, and change or delete your own
  lines from those days. Older finished lines are locked. Older unfinished lines can still be marked
  done, given a new target date, or deleted (that's how dropped work is cleared).
- **Open lines carry over:** anything not done stays on your **Open** or **Up next** list each day,
  showing how many days it's been open, until you mark it done or delete it.

### Task overview

One table per department with every assigned task you may see: **Row, Task, Priority, Assigned To, Assigned
By, ETA, Status, Blocker / Dependency, Waiting for Approval By**. Admins and Directors see every department,
Project Managers their departments, team leaders their team, and everyone sees the tasks given to them.
Completed tasks stay for 30 days.

- **Colours:** red is overdue, orange is blocked or waiting for approval, green is completed. The words are
  always there too ("5 days late", what it needs, who must approve). Overdue tasks come first, then the
  rest by priority and ETA, with completed ones last.
- **Blocked** means it isn't completed and has a blocker, a task it depends on that isn't completed, another
  deliverable it depends on, or someone it's waiting on. A linked task stops counting by itself once that
  task is completed; the rest you clear when they're sorted out.
- **Show:** All, Overdue, Blocked, Waiting for approval or Completed, and one department at a time.
- **Add task** (admins, Project Managers and team leaders): the task, one person, **P1 Critical, P2 High or
  P3 Normal**, an ETA and a status. It goes into that person's day and Inbox like any assigned task.
- **Click a task** for everything about it, its comments and its **History**: every change of priority, ETA,
  owner, status, blocker, dependency or approval, with who made it and when. The history can't be edited.
- **Changing an ETA**, or taking it away, needs a reason. The table then shows both dates ("30 Nov → 31 Dec")
  and the reason.
- **Giving a task to someone else** moves it into their day from today, with its comments and history: they
  can read what was written before. Old comments don't show up as new in their Inbox.
- **Staying up to date:** changes by others appear by themselves. A few can't be announced (a task given to
  someone else leaves your list, someone joins a department): those show when you come back to the window.
- **The person who has the task** updates its status, latest update, blockers, dependencies and approvals.
  Its words, priority, ETA and owner belong to whoever manages it.
- **Status words:** the overview says Not Started, In Progress, On Hold and Completed. On My day the same
  four are Planned, In progress, Waiting and Done.

### Assigned tasks, comments and the Inbox

- **Assign a task:** on someone's page, admins and that person's team leader see **Assign a task**: one
  line, a priority, a project and a due date if you like (or use **Add task** on the Task overview). It goes into their day as **Planned**, marked "From" you,
  and carries over and goes overdue like any other line. Leaders assign to their own team only, admins
  to anyone switched on. Nobody assigns to themselves (just log it).
- **Working on a task you were given:** you change its status (In progress, Waiting, Done) as usual,
  but not its words, project or due date, and you can't delete it. Whoever can assign to you (your team
  leader, your department's Project Manager, or an admin) can change those, or **Withdraw** the task, until it's done.
- **Comments:** every line has a **Comment** link (or "3 comments"). It opens the conversation under the
  line. The person, their team leader and admins write; Directors read. On an assigned task the
  department's Project Manager can write too. Up to 500 characters; you can
  delete your own comments but not edit them. Withdrawing a task removes its comments too.
- **Inbox:** under **Me**, with a count in the side menu: tasks given to you and other people's comments
  on your lines (or on lines you've commented on), since you last opened it. Nothing is emailed or sent
  anywhere: the Inbox is the only place they show.

### Your profile

Click your name at the bottom of the side menu (or **My profile**): add a photo (cropped to a square and
kept small), your name, job title and phone. Your photo shows in the side menu, on the team pages, on
People and on your summary, and in the signature of invites you send. Everyone edits only their own
profile.

### Your Daily Tracker history (owner)

On **My summary**, **Bring in my Daily Tracker history** reads your public Daily Tracker
(https://dkumarbtm-gif.github.io/btm-daily-tracker/) and adds its days as your lines on their dates
(as work done that day), its "Up next" items as your open lines today, and its projects to the project
list. After that it keeps itself up to date: once a day, when you open the app, new tracker days come
in by themselves (your tracker updates at midnight India time), and you get a short note saying what
came in. The button is still there to run it by hand. Nothing is brought in twice. Only you can do this,
and only you can have tasks older than 7 days or up to 250 characters long.

### The pages

- **My summary:** your week at a glance: a profile card (with your team leader), four numbers (lines
  done this week, days logged out of 5, open now, overdue now) and a board of sticky notes: Done this
  week, In progress, Waiting, Up next, Overdue and Projects this week. The boxes are packed together, each
  placed by its own height (two or three columns, following the board's width), so there are no empty areas
  and Waiting, Up next and Overdue sit right under what's above. Done shows up to 24 notes, the others 12;
  each project's note also shows its description and links. Switch weeks with the arrows.
  A **Week / Month** switch shows the same board for a whole month. **Open now** and **Overdue now**
  always show today's state. Below the board is your **History** by month: this month is open, and
  each finished month is folded into one line you click to open. Nothing is ever thrown away.
  Each person's page shows the same summary and history. A summary is seen by the person, their team
  leader, Directors and admins.
- **My day:** **Log task** for today (or any of the last 7 days), today's tasks, your open tasks, and Up
  next (tasks with a target date).
- **My week:** your week, Monday to Sunday, with its own **Log task** box and a day picker for the days
  that can still be filled in (the last 7).
- **Dashboard** (Directors and admins see everyone; team leaders see their team): a round icon per
  department that opens its summary (below), with how many things need attention; today's numbers (on
  the team, logged today, not logged yet, with overdue work), department chips to narrow it down, and a
  card per person with their department, today's state, what they've done today and this week's days
  logged. Click a card to open the person. Directors, admins and the owner also get a **Watch how it
  works** button here: it opens the intro video (about 80 seconds; an unlisted YouTube video, with captions on)
  in a pop-up. Team leaders and members don't see it.
- **Department summary** (Directors and admins see everyone; team leaders see their team): click a
  department's icon on the Dashboard, or the first icon in the row on a person's page. **Everyone** is one
  summary of all departments. It lists only what needs attention, most pressing first: overdue, critical
  (P1), held up (blocked, on hold or waiting), waiting for approval, and due in the next 3 days; from both
  assigned tasks and log lines. Click a number to see just those (or what was done this week), a line to see
  more, and a person to open their page.
- **Task overview:** every assigned task you may see, one table per department (above). Under **Team** for
  Directors, admins and team leaders, **My department** for Project Managers, and **Me** for everyone else.
- **Team today** (Directors and admins see everyone; team leaders see their team): a card per person
  with today's lines, who hasn't logged yet, and (for Directors and admins) who is switched off.
- **Team week:** a grid of people by day. Click a row to open that person.
- **One person:** an icon for their whole department, then round photos of the people in it whom you can
  see (click one to jump to them), their summary board with their profile and their projects (descriptions
  and links) in a column on the right, then their **History** by month (this month open;
  each finished month folded into one line you click to open).
- **Overdue:** every overdue line across the team, oldest first. Switched-off people are left out.
- **My projects:** everyone's own project list, with descriptions and links.
- **People:** admins only.

## One-time setup (Deepak)

You do the steps that involve your own accounts, keys and secrets. Nobody else types them.

### 1. Create the Supabase project (free)

1. Go to https://supabase.com/dashboard and open your BTM organization.
2. **New project:** name `btm-team-log`, region **South Asia (Mumbai)**, the free plan. Supabase asks for
   a database password: let it generate one and keep it in your password manager. The app never needs
   it.
3. Note the **Project URL** (`https://<ref>.supabase.co`) and the **publishable key** (Project Settings →
   API Keys, it starts with `sb_publishable_`).

The free plan pauses a project after 7 days with nobody using it. If that happens (say, over a long
holiday), open the project in Supabase and click **Restore**; nothing is lost.

### 2. Build the database

Run the files in `supabase/migrations/` once each, oldest first: Supabase → **SQL Editor** → paste the
file → **Run** (or have Claude apply them through the Supabase connector). They create the tables, the
reading rules and the functions every change goes through. A new migration file is run the same way when
it arrives; each one only adds to the ones before.
Afterwards, **Advisors → Security** should raise nothing about the tables' row-level security. It may
list the database functions that signed-in people can call: that's by design, since every change goes
through them and each one checks who is asking.

### 3. The app in BTM's Microsoft 365 (Entra ID)

The "BTM Team Log" app registration (single tenant: BTM's own accounts only) has these settings:

1. **Authentication → Redirect URIs:** platform **Web**, `https://<ref>.supabase.co/auth/v1/callback`.
2. **Token configuration → Add optional claim → ID:** `email` and `xms_edov` (accept the prompt to add
   the Microsoft Graph email permission). `xms_edov` lets Supabase check the email is verified.
3. **API permissions:** Microsoft Graph, delegated, `Mail.Send`, so an admin can send invites from their
   own Outlook (only when they click Send). If BTM's Microsoft 365 requires it, an administrator clicks
   **Grant admin consent**.
4. **Certificates & secrets → New client secret**, 24 months. Copy the **Value** straight away (it's
   shown only once) and write down the expiry date.

### 4. Turn on Microsoft sign-in in Supabase

1. Supabase → **Authentication → Sign In / Providers:** switch **off** Email signups, Phone and anonymous
   sign-ins. Microsoft must be the only way in. Leave **Confirm email** and **Secure email change** on
   (they are by default). The database also trusts only the email on each account's Microsoft sign-in,
   so changing an account's email in Supabase gets nobody into someone else's log.
2. **Azure:** switch it on. **Application (client) ID** from Entra; **Secret Value** (you paste it);
   **Azure Tenant URL** `https://login.microsoftonline.com/<Directory (tenant) ID>`. Save.
3. **Authentication → URL Configuration:** **Site URL** `https://dkumarbtm-gif.github.io/btm-team-log/`;
   **Redirect URLs** `https://dkumarbtm-gif.github.io/btm-team-log/**` and
   `http://localhost:5173/btm-team-log/**`.

### 5. Tell the website about your project

On GitHub, open `public/app-config.json`, click the pencil (Edit), and fill in:

```json
{
  "supabaseUrl": "https://<ref>.supabase.co",
  "supabaseKey": "<publishable key>",
  "appUrl": "https://dkumarbtm-gif.github.io/btm-team-log/"
}
```

Commit the change. The website rebuilds itself in about a minute (see the **Actions** tab). The
publishable key is made for web pages and isn't secret: the database rules do the protecting. **Never**
put the Microsoft client secret, Supabase's secret key (`sb_secret_…`) or the database password in
this file or anywhere in the repo.

### 6. First sign-in

Open https://dkumarbtm-gif.github.io/btm-team-log/ and sign in with Microsoft as
**dkumar@btm-financial.com** straight after the setup, before anyone else. Your owner record is created
the first time. Then:

1. **My profile:** add your photo and job title (they go in your invite signature).
2. **My summary → Bring in my Daily Tracker history.**
3. **People:** add your first admins with **Admin** ticked, then the rest of the team, and send the
   invites when you're ready.

You, as the owner, can add people as admins straight away. Other admins can give **Admin** and
**Director** only once the person has signed in at least once (their **Last sign-in** shows a date), so
a record nobody has claimed yet can't be given extra access by anyone but you.

### Sending invites

If **Send from my Outlook** keeps asking for permission, check step 3.3 (the **Mail.Send** permission)
and, if BTM's Microsoft 365 needs it, admin consent. Until then, **Open a plain email instead** works.

### Renewing the Microsoft secret

The client secret from step 3.4 expires (24 months at most). Before it does:

1. Entra → the BTM Team Log app → **Certificates & secrets → New client secret**, and copy the Value.
2. Supabase → Authentication → Sign In / Providers → Azure: paste the new secret and save.
3. Delete the old secret in Entra.

## Running it on this Mac

```bash
cd ~/Projects/"BTM Team Log" && export PATH="$HOME/.local/node/bin:$PATH" && npm install && npm run dev
```

Then open http://localhost:5173/btm-team-log/. While `public/app-config.json` is empty, the app runs as a
**local preview** (yellow banner): just you, nothing connected, everything kept only in this browser. You
can bring in your Daily Tracker history and add people to try it out; a **View as** menu appears once
there's more than one person. Sending email is switched off there. The local preview never runs on the
public website. (The automated tests use their own made-up sample team.)

## Tests

`npm test` runs everything (453 tests): the date, line, summary, tracker, email and access rules; the
database's reading rules and functions, loaded from `supabase/migrations/` into PGlite (Postgres running
inside the test, no Docker or Supabase account needed); the Supabase store end to end against that
database; the local preview store; and every screen.

The website is rebuilt and published by GitHub Actions (`.github/workflows/pages.yml`) on every push to
`main`, and only if `npm test` passes.

## Design reference

Following the "lead every design with a Pinterest reference" rule, Deepak approved these pins on
18 Dec 2026 (the pin pictures and the design write-ups are kept on Deepak's Mac, not in this repo):

- Team activity feed: https://www.pinterest.com/pin/350577152262341168/ (day marker on the left, a white
  card per person with a grey header, one-line items with status marks). Used for Team today, My day
  and My week.
- Team week grid: https://www.pinterest.com/pin/4601341928397665856/ (people down the side, days across,
  tinted cells, navy side menu). Used for Team week.
- Status labels: https://www.pinterest.com/pin/1101693127632755557/ (tinted labels with a bar on the
  left). Used for statuses and Overdue.

- Sign-in page: https://www.pinterest.com/pin/528821181261040070/ (chosen by Deepak: lavender page, white
  frame, huge rounded headline with shapes between the words, dashed connectors, sparkles, dark pill
  button). The BTM Financial logo and the Outfit font are BTM's own.
- Summary board: https://www.pinterest.com/pin/1085367578982845504/ (chosen by Deepak: a coloured
  profile card, white rounded sections in a grid, pastel sticky notes).

- Side panel and green look: https://www.pinterest.com/pin/962011170418926532/ (chosen by Deepak: neon
  lime capsules with stacked fine lines on black). The side menu and the summary's profile card use our
  own drawing in that style (`public/brand/tubes.svg`), not the picture; the light app carries the same
  lime green and capsule shapes (rounded buttons and controls).

- Dashboard: https://in.pinterest.com/pin/1125055550701425432/ (chosen by Deepak: a workforce dashboard
  with headline counts, filter chips, person cards with status dots and lime highlights; also the department summary's numbers and
  cards) and
  https://in.pinterest.com/pin/991495674222979859/ (member cards with a progress bar).
- Department strip: https://in.pinterest.com/pin/220043131792638566/ (chosen by Deepak: a person's page with
  a row of round teammate photos, names and titles). Also the row of department icons.

- Side panel, invite email and the sign-in page's motion: Deepak's own reference image (green ribbons with
  fine lines on cream), saved as `design-reference/deepak-ref-green-ribbons.webp`. The ribbons are our own
  drawing (`tools/draw-ribbons.mjs` makes `public/brand/ribbons.svg` and the email band
  `public/brand/email-ribbons.png`).

- Intro video: https://in.pinterest.com/pin/1152077148463396779/ (a video pin by PING Studio, approved by
  Deepak on 17 Dec 2026: a lavender gradient backdrop, real app screens as slightly tilted cards, a big
  gliding cursor, one beat per feature with smooth zoom-ins). The motion and look are ours: the sign-in
  page's own shapes and type on the title and closing cards, and screens of this app with made-up
  sample data. Picture and notes: `design-reference/intro-video-reference.md`.

- Task overview: https://in.pinterest.com/pin/890164682619712816/ (approved by Deepak in December 2026: a task
  management dashboard with a tinted band above each table, clean hairline rows, small tinted priority
  labels and one add button). Its blue and its side menu weren't used: the colours and type are the app's
  own green and cream.

Only the layout, type and colour system were taken from these references; no words, names, photos or logos.

The **Assign a task** card, the comments under a line and the **Inbox** (added 17 Dec 2026) have no pin
of their own: they reuse the system above (the activity feed's white cards and one-line items, the
status labels' tinted tags, and the lime green).

## Files

| File | What it is |
|---|---|
| `supabase/migrations/` | The database: tables, who can read what, and the functions every change goes through. The only real gatekeeper. |
| `public/app-config.json` | The Supabase project the site uses: its URL and publishable key (not secret). |
| `src/lib/` | India-time dates, line rules, who gets in and who may assign or comment (`collab.ts`), the invite email. |
| `src/store/` | `supabase.ts` (the real data) and `api.ts` (its connection to Supabase), `demo.ts` (the local preview on this Mac), `checks.ts` (shared messages). |
| `src/lib/intro-video.ts` | The intro video's YouTube id (`INTRO_VIDEO_ID`) and its player and watch addresses. |
| `tools/intro-video/` | How the intro video is made (not part of the website): see its README. |
| `src/lib/attention.ts`, `src/ui/team/DepartmentPage.tsx` | What a department's summary counts as needing attention and the words for it; and the page. |
| `src/lib/tasks.ts`, `src/store/task-checks.ts` | What counts as blocked or waiting, the order and the words of the Task overview; and the rules for changing a task. |
| `src/ui/` | The pages (`tasks/` is the Task overview, `summary/` is the summary board, `my/Inbox.tsx` the Inbox, `SignInPage.tsx` the sign-in page). |
| `public/brand/`, `public/fonts/` | The BTM logo and mark, and the Outfit font with its open font licence (`Outfit-OFL.txt`). |
| `tests/` | All the tests (`tests/db/` runs the real database on PGlite). |
