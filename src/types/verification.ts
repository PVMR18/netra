export type DocumentType =
  | 'passport'
  | 'national_id'
  | 'driving_license'
  | 'visa'
  | 'photograph';

export interface DocumentTypeConfig {
  id: DocumentType;
  label: string;
  shortLabel: string;
  hint: string;
  isPhotoOnly?: boolean;
}

export const DOCUMENT_TYPES: DocumentTypeConfig[] = [
  {
    id: 'passport',
    label: 'Passport',
    shortLabel: 'Passport',
    hint: 'Bio-data page with MRZ & portrait',
  },
  {
    id: 'national_id',
    label: 'National ID',
    shortLabel: 'National ID',
    hint: 'Government-issued identity card',
  },
  {
    id: 'driving_license',
    label: 'Driving License',
    shortLabel: 'License',
    hint: 'Front side with photo & license no.',
  },
  {
    id: 'visa',
    label: 'Visa',
    shortLabel: 'Visa',
    hint: 'Entry visa sticker or e-Visa page',
  },
  {
    id: 'photograph',
    label: 'Photograph',
    shortLabel: 'Photo',
    hint: 'Official passport-size portrait',
    isPhotoOnly: true,
  },
];

export type CheckStatus = 'pass' | 'warn' | 'fail' | 'info';

export interface MrzFieldCheck {
  label: string;
  valid: boolean;
  detail: string;
}

export interface MrzValidationResult {
  present: boolean;
  format: 'TD3' | 'TD2' | 'TD1' | 'UNKNOWN';
  rawLines: string[];
  allValid: boolean;
  checks: MrzFieldCheck[];
  mrzDocumentNumber?: string;
  mrzDateOfBirth?: string;
  mrzExpiryDate?: string;
}

export interface ExtractedDocumentData {
  detectedDocumentType: string;
  documentTypeMatchesSelection: boolean;
  fullName: string;
  surname: string;
  givenNames: string;
  dateOfBirth: string; // YYYY-MM-DD or empty
  documentNumber: string;
  linkedPassportNumber: string; // e.g., on a Visa
  nationality: string;
  issuingCountry: string;
  issueDate: string; // YYYY-MM-DD or empty
  expiryDate: string; // YYYY-MM-DD or empty
  sex: string;
  visaCategory: string;
  mrzLines: string[];
  hasPortrait: boolean;
  securityFeaturesObserved: string[];
  tamperingIndicators: string[];
  imageQuality: 'clear' | 'acceptable' | 'poor';
  notes: string;
  manuallyEdited?: boolean;
}

export type DocumentScanState = 'scanning' | 'ready' | 'error';

export interface UploadedDocument {
  id: string;
  type: DocumentType;
  fileName: string;
  mimeType: string;
  previewUrl: string; // data URL for image or empty for PDF
  base64Data: string; // raw base64 payload without data: prefix
  uploadedAt: number;
  scanState: DocumentScanState;
  errorMessage?: string;
  extracted?: ExtractedDocumentData;
  mrzValidation?: MrzValidationResult;
}

export interface LiveCapture {
  primaryDataUrl: string;
  primaryBase64: string;
  secondaryBase64?: string;
  capturedAt: number;
  source: 'live_camera' | 'fallback_upload';
}

export interface DocumentFaceComparison {
  documentId: string;
  documentType: DocumentType;
  matched: boolean;
  confidence: number; // 0-100
  summary: string;
}

export interface BiometricVerificationResult {
  overallMatch: boolean;
  overallConfidence: number; // 0-100
  livenessStatus: 'pass' | 'warn' | 'fail';
  livenessSummary: string;
  spoofIndicators: string[];
  crossDocumentPhotoConsistent: boolean;
  crossDocumentPhotoSummary: string;
  perDocumentMatches: DocumentFaceComparison[];
}

export interface DocumentValidityAssessment {
  documentId: string;
  documentType: DocumentType;
  documentNumber: string;
  expiryDate: string;
  issueDate: string;
  status: CheckStatus;
  label: string;
  detail: string;
}

export interface CrossCheckItem {
  id: string;
  title: string;
  status: CheckStatus;
  summary: string;
  details: string[];
}

export type CheckpointVerdict = 'CLEARED' | 'REVIEW' | 'FLAGGED';

export interface VerificationReport {
  sessionId: string;
  generatedAt: string;
  verdict: CheckpointVerdict;
  verdictHeadline: string;
  verdictReasons: string[];
  nameCheck: CrossCheckItem;
  dobCheck: CrossCheckItem;
  documentNumberCheck: CrossCheckItem;
  validityChecks: DocumentValidityAssessment[];
  securityChecks: CrossCheckItem[];
  biometricResult: BiometricVerificationResult | null;
  biometricStatus: CheckStatus;
  biometricHeadline: string;
}
