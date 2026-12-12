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

## Troubleshooting

- **"Invalid code" or database errors after deploy:** check that `DATABASE_URL` is set in Vercel and that you ran `npx prisma db push` against that same Neon database.
- **Build fails on Prisma:** the build uses `binaryTargets = ["native", "rhel-openssl-3.0.x"]`, which Vercel needs. Do not remove it.
- **Voice recording is missing:** recordings are stored in the `AudioClip` table, up to 6 MB each. Longer recordings are rejected.
- **Local dev on Windows:** if `prisma generate` reports `EPERM ... query_engine`, stop any running `node` process (dev server, editor TypeScript server) and run it again.
