import type { MrzFieldCheck, MrzValidationResult } from '../types/verification';

const WEIGHTS = [7, 3, 1];

function mrzCharValue(char: string): number {
  if (char === '<') return 0;
  const code = char.charCodeAt(0);
  if (code >= 48 && code <= 57) return code - 48; // '0'-'9'
  if (code >= 65 && code <= 90) return code - 55; // 'A'-'Z' => 10..35
  return 0;
}

export function computeMrzCheckDigit(field: string): number {
  let sum = 0;
  for (let i = 0; i < field.length; i++) {
    sum += mrzCharValue(field[i]) * WEIGHTS[i % 3];
  }
  return sum % 10;
}

function sanitizeLine(line: string): string {
  return line
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/[^A-Z0-9<]/g, '<');
}

function checkDigitMatches(field: string, expectedChar: string): boolean {
  if (!/^[0-9]$/.test(expectedChar)) return false;
  return computeMrzCheckDigit(field) === Number(expectedChar);
}

function parseMrzDate(yymmdd: string, isExpiry: boolean): string | undefined {
  if (!/^\d{6}$/.test(yymmdd)) return undefined;
  const yy = Number(yymmdd.slice(0, 2));
  const mm = yymmdd.slice(2, 4);
  const dd = yymmdd.slice(4, 6);
  const currentYear = new Date().getFullYear();
  const currentTwoDigit = currentYear % 100;

  let fullYear: number;
  if (isExpiry) {
    fullYear = yy <= currentTwoDigit + 25 ? 2000 + yy : 1900 + yy;
  } else {
    fullYear = yy <= currentTwoDigit ? 2000 + yy : 1900 + yy;
  }

  const monthNum = Number(mm);
  const dayNum = Number(dd);
  if (monthNum < 1 || monthNum > 12 || dayNum < 1 || dayNum > 31) return undefined;

  return `${fullYear}-${mm}-${dd}`;
}

/**
 * Validates ICAO Doc 9303 Machine Readable Zone (MRZ) check digits
 * for TD3 Passports (2x44), TD2 Visas/IDs (2x36), and TD1 ID Cards (3x30).
 */
