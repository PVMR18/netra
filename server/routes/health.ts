import { Router } from 'express';
import { pingDatabase } from '../db/client';

export const healthRouter = Router();

healthRouter.get('/', async (_req, res) => {
  const database = await pingDatabase();
  res.status(database ? 200 : 503).json({ status: database ? 'ok' : 'degraded', database });
});
