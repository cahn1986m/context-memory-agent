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

Open your Vercel URL and click **Load 30-Day Demo Data**. It creates a ready-made 30-day cycle and signs you in as that patient. The doctor portal is at `/doctor`.

## 6. (Optional) Enable Claude for smart input

1. Create an API key at https://console.anthropic.com.
2. Locally, set `ANTHROPIC_API_KEY="sk-ant-..."` in `.env`.
3. On Vercel, add `ANTHROPIC_API_KEY` under **Settings → Environment Variables** and redeploy.

When the key is set, each sentence a patient adds is sent to Claude (model `claude-haiku-4-5-20251001`). Claude fixes speech-recognition and spelling mistakes and splits the sentence into expenses, income, tasks and notes. The request contains only the sentence text. It has no referral code, name, date or audio.

If the key is missing, or the request fails or times out (8 seconds), the app silently uses its local rule-based classifier.

Because the sentence text leaves the app when the key is set, make sure the welcome screen and your consent process cover this before real patients use it. Run `npx prisma db push` once after pulling this change: it adds a nullable `currency` column to `Transaction`.

## 7. (Optional) Enable Groq Whisper for voice input

1. Create an API key at https://console.groq.com.
2. Locally, set `GROQ_API_KEY="gsk_..."` in `.env`.
3. On Vercel, add `GROQ_API_KEY` under **Settings → Environment Variables** and redeploy.

When the key is set, a voice recording is sent to Groq for transcription with `whisper-large-v3-turbo`. The transcript then goes to Claude (step 6) if that key is also set. The audio itself is still stored in your database as before.

If the key is missing, or Groq fails or times out (20 seconds), the app falls back to the browser's speech recognition. The patient sees no error. The browser text stays in the field for the patient to send.

Privacy: the **audio** leaves the app when this key is set. Cover this in the consent process as well.

## Troubleshooting

- **"Invalid code" or database errors after deploy:** check that `DATABASE_URL` is set in Vercel and that you ran `npx prisma db push` against that same Neon database.
- **Build fails on Prisma:** the build uses `binaryTargets = ["native", "rhel-openssl-3.0.x"]`, which Vercel needs. Do not remove it.
- **Voice recording is missing:** recordings are stored in the `AudioClip` table, up to 6 MB each. Longer recordings are rejected.
- **Local dev on Windows:** if `prisma generate` reports `EPERM ... query_engine`, stop any running `node` process (dev server, editor TypeScript server) and run it again.
