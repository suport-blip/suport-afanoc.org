import type { BranchId, MonthKey } from '../types/accounting';

export const MONTHS: { key: MonthKey; label: string; shortLabel: string; num: number }[] = [
  { key: 'enero', label: 'Enero', shortLabel: 'Ene', num: 1 },
  { key: 'febrero', label: 'Febrero', shortLabel: 'Feb', num: 2 },
  { key: 'marzo', label: 'Marzo', shortLabel: 'Mar', num: 3 },
  { key: 'abril', label: 'Abril', shortLabel: 'Abr', num: 4 },
  { key: 'mayo', label: 'Mayo', shortLabel: 'May', num: 5 },
  { key: 'junio', label: 'Junio', shortLabel: 'Jun', num: 6 },
  { key: 'julio', label: 'Julio', shortLabel: 'Jul', num: 7 },
  { key: 'agosto', label: 'Agosto', shortLabel: 'Ago', num: 8 },
  { key: 'septiembre', label: 'Septiembre', shortLabel: 'Sep', num: 9 },
  { key: 'octubre', label: 'Octubre', shortLabel: 'Oct', num: 10 },
  { key: 'noviembre', label: 'Noviembre', shortLabel: 'Nov', num: 11 },
  { key: 'diciembre', label: 'Diciembre', shortLabel: 'Dic', num: 12 },
];

export const BRANCHES: { id: BranchId; label: string; fullName: string }[] = [
  { id: 'BCN', label: 'BCN', fullName: 'Barcelona' },
  { id: 'TGN', label: 'TGN', fullName: 'Tarragona' },
  { id: 'LLE', label: 'LLE', fullName: 'Lleida' },
  { id: 'GI', label: 'GI', fullName: 'Girona' },
];

const MONTH_ALIASES: Record<string, MonthKey> = {
  enero: 'enero',
  gener: 'enero',
  ene: 'enero',
  gen: 'enero',
  '01': 'enero',
  febrero: 'febrero',
  febrer: 'febrero',
  feb: 'febrero',
  '02': 'febrero',
  marzo: 'marzo',
  marc: 'marzo',
  'març': 'marzo',
  mar: 'marzo',
  '03': 'marzo',
  abril: 'abril',
  abr: 'abril',
  '04': 'abril',
  mayo: 'mayo',
  maig: 'mayo',
  may: 'mayo',
  mai: 'mayo',
  '05': 'mayo',
  junio: 'junio',
  juny: 'junio',
  jun: 'junio',
  '06': 'junio',
  julio: 'julio',
  juliol: 'julio',
  jul: 'julio',
  '07': 'julio',
  agosto: 'agosto',
  agost: 'agosto',
  ago: 'agosto',
  '08': 'agosto',
  septiembre: 'septiembre',
  setembre: 'septiembre',
  sep: 'septiembre',
  set: 'septiembre',
  '09': 'septiembre',
  octubre: 'octubre',
  oct: 'octubre',
  '10': 'octubre',
  noviembre: 'noviembre',
  novembre: 'noviembre',
  nov: 'noviembre',
  '11': 'noviembre',
  diciembre: 'diciembre',
  desembre: 'diciembre',
  dic: 'diciembre',
  des: 'diciembre',
  '12': 'diciembre',
};

export function normalizeMonth(raw: string | number | null | undefined, fallback?: MonthKey): MonthKey {
  if (typeof raw === 'number' && raw >= 1 && raw <= 12) {
    return MONTHS[Math.floor(raw) - 1].key;
  }
  const clean = String(raw ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (MONTH_ALIASES[clean]) return MONTH_ALIASES[clean];

  for (const [alias, key] of Object.entries(MONTH_ALIASES)) {
    if (alias.length >= 3 && clean.includes(alias)) return key;
  }

  return fallback ?? 'enero';
}

export function detectMonthFromFilename(fileName: string): MonthKey | null {
  const lower = fileName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  for (const [alias, key] of Object.entries(MONTH_ALIASES)) {
    if (alias.length >= 3 && lower.includes(alias)) return key;
  }

  const numMatch = lower.match(/(?:^|[^0-9])(0?[1-9]|1[0-2])(?:[^0-9]|$)/);
  if (numMatch) {
    const idx = parseInt(numMatch[1], 10);
    if (idx >= 1 && idx <= 12) return MONTHS[idx - 1].key;
  }
  return null;
}

export function normalizeBranch(raw: string | null | undefined, fileName = ''): BranchId {
  const text = `${String(raw ?? '')} ${fileName}`
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (text.includes('tgn') || text.includes('tarragona')) return 'TGN';
  if (text.includes('lle') || text.includes('lleida') || text.includes('guissona')) return 'LLE';
  if (text.includes('girona') || /\bgi\b/.test(text) || text.includes('_gi') || text.includes(' gi')) return 'GI';
  return 'BCN';
}

export function parseLocalizedNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;

  let str = String(val).trim();
  if (!str) return null;
  str = str.replace(/[€\s]/g, '');

  // Formato europeo vs anglosajón
  const lastComma = str.lastIndexOf(',');
  const lastDot = str.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) {
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      str = str.replace(/,/g, '');
    }
  } else if (lastComma > -1) {
    str = str.replace(',', '.');
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(str)) {
    // Ej. "200.000" o "1.000.000" introducido con separador de miles español
    str = str.replace(/\./g, '');
  }

  const num = Number(str);
  return Number.isFinite(num) ? num : null;
}

export function formatEuro(val: number | null | undefined, showDashOnNull = true): string {
  if (val === null || val === undefined || Number.isNaN(val)) {
    return showDashOnNull ? '—' : '0,00 €';
  }
  const fixed = Math.abs(val) < 0.005 ? 0 : val;
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(fixed);
}

export function formatExcelDate(val: unknown): { iso: string; display: string; year: number | null } {
  if (val === null || val === undefined || val === '') {
    return { iso: '', display: '', year: null };
  }
  if (typeof val === 'number' && val > 20000 && val < 80000) {
    // Número de serie de Excel (base 1899-12-30)
    const utcDays = Math.floor(val - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return { iso: `${y}-${m}-${day}`, display: `${day}/${m}/${y}`, year: y };
  }
  const str = String(val).trim();
  const dmy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    const yearNum = dmy[3].length === 2 ? 2000 + Number(dmy[3]) : Number(dmy[3]);
    return { iso: `${yearNum}-${month}-${day}`, display: `${day}/${month}/${yearNum}`, year: yearNum };
  }
  const ymd = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (ymd) {
    const yearNum = Number(ymd[1]);
    const month = ymd[2].padStart(2, '0');
    const day = ymd[3].padStart(2, '0');
    return { iso: `${yearNum}-${month}-${day}`, display: `${day}/${month}/${yearNum}`, year: yearNum };
  }
  return { iso: str, display: str, year: null };
}

/**
 * Regla de AFANOC:
 * Todo lo que pone "ENTRADA ENTRE BANCS", "SORTIDA ENTRE BANCS",
 * "Entrada entre bancs SEUS" o "Sortida entre bancs SEUS"
 * NO se contabiliza dentro de ENTRADES/SORTIDES en el cálculo de SALDO TOTAL.
 */
export function isInternalTransferCategory(codi: string, concepte: string): boolean {
  const combined = `${codi} ${concepte}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  return (
    combined.includes('entre bancs') ||
    combined.includes('entre bancos') ||
    combined.includes('entre bancs seus')
  );
}
