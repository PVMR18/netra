import { GoogleGenAI, Type, type Part } from '@google/genai';
import type {
  BiometricVerificationResult,
  DocumentType,
  ExtractedDocumentData,
  LiveCapture,
  UploadedDocument,
} from '../types/verification';
import { getDocLabel } from '../utils/verificationEngine';

const MODEL_NAME = 'gemini-2.5-flash';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (!apiKey) {
    throw new Error(
      'Verification service key is not configured. Please add GEMINI_API_KEY in the Secrets panel.'
    );
  }
  return new GoogleGenAI({ apiKey });
}

export async function analyzeDocumentImage(
  base64Data: string,
  mimeType: string,
  expectedType: DocumentType
): Promise<ExtractedDocumentData> {
  const ai = getAiClient();
  const expectedLabel = getDocLabel(expectedType);

  const prompt = `You are a border checkpoint document forensics and OCR officer.
Analyze the uploaded ${expectedLabel} image/document carefully and return exact structured fields.

Rules:
- Extract all printed text exactly as shown on the document. Do NOT invent or guess fields that are absent or unreadable; return empty strings "" when absent.
- Normalize dates to YYYY-MM-DD format whenever clearly readable (e.g. "14 MAR 1992" -> "1992-03-14").
- For Passports, Visas, and National IDs with a Machine Readable Zone (MRZ) at the bottom, transcribe every MRZ line character-for-character (including "<" filler characters) into mrzLines.
- For Visas, if a linked Passport Number is printed on the visa, put it in linkedPassportNumber.
- For a standalone Photograph, leave text fields empty, set hasPortrait=true if a human face is visible, and check if it meets standard ID photo quality (clear frontal face, no heavy occlusion or tampering).
- Inspect visual security details: holograms/OVD shimmer, guilloché background patterns, microprint/UV patterns, laser engraving, ghost portrait, barcode/QR/PDF417, official stamps/seals, MRZ layout.
- Report tamperingIndicators ONLY if there are genuine visible signs of alteration (e.g. mismatched fonts, pasted photo edges, digital Photoshop artifacts, obscured text, screen-of-screen capture). Return an empty array [] if none are seen.
- Set documentTypeMatchesSelection=false only if the uploaded image clearly belongs to a completely different category than "${expectedLabel}".`;

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: [
      {
        role: 'user',
        parts: [
          { inlineData: { data: base64Data, mimeType } },
          { text: prompt },
        ],
      },
    ],
    config: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          detectedDocumentType: { type: Type.STRING },
          documentTypeMatchesSelection: { type: Type.BOOLEAN },
          fullName: { type: Type.STRING },
          surname: { type: Type.STRING },
          givenNames: { type: Type.STRING },
          dateOfBirth: { type: Type.STRING },
          documentNumber: { type: Type.STRING },
          linkedPassportNumber: { type: Type.STRING },
          nationality: { type: Type.STRING },
          issuingCountry: { type: Type.STRING },
          issueDate: { type: Type.STRING },
          expiryDate: { type: Type.STRING },
          sex: { type: Type.STRING },
          visaCategory: { type: Type.STRING },
          mrzLines: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          hasPortrait: { type: Type.BOOLEAN },
          securityFeaturesObserved: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          tamperingIndicators: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          imageQuality: {
            type: Type.STRING,
            enum: ['clear', 'acceptable', 'poor'],
          },
          notes: { type: Type.STRING },
        },
        required: [
          'detectedDocumentType',
          'documentTypeMatchesSelection',
          'fullName',
          'surname',
          'givenNames',
          'dateOfBirth',
          'documentNumber',
          'linkedPassportNumber',
          'nationality',
          'issuingCountry',
          'issueDate',
          'expiryDate',
          'sex',
          'visaCategory',
          'mrzLines',
          'hasPortrait',
          'securityFeaturesObserved',
          'tamperingIndicators',
          'imageQuality',
          'notes',
        ],
      },
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error('Empty response received while scanning document.');
  }

  const parsed = JSON.parse(text) as ExtractedDocumentData;
  // Construct fullName cleanly if surname/givenNames were found without fullName
  if (!parsed.fullName?.trim() && (parsed.givenNames || parsed.surname)) {
    parsed.fullName = [parsed.givenNames, parsed.surname].filter(Boolean).join(' ').trim();
  }
  return parsed;
}

