import * as XLSX from 'xlsx';

export function exportToExcel(
  filename: string,
  sheetName: string,
  rows: Record<string, string | number | boolean | null | undefined>[],
  extraSheets?: {
    name: string;
    rows: Record<string, string | number | boolean | null | undefined>[];
  }[],
) {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: 'Tidak ada data' }]);
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  if (extraSheets) {
    extraSheets.forEach((s) => {
      const ews = XLSX.utils.json_to_sheet(
        s.rows.length ? s.rows : [{ Info: 'Tidak ada data' }],
      );
      XLSX.utils.book_append_sheet(wb, ews, s.name.slice(0, 31));
    });
  }
  const safeName = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  XLSX.writeFile(wb, safeName);
}

export function formatIDR(amount: number): string {
  const neg = amount < 0;
  const formatted = new Intl.NumberFormat('id-ID').format(Math.abs(Math.round(amount)));
  return `${neg ? '-' : ''}Rp ${formatted}`;
}

export function formatNum(amount: number): string {
  return new Intl.NumberFormat('id-ID').format(Math.round(amount));
}

export function formatMinToTime(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, '0')}.${String(m).padStart(2, '0')}`;
}

export function formatMinToInputTime(min: number): string {
  const safe = Math.max(0, Math.min(1439, Math.round(min)));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function parseTimeToMin(value: string): number | null {
  const m = value.trim().match(/^(\d{1,2})[:.](\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const mm = Number(m[2]);
  if (h < 0 || h > 23 || mm < 0 || mm > 59) return null;
  return h * 60 + mm;
}

export function formatDateID(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  return `${parts[2]} ${months[(parts[1] - 1) % 12]} ${parts[0]}`;
}

export function formatDateTimeID(iso: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const datePart = formatDateID(iso.slice(0, 10));
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${datePart}, ${hh}.${mm}`;
}

export function digitsOnly(str: string): string {
  return (str || '').replace(/\D/g, '');
}

export function genId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export const TODAY_ISO = '2026-12-22';

export const PERIOD_OPTIONS: { value: string; label: string; shortLabel: string }[] = [
  { value: '2026-12', label: 'Desember 2026', shortLabel: 'Des 2026' },
  { value: '2026-11', label: 'November 2026', shortLabel: 'Nov 2026' },
  { value: '2026-10', label: 'Oktober 2026', shortLabel: 'Okt 2026' },
  { value: '2026-09', label: 'September 2026', shortLabel: 'Sep 2026' },
  { value: '2026-08', label: 'Agustus 2026', shortLabel: 'Agu 2026' },
  { value: '2026-07', label: 'Juli 2026', shortLabel: 'Jul 2026' },
];

export function formatPeriodLabel(period: string): string {
  if (period === 'all') return 'Semua periode';
  const found = PERIOD_OPTIONS.find((p) => p.value === period);
  if (found) return found.label;
  const match = period.match(/^(\d{4})-(\d{2})$/);
  if (!match) return period;
  const names = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  return `${names[(Number(match[2]) - 1) % 12]} ${match[1]}`;
}

