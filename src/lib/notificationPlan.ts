/**
 * Planejamento das notificações locais (função pura, testável).
 *
 * Em vez de guardar o id de cada lembrete em cada serviço (o que deixava lembretes órfãos ao
 * excluir, reagendar ou mudar a antecedência), o app recalcula o plano inteiro a partir dos dados
 * sempre que algo muda, e substitui os agendamentos do sistema.
 */
import type { AppData } from '@/types';
import { isExpiringSoon, isOpen, jobStart, OVERDUE_GRACE_MIN, remaining, validUntil } from './domain';
import { addDays, firstName, fmtTime, money, plural, relativeDay, startOfDay } from './utils';

/** iOS aceita no máximo 64 notificações pendentes por app. */
export const MAX_SCHEDULED = 60;
const DAILY_SUMMARY_DAYS = 7;
const PAYMENT_REMINDER_AFTER_DAYS = 3;

export type PlannedKind = 'lembrete' | 'atraso' | 'resumo' | 'agenda_amanha' | 'pagamento' | 'orcamento';

export interface PlannedNotification {
  kind: PlannedKind;
  date: Date;
  title: string;
  body: string;
  data: { jobId?: string; quoteId?: string; route?: string };
}

const atHour = (day: Date, hour: number) => {
  const d = startOfDay(day);
  d.setHours(hour, 0, 0, 0);
  return d;
};

export function planNotifications(data: AppData, now = new Date()): PlannedNotification[] {
  const p = data.profile;
  if (!p.notificationsEnabled) return [];
  const t = now.getTime();
  const clients = new Map(data.clients.map((c) => [c.id, c]));
  const plan: PlannedNotification[] = [];
  const reminderHour = p.dailySummaryHour ?? 9;

  for (const job of data.jobs) {
    if (job.status !== 'agendado' && job.status !== 'a_caminho') continue;
    const client = clients.get(job.clientId);
    const start = jobStart(job);
    const remind = start - p.notifyMinutesBefore * 60_000;
    if (remind > t) {
      plan.push({
        kind: 'lembrete',
        date: new Date(remind),
        title: `🔧 ${job.title}`,
        body: `${client?.name ?? 'Cliente'} • ${relativeDay(job.date)} às ${fmtTime(job.date)}${client?.address ? ` • ${client.address}` : ''}`,
        data: { jobId: job.id },
      });
    }
    const overdueAt = start + OVERDUE_GRACE_MIN * 60_000;
    if (job.status === 'agendado' && overdueAt > t) {
      plan.push({
        kind: 'atraso',
        date: new Date(overdueAt),
        title: 'Atendimento ainda não iniciado',
        body: `${job.title} com ${client ? firstName(client.name) : 'o cliente'} era às ${fmtTime(job.date)}. Inicie ou reagende.`,
        data: { jobId: job.id },
      });
    }
  }

  if (p.dailySummaryHour !== null) {
    for (let i = 0; i < DAILY_SUMMARY_DAYS; i++) {
      const day = addDays(startOfDay(now), i);
      const when = atHour(day, p.dailySummaryHour);
      if (when.getTime() <= t) continue;
      const jobs = data.jobs
        .filter((j) => isOpen(j) && startOfDay(new Date(j.date)).getTime() === day.getTime())
        .sort((a, b) => jobStart(a) - jobStart(b));
      if (!jobs.length) continue;
      const first = jobs[0];
      plan.push({
        kind: 'resumo',
        date: when,
        title: `📅 Hoje: ${plural(jobs.length, 'serviço', 'serviços')}`,
        body: `Primeiro às ${fmtTime(first.date)} — ${first.title} (${clients.get(first.clientId)?.name ?? 'cliente'})`,
        data: { route: '/agenda' },
      });
    }
  }

  // Agenda de amanhã, na véspera: o prestador confere à noite o que tem no dia seguinte.
  if (p.eveningAgendaHour !== null && p.eveningAgendaHour !== undefined) {
    for (let i = 1; i <= DAILY_SUMMARY_DAYS; i++) {
      const day = addDays(startOfDay(now), i);
      const when = atHour(addDays(day, -1), p.eveningAgendaHour);
      if (when.getTime() <= t) continue;
      const jobs = data.jobs
        .filter((j) => isOpen(j) && startOfDay(new Date(j.date)).getTime() === day.getTime())
        .sort((a, b) => jobStart(a) - jobStart(b));
      if (!jobs.length) continue;
      const lines = jobs.slice(0, 4).map((j) => `${fmtTime(j.date)} ${j.title} (${clients.get(j.clientId)?.name ?? 'cliente'})`);
      if (jobs.length > 4) lines.push(`+ ${jobs.length - 4}`);
      plan.push({
        kind: 'agenda_amanha',
        date: when,
        title: `🗓️ Amanhã: ${plural(jobs.length, 'serviço', 'serviços')}`,
        body: lines.join('\n'),
        data: { route: '/agenda' },
      });
    }
  }

  for (const job of data.jobs) {
    if (job.status !== 'concluido' || remaining(job) <= 0) continue;
    const when = atHour(addDays(new Date(job.completedAt ?? job.date), PAYMENT_REMINDER_AFTER_DAYS), reminderHour);
    if (when.getTime() <= t) continue;
    const client = clients.get(job.clientId);
    plan.push({
      kind: 'pagamento',
      date: when,
      title: '💰 Pagamento pendente',
      body: `${client?.name ?? 'Cliente'} ainda deve ${money(remaining(job))} de "${job.title}".`,
      data: { jobId: job.id },
    });
  }

  for (const quote of data.quotes) {
    if (!isExpiringSoon(quote, 7, t)) continue;
    const when = atHour(addDays(validUntil(quote), -1), reminderHour);
    if (when.getTime() <= t) continue;
    plan.push({
      kind: 'orcamento',
      date: when,
      title: `📄 Orçamento #${quote.number} vence amanhã`,
      body: `${clients.get(quote.clientId)?.name ?? 'Cliente'} ainda não respondeu "${quote.title}".`,
      data: { quoteId: quote.id },
    });
  }

  return plan.sort((a, b) => a.date.getTime() - b.date.getTime()).slice(0, MAX_SCHEDULED);
}
