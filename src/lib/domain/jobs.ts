import type { Job, JobStatus } from '@/types';

/** Tolerância antes de considerar um atendimento atrasado. */
export const OVERDUE_GRACE_MIN = 30;

export const OPEN_STATUSES: readonly JobStatus[] = ['agendado', 'a_caminho', 'andamento', 'aguardando'];

/** Serviço ainda não finalizado (nem concluído nem cancelado). */
export const isOpen = (job: Pick<Job, 'status'>) => OPEN_STATUSES.includes(job.status);

export const jobStart = (job: Pick<Job, 'date'>) => new Date(job.date).getTime();
export const jobEnd = (job: Pick<Job, 'date' | 'durationMin'>) => jobStart(job) + job.durationMin * 60_000;

/** Agendado (ou a caminho) e o horário de início já passou da tolerância. */
export function isOverdue(job: Pick<Job, 'status' | 'date'>, now = Date.now()) {
  return (job.status === 'agendado' || job.status === 'a_caminho') && jobStart(job) + OVERDUE_GRACE_MIN * 60_000 < now;
}

export const byDateAsc = (a: Pick<Job, 'date'>, b: Pick<Job, 'date'>) => jobStart(a) - jobStart(b);
export const byDateDesc = (a: Pick<Job, 'date'>, b: Pick<Job, 'date'>) => jobStart(b) - jobStart(a);

export interface ScheduleCandidate {
  id?: string;
  date: string;
  durationMin: number;
}

/** Serviços em aberto que ocupam o mesmo horário do candidato. */
export function findConflicts(jobs: Job[], candidate: ScheduleCandidate): Job[] {
  const start = jobStart(candidate);
  const end = jobEnd(candidate);
  return jobs
    .filter((j) => j.id !== candidate.id && isOpen(j))
    .filter((j) => start < jobEnd(j) && jobStart(j) < end)
    .sort(byDateAsc);
}

/** Próximas ações possíveis a partir de cada status (fluxo do atendimento). */
export const NEXT_STATUS: Record<JobStatus, JobStatus[]> = {
  agendado: ['a_caminho', 'andamento', 'cancelado'],
  a_caminho: ['andamento', 'cancelado'],
  andamento: ['concluido', 'aguardando', 'cancelado'],
  aguardando: ['andamento', 'cancelado'],
  concluido: [],
  cancelado: ['agendado'],
};

/** Campos de data que acompanham uma mudança de status. */
export function statusPatch(job: Job, status: JobStatus, now = new Date()): Partial<Job> {
  const iso = now.toISOString();
  const patch: Partial<Job> = { status };
  if (status === 'andamento' && !job.startedAt) patch.startedAt = iso;
  if (status === 'concluido') patch.completedAt = iso;
  if (status === 'cancelado') patch.cancelledAt = iso;
  if (status === 'agendado') {
    patch.startedAt = undefined;
    patch.completedAt = undefined;
    patch.cancelledAt = undefined;
  }
  return patch;
}
