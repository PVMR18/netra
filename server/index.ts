import express from 'express';
import { env } from './config/env';
import { closeDatabase } from './db/client';
import { ensureIndexes } from './db/indexes';
import { apiRouter } from './routes';
import { errorHandler } from './middleware/errorHandler';

const app = express();
// Reports carry text only (no images), so a small body limit is enough.
app.use(express.json({ limit: '1mb' }));
app.use('/api', apiRouter);
app.use(errorHandler);

app.listen(env.port, () => {
  console.log(`[api] listening on http://localhost:${env.port}`);
});

// Create indexes in the background; the API still starts if MongoDB is down
// (see GET /api/health) and will work once the database is reachable.
ensureIndexes().catch((err) => console.error('[db] could not create indexes yet:', err.message));

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => void closeDatabase().finally(() => process.exit(0)));
}
