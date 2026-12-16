# Deploy: GitHub → Neon → Vercel

## 1. Create the database (Neon)

1. Sign in at https://neon.tech and create a project.
2. Open the project dashboard, click **Connect**, and copy the connection string. It looks like:
   `postgresql://USER:PASSWORD@HOST/DB?sslmode=require`
3. Keep `?sslmode=require` at the end.

## 2. Create the tables

Run this once from your machine, with the Neon string in `.env`:

```bash
npm install
npx prisma db push
```

This creates the tables (`Cycle`, `CheckIn`, `Entry`, `AudioClip`, `Transaction`). Vercel does not run `db push` during the build, so this step is required once per database.

## 3. Push the code to GitHub

```bash
git init
git add .
git commit -m "Daily Follow-up demo"
git branch -M main
git remote add origin https://github.com/<your-user>/<your-repo>.git
git push -u origin main
```

`.env` is git-ignored. Only `.env.example` (no secrets) is committed.

## 4. Import into Vercel

1. In Vercel, click **Add New → Project** and import the GitHub repository.
2. Framework preset: **Next.js** (detected automatically).
3. Open **Environment Variables** and add:
   - Name: `DATABASE_URL`
   - Value: your Neon connection string
   - Environments: Production, Preview, Development
4. Click **Deploy**.

The build runs `npm install` (which runs `prisma generate` through `postinstall`) and then `next build`. Neither step needs a live database connection.

## 5. Try it

Open your Vercel URL and click **Load 30-Day Demo Data**. It creates a ready-made 30-day cycle and signs you in as that user. The doctor portal is at `/doctor`.

## 6. (Optional) Enable Claude for smart input

1. Create an API key at https://console.anthropic.com.
2. Locally, set `ANTHROPIC_API_KEY="sk-ant-..."` in `.env`.
3. On Vercel, add `ANTHROPIC_API_KEY` under **Settings → Environment Variables** and redeploy.

When the key is set, each sentence a user adds is sent to Claude (model `claude-haiku-4-5-20251001`). Claude fixes speech-recognition and spelling mistakes and splits the sentence into expenses, income, tasks and notes. The request contains only the sentence text. It has no referral code, name, date or audio.

If the key is missing, or the request fails or times out (8 seconds), the app silently uses its local rule-based classifier.

Because the sentence text leaves the app when the key is set, make sure the welcome screen and your consent process cover this before real users use it. Run `npx prisma db push` once after pulling this change: it adds a nullable `currency` column to `Transaction`.

## 7. Enable ElevenLabs speech-to-text for voice input

1. Create an API key at https://elevenlabs.io.
2. Locally, set `ELEVENLABS_API_KEY="..."` in `.env`.
3. On Vercel, add `ELEVENLABS_API_KEY` under **Settings → Environment Variables** and redeploy.

Voice notes are sent to ElevenLabs Speech-to-Text (`scribe_v1`) in Arabic or English, matching the interface language. The transcript then goes to Claude (step 6) if that key is also set. The audio is kept only until it has been measured (step 10), then deleted. If measuring fails it is deleted within 24 hours at the latest.

If the key is missing, the user sees a clear message that speech-to-text is not set up. If the service fails or times out (25 seconds), the user sees a retry message and can type the note instead. Nothing is sent from the browser's own speech recognition.

Privacy: the **audio** leaves the app when this key is set. Cover this in the consent process as well.

## 8. Memory markers in speech

With `ANTHROPIC_API_KEY` set, every sentence is also checked by Claude for four memory-related signs: repeating the same story or question, not finding a word ("that thing"), mixing up the day or date, and breaking off mid-sentence. This runs in parallel with step 6, so the user does not wait longer.

The request contains the new sentence (the raw transcript for voice), the user's own sentences from the last 3 days, and today's date and time. It has no referral code, name or audio. Results are stored in the `SpeechCheck` table (one row per sentence, with short quotes). The doctor report reads only the sign type and the day from it; the quotes never reach the doctor. Without the key, simple word rules are used and the report says so.

Run `npx prisma db push` once after pulling this change: it adds the `SpeechCheck` table. Until then the app keeps working and the report says speech markers are not switched on.

The usage page (`/doctor/usage`) has an accuracy check that runs Claude on synthetic test sentences (`lib/markerEval.ts`). These are written for the check, not taken from users.

## 9. Doctor password

The doctor portal, the usage and accuracy page and real user reports are locked.

1. On Vercel, add `DOCTOR_PASSWORD` under **Settings → Environment Variables**, Production only, with a password of your choice. Never commit it.
2. Redeploy.

Without it, only the demo works: anyone can press **Load 30-Day Demo Data** (home page or the doctor lock screen) and sees only the demo made in their own browser. Judges need no password.

## 10. Voice measurement and audio deletion

Voice is measured from the word timings ElevenLabs returns with the transcription itself (speech rate, pauses of 1 s or more, hesitation sounds when written, repeated words). No extra service and no extra call: `GEMINI_API_KEY` is no longer used. The measure is saved in `VoiceCheck` at transcription time and linked to the note when it is saved; a recording that was measured is never stored in `AudioClip`. If measuring was not possible, the clip waits for the "Measure recordings now" button on the usage page (which re-transcribes it with ElevenLabs) or is deleted after 24 hours by the daily cleanup in `vercel.json` (`/api/cron/purge-audio`).

## Troubleshooting

- **"Invalid code" or database errors after deploy:** check that `DATABASE_URL` is set in Vercel and that you ran `npx prisma db push` against that same Neon database.
- **Build fails on Prisma:** the build uses `binaryTargets = ["native", "rhel-openssl-3.0.x"]`, which Vercel needs. Do not remove it.
- **Voice recording is missing:** recordings are deleted once measured (or after 24 hours), so an old recording is expected to be gone. Only the transcript and the speech numbers stay. Uploads over 6 MB are rejected.
- **Local dev on Windows:** if `prisma generate` reports `EPERM ... query_engine`, stop any running `node` process (dev server, editor TypeScript server) and run it again.

## 11. Phone app and notifications

The site installs as a phone app (Chrome on Android: menu ⋮, then "Add to Home screen" or "Install app"; the user screen also shows an install button). It opens at `/patient` without the browser bar and stays signed in for 31 days.

Notifications need a key pair. If `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` are not set, the app makes a pair once and keeps it in the `AppSetting` table, so no setup step is needed. Don't change the keys later: phones that already allowed notifications would stop getting them. The cron `/api/cron/notify` runs every minute (`vercel.json`, needs a paid Vercel plan). It sends task reminders at the time the user said ("remind me at 9", Dubai time) and "record your note" at 10:00, 15:00 and 20:00 Dubai time, skipped if the user recorded in the last 2 hours. Each user can turn the 3-a-day reminder off. If `CRON_SECRET` is set, the cron checks it.

Database: run `npx prisma db push` once (adds `PushSub`, `AppSetting`, `Cycle.nudgesOn`, `Cycle.lastNudgeAt`, `Cycle.pilotLabel`, `Entry.remindAt`, `Entry.remindedAt`).
