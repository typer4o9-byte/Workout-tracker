# Training & Weight Tracker

Mobile-first gym log with a 4-day rotating split, 20-minute incline-walk warmup, daily weigh-ins, workout history, and optional workout-completion webhooks.

## Stack

- Node.js 20+ and Express
- PostgreSQL via `DATABASE_URL` (`pg.Pool`, SSL for non-localhost Render URLs)
- Local fallback: `node:sqlite` at `data/tracker.db` when `DATABASE_URL` is unset (Node 22+ recommended for the built-in SQLite module)

## Local run

```bash
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000). Health check: `GET /healthz`.

## Render

This repo includes `render.yaml` for a web service plus Managed PostgreSQL.

1. Create a Blueprint from the repo, or create a Web Service and Postgres instance manually.
2. Set `DATABASE_URL` from the database connection string.
3. Optionally set `WORKOUT_WEBHOOK_URL` and `WORKOUT_WEBHOOK_SECRET`.
4. Health check path: `/healthz`.
5. Start command: `npm start` (`node server.js`), bound to `0.0.0.0:$PORT`.

Free Render Postgres expires after 30 days; upgrade the database plan if you need durable production data.

## Workout webhook

When a workout is finished, the server POSTs `workout_completed` JSON to `WORKOUT_WEBHOOK_URL` if configured. Failures never block the Finish Workout response.

If `WORKOUT_WEBHOOK_SECRET` is set, the request includes:

```http
X-Workout-Signature: t=<unixSeconds>,v1=<hex HMAC-SHA256 of `${t}.${rawBody}`>
```

## Training split

1. Back
2. Chest
3. Shoulders & Arms
4. Legs

Each day has variations A/B/C. Finishing a day advances that day's variation and marks the next day **Up next**. **Mix it up** jumps variation; **Swap** cycles alternatives. The catalog uses cables, machines, barbells, and dumbbells only.

## Carb Manager CSV import

On the Weight screen, use **Import Carb Manager CSV**. The importer accepts Daily Logs and Measurements exports, matches headers case-insensitively (`Date`, `Calories`/`Energy`, `Protein`, `Fat`, `Net Carbs`/`Total Carbs`, `Body Weight`/`Weight`), upserts `nutrition_logs` by date, and upserts any body-weight rows into `weights`.

`POST /api/nutrition/import` accepts a multipart `file` field, a raw `text/csv` body, or JSON `{ "csv": "..." }`.
