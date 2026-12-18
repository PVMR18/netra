import {
  DOCUMENT_TYPES,
  type BiometricVerificationResult,
  type CheckpointVerdict,
  type CheckStatus,
  type CrossCheckItem,
  type DocumentType,
  type DocumentValidityAssessment,
  type LiveCapture,
  type UploadedDocument,
  type VerificationReport,
} from '../types/verification';

export function getDocLabel(type: DocumentType): string {
  return DOCUMENT_TYPES.find((d) => d.id === type)?.label ?? type;
}

function normalizeNameTokens(name: string): string[] {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 0);
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

type NamePairResult = 'exact' | 'reordered_or_middle' | 'minor_typo' | 'mismatch';

function compareNames(a: string, b: string): NamePairResult {
  const tokensA = normalizeNameTokens(a);
  const tokensB = normalizeNameTokens(b);

  if (tokensA.length === 0 || tokensB.length === 0) return 'mismatch';

  const joinedA = tokensA.join(' ');
  const joinedB = tokensB.join(' ');
  if (joinedA === joinedB) return 'exact';

  // Same tokens in different order (e.g., "SURNAME GIVEN" vs "GIVEN SURNAME")
  const sortedA = [...tokensA].sort().join(' ');
  const sortedB = [...tokensB].sort().join(' ');
  if (sortedA === sortedB) return 'exact';

  // Check if shorter token list is a subset of longer token list (middle name omitted on one doc)
  const [shorter, longer] =
    tokensA.length <= tokensB.length ? [tokensA, tokensB] : [tokensB, tokensA];
  const longerSet = new Set(longer);
  const matchedCount = shorter.filter((t) => longerSet.has(t)).length;

  if (shorter.length >= 2 && matchedCount === shorter.length) {
    return 'reordered_or_middle';
  }

  // Handle single-initial middle name (e.g. "JOHN A DOE" vs "JOHN ADAM DOE")
  if (shorter.length >= 2 && matchedCount >= shorter.length - 1) {
    const unmatchedShort = shorter.filter((t) => !longerSet.has(t));
    const unmatchedLong = longer.filter((t) => !new Set(shorter).has(t));
    if (
      unmatchedShort.length === 1 &&
      unmatchedShort[0].length === 1 &&
      unmatchedLong.some((lt) => lt.startsWith(unmatchedShort[0]))
    ) {
      return 'reordered_or_middle';
    }
  }

  // Check small OCR/transliteration distance (e.g. 1-2 character difference on long name)
  const dist = levenshtein(sortedA, sortedB);
  const maxLen = Math.max(sortedA.length, sortedB.length);
  if (maxLen >= 8 && dist <= 2) {
    return 'minor_typo';
  }

  return 'mismatch';
}

function normalizeDate(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  const yyyy = parsed.getFullYear();
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const dd = String(parsed.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function calculateAge(isoDob: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDob)) return null;
  const [y, m, d] = isoDob.split('-').map(Number);
  const today = new Date();
  let age = today.getFullYear() - y;
  const monthDiff = today.getMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
    age--;
  }
  return age >= 0 && age <= 130 ? age : null;
}

