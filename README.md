# BTM Team Log

The BTM team's daily log. Each person writes a line or two a day about what they're working on for BTM.
Deepak and the Directors open one page to see the team's day, week, and anything overdue.

- **Website:** https://dkumarbtm-gif.github.io/btm-team-log/ (until the one-time setup below is done, it
  says "BTM Team Log isn't set up yet").
- **Code:** https://github.com/dkumarbtm-gif/btm-team-log. The repo is **public** because GitHub Pages is
  free only for public repos. It holds code only: no one's log, no passwords, no secret keys.
- **Cost:** free. GitHub Pages (public repo), Firebase's free Spark plan, and an app registration in
  BTM's own Microsoft 365.
- This is a separate app from Deepak's personal tracker (`~/Projects/BTM Daily Tracker`). They share
  nothing.

## Who can get in

All three of these must be true:

1. They sign in with **Microsoft**, using a BTM account (the app is registered in BTM's Microsoft 365 as
   "this organization only").
2. Their email ends in **@btm-financial.com**.
3. An admin has added them on the **People** page, and they're switched on.

Anyone else who signs in sees a short note telling them why they can't get in, and can read nothing.
The database itself enforces this (the rules in `firestore.rules`), not just the web page.

## Roles

Everyone is a **member**. **Admin** and **Director** are extras on top, and one person can be both.

| Role | Can do |
|---|---|
| Member | Write, change and delete their own lines. See only their own log. |
| Team leader | Everything a member can, plus see their own team's logs and summaries (a **My team** section: Team today, Team week, Overdue, and each team member's page). Anyone chosen as someone's team leader is one. Can't change anyone else's lines. |
| Director | Everything a member can, plus see everyone's log (Team today, Team week, Overdue, each person's page). Can't change anyone else's lines. |
| Admin | Everything a Director can, plus add people, send invites, switch people off, make people admin or Director, and keep the project list. Can't change anyone else's lines either. |
| Owner | dkumar@btm-financial.com. Always an admin, and can't be switched off, demoted or removed. |

## Signing in

Open the website and click **Sign in with Microsoft** (the dark button under the big "log your day, see
the team" headline). A small Microsoft window opens. Pick your BTM
account (or sign in to it). There's no separate password for this app.

If nothing happens, your browser may have blocked the pop-up window: allow pop-ups for the site and try
again.

## For admins

- **Add someone:** People → type their name and their BTM email (the address they sign in to Microsoft
  with) → **Add person**. Adding someone sends nothing. As the owner, you can tick **Admin** or
  **Director** right there; people added by other admins start as members.
- **Preview the invite and test it:** **Preview the invite email** (top of People) shows the branded
  email addressed to you. **Send a test to me** sends it to your own inbox, marked [Test], so you can see
  it in Outlook before inviting anyone. The same button is in every invite.
- **Invite them:** click **Send invite** on their row. You see the exact branded email first (the BTM
  header, a **Sign in to BTM Team Log** button, how to sign in, and your Sales Desk signature with your
  photo, name and job title from **My profile**). It goes only when you click **Send from my Outlook**:
  it's sent from your own mailbox through Microsoft, with a copy in Sent. The first time, Microsoft asks
  you to allow "send mail as you" for BTM Team Log. The row then shows "Invited" and the date. **Open a
  plain email instead** gives you a simple ready-made email in your mail app. Nothing is ever sent by
  itself.
- **Make someone admin or Director:** tick the Admin or Director box on their row. You (the owner) can
  do this any time; other admins only once the person has signed in for the first time (before that
  the boxes are greyed out for them). Untick it to take it away. It takes effect straight away.
- **Set someone's team leader:** pick a name in their **Team leader** box on People (each person has one
  leader, or none). Only people who are switched on and have signed in at least once can be picked.
  The leader then sees that person's log and summary, read-only, under **My team**.
- **Switch someone off:** untick **On**. They can no longer get in, and their history stays visible to
  Directors, admins and their team leader, marked "Off". Tick it again to switch them back on.
- **Remove someone:** only for people added by mistake who have never logged anything (**Remove**
  appears only for them). Anyone with history is switched off instead, so nothing is lost.
