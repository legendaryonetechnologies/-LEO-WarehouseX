import { format, parseISO, isValid } from 'date-fns';

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('en-IN').format(n);
}

export function formatDate(value?: string, pattern: string = 'dd MMM yyyy'): string {
  if (!value) return '—';
  const d = parseISO(value);
  if (!isValid(d)) return value;
  return format(d, pattern);
}

export function formatDateTime(value?: string): string {
  if (!value) return '—';
  const d = parseISO(value);
  if (!isValid(d)) return value;
  return format(d, 'dd MMM yyyy, HH:mm');
}

export function genId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function nextRef(prefix: string, existingCount: number): string {
  const num = existingCount + 1001;
  return `${prefix}-${num}`;
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function nowIso(): string {
  return new Date().toISOString();
}