export function evaluateDocumentValidity(doc: UploadedDocument): DocumentValidityAssessment {
  const ext = doc.extracted;
  const expiry = normalizeDate(ext?.expiryDate ?? '');
  const issue = normalizeDate(ext?.issueDate ?? '');
  const docNum = ext?.documentNumber?.trim() || 'Not detected';

  if (doc.type === 'photograph') {
    return {
      documentId: doc.id,
      documentType: doc.type,
      documentNumber: 'N/A',
      expiryDate: 'N/A',
      issueDate: 'N/A',
      status: 'info',
      label: 'Portrait Photo',
      detail: 'Standalone photograph used for biometric facial comparison.',
    };
  }

  if (!expiry || !/^\d{4}-\d{2}-\d{2}$/.test(expiry)) {
    return {
      documentId: doc.id,
      documentType: doc.type,
      documentNumber: docNum,
      expiryDate: expiry || 'Not found',
      issueDate: issue || '—',
      status: 'warn',
      label: 'Expiry Unreadable',
      detail: 'Could not read a clear expiry date. Officer should inspect the physical document.',
    };
  }

  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const [ey, em, ed] = expiry.split('-').map(Number);
  const expiryUtc = Date.UTC(ey, em - 1, ed);
  const daysRemaining = Math.floor((expiryUtc - todayUtc) / (1000 * 60 * 60 * 24));

  // Check if issue date is in the future
  if (issue && /^\d{4}-\d{2}-\d{2}$/.test(issue)) {
    const [iy, im, id] = issue.split('-').map(Number);
    const issueUtc = Date.UTC(iy, im - 1, id);
    if (issueUtc > todayUtc) {
      return {
        documentId: doc.id,
        documentType: doc.type,
        documentNumber: docNum,
        expiryDate: expiry,
        issueDate: issue,
        status: 'fail',
        label: 'Future Issue Date',
        detail: `Issue date (${issue}) is in the future — potential alteration or OCR error.`,
      };
    }
    if (issueUtc >= expiryUtc) {
      return {
        documentId: doc.id,
        documentType: doc.type,
        documentNumber: docNum,
        expiryDate: expiry,
        issueDate: issue,
        status: 'fail',
        label: 'Invalid Date Range',
        detail: `Issue date (${issue}) is on or after expiry date (${expiry}).`,
      };
    }
  }

  if (daysRemaining < 0) {
    return {
      documentId: doc.id,
      documentType: doc.type,
      documentNumber: docNum,
      expiryDate: expiry,
      issueDate: issue || '—',
      status: 'fail',
      label: 'Expired',
      detail: `Expired ${Math.abs(daysRemaining)} day${Math.abs(daysRemaining) === 1 ? '' : 's'} ago (${expiry}).`,
    };
  }

  // International border 6-month passport validity rule
  if (doc.type === 'passport' && daysRemaining < 180) {
    return {
      documentId: doc.id,
      documentType: doc.type,
      documentNumber: docNum,
      expiryDate: expiry,
      issueDate: issue || '—',
      status: 'warn',
      label: 'Under 6 Months Validity',
      detail: `Expires in ${daysRemaining} days (${expiry}). Many jurisdictions require 6+ months passport validity.`,
    };
  }

  if (daysRemaining < 30) {
    return {
      documentId: doc.id,
      documentType: doc.type,
      documentNumber: docNum,
      expiryDate: expiry,
      issueDate: issue || '—',
      status: 'warn',
      label: 'Expiring Soon',
      detail: `Expires in ${daysRemaining} days (${expiry}).`,
    };
  }

  return {
    documentId: doc.id,
    documentType: doc.type,
    documentNumber: docNum,
    expiryDate: expiry,
    issueDate: issue || '—',
    status: 'pass',
    label: 'Valid',
    detail: `Valid until ${expiry} (${daysRemaining} days remaining).`,
  };
}

function buildNameCrossCheck(docs: UploadedDocument[]): CrossCheckItem {
  const namedDocs = docs.filter(
    (d) => d.type !== 'photograph' && d.extracted?.fullName?.trim()
  );

  if (namedDocs.length === 0) {
    return {
      id: 'name_check',
      title: 'Cross-Document Name Verification',
      status: 'warn',
      summary: 'No holder name extracted from uploaded documents.',
      details: ['Upload at least two identity documents with printed names to cross-check.'],
    };
  }

  const lines = namedDocs.map(
    (d) => `${getDocLabel(d.type)}: ${d.extracted!.fullName.trim()}`
  );

  if (namedDocs.length === 1) {
    return {
      id: 'name_check',
      title: 'Cross-Document Name Verification',
      status: 'warn',
      summary: `Only 1 named document uploaded (${namedDocs[0].extracted!.fullName.trim()}). Upload a second document to cross-check.`,
      details: lines,
    };
  }

  let worst: NamePairResult = 'exact';
  const mismatches: string[] = [];

  for (let i = 0; i < namedDocs.length; i++) {
    for (let j = i + 1; j < namedDocs.length; j++) {
      const a = namedDocs[i];
      const b = namedDocs[j];
      const result = compareNames(a.extracted!.fullName, b.extracted!.fullName);
      if (result === 'mismatch') {
        worst = 'mismatch';
        mismatches.push(
          `${getDocLabel(a.type)} ("${a.extracted!.fullName}") ≠ ${getDocLabel(b.type)} ("${b.extracted!.fullName}")`
        );
      } else if (result === 'minor_typo' && worst !== 'mismatch') {
        worst = 'minor_typo';
        mismatches.push(
          `Minor spelling variation between ${getDocLabel(a.type)} and ${getDocLabel(b.type)}.`
        );
      } else if (result === 'reordered_or_middle' && worst === 'exact') {
        worst = 'reordered_or_middle';
      }
    }
  }

  if (worst === 'exact') {
    return {
      id: 'name_check',
      title: 'Cross-Document Name Verification',
      status: 'pass',
      summary: `Names match consistently across all ${namedDocs.length} documents.`,
      details: lines,
    };
  }

  if (worst === 'reordered_or_middle') {
    return {
      id: 'name_check',
      title: 'Cross-Document Name Verification',
      status: 'pass',
      summary: `Core names match across ${namedDocs.length} documents (middle name/initial variation noted).`,
      details: lines,
    };
  }

  if (worst === 'minor_typo') {
    return {
      id: 'name_check',
      title: 'Cross-Document Name Verification',
      status: 'warn',
      summary: 'Minor spelling or transliteration difference detected between documents.',
      details: [...lines, ...mismatches],
    };
  }

  return {
    id: 'name_check',
    title: 'Cross-Document Name Verification',
    status: 'fail',
    summary: 'Name mismatch detected between uploaded documents.',
    details: [...lines, ...mismatches],
  };
}

