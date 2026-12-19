import { Router } from 'express';
import { getInspection, listInspections, saveInspection, type InspectionInput } from '../models/inspection';

export const inspectionsRouter = Router();

const SESSION_ID = /^CHK-[A-Z0-9]{6}$/;
const VERDICTS = new Set(['CLEARED', 'REVIEW', 'FLAGGED']);

function parseBody(body: unknown): InspectionInput | string {
  const b = body as Partial<InspectionInput> | undefined;
  const r = b?.report;
  if (!r || typeof r !== 'object') return 'report is required';
  if (typeof r.sessionId !== 'string' || !SESSION_ID.test(r.sessionId)) return 'report.sessionId is invalid';
  if (!VERDICTS.has(r.verdict)) return 'report.verdict is invalid';
  if (typeof r.verdictHeadline !== 'string') return 'report.verdictHeadline is required';
  if (Number.isNaN(Date.parse(r.generatedAt))) return 'report.generatedAt is invalid';
  if (!Array.isArray(b?.documents) || b.documents.length > 20) return 'documents must be an array (max 20)';
  for (const d of b.documents) {
    if (!d || typeof d.id !== 'string' || typeof d.type !== 'string' || typeof d.extracted !== 'object') {
      return 'each document needs id, type and extracted';
    }
  }
  return b as InspectionInput;
}

inspectionsRouter.post('/', async (req, res, next) => {
  try {
    const parsed = parseBody(req.body);
    if (typeof parsed === 'string') return res.status(400).json({ error: parsed });
    res.status(201).json(await saveInspection(parsed));
  } catch (err) {
    next(err);
  }
});

inspectionsRouter.get('/', async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 100);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    res.json(await listInspections(limit, offset));
  } catch (err) {
    next(err);
  }
});

inspectionsRouter.get('/:sessionId', async (req, res, next) => {
  try {
    if (!SESSION_ID.test(req.params.sessionId)) return res.status(400).json({ error: 'invalid session id' });
    const found = await getInspection(req.params.sessionId);
    if (!found) return res.status(404).json({ error: 'not found' });
    res.json(found);
  } catch (err) {
    next(err);
  }
});
