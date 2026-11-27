import type { AppData, Client, Expense, Job, Payment, PaymentStatus } from '@/types';
import { isOpen } from './jobs';

/** Arredonda para centavos, evitando erros de ponto flutuante (0,1 + 0,2). */
export const cents = (n: number) => Math.round((n || 0) * 100) / 100;

export function paymentStatus(job: Pick<Job, 'price' | 'paidAmount'>): PaymentStatus {
  if (job.price > 0 && job.paidAmount >= job.price - 0.005) return 'pago';
  if (job.paidAmount > 0) return 'parcial';
  return 'pendente';
}

export const remaining = (job: Pick<Job, 'price' | 'paidAmount'>) => Math.max(0, cents(job.price - job.paidAmount));

/** Soma os pagamentos por serviço. */
export function paidByJob(payments: Payment[]) {
  const map = new Map<string, number>();
  for (const p of payments) map.set(p.jobId, cents((map.get(p.jobId) ?? 0) + p.amount));
  return map;
}

/** Recalcula `paidAmount` de cada serviço a partir dos pagamentos (fonte da verdade). */
export function withPaidAmounts(jobs: Job[], payments: Payment[]): Job[] {
  const paid = paidByJob(payments);
  return jobs.map((j) => {
    const value = paid.get(j.id) ?? 0;
    return j.paidAmount === value ? j : { ...j, paidAmount: value };
  });
}

/** Retorna a mensagem de erro, ou null se o pagamento é válido. */
export function validatePayment(job: Pick<Job, 'price' | 'paidAmount'>, amount: number): string | null {
  if (!Number.isFinite(amount) || amount <= 0) return 'Informe um valor maior que zero.';
  if (job.price <= 0) return 'Defina o valor do serviço antes de registrar pagamentos.';
  if (cents(amount) > remaining(job) + 0.005) return `O valor ultrapassa o saldo em aberto deste serviço.`;
  return null;
}

/* ---------------- períodos ---------------- */

export interface MonthRef {
  year: number;
  month: number; // 0-11
}

export const monthOf = (iso: string | Date): MonthRef => {
  const d = new Date(iso);
  return { year: d.getFullYear(), month: d.getMonth() };
};
export const sameMonth = (iso: string, ref: MonthRef) => {
  const d = new Date(iso);
  return d.getFullYear() === ref.year && d.getMonth() === ref.month;
};
export const shiftMonth = (ref: MonthRef, delta: number): MonthRef => {
  const d = new Date(ref.year, ref.month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
};

/** Data usada para faturamento: quando o serviço foi concluído. */
export const billingDate = (job: Job) => job.completedAt ?? job.date;

/* ---------------- resumo financeiro ---------------- */

export interface MonthSummary {
  /** Valor dos serviços concluídos no mês (competência). */
  billed: number;
  /** Dinheiro que efetivamente entrou no mês (caixa). */
  received: number;
  expenses: number;
  /** Recebido − despesas (regime de caixa). */
  profit: number;
  /** Serviços ainda abertos com data neste mês. */
  scheduled: number;
  completedCount: number;
  payments: Payment[];
  expenseList: Expense[];
}

export function monthSummary(data: Pick<AppData, 'jobs' | 'payments' | 'expenses'>, ref: MonthRef): MonthSummary {
  const completed = data.jobs.filter((j) => j.status === 'concluido' && sameMonth(billingDate(j), ref));
  const payments = data.payments.filter((p) => sameMonth(p.date, ref)).sort((a, b) => +new Date(b.date) - +new Date(a.date));
  const expenseList = data.expenses.filter((e) => sameMonth(e.date, ref)).sort((a, b) => +new Date(b.date) - +new Date(a.date));
  const received = cents(payments.reduce((s, p) => s + p.amount, 0));
  const expenses = cents(expenseList.reduce((s, e) => s + e.amount, 0));
  const scheduled = cents(
    data.jobs
      .filter((j) => isOpen(j) && sameMonth(j.date, ref))
      .reduce((s, j) => s + j.price, 0),
  );
  return {
    billed: cents(completed.reduce((s, j) => s + j.price, 0)),
    received,
    expenses,
    profit: cents(received - expenses),
    scheduled,
    completedCount: completed.length,
    payments,
    expenseList,
  };
}

/** Série dos últimos `count` meses terminando em `end` (inclusive). */
export function monthlySeries(data: Pick<AppData, 'jobs' | 'payments' | 'expenses'>, end: MonthRef, count = 6) {
  return Array.from({ length: count }, (_, i) => {
    const ref = shiftMonth(end, i - (count - 1));
    const s = monthSummary(data, ref);
    return { ref, billed: s.billed, received: s.received, expenses: s.expenses };
  });
}

/** Saldo em aberto de serviços concluídos (o que os clientes devem). */
export const totalReceivable = (jobs: Job[]) =>
  cents(jobs.filter((j) => j.status === 'concluido').reduce((s, j) => s + remaining(j), 0));

export interface Debtor {
  client: Client;
  amount: number;
  jobs: Job[];
  /** Data do serviço mais antigo em aberto. */
  since: string;
}

/** Clientes com pagamento pendente, do maior valor para o menor. */
export function debtors(data: Pick<AppData, 'jobs' | 'clients'>): Debtor[] {
  const byClient = new Map<string, Job[]>();
  for (const j of data.jobs) {
    if (j.status !== 'concluido' || remaining(j) <= 0) continue;
    byClient.set(j.clientId, [...(byClient.get(j.clientId) ?? []), j]);
  }
  const clients = new Map(data.clients.map((c) => [c.id, c]));
  const list: Debtor[] = [];
  for (const [clientId, jobs] of byClient) {
    const client = clients.get(clientId);
    if (!client) continue;
    jobs.sort((a, b) => +new Date(a.date) - +new Date(b.date));
    list.push({ client, jobs, amount: cents(jobs.reduce((s, j) => s + remaining(j), 0)), since: jobs[0].date });
  }
  return list.sort((a, b) => b.amount - a.amount);
}