function buildDobCrossCheck(docs: UploadedDocument[]): CrossCheckItem {
  const dobDocs = docs
    .filter((d) => d.type !== 'photograph')
    .map((d) => ({
      doc: d,
      dob: normalizeDate(d.extracted?.dateOfBirth ?? ''),
    }))
    .filter((item) => item.dob.length > 0);

  if (dobDocs.length === 0) {
    return {
      id: 'dob_check',
      title: 'Date of Birth Cross-Check',
      status: 'warn',
      summary: 'No birthdate detected on uploaded documents.',
      details: ['Verify birthdate manually on the physical identity card or passport.'],
    };
  }

  const lines = dobDocs.map((item) => {
    const age = calculateAge(item.dob);
    const ageSuffix = age !== null ? ` (Age ${age})` : '';
    return `${getDocLabel(item.doc.type)}: ${item.dob}${ageSuffix}`;
  });

  const uniqueDobs = new Set(dobDocs.map((item) => item.dob));

  if (dobDocs.length === 1) {
    return {
      id: 'dob_check',
      title: 'Date of Birth Cross-Check',
      status: 'info',
      summary: `Recorded DOB: ${dobDocs[0].dob}. Upload a second ID document to cross-verify birthdate.`,
      details: lines,
    };
  }

  if (uniqueDobs.size === 1) {
    return {
      id: 'dob_check',
      title: 'Date of Birth Cross-Check',
      status: 'pass',
      summary: `Date of birth (${dobDocs[0].dob}) matches across all ${dobDocs.length} documents.`,
      details: lines,
    };
  }

  return {
    id: 'dob_check',
    title: 'Date of Birth Cross-Check',
    status: 'fail',
    summary: 'Conflicting dates of birth detected across documents.',
    details: lines,
  };
}

