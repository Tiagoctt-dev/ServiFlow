import type { AppData, Job, Payment, Quote } from '@/types';
import { cents, remaining } from './finance';
import { byDateAsc, byDateDesc, isOpen, jobStart } from './jobs';

export interface ClientStats {
  jobs: Job[];
  quotes: Quote[];
  payments: Payment[];
  completedCount: number;
  /** Valor dos serviços concluídos. */
  billed: number;
  /** Total efetivamente pago pelo cliente. */
  paid: number;
  /** Saldo em aberto de serviços concluídos. */
  owed: number;
  lastJob?: Job;
  nextJob?: Job;
}

export function clientStats(data: Pick<AppData, 'jobs' | 'quotes' | 'payments'>, clientId: string, now = Date.now()): ClientStats {
  const jobs = data.jobs.filter((j) => j.clientId === clientId && j.status !== 'cancelado');
  const completed = jobs.filter((j) => j.status === 'concluido');
  const payments = data.payments.filter((p) => p.clientId === clientId).sort((a, b) => +new Date(b.date) - +new Date(a.date));
  return {
    jobs,
    quotes: data.quotes.filter((q) => q.clientId === clientId),
    payments,
    completedCount: completed.length,
    billed: cents(completed.reduce((s, j) => s + j.price, 0)),
    paid: cents(payments.reduce((s, p) => s + p.amount, 0)),
    owed: cents(completed.reduce((s, j) => s + remaining(j), 0)),
    lastJob: [...completed].sort(byDateDesc)[0],
    nextJob: jobs.filter((j) => isOpen(j) && jobStart(j) >= now - 2 * 3_600_000).sort(byDateAsc)[0],
  };
}

/** Dias desde o último atendimento concluído (undefined se nunca houve). */
export function daysSinceLastJob(stats: Pick<ClientStats, 'lastJob'>, now = Date.now()) {
  if (!stats.lastJob) return undefined;
  return Math.floor((now - jobStart(stats.lastJob)) / 86_400_000);
}