- **Projects:** the Projects page holds the list people pick from when they add a line. Add, rename,
  retire or bring back a project. Retired projects stay on old lines.

## How the log works

- **One line each:** 3 to 120 characters, BTM work only. Say what you're working on, not the details.
- **Status:** Done, In progress, Planned or Waiting. New lines start as Done.
- **Project:** optional, from the admins' list, or "Other".
- **Target date:** optional, for lines that aren't done. A line that isn't done and is past its target
  date is **overdue**.
- **India time:** every date is the India date. A new day starts at midnight India time for everyone.
- **The 7-day window:** you can add lines for today and the 6 days before, and change or delete your own
  lines from those days. Older finished lines are locked. Older unfinished lines can still be marked
  done, given a new target date, or deleted (that's how dropped work is cleared).
- **Open lines carry over:** anything not done stays on your **Open** or **Up next** list each day,
  showing how many days it's been open, until you mark it done or delete it.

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
  week, In progress, Waiting, Up next, Overdue and Projects this week. Switch weeks with the arrows.
  A **Week / Month** switch shows the same board for a whole month. **Open now** and **Overdue now**
  always show today's state. Below the board is your **History** by month: this month is open, and
  each finished month is folded into one line you click to open. Nothing is ever thrown away.
  Each person's page shows the same summary and history. A summary is seen by the person, their team
  leader, Directors and admins.
- **My day:** **Log task** for today (or any of the last 7 days), today's tasks, your open tasks, and Up
  next (tasks with a target date).
- **My week:** your week, Monday to Sunday, with its own **Log task** box and a day picker for the days
  that can still be filled in (the last 7).
- **Team today** (Directors and admins see everyone; team leaders see their team): a card per person
  with today's lines, who hasn't logged yet, and (for Directors and admins) who is switched off.
- **Team week:** a grid of people by day. Click a row to open that person.
- **One person:** their summary board, then their **History** by month (this month open; each finished
  month folded into one line you click to open).
- **Overdue:** every overdue line across the team, oldest first. Switched-off people are left out.
- **People** and **Projects:** admins only.

## One-time setup (Deepak)

You do these steps yourself, because they involve your own accounts and keys. Nobody else should type
them. It takes about 20 minutes.

### 1. Create the Firebase project (free)

1. Go to https://console.firebase.google.com and sign in with your Google account.
2. **Create a project** named `btm-team-log`. Google Analytics isn't needed. It stays on the free
   **Spark** plan, with no card.
3. **Build → Firestore Database → Create database.** Choose **production mode** and the location
   **asia-south1 (Mumbai)**. The location can't be changed later.
4. **Project settings** (gear icon) → **General** → **Your apps** → the web icon `</>`. Register an app
   called "BTM Team Log" (don't tick Hosting). Keep the page with `firebaseConfig` open: you need
   `apiKey`, `authDomain`, `projectId` and `appId`.

### 2. Register the app in BTM's Microsoft 365 (Entra ID)

1. Go to https://entra.microsoft.com → **Applications → App registrations → New registration**.
2. **Name:** BTM Team Log.
3. **Supported account types:** "Accounts in this organizational directory only (single tenant)".
4. **Redirect URI:** platform **Web**, address `https://<projectId>.firebaseapp.com/__/auth/handler`
   (use your `projectId` from step 1).
5. **Register.** On the overview page, note the **Application (client) ID** and the **Directory (tenant)
   ID**.
6. **Certificates & secrets → New client secret.** Pick 24 months, then copy the **Value** straight away
   (it's shown only once). Write down the expiry date.
7. **Token configuration → Add optional claim → ID → email.** Accept the prompt to add the Microsoft
   Graph email permission.
8. **API permissions → Add a permission → Microsoft Graph → Delegated permissions → Mail.Send → Add.**
   This lets an admin send invites from their own Outlook (only when they click Send). If BTM's Microsoft
   365 requires it, click **Grant admin consent**, or ask BTM's Microsoft 365 admin to.

If BTM's Microsoft 365 doesn't let you create app registrations, or asks for admin approval when people
sign in, ask BTM's Microsoft 365 admin to do this step or to grant consent for "BTM Team Log".

### 3. Turn on Microsoft sign-in in Firebase

1. Firebase → **Build → Authentication → Get started → Sign-in method → Microsoft**.
2. Turn it on, paste the **Application (client) ID** and the **client secret Value**, and save. Don't
   turn on any other sign-in method.
3. **Authentication → Settings → Authorized domains → Add domain:** `dkumarbtm-gif.github.io`.
4. **Authentication → Settings → User actions:** make sure **Email enumeration protection** is **on**
   (it is for new projects). Never turn it off. It stops a signed-in person from changing their
   account's email to somebody else's, which would let them pose as that person.

### 4. Tell the website about your project

On GitHub, open `public/app-config.json` in the repo, click the pencil (Edit), and fill in:

```json
{
  "firebase": {
    "apiKey": "<apiKey>",
    "authDomain": "<projectId>.firebaseapp.com",
    "projectId": "<projectId>",
    "appId": "<appId>"
  },
  "tenantId": "<Directory (tenant) ID>",
  "appUrl": "https://dkumarbtm-gif.github.io/btm-team-log/"
}
```

Commit the change. The website rebuilds itself in about a minute (see the **Actions** tab). These values
aren't secret. **Never** put the Microsoft client secret in this file or anywhere in the repo: it belongs
only in the Firebase console (step 3).

### 5. Publish the database rules

The rules are what keep everyone's log private. In Terminal on this Mac:

```bash
cd ~/Projects/"BTM Team Log" && export PATH="$HOME/.local/node/bin:$PATH" && npx firebase login
```

```bash
cd ~/Projects/"BTM Team Log" && export PATH="$HOME/.local/node/bin:$PATH" && npx firebase deploy --only firestore --project <projectId>
```

`firebase login` opens your browser to sign in to Google. The deploy publishes `firestore.rules` and the
indexes in `firestore.indexes.json`. Run the deploy again whenever those files change.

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

If **Send from my Outlook** says Microsoft didn't allow it, check step 2.8 (the **Mail.Send** permission
on the app registration) and, if BTM's Microsoft 365 needs it, admin consent. Until then, **Open a plain
email instead** works.

### Renewing the Microsoft secret

The client secret from step 2.6 expires (24 months at most). Before it does:

1. Entra → the BTM Team Log app → **Certificates & secrets → New client secret**, and copy the Value.
2. Firebase → Authentication → Sign-in method → Microsoft: paste the new secret and save.
3. Delete the old secret in Entra.

### Optional hardening

In the Google Cloud console (APIs & Services → Credentials), you can restrict the Firebase browser key to
these websites: `https://dkumarbtm-gif.github.io/*` **and** `https://<projectId>.firebaseapp.com/*`
(the Microsoft sign-in window runs on the second one; leaving it out breaks sign-in). It isn't
required: the database rules already do the protecting.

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

- `npm test`: the date, line, summary, tracker, email and access rules, the local store and every screen
  (158 tests).
- `npm run test:rules`: the database rules and the Firebase connection, against Google's local Firebase
  emulators (51 tests). It needs Java 21, already downloaded to `~/.local/temurin-21-jre`:

```bash
cd ~/Projects/"BTM Team Log" && export PATH="$HOME/.local/node/bin:$PATH" JAVA_HOME="$(ls -d ~/.local/temurin-21-jre/*/Contents/Home)" && npm run test:rules
```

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

Only the layout, type and colour system were taken from these pins; no words, names, photos or logos.

## Files

| File | What it is |
|---|---|
| `firestore.rules` | Who can read and write what. The only real gatekeeper. |
| `firestore.indexes.json` | Database indexes the queries need. |
| `public/app-config.json` | The Firebase project and Microsoft tenant the site uses (not secret). |
| `src/lib/` | India-time dates, line rules, who gets in, the invite email. |
| `src/store/` | `firebase.ts` (the real data), `demo.ts` (sample data on this Mac), `checks.ts` (shared messages). |
| `src/ui/` | The pages (`summary/` is the summary board, `SignInPage.tsx` the sign-in page). |
| `public/brand/`, `public/fonts/` | The BTM logo and mark, and the Outfit font with its open font licence (`Outfit-OFL.txt`). |
| `tests/` | All the tests. |
