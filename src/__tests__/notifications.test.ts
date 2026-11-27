import { describe, expect, it } from '@jest/globals';
import { MAX_SCHEDULED, planNotifications } from '@/lib/notificationPlan';
import { emptyData } from '@/lib/seed';
import type { AppData, Job } from '@/types';

const now = new Date('2026-10-10T10:00:00');
const at = (h: number, m = 0, day = 10) => new Date(2026, 9, day, h, m).toISOString();
const job = (p: Partial<Job> & Pick<Job, 'id' | 'date'>): Job => ({
  clientId: 'c1', title: 'Troca de tomada', durationMin: 60, status: 'agendado', price: 100, paidAmount: 0, photosBefore: [], photosAfter: [], createdAt: at(8), ...p,
});
const base = (jobs: Job[], profile: Partial<AppData['profile']> = {}): AppData => {
  const d = emptyData();
  return { ...d, clients: [{ id: 'c1', name: 'Ana Souza', phone: '11', createdAt: at(8) }], jobs, profile: { ...d.profile, dailySummaryHour: null, ...profile } };
};

describe('plano de notificações', () => {
  it('lembra antes do horário e avisa se não for iniciado', () => {
    const plan = planNotifications(base([job({ id: 'j1', date: at(14) })], { notifyMinutesBefore: 60 }), now);
    expect(plan.map((n) => [n.kind, n.date.toISOString()])).toEqual([
      ['lembrete', at(13)],
      ['atraso', at(14, 30)],
    ]);
    expect(plan[0].data.jobId).toBe('j1');
  });

  it('nada para serviços já iniciados, cancelados ou no passado', () => {
    const plan = planNotifications(base([
      job({ id: 'a', date: at(14), status: 'andamento' }),
      job({ id: 'b', date: at(14), status: 'cancelado' }),
      job({ id: 'c', date: at(8) }),
    ]), now);
    expect(plan).toEqual([]);
  });

  it('desligado = nenhuma notificação', () => {
    expect(planNotifications(base([job({ id: 'j1', date: at(14) })], { notificationsEnabled: false }), now)).toEqual([]);
  });

  it('resumo diário só nos dias com serviço', () => {
    const plan = planNotifications(base([job({ id: 'j1', date: at(9, 0, 12) })], { dailySummaryHour: 7, notifyMinutesBefore: 15 }), now);
    const summaries = plan.filter((n) => n.kind === 'resumo');
    expect(summaries).toHaveLength(1);
    expect(summaries[0].date.toISOString()).toBe(at(7, 0, 12));
    expect(summaries[0].body).toContain('09:00');
  });

  it('respeita o limite de agendamentos do iOS', () => {
    const jobs = Array.from({ length: 80 }, (_, i) => job({ id: `j${i}`, date: new Date(2026, 9, 11 + i, 9).toISOString() }));
    expect(planNotifications(base(jobs), now)).toHaveLength(MAX_SCHEDULED);
  });
});