export async function verifyLiveFaceAgainstDocuments(
  liveCapture: LiveCapture,
  documents: UploadedDocument[]
): Promise<BiometricVerificationResult> {
  const ai = getAiClient();
  const docsWithPortraits = documents.filter(
    (d) => d.scanState === 'ready' && (d.extracted?.hasPortrait || d.type === 'photograph')
  );

  if (docsWithPortraits.length === 0) {
    throw new Error('No uploaded document contains a readable face portrait.');
  }

  const parts: Part[] = [];
  parts.push({
    text: `You are a border control biometric facial verification system.
Compare the LIVE CAMERA CAPTURE of the traveler against every uploaded identity document portrait listed below.

Evaluate carefully:
1. Facial geometry & identity match (eye spacing, nose bridge, jawline, ears, brow structure, accounting reasonably for lighting, facial hair, glasses, or natural aging).
2. Liveness & anti-spoofing: examine the live capture frame(s) for signs of a real live person vs a spoof attack (e.g., holding a phone screen or printed photo up to the camera, visible screen bezel/moiré pixels, flat paper edges, face mask, or completely absent human face).
3. Cross-document portrait consistency: if multiple documents have portraits, verify whether all document portraits depict the same person.

Return strict JSON matching the schema. Use the exact documentId strings provided below.`,
  });

  parts.push({ text: 'LIVE CAMERA CAPTURE — Frame 1 (Primary):' });
  parts.push({
    inlineData: {
      data: liveCapture.primaryBase64,
      mimeType: 'image/jpeg',
    },
  });

  if (liveCapture.secondaryBase64) {
    parts.push({
      text: 'LIVE CAMERA CAPTURE — Frame 2 (Captured ~450ms later for liveness check):',
    });
    parts.push({
      inlineData: {
        data: liveCapture.secondaryBase64,
        mimeType: 'image/jpeg',
      },
    });
  }

  for (const doc of docsWithPortraits) {
    parts.push({
      text: `DOCUMENT PORTRAIT — documentId="${doc.id}", documentType="${doc.type}" (${getDocLabel(doc.type)}):`,
    });
    parts.push({
      inlineData: {
        data: doc.base64Data,
        mimeType: doc.mimeType,
      },
    });
  }

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: [{ role: 'user', parts }],
    config: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          overallMatch: { type: Type.BOOLEAN },
          overallConfidence: { type: Type.NUMBER },
          livenessStatus: {
            type: Type.STRING,
            enum: ['pass', 'warn', 'fail'],
          },
          livenessSummary: { type: Type.STRING },
          spoofIndicators: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          crossDocumentPhotoConsistent: { type: Type.BOOLEAN },
          crossDocumentPhotoSummary: { type: Type.STRING },
          perDocumentMatches: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                documentId: { type: Type.STRING },
                documentType: { type: Type.STRING },
                matched: { type: Type.BOOLEAN },
                confidence: { type: Type.NUMBER },
                summary: { type: Type.STRING },
              },
              required: ['documentId', 'documentType', 'matched', 'confidence', 'summary'],
            },
          },
        },
        required: [
          'overallMatch',
          'overallConfidence',
          'livenessStatus',
          'livenessSummary',
          'spoofIndicators',
          'crossDocumentPhotoConsistent',
          'crossDocumentPhotoSummary',
          'perDocumentMatches',
        ],
      },
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error('Empty response received during biometric verification.');
  }

  const parsed = JSON.parse(text) as BiometricVerificationResult;
  // Clamp confidences to 0..100 cleanly
  parsed.overallConfidence = Math.max(0, Math.min(100, Math.round(parsed.overallConfidence)));
  parsed.perDocumentMatches = parsed.perDocumentMatches.map((m) => ({
    ...m,
    confidence: Math.max(0, Math.min(100, Math.round(m.confidence))),
  }));
  return parsed;
}