function buildDocumentNumberCheck(docs: UploadedDocument[]): CrossCheckItem {
  const idDocs = docs.filter((d) => d.type !== 'photograph');
  const details: string[] = [];
  let status: CheckStatus = 'pass';

  const passport = idDocs.find((d) => d.type === 'passport');
  const visa = idDocs.find((d) => d.type === 'visa');

  for (const doc of idDocs) {
    const num = doc.extracted?.documentNumber?.trim() || '';
    if (!num) {
      status = status === 'fail' ? 'fail' : 'warn';
      details.push(`${getDocLabel(doc.type)}: Document number not readable.`);
    } else {
      const mrzNum = doc.mrzValidation?.mrzDocumentNumber;
      const cleanNum = num.replace(/[^A-Z0-9]/gi, '').toUpperCase();
      const cleanMrz = (mrzNum ?? '').replace(/[^A-Z0-9]/gi, '').toUpperCase();

      if (cleanMrz && cleanNum && cleanMrz !== cleanNum && !cleanNum.startsWith(cleanMrz)) {
        status = 'fail';
        details.push(
          `${getDocLabel(doc.type)}: Printed no. "${num}" conflicts with MRZ no. "${mrzNum}".`
        );
      } else {
        details.push(`${getDocLabel(doc.type)}: ${num}`);
      }
    }
  }

  // Cross-check Visa's linked passport number against Passport document number
  if (passport && visa) {
    const passportNum = (passport.extracted?.documentNumber ?? '')
      .replace(/[^A-Z0-9]/gi, '')
      .toUpperCase();
    const visaLinked = (visa.extracted?.linkedPassportNumber ?? '')
      .replace(/[^A-Z0-9]/gi, '')
      .toUpperCase();

    if (passportNum && visaLinked) {
      if (passportNum === visaLinked) {
        details.push(`Visa passport reference (${visaLinked}) matches uploaded Passport.`);
      } else {
        status = 'fail';
        details.push(
          `Visa passport reference (${visaLinked}) does NOT match uploaded Passport (${passportNum}).`
        );
      }
    }
  }

  const summary =
    status === 'fail'
      ? 'Document number discrepancy detected.'
      : status === 'warn'
        ? 'One or more document numbers could not be clearly read.'
        : `Verified document numbers across ${idDocs.length} identity document${idDocs.length === 1 ? '' : 's'}.`;

  return {
    id: 'doc_number_check',
    title: 'Document Number & Reference Check',
    status,
    summary,
    details,
  };
}

function buildSecurityChecks(docs: UploadedDocument[]): CrossCheckItem[] {
  const items: CrossCheckItem[] = [];

  for (const doc of docs) {
    const ext = doc.extracted;
    if (!ext) continue;
    const docLabel = getDocLabel(doc.type);
    const details: string[] = [];
    let status: CheckStatus = 'pass';

    // Check document type consistency
    if (!ext.documentTypeMatchesSelection && ext.detectedDocumentType) {
      status = 'warn';
      details.push(
        `Slot mismatch: Uploaded in "${docLabel}" slot, appears to be "${ext.detectedDocumentType}".`
      );
    }

    // MRZ check-digit verification
    if (doc.mrzValidation?.present) {
      const mrz = doc.mrzValidation;
      if (mrz.allValid) {
        details.push(`MRZ (${mrz.format}): All ICAO 9303 check digits valid.`);
      } else {
        status = 'fail';
        const failedLabels = mrz.checks
          .filter((c) => !c.valid)
          .map((c) => c.label)
          .join(', ');
        details.push(`MRZ (${mrz.format}): Failed checksum (${failedLabels}).`);
      }

      // Cross-check MRZ DOB vs visual DOB
      const visualDob = normalizeDate(ext.dateOfBirth);
      if (mrz.mrzDateOfBirth && visualDob && mrz.mrzDateOfBirth !== visualDob) {
        status = 'fail';
        details.push(
          `MRZ DOB (${mrz.mrzDateOfBirth}) does not match printed DOB (${visualDob}).`
        );
      }
    } else if (doc.type === 'passport') {
      if (status === 'pass') status = 'warn';
      details.push('MRZ lines were not fully legible — verify passport MRZ physically.');
    }

    // Tampering indicators
    if (ext.tamperingIndicators.length > 0) {
      status = 'fail';
      for (const indicator of ext.tamperingIndicators) {
        details.push(`Tamper alert: ${indicator}`);
      }
    } else {
      details.push('No visible photo substitution, font alteration, or digital tampering detected.');
    }

    // Observed security features
    if (ext.securityFeaturesObserved.length > 0) {
      details.push(`Security elements observed: ${ext.securityFeaturesObserved.join(', ')}.`);
    }

    if (ext.imageQuality === 'poor') {
      if (status === 'pass') status = 'warn';
      details.push('Image clarity is low (glare or blur) — recapture recommended.');
    }

    if (ext.manuallyEdited) {
      if (status === 'pass') status = 'warn';
      details.push('Extracted text was manually edited by the checkpoint officer.');
    }

    items.push({
      id: `security_${doc.id}`,
      title: `${docLabel} Security Inspection`,
      status,
      summary:
        status === 'fail'
          ? 'Security anomaly or checksum failure detected.'
          : status === 'warn'
            ? 'Requires officer visual confirmation.'
            : 'Document layout, print consistency, and security checks passed.',
      details,
    });
  }

  return items;
}

