export const uid = () =>
  Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);

export function money(value: number): string {
  const n = Math.round((value || 0) * 100) / 100;
  const [int, dec] = Math.abs(n).toFixed(2).split('.');
  const withDots = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${n < 0 ? '-' : ''}R$ ${withDots},${dec}`;
}

/** Accepts "1.234,56", "1234,56", "1234.56", "1.500" (mil e quinhentos), "R$ 80" */
export function parseMoney(text: string): number {
  const clean = text.replace(/[^\d,.]/g, '');
  if (!clean) return 0;
  if (clean.includes(',')) return parseFloat(clean.replace(/\./g, '').replace(',', '.')) || 0;
  // Sem vírgula: "1.500" e "12.000.000" usam ponto como separador de milhar (padrão brasileiro).
  if (/^\d{1,3}(\.\d{3})+$/.test(clean)) return parseFloat(clean.replace(/\./g, '')) || 0;
  return parseFloat(clean) || 0;
}

export const moneyInput = (v: number) => (v ? v.toFixed(2).replace('.', ',') : '');

const WEEK = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const WEEK_FULL = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTHS_FULL = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export const pad = (n: number) => String(n).padStart(2, '0');
export const weekdayShort = (d: Date) => WEEK[d.getDay()];
export const monthShort = (m: number) => MONTHS[m];
export const monthFull = (m: number) => MONTHS_FULL[m];

export function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
export function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
export function isSameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
export function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
export function startOfWeek(d: Date) {
  const x = startOfDay(d);
  const diff = (x.getDay() + 6) % 7; // monday-based
  return addDays(x, -diff);
}

export const fmtTime = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};
export const fmtDayMonth = (d: Date) => `${pad(d.getDate())} ${MONTHS[d.getMonth()]}`;
export const fmtDateTime = (iso: string) => `${fmtDate(iso)} às ${fmtTime(iso)}`;
export const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
export const fmtMonthYear = (year: number, month: number) => `${cap(MONTHS_FULL[month])} de ${year}`;
export function fmtDuration(min: number) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h${pad(m)}` : `${h}h`;
}
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const fmtLong = (d: Date) => `${WEEK_FULL[d.getDay()]}, ${d.getDate()} de ${MONTHS_FULL[d.getMonth()]}`;

export function relativeDay(iso: string) {
  const d = new Date(iso);
  const today = startOfDay(new Date());
  if (isSameDay(d, today)) return 'Hoje';
  if (isSameDay(d, addDays(today, 1))) return 'Amanhã';
  if (isSameDay(d, addDays(today, -1))) return 'Ontem';
  return `${WEEK[d.getDay()]}, ${fmtDayMonth(d)}`;
}

const ACCENTS: Record<string, string> = {
  á: 'a', à: 'a', â: 'a', ã: 'a', ä: 'a', é: 'e', ê: 'e', è: 'e', í: 'i', î: 'i', ó: 'o', ô: 'o', õ: 'o', ö: 'o', ú: 'u', ü: 'u', ç: 'c',
};
export const normalize = (s: string) =>
  s.toLowerCase().replace(/[áàâãäéêèíîóôõöúüç]/g, (c) => ACCENTS[c] ?? c);

export const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('');

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? '';

export const onlyDigits = (s: string) => s.replace(/\D/g, '');

export function formatPhone(s: string) {
  const d = onlyDigits(s).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

const AVATAR_COLORS = ['#2347E8', '#7C3AED', '#0EA5E9', '#16A34A', '#D97706', '#DB2777', '#0D9488', '#9333EA'];
export function colorFor(text: string) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}
