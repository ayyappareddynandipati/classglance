# Deployment

How to host ClassGlance, plus the backend settings. For a local setup, see the [README](../README.md#quick-start).

The live site runs on Vercel as two projects from this repo (the website and the API), with a Neon Postgres database. All of it is on free plans.

## Website (Vercel)

Set the Root Directory to `frontend` and add `VITE_API_URL=https://<your-api>.vercel.app` (no trailing slash). Vite builds it into the bundle, so redeploy after changing it. `frontend/vercel.json` sends every path to `index.html`, so refreshing `/admin` or `/faculty` works.

## API (Vercel)

A second project from the same repo; the entry point is `backend/api/index.py`. Set `SECRET_KEY`, `DATABASE_URL`, `ADMIN_PASSWORD` and `CORS_ORIGINS` (the website's address) in its environment variables. See [Backend settings](#backend-settings).

**Python version:** 3.12, set in `backend/.python-version`. GitHub's checks read this file, and so does [Vercel](https://vercel.com/docs/functions/runtimes/python).

## Database (Neon)

Create a free project in a region close to the API and copy the connection string (`postgresql://...neon.tech/neondb?sslmode=require`). Vercel does not run the database migrations. Before deploying a version with new migrations, back up the database (a Neon branch is enough), then run this from `backend/` with `DATABASE_URL` set to the hosted database:

```bash
alembic upgrade head
```

## Backend settings

Local settings go in `backend/.env`; hosted ones go in the project's environment variables.

| Variable | Needed? | What it does |
|---|---|---|
| `SECRET_KEY` | Yes | Signs login tokens. When hosted, the server refuses to start without a real one |
| `DATABASE_URL` | For hosting | Postgres URL (e.g. Neon). Empty = local SQLite file |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | For hosting | First admin account. Hosted, the password must be set and must not be `admin123` |
| `CORS_ORIGINS` | For hosting | Frontend URL(s), comma-separated |
| `DEMO_MODE`, `CRON_SECRET` | For the live demo | See [Live demo](#live-demo-optional) |
| `FACE_MATCH_THRESHOLD` | No | Match score needed (default `0.363`). Raise it if you see wrong matches |
| `FACE_REVIEW_THRESHOLD` | No | Lowest score that asks the teacher "Is this …?" (default `0.30`; `1` turns the questions off) |
| `SMTP_*` | No | E-mail settings. Without them, e-mails are written to the server log |

## Live demo (optional)

Set `DEMO_MODE=true` on the API project and redeploy, then run `python -m app.demo.seed` once with `DATABASE_URL` set to the hosted database. It creates three read-only demo accounts (`demo_admin`, `demo_faculty`, `DEMO001`), the "Demo - 3rd Year - CSE - A" section and four weeks of attendance.

The demo accounts see only this demo data, never real users, sections, students or audit entries. A separate database for the demo is still the safest choice.

**Daily refresh (optional).** Set `CRON_SECRET` on the API project. Then use a scheduler such as [cron-job.org](https://cron-job.org) to send `POST https://<your-api>.vercel.app/demo/refresh` once a day (e.g. 00:05 Asia/Kolkata) with the header `Authorization: Bearer <CRON_SECRET>`. It rebuilds only the demo data around today's date; nothing else is touched. Without a secret set, the route answers 404.

## Backend on Render (alternative)

The live site does not use Render, but [`render.yaml`](../render.yaml) is a ready Blueprint for it: Root Directory `backend`, Python 3.12, health check `/health`.

- **Settings:** set `DATABASE_URL`, `ADMIN_PASSWORD` and `CORS_ORIGINS` (the website's address); `SECRET_KEY` and `CRON_SECRET` are generated. Point `VITE_API_URL` and the daily refresh at `https://<your-service>.onrender.com`.
- **Build:** it runs the migrations and creates the first admin. With `DEMO_MODE=true` it also creates the demo data.
- **Memory:** about 190 MB with the face models loaded, near 370 MB while recognising a full photo, inside the free plan's 512 MB.
- **Sleep:** the free plan sleeps after 15 minutes idle, and the next request then takes about a minute. A scheduled `GET /health` every 10 minutes keeps it awake. That route skips the database, so a free Neon database can still sleep.
- **E-mail:** the free plan may block outbound SMTP.
- **Supabase instead of Neon:** use the *Session pooler* string, because the direct connection is IPv6-only and Render can't reach it.

## Updating an older local database

For a local SQLite database made by an earlier version, run this from `backend/`:

```bash
alembic stamp c1d2e3f4a5b6   # only once, if the database was made by create_initial_data.py
alembic upgrade head
```

This update removes duplicate attendance rows (it keeps the first one per student and session) and rewrites stored face data in a safer format. Back up the database first. Students do not need to enrol again.