export function buildVerificationReport(params: {
  sessionId: string;
  documents: UploadedDocument[];
  liveCapture: LiveCapture | null;
  biometricResult: BiometricVerificationResult | null;
}): VerificationReport {
  const { sessionId, documents, liveCapture, biometricResult } = params;
  const readyDocs = documents.filter((d) => d.scanState === 'ready' && d.extracted);

  const nameCheck = buildNameCrossCheck(readyDocs);
  const dobCheck = buildDobCrossCheck(readyDocs);
  const documentNumberCheck = buildDocumentNumberCheck(readyDocs);
  const validityChecks = readyDocs.map(evaluateDocumentValidity);
  const securityChecks = buildSecurityChecks(readyDocs);

  let biometricStatus: CheckStatus = 'warn';
  let biometricHeadline = 'Live camera scan not completed.';

  if (!liveCapture) {
    biometricStatus = 'warn';
    biometricHeadline = 'Live camera biometric scan was not captured.';
  } else if (!biometricResult) {
    biometricStatus = 'warn';
    biometricHeadline = 'No document portrait available to match against live camera capture.';
  } else if (biometricResult.livenessStatus === 'fail' || !biometricResult.overallMatch) {
    biometricStatus = 'fail';
    biometricHeadline =
      biometricResult.livenessStatus === 'fail'
        ? 'Liveness / anti-spoof check failed — potential photo or screen replay.'
        : `Face mismatch detected (${biometricResult.overallConfidence}% match confidence).`;
  } else if (
    biometricResult.livenessStatus === 'warn' ||
    !biometricResult.crossDocumentPhotoConsistent ||
    liveCapture.source === 'fallback_upload' ||
    biometricResult.overallConfidence < 75
  ) {
    biometricStatus = 'warn';
    biometricHeadline = `Face match with review warning (${biometricResult.overallConfidence}% confidence).`;
  } else {
    biometricStatus = 'pass';
    biometricHeadline = `Live traveler matches document portrait (${biometricResult.overallConfidence}% confidence).`;
  }

  // Compute overall checkpoint verdict
  const failReasons: string[] = [];
  const warnReasons: string[] = [];

  if (nameCheck.status === 'fail') failReasons.push(nameCheck.summary);
  else if (nameCheck.status === 'warn') warnReasons.push(nameCheck.summary);

  if (dobCheck.status === 'fail') failReasons.push(dobCheck.summary);
  else if (dobCheck.status === 'warn') warnReasons.push(dobCheck.summary);

  if (documentNumberCheck.status === 'fail') failReasons.push(documentNumberCheck.summary);
  else if (documentNumberCheck.status === 'warn') warnReasons.push(documentNumberCheck.summary);

  for (const v of validityChecks) {
    if (v.status === 'fail') {
      failReasons.push(`${getDocLabel(v.documentType)}: ${v.label} — ${v.detail}`);
    } else if (v.status === 'warn') {
      warnReasons.push(`${getDocLabel(v.documentType)}: ${v.label}`);
    }
  }

  for (const s of securityChecks) {
    if (s.status === 'fail') failReasons.push(`${s.title}: ${s.summary}`);
    else if (s.status === 'warn') warnReasons.push(`${s.title}: ${s.summary}`);
  }

  if (biometricStatus === 'fail') failReasons.push(biometricHeadline);
  else if (biometricStatus === 'warn') warnReasons.push(biometricHeadline);

  let verdict: CheckpointVerdict = 'CLEARED';
  let verdictHeadline = 'Identity Verified — Cleared for Passage';
  let verdictReasons: string[] = [
    'All cross-document checks, document validity checks, security checks, and live biometric verification passed.',
  ];

  if (failReasons.length > 0) {
    verdict = 'FLAGGED';
    verdictHeadline = 'Verification Flagged — Hold for Secondary Inspection';
    verdictReasons = failReasons;
  } else if (warnReasons.length > 0) {
    verdict = 'REVIEW';
    verdictHeadline = 'Manual Officer Review Recommended';
    verdictReasons = warnReasons;
  }

  return {
    sessionId,
    generatedAt: new Date().toLocaleString(),
    verdict,
    verdictHeadline,
    verdictReasons,
    nameCheck,
    dobCheck,
    documentNumberCheck,
    validityChecks,
    securityChecks,
    biometricResult,
    biometricStatus,
    biometricHeadline,
  };
}