export function validateMrz(rawLines: string[]): MrzValidationResult {
  const cleaned = rawLines
    .map((l) => sanitizeLine(l.trim()))
    .filter((l) => l.length >= 28);

  if (cleaned.length < 2) {
    return {
      present: false,
      format: 'UNKNOWN',
      rawLines: cleaned,
      allValid: false,
      checks: [],
    };
  }

  // TD3: 2 lines of 44 characters (Passport / MRV-A Visa)
  if (cleaned.length === 2 && cleaned[0].length >= 42 && cleaned[1].length >= 42) {
    const l2 = cleaned[1].padEnd(44, '<').slice(0, 44);
    const docNumField = l2.slice(0, 9);
    const docNumCheck = l2[9];
    const dobField = l2.slice(13, 19);
    const dobCheck = l2[19];
    const expField = l2.slice(21, 27);
    const expCheck = l2[27];
    const optField = l2.slice(28, 42);
    const optCheck = l2[42];
    const compositeCheck = l2[43];

    const checks: MrzFieldCheck[] = [
      {
        label: 'Document Number Checksum',
        valid: checkDigitMatches(docNumField, docNumCheck),
        detail: `${docNumField.replace(/<+$/g, '')} (digit ${docNumCheck})`,
      },
      {
        label: 'Birthdate Checksum',
        valid: checkDigitMatches(dobField, dobCheck),
        detail: `${dobField} (digit ${dobCheck})`,
      },
      {
        label: 'Expiry Date Checksum',
        valid: checkDigitMatches(expField, expCheck),
        detail: `${expField} (digit ${expCheck})`,
      },
    ];

    // Passports include a composite check digit at index 43; MRV-A visas may use '<'
    if (/^[0-9]$/.test(compositeCheck)) {
      const compositePayload = l2.slice(0, 10) + l2.slice(13, 20) + l2.slice(21, 43);
      checks.push({
        label: 'Composite MRZ Checksum',
        valid: checkDigitMatches(compositePayload, compositeCheck),
        detail: `ICAO 9303 composite digit ${compositeCheck}`,
      });
    } else if (/^[0-9]$/.test(optCheck) && !/^<+$/.test(optField)) {
      checks.push({
        label: 'Optional Data Checksum',
        valid: checkDigitMatches(optField, optCheck),
        detail: `Optional field digit ${optCheck}`,
      });
    }

    return {
      present: true,
      format: 'TD3',
      rawLines: [cleaned[0].padEnd(44, '<').slice(0, 44), l2],
      allValid: checks.every((c) => c.valid),
      checks,
      mrzDocumentNumber: docNumField.replace(/<+$/g, ''),
      mrzDateOfBirth: parseMrzDate(dobField, false),
      mrzExpiryDate: parseMrzDate(expField, true),
    };
  }

  // TD2: 2 lines of 36 characters (MRV-B Visa / TD2 ID)
  if (cleaned.length === 2 && cleaned[0].length >= 34 && cleaned[1].length >= 34) {
    const l2 = cleaned[1].padEnd(36, '<').slice(0, 36);
    const docNumField = l2.slice(0, 9);
    const docNumCheck = l2[9];
    const dobField = l2.slice(13, 19);
    const dobCheck = l2[19];
    const expField = l2.slice(21, 27);
    const expCheck = l2[27];

    const checks: MrzFieldCheck[] = [
      {
        label: 'Document Number Checksum',
        valid: checkDigitMatches(docNumField, docNumCheck),
        detail: `${docNumField.replace(/<+$/g, '')} (digit ${docNumCheck})`,
      },
      {
        label: 'Birthdate Checksum',
        valid: checkDigitMatches(dobField, dobCheck),
        detail: `${dobField} (digit ${dobCheck})`,
      },
      {
        label: 'Expiry Date Checksum',
        valid: checkDigitMatches(expField, expCheck),
        detail: `${expField} (digit ${expCheck})`,
      },
    ];

    return {
      present: true,
      format: 'TD2',
      rawLines: [cleaned[0].padEnd(36, '<').slice(0, 36), l2],
      allValid: checks.every((c) => c.valid),
      checks,
      mrzDocumentNumber: docNumField.replace(/<+$/g, ''),
      mrzDateOfBirth: parseMrzDate(dobField, false),
      mrzExpiryDate: parseMrzDate(expField, true),
    };
  }

  // TD1: 3 lines of 30 characters (National ID cards)
  if (cleaned.length >= 3 && cleaned[0].length >= 28 && cleaned[1].length >= 28) {
    const l1 = cleaned[0].padEnd(30, '<').slice(0, 30);
    const l2 = cleaned[1].padEnd(30, '<').slice(0, 30);
    const l3 = cleaned[2].padEnd(30, '<').slice(0, 30);

    const docNumField = l1.slice(5, 14);
    const docNumCheck = l1[14];
    const dobField = l2.slice(0, 6);
    const dobCheck = l2[6];
    const expField = l2.slice(8, 14);
    const expCheck = l2[14];
    const compositeCheck = l2[29];

    const checks: MrzFieldCheck[] = [
      {
        label: 'Document Number Checksum',
        valid: checkDigitMatches(docNumField, docNumCheck),
        detail: `${docNumField.replace(/<+$/g, '')} (digit ${docNumCheck})`,
      },
      {
        label: 'Birthdate Checksum',
        valid: checkDigitMatches(dobField, dobCheck),
        detail: `${dobField} (digit ${dobCheck})`,
      },
      {
        label: 'Expiry Date Checksum',
        valid: checkDigitMatches(expField, expCheck),
        detail: `${expField} (digit ${expCheck})`,
      },
    ];

    if (/^[0-9]$/.test(compositeCheck)) {
      const compositePayload =
        l1.slice(5, 30) + l2.slice(0, 7) + l2.slice(8, 15) + l2.slice(18, 29);
      checks.push({
        label: 'Composite MRZ Checksum',
        valid: checkDigitMatches(compositePayload, compositeCheck),
        detail: `ICAO 9303 composite digit ${compositeCheck}`,
      });
    }

    return {
      present: true,
      format: 'TD1',
      rawLines: [l1, l2, l3],
      allValid: checks.every((c) => c.valid),
      checks,
      mrzDocumentNumber: docNumField.replace(/<+$/g, ''),
      mrzDateOfBirth: parseMrzDate(dobField, false),
      mrzExpiryDate: parseMrzDate(expField, true),
    };
  }

  return {
    present: true,
    format: 'UNKNOWN',
    rawLines: cleaned,
    allValid: false,
    checks: [
      {
        label: 'MRZ Structure',
        valid: false,
        detail: 'Detected MRZ text does not match standard ICAO TD1/TD2/TD3 line lengths.',
      },
    ],
  };
}
