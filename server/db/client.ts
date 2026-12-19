import { MongoClient, type Db } from 'mongodb';
import { env } from '../config/env';

/** One shared MongoClient (it manages its own connection pool). */
const client = new MongoClient(env.mongoUri, { serverSelectionTimeoutMS: 5000 });
let connecting: Promise<Db> | null = null;

export function getDb(): Promise<Db> {
  connecting ??= client.connect().then(() => client.db(env.mongoDbName));
  // Allow a retry on the next call if the first connection attempt failed.
  connecting.catch(() => {
    connecting = null;
  });
  return connecting;
}

export async function pingDatabase(): Promise<boolean> {
  try {
    await (await getDb()).command({ ping: 1 });
    return true;
  } catch {
    return false;
  }
}

export async function closeDatabase(): Promise<void> {
  await client.close();
}
