import { Order } from '../types';

export const BD_DISTRICTS = [
  'ঢাকা',
  'গাজীপুর',
  'নারায়ণগঞ্জ',
  'সাভার',
  'চট্টগ্রাম',
  'সিলেট',
  'খুলনা',
  'রাজশাহী',
  'রংপুর',
  'বরিশাল',
  'ময়মনসিংহ',
  'কুমিল্লা',
  'বগুড়া',
  'যশোর',
  'কক্সবাজার',
  'নরসিংদী',
  'টাঙ্গাইল',
  'ফরিদপুর',
  'পাবনা',
  'দিনাজপুর',
  'নোয়াখালী',
  'ফেনী',
];

export function formatBDT(amount: number | undefined | null): string {
  const num = Number(amount || 0);
  return `৳${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

export function formatDateBD(dateInput?: Date | { toDate: () => Date } | string | null): string {
  if (!dateInput) return '-';
  let d: Date;
  if (typeof dateInput === 'string') {
    d = new Date(dateInput);
  } else if (dateInput instanceof Date) {
    d = dateInput;
  } else if (typeof dateInput === 'object' && 'toDate' in dateInput) {
    d = dateInput.toDate();
  } else {
    return '-';
  }
  if (Number.isNaN(d.getTime())) return '-';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(d);
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  return `${day}-${month}-${year}`;
}

export function formatTimeBD(dateInput?: Date | { toDate: () => Date } | string | null): string {
  if (!dateInput) return '';
  let d: Date;
  if (typeof dateInput === 'string') d = new Date(dateInput);
  else if (dateInput instanceof Date) d = dateInput;
  else if (typeof dateInput === 'object' && 'toDate' in dateInput) d = dateInput.toDate();
  else return '';
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('bn-BD', {
    timeZone: 'Asia/Dhaka',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

export function normalizeBDPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('8801') && digits.length === 13) {
    return `+${digits}`;
  }
  if (digits.startsWith('01') && digits.length === 11) {
    return `+88${digits}`;
  }
  if (digits.startsWith('1') && digits.length === 10) {
    return `+880${digits}`;
  }
  return raw.trim();
}

export function isValidBDPhone(raw: string): boolean {
  const normalized = normalizeBDPhone(raw);
  return /^\+8801[3-9]\d{8}$/.test(normalized);
}

export function createSafeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function createStoreSlug(name: string): string {
  const clean = name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 36);
  const base = clean.length >= 2 ? clean : `shop-${Math.random().toString(36).slice(2, 6)}`;
  return `${base}-${Math.random().toString(36).slice(2, 5)}`;
}

export interface FraudAnalysis {
  totalOrders: number;
  delivered: number;
  returned: number;
  cancelled: number;
  successRate: number;
  returnRate: number;
  riskScore: number;
  riskLevel: 'Low Risk' | 'Medium Risk' | 'High Risk';
}

export function analyzeCustomerFraud(phone: string, storeOrders: Order[]): FraudAnalysis {
  const target = normalizeBDPhone(phone);
  const matching = storeOrders.filter((o) => normalizeBDPhone(o.customerPhone) === target);
  if (matching.length === 0) {
    return {
      totalOrders: 0,
      delivered: 0,
      returned: 0,
      cancelled: 0,
      successRate: 100,
      returnRate: 0,
      riskScore: 12,
      riskLevel: 'Low Risk',
    };
  }
  const delivered = matching.filter((o) => o.status === 'Delivered').length;
  const returned = matching.filter((o) => o.status === 'Returned').length;
  const cancelled = matching.filter((o) => o.status === 'Cancelled').length;
  const completed = delivered + returned + cancelled;
  const returnRate = completed > 0 ? Math.round((returned / completed) * 100) : 0;
  const cancelRate = completed > 0 ? Math.round((cancelled / completed) * 100) : 0;
  const riskScore = Math.min(100, Math.max(5, Math.round(returnRate * 0.8 + cancelRate * 0.4)));
  const successRate = completed > 0 ? Math.round((delivered / completed) * 100) : 100;
  const riskLevel: FraudAnalysis['riskLevel'] =
    riskScore >= 45 ? 'High Risk' : riskScore >= 22 ? 'Medium Risk' : 'Low Risk';

  return {
    totalOrders: matching.length,
    delivered,
    returned,
    cancelled,
    successRate,
    returnRate,
    riskScore,
    riskLevel,
  };
}

export function exportToCSV(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
