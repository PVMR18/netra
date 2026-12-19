import type { UploadedDocument, VerificationReport } from '../types/verification';

const ENABLED = import.meta.env.VITE_API_ENABLED === 'true';

/**
 * Saves a finished inspection to the database through the API.
 * Best-effort: a failure is logged and never blocks the officer's result.
 * Only extracted text is sent — never document images or camera frames.
 */
export async function saveInspection(
  report: VerificationReport,
  documents: UploadedDocument[]
): Promise<void> {
  if (!ENABLED) return;
  try {
    const res = await fetch('/api/inspections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        report,
        documents: documents
          .filter((d) => d.extracted)
          .map((d) => ({
            id: d.id,
            type: d.type,
            fileName: d.fileName,
            extracted: d.extracted,
            mrzValid: d.mrzValidation?.present ? d.mrzValidation.allValid : null,
          })),
      }),
    });
    if (!res.ok) console.warn('[netra] saving inspection failed with status', res.status);
  } catch (err) {
    console.warn('[netra] could not reach the API to save the inspection', err);
  }
}
