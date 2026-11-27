/**
 * Migrações do schema de dados. Funções puras: recebem o JSON salvo e devolvem o formato atual,
 * sem perder informação. Testadas em `__tests__/migrations.test.ts`.
 */
import type { AppData, CatalogItem, Client, Expense, Job, Payment, PaymentMethod, Profile, Quote } from '@/types';
import { withPaidAmounts } from '../domain';
import { blankProfile } from '../seed';
import { uid } from '../utils';

export const SCHEMA_VERSION = 2;

type Loose = Record<string, any>;

const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
const METHODS: PaymentMethod[] = ['pix', 'dinheiro', 'cartao', 'transferencia'];

/** v1 → v2: pagamentos viram lançamentos; chave da API sai dos dados; novos campos com padrão. */
export function migrateV1(raw: Loose): { data: AppData; apiKey?: string } {
  const now = new Date().toISOString();
  const jobsV1 = arr<Loose>(raw.jobs);
  const payments: Payment[] = jobsV1
    .filter((j) => num(j.paidAmount) > 0)
    .map((j) => {
      const date = str(j.paidAt) ?? str(j.completedAt) ?? str(j.date) ?? now;
      return {
        id: uid(),
        jobId: String(j.id),
        clientId: String(j.clientId),
        amount: num(j.paidAmount),
        method: METHODS.includes(j.paymentMethod) ? j.paymentMethod : 'pix',
        date,
        notes: 'Migrado da versão anterior',
        createdAt: date,
      };
    });
  const jobs = jobsV1.map((j) => {
    const { paymentMethod: _m, paidAt: _p, notificationId: _n, ...rest } = j;
    return rest;
  });
  const profileV1: Loose = raw.profile ?? {};
  const { apiKey, ...profileRest } = profileV1;
  const data = sanitize({ ...raw, jobs, payments, expenses: [], profile: profileRest });
  return { data, apiKey: typeof apiKey === 'string' && apiKey.trim() ? apiKey.trim() : undefined };
}

/**
 * Garante o formato atual: preenche campos ausentes com padrões neutros (nunca com dados de
 * demonstração) e recalcula valores derivados.
 */
export function sanitize(raw: Loose): AppData {
  const clients = arr<Loose>(raw.clients)
    .filter((c) => c && c.id && c.name)
    .map((c) => ({ ...c, id: String(c.id), name: String(c.name), phone: String(c.phone ?? ''), createdAt: str(c.createdAt) ?? new Date().toISOString() }) as Client);
  const jobs = arr<Loose>(raw.jobs)
    .filter((j) => j && j.id && j.clientId && j.date)
    .map(
      (j) =>
        ({
          ...j,
          id: String(j.id),
          title: String(j.title ?? 'Serviço'),
          status: j.status ?? 'agendado',
          price: num(j.price),
          durationMin: num(j.durationMin, 60),
          paidAmount: 0,
          photosBefore: arr<string>(j.photosBefore),
          photosAfter: arr<string>(j.photosAfter),
        }) as Job,
    );
  const payments = arr<Loose>(raw.payments)
    .filter((p) => p && p.id && p.jobId && num(p.amount) > 0)
    .map((p) => ({ ...p, amount: num(p.amount), method: METHODS.includes(p.method) ? p.method : 'pix' }) as Payment);
  const quotes = arr<Loose>(raw.quotes)
    .filter((q) => q && q.id)
    .map((q) => ({ ...q, items: arr(q.items), discount: num(q.discount), validDays: num(q.validDays, 15) }) as Quote);
  const expenses = arr<Loose>(raw.expenses)
    .filter((e) => e && e.id && num(e.amount) > 0)
    .map((e) => ({ ...e, amount: num(e.amount), category: e.category ?? 'outros' }) as Expense);
  const profileRaw: Loose = raw.profile ?? {};
  const profile: Profile = {
    ...blankProfile,
    ...profileRaw,
    messageTemplates: { ...(profileRaw.messageTemplates ?? {}) },
    dailySummaryHour: profileRaw.dailySummaryHour === undefined ? blankProfile.dailySummaryHour : profileRaw.dailySummaryHour,
    eveningAgendaHour: profileRaw.eveningAgendaHour === undefined ? blankProfile.eveningAgendaHour : profileRaw.eveningAgendaHour,
  };
  const maxNumber = quotes.reduce((m, q) => Math.max(m, num(q.number)), 0);
  return {
    clients,
    jobs: withPaidAmounts(jobs, payments),
    quotes,
    payments,
    expenses,
    catalog: arr<CatalogItem>(raw.catalog),
    profile,
    quoteSeq: Math.max(num(raw.quoteSeq), maxNumber),
  };
}

/** Formato do arquivo de backup exportado pelo app. */
export interface BackupFile {
  app: 'ServiFlow';
  version: number;
  exportedAt: string;
  data: AppData;
}

export function buildBackup(data: AppData): BackupFile {
  return { app: 'ServiFlow', version: SCHEMA_VERSION, exportedAt: new Date().toISOString(), data };
}

/** Lê um backup (v1 ou v2). Lança erro com mensagem amigável quando o conteúdo é inválido. */
export function parseBackup(text: string): AppData {
  let json: Loose;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('O conteúdo não é um backup válido (JSON inválido).');
  }
  if (json?.app === 'ServiFlow' && json.data) {
    return json.version >= 2 ? sanitize(json.data) : migrateV1(json.data).data;
  }
  // Aceita também o formato bruto da v1 (como era salvo no aparelho).
  if (Array.isArray(json?.clients) && Array.isArray(json?.jobs)) {
    return Array.isArray(json.payments) ? sanitize(json) : migrateV1(json).data;
  }
  throw new Error('Este arquivo não parece ser um backup do ServiFlow.');
}
