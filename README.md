# Daily Follow-up (متابعة يومية)

A bilingual (English / Arabic) 30-day daily follow-up demo. A doctor creates a referral code; the patient logs expenses, income, tasks and notes (typed or spoken), plus sleep and work pressure. The doctor gets an aggregated activity report (print / save as PDF).

- **Patient portal** (`/`): sign in with a referral code, or click **Load 30-Day Demo Data** to try it instantly.
- **Doctor portal** (`/doctor`): create codes, load demo data, simulate 30 days, close a cycle, open the report.
- **Report** (`/doctor/report/[code]`): results and how each one is measured. Never shows any patient text: no notes, tasks, sentences, quotes, amounts, names or recordings. The report never even loads the text from the database.
- **Language:** English by default. Use the **EN / العربية** toggle (or add `?lang=ar`) for Arabic with right-to-left layout.

Stack: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Prisma 5, PostgreSQL (Neon).

## Quick start (local)

Requirements: Node.js 18.18+ and a PostgreSQL database (a free [Neon](https://neon.tech) database works).

```bash
npm install
cp .env.example .env        # then put your Neon connection string in DATABASE_URL
npm run dev                 # runs prisma db push, then starts on http://localhost:3001
```

- `npm install` runs `prisma generate` automatically (`postinstall`).
- `npm run dev` runs `prisma db push` first, which creates the tables in your database.
- Open http://localhost:3001 and click **Load 30-Day Demo Data**.

Production build and start:

```bash
npm run build
npm start                   # http://localhost:3001
```

`npm run build` does not need a database connection.

## Deploy (GitHub + Neon + Vercel)

See [DEPLOY.md](DEPLOY.md) for step-by-step instructions.

## Important notes

- **Data stored in PostgreSQL only.** Voice recordings are stored as bytes in the `AudioClip` table, so the app works on Vercel without a local file system.
- **Demo reset** deletes only demo cycles (`isDemo = true`), never real referral codes.
- **Privacy:** the welcome screen tells patients that their logged data is shared with the doctor as aggregated usage data. The report contains only counts, rates, averages, day numbers and the method behind each figure. The patient sees their own full entries in their own app.
- **Not a clinical tool.** The indicators support follow-up and are not a diagnosis. The doctor portal is behind `DOCTOR_PASSWORD` (see DEPLOY.md).
- Voice input uses the browser Web Speech API (Chrome or Edge work best). If it is unavailable, patients type instead.

## Project structure

```
app/
  page.tsx                    entry: referral sign-in + demo button
  layout.tsx                  root layout (English default)
  patient/page.tsx            patient portal (home, log & search, ask)
  doctor/page.tsx             doctor portal
  doctor/report/[code]/       aggregated report (print / PDF)
  api/patient/*               patient API (login, consent, checkin, capture, entries, audio, ask, me)
  api/doctor/cycles/          list and create cycles
  api/demo/*                  quick demo, reset, simulate, close
components/
  VoiceButton.tsx             mic: MediaRecorder audio + Web Speech transcript
  LangToggle.tsx              EN / AR switch
  PrintButton.tsx             print / save as PDF
lib/
  i18n.ts                     English and Arabic strings, t(), errText()
  useLang.ts                  language from ?lang= and document direction
  classify.ts, context.ts     sentence classification and context extraction
  analytics.ts                aggregated report (no sensitive fields)
  simulate.ts, demo.ts        30-day demo data generator
  session.ts                  patient cookie session
prisma/schema.prisma          PostgreSQL schema
```
