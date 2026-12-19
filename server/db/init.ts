import { closeDatabase } from './client';
import { ensureIndexes } from './indexes';

ensureIndexes()
  .then(() => console.log('[db] indexes ready'))
  .catch((err) => {
    console.error('[db] init failed', err);
    process.exitCode = 1;
  })
  .finally(() => closeDatabase());
