import { getDb } from './client';

/**
 * Creates the collections' indexes. Safe to run repeatedly.
 * Called on server start, and available as `npm run db:init`.
 *
 * NOTE: raw document images and live camera frames are intentionally NOT stored.
 * Only extracted text fields and the generated report are persisted.
 */
export async function ensureIndexes(): Promise<void> {
  const db = await getDb();
  const inspections = db.collection('inspections');
  await inspections.createIndex({ sessionId: 1 }, { unique: true });
  await inspections.createIndex({ createdAt: -1 });
  await inspections.createIndex({ verdict: 1 });
  await inspections.createIndex({ 'documents.documentNumber': 1 });
}
