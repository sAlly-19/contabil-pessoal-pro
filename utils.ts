import { Account, AccountNature, AccountType } from './types';

export const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('pt-BR', {
    style: 'decimal',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
};

// Helper to parse numbers from strings that might contain commas (PT-BR) or dots (US)
export const parseLocaleNumber = (stringNumber: string | number | undefined | null): number => {
  if (typeof stringNumber === 'number') return stringNumber;
  if (!stringNumber) return 0;
  
  let val = String(stringNumber).trim();
  
  // Logic to determine format based on separators
  if (val.includes(',')) {
    // Scenario PT-BR: "1.000,50" or "1000,50" -> Comma is decimal
    // Heuristic: If comma exists and is AFTER the last dot (if any), OR if there are no dots at all.
    if ((val.includes('.') && val.lastIndexOf(',') > val.lastIndexOf('.')) || !val.includes('.')) {
         // Remove thousands separator (.) and replace decimal (,) with dot (.)
         val = val.replace(/\./g, '').replace(',', '.');
    } 
    // Scenario US with thousands sep: "1,000.50" -> Comma is thousands separator
    else if (val.includes('.') && val.lastIndexOf('.') > val.lastIndexOf(',')) {
         val = val.replace(/,/g, '');
    }
  }
  
  const result = parseFloat(val);
  return isNaN(result) ? 0 : result;
};

export const getAccountNature = (type: AccountType): AccountNature => {
  if (type === AccountType.ASSET || type === AccountType.EXPENSE) {
    return AccountNature.DEBIT;
  }
  return AccountNature.CREDIT;
};

// Sort accounts by code (e.g., 1.1, 1.1.01, 1.2)
export const sortAccounts = <T extends Account>(accounts: T[]) => {
  return [...accounts].sort((a, b) => {
    const partsA = a.code.split('.').map(Number);
    const partsB = b.code.split('.').map(Number);
    
    for (let i = 0; i < Math.max(partsA.length, partsB.length); i++) {
      const numA = partsA[i] || 0;
      const numB = partsB[i] || 0;
      if (numA !== numB) return numA - numB;
    }
    return 0;
  });
};

export const getParentCode = (code: string): string | null => {
  const lastDotIndex = code.lastIndexOf('.');
  if (lastDotIndex === -1) return null;
  return code.substring(0, lastDotIndex);
};

export const calculateLevel = (code: string): number => {
  return code.split('.').length;
};

export const generateId = (): string => {
  // Priority: Use native crypto.randomUUID (Supported in most modern browsers/environments)
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  
  // Fallback: A more robust random generator than simple Math.random if possible, 
  // but keeping basic structure for compatibility with older envs if crypto is fully missing.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
};

// --- CSV Helpers ---

// Helper to escape CSV fields
export const escapeCSV = (str: any): string => {
  if (str === null || str === undefined) return '';
  const stringValue = String(str);
  if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }
  return stringValue;
};

// Helper to parse CSV line respecting quotes
export const parseCSVLine = (line: string): string[] => {
  const result = [];
  let current = '';
  let inQuotes = false;
  
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current);
  return result;
};