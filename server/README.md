# NETRA API & database (MongoDB)

```
server/
├── index.ts               Express app entry (port from API_PORT)
├── config/env.ts          Reads/validates environment variables
├── db/
│   ├── client.ts          Shared MongoClient + ping helper
│   ├── indexes.ts         Creates collection indexes (runs on server start)
│   └── init.ts            `npm run db:init` — create indexes without starting the API
├── models/inspection.ts   All database access for inspections (save / list / get)
├── routes/                /api/health and /api/inspections
└── middleware/            Error handler
```

One collection, `inspections`: each document holds the verdict, the full report and an
embedded `documents` array (extracted fields only). Collections are created automatically on first write.

## Run it

1. Get a MongoDB: install it locally, or create a free cluster on MongoDB Atlas.
2. `cp .env.example .env` and set `MONGODB_URI` (and `GEMINI_API_KEY`, `VITE_API_ENABLED=true`).
3. `npm run server` — starts the API on http://localhost:4000 (check http://localhost:4000/api/health).
4. In a second terminal, `npm run dev`. The Vite dev server proxies `/api` to the API, and every
   finished verification report is saved automatically.

| Method | Path                      | Purpose                              |
| ------ | ------------------------- | ------------------------------------ |
| GET    | `/api/health`             | API + database status                |
| POST   | `/api/inspections`        | Save a report and its documents      |
| GET    | `/api/inspections`        | List recent inspections (`limit`, `offset`) |
| GET    | `/api/inspections/:id`    | One inspection (e.g. `CHK-AB12CD`)   |

## Before real use

- **There is no authentication yet.** These endpoints expose identity data; add officer login
  (e.g. session/JWT middleware in `middleware/`) before deploying anywhere reachable.
- Stored data is personal: names, birthdates, document numbers. Decide on encryption at rest,
  retention/auto-deletion and access logging that meet your legal requirements.
- Document images and camera frames are deliberately **not** stored.
