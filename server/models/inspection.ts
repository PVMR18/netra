import type { Document, WithId } from 'mongodb';
import { getDb } from '../db/client';

export interface DocumentInput {
  id: string;
  type: string;
  fileName?: string;
  extracted: Record<string, unknown>;
  mrzValid?: boolean | null;
}

export interface InspectionInput {
  report: {
    sessionId: string;
    generatedAt: string;
    verdict: 'CLEARED' | 'REVIEW' | 'FLAGGED';
    verdictHeadline: string;
    biometricResult?: { overallMatch?: boolean } | null;
    [key: string]: unknown;
  };
  documents: DocumentInput[];
}

/** Shape of one document in the `inspections` collection. Documents are embedded. */
export interface InspectionDoc {
  sessionId: string;
  verdict: 'CLEARED' | 'REVIEW' | 'FLAGGED';
  verdictHeadline: string;
  documentCount: number;
  faceMatch: boolean | null; // null when no live scan was run
  report: Record<string, unknown>; // full VerificationReport
  documents: Array<{
    clientDocId: string;
    docType: string;
    fileName: string | null;
    documentNumber: string | null;
    expiryDate: string | null; // YYYY-MM-DD
    extracted: Record<string, unknown>;
    mrzValid: boolean | null;
  }>;
  generatedAt: Date;
  createdAt: Date;
}

const asDate = (v: unknown): string | null =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;

const collection = async () => (await getDb()).collection<InspectionDoc>('inspections');

const summary = ({ _id, report: _r, documents: _d, ...rest }: WithId<InspectionDoc>) => rest;

/** Saves (or replaces) one inspection together with its documents. */
export async function saveInspection({ report, documents }: InspectionInput) {
  const now = new Date();
  const fields: Omit<InspectionDoc, 'createdAt'> = {
    sessionId: report.sessionId,
    verdict: report.verdict,
    verdictHeadline: report.verdictHeadline,
    documentCount: documents.length,
    faceMatch: report.biometricResult?.overallMatch ?? null,
    report,
    documents: documents.map((doc) => {
      const extracted = doc.extracted as { documentNumber?: unknown; expiryDate?: unknown };
      return {
        clientDocId: doc.id,
        docType: doc.type,
        fileName: doc.fileName ?? null,
        documentNumber: typeof extracted.documentNumber === 'string' ? extracted.documentNumber : null,
        expiryDate: asDate(extracted.expiryDate),
        extracted: doc.extracted,
        mrzValid: doc.mrzValid ?? null,
      };
    }),
    generatedAt: new Date(report.generatedAt),
  };

  const saved = await (await collection()).findOneAndUpdate(
    { sessionId: report.sessionId },
    { $set: fields, $setOnInsert: { createdAt: now } },
    { upsert: true, returnDocument: 'after' }
  );
  return saved ? summary(saved) : null;
}

export async function listInspections(limit = 25, offset = 0) {
  const rows = await (await collection())
    .find({}, { projection: { report: 0, documents: 0 } })
    .sort({ createdAt: -1 })
    .skip(offset)
    .limit(limit)
    .toArray();
  return rows.map(({ _id, ...rest }: Document) => rest);
}

export async function getInspection(sessionId: string) {
  const found = await (await collection()).findOne({ sessionId });
  if (!found) return null;
  const { _id, ...rest } = found;
  return rest;
}
