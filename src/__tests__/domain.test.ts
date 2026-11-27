import { describe, expect, it } from '@jest/globals';
import { debtors, findConflicts, isExpiringSoon, isOverdue, monthSummary, paymentStatus, quoteDisplayStatus, remaining, statusPatch, validatePayment, withPaidAmounts } from '@/lib/domain';
import { parseMoney } from '@/lib/utils';
import type { Client, Job, Payment, Quote } from '@/types';

const client = (id: string, name: string): Client => ({ id, name, phone: '(11) 90000-0000', createdAt: '2026-01-01T12:00:00.000Z' });
const job = (p: Partial<Job> & Pick<Job, 'id'>): Job => ({
  clientId: 'c1', title: 'Serviço', date: '2026-10-10T13:00:00.000Z', durationMin: 60, status: 'agendado', price: 100, paidAmount: 0,
  photosBefore: [], photosAfter: [], createdAt: '2026-10-01T12:00:00.000Z', ...p,
});
const payment = (p: Partial<Payment> & Pick<Payment, 'id' | 'jobId' | 'amount' | 'date'>): Payment => ({ clientId: 'c1', method: 'pix', createdAt: p.date, ...p });

describe('pagamentos', () => {
  it('recalcula o valor pago a partir dos lançamentos', () => {
    const jobs = withPaidAmounts([job({ id: 'j1', price: 240 })], [
      payment({ id: 'p1', jobId: 'j1', amount: 120, date: '2026-10-15T12:00:00.000Z' }),
      payment({ id: 'p2', jobId: 'j1', amount: 60.1, date: '2026-11-05T12:00:00.000Z' }),
    ]);
    expect(jobs[0].paidAmount).toBe(180.1);
    expect(paymentStatus(jobs[0])).toBe('parcial');
    expect(remaining(jobs[0])).toBe(59.9);
  });

  it('não aceita pagamento acima do saldo nem valor zero', () => {
    const j = job({ id: 'j1', price: 200, paidAmount: 150 });
    expect(validatePayment(j, 50)).toBeNull();
    expect(validatePayment(j, 50.01)).toMatch(/ultrapassa/);
    expect(validatePayment(j, 0)).toMatch(/maior que zero/);
    expect(validatePayment(job({ id: 'j2', price: 0 }), 10)).toMatch(/Defina o valor/);
  });

  it('separa faturado (conclusão) de recebido (data do pagamento) — parcial em meses diferentes', () => {
    const j = job({ id: 'j1', price: 240, status: 'concluido', completedAt: '2026-10-15T15:00:00.000Z' });
    const payments = [
      payment({ id: 'p1', jobId: 'j1', amount: 120, date: '2026-10-15T15:00:00.000Z' }),
      payment({ id: 'p2', jobId: 'j1', amount: 120, date: '2026-11-05T15:00:00.000Z' }),
    ];
    const data = { jobs: withPaidAmounts([j], payments), payments, expenses: [{ id: 'e1', description: 'Cabo', category: 'material' as const, amount: 50, date: '2026-10-20T12:00:00.000Z', createdAt: '' }] };
    const oct = monthSummary(data, { year: 2026, month: 9 });
    const nov = monthSummary(data, { year: 2026, month: 10 });
    expect(oct).toMatchObject({ billed: 240, received: 120, expenses: 50, profit: 70 });
    expect(nov).toMatchObject({ billed: 0, received: 120, expenses: 0, profit: 120 });
  });

  it('lista devedores por cliente, do maior para o menor', () => {
    const list = debtors({
      clients: [client('c1', 'Ana'), client('c2', 'Bruno')],
      jobs: [
        job({ id: 'j1', clientId: 'c1', status: 'concluido', price: 100, paidAmount: 40 }),
        job({ id: 'j2', clientId: 'c2', status: 'concluido', price: 300 }),
        job({ id: 'j3', clientId: 'c2', status: 'agendado', price: 999 }), // não concluído: não conta
      ],
    });
    expect(list.map((d) => [d.client.name, d.amount])).toEqual([['Bruno', 300], ['Ana', 60]]);
  });
});

