import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, isValid, parseISO } from 'date-fns';
import type { DateDisplayFormat } from '@/types/models';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function roundCurrency(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

export function roundWeight(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

export function formatINR(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 2,
  }).format(safe);
}

export function formatKg(kg: number): string {
  const safe = Number.isFinite(kg) ? kg : 0;
  return `${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(safe)} kg`;
}

export function formatMt(kg: number): string {
  const safe = Number.isFinite(kg) ? kg : 0;
  return `${(safe / 1000).toFixed(2)} MT`;
}

export function formatNumber(n: number): string {
  const safe = Number.isFinite(n) ? n : 0;
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(safe);
}

export function formatDateDisplay(
  dateStr: string | undefined,
  pattern: DateDisplayFormat = 'dd/MM/yyyy',
): string {
  if (!dateStr) return '—';
  const parsed = parseISO(dateStr);
  if (!isValid(parsed)) return dateStr;
  return format(parsed, pattern);
}

export function formatDateTime(dateStr: string | undefined): string {
  if (!dateStr) return '—';
  const parsed = parseISO(dateStr);
  if (!isValid(parsed)) return dateStr;
  return format(parsed, 'dd/MM/yyyy HH:mm');
}

export function todayIso(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function uid(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function generateNextRef(prefix: string, existingRefs: string[], year = new Date().getFullYear()): string {
  const pattern = new RegExp(`^${prefix}-${year}-(\\d+)$`);
  let maxNum = 0;
  for (const ref of existingRefs) {
    const match = ref.match(pattern);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  const next = String(maxNum + 1).padStart(4, '0');
  return `${prefix}-${year}-${next}`;
}

export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
