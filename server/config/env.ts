/**
 * Central place for server configuration. Values come from process.env
 * (loaded from `.env` by `node --env-file`, see the npm scripts).
 */
function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable ${name}. Copy .env.example to .env.`);
  }
  return value;
}

export const env = {
  port: Number(process.env.API_PORT ?? 4000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  // Local:  mongodb://127.0.0.1:27017
  // Atlas:  mongodb+srv://<user>:<password>@<cluster>.mongodb.net
  mongoUri: required('MONGODB_URI'),
  mongoDbName: process.env.MONGODB_DB ?? 'netra',
};