describe('agenda', () => {
  const now = new Date('2026-10-10T15:00:00.000Z').getTime();

  it('considera atrasado só o que não foi iniciado após a tolerância', () => {
    expect(isOverdue(job({ id: 'a', date: '2026-10-10T14:00:00.000Z' }), now)).toBe(true);
    expect(isOverdue(job({ id: 'b', date: '2026-10-10T14:45:00.000Z' }), now)).toBe(false); // dentro dos 30 min
    expect(isOverdue(job({ id: 'c', date: '2026-10-10T10:00:00.000Z', status: 'andamento' }), now)).toBe(false);
  });

  it('detecta conflitos de horário apenas com serviços em aberto', () => {
    const jobs = [
      job({ id: 'j1', date: '2026-10-11T13:00:00.000Z', durationMin: 120 }),
      job({ id: 'j2', date: '2026-10-11T14:00:00.000Z', status: 'cancelado' }),
      job({ id: 'j3', date: '2026-10-11T15:00:00.000Z' }),
    ];
    expect(findConflicts(jobs, { date: '2026-10-11T14:00:00.000Z', durationMin: 60 }).map((j) => j.id)).toEqual(['j1']);
    expect(findConflicts(jobs, { date: '2026-10-11T14:30:00.000Z', durationMin: 60 }).map((j) => j.id)).toEqual(['j1', 'j3']);
    // editando o próprio serviço: não conflita consigo mesmo
    expect(findConflicts(jobs, { id: 'j1', date: '2026-10-11T13:00:00.000Z', durationMin: 60 })).toEqual([]);
  });

  it('reagendar limpa as datas de início/conclusão/cancelamento', () => {
    const patch = statusPatch(job({ id: 'j', status: 'cancelado', cancelledAt: 'x', startedAt: 'y' }), 'agendado');
    expect(patch).toEqual({ status: 'agendado', startedAt: undefined, completedAt: undefined, cancelledAt: undefined });
  });
});

describe('orçamentos', () => {
  const quote = (p: Partial<Quote>): Quote => ({
    id: 'q', number: 1, clientId: 'c1', title: 'Q', items: [{ id: 'i', description: 'x', qty: 2, unitPrice: 50 }], discount: 0,
    status: 'enviado', validDays: 10, createdAt: '2026-10-01T12:00:00.000Z', ...p,
  });

  it('marca como expirado depois da validade (até o fim do dia)', () => {
    const lastDay = new Date('2026-10-11T20:00:00');
    const after = new Date('2026-10-12T08:00:00');
    expect(quoteDisplayStatus(quote({ createdAt: new Date('2026-10-01T12:00:00').toISOString() }), lastDay.getTime())).toBe('enviado');
    expect(quoteDisplayStatus(quote({ createdAt: new Date('2026-10-01T12:00:00').toISOString() }), after.getTime())).toBe('expirado');
    expect(quoteDisplayStatus(quote({ status: 'aprovado' }), after.getTime())).toBe('aprovado');
  });

  it('avisa quando vence em breve', () => {
    const q = quote({ createdAt: new Date('2026-10-01T12:00:00').toISOString() });
    expect(isExpiringSoon(q, 3, new Date('2026-10-09T12:00:00').getTime())).toBe(true);
    expect(isExpiringSoon(q, 3, new Date('2026-10-03T12:00:00').getTime())).toBe(false);
  });
});

describe('valores digitados (pt-BR)', () => {
  it.each([
    ['1.500', 1500],
    ['1.234,56', 1234.56],
    ['80', 80],
    ['R$ 80,5', 80.5],
    ['12.5', 12.5],
    ['', 0],
  ] as [string, number][])('"%s" → %d', (text, expected) => {
    expect(parseMoney(text)).toBe(expected);
  });
});
