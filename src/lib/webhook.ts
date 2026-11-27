import type { AppData, Client, Job } from '@/types';

/**
 * Avisa uma automação externa (ex.: n8n) sobre mudanças nos serviços.
 *
 * O app continua sendo a fonte dos dados; o webhook só recebe uma cópia de cada
 * serviço para que o n8n possa, por exemplo, mandar o lembrete do dia anterior.
 * Falhas de rede são ignoradas: a automação nunca pode travar o app.
 */
export type WebhookEvent = 'servico.criado' | 'servico.atualizado' | 'servico.excluido' | 'teste';

export interface WebhookPayload {
  event: WebhookEvent;
  sentAt: string;
  business: { name: string; professional: string; phone: string };
  job?: {
    id: string;
    title: string;
    date: string;
    durationMin: number;
    status: Job['status'];
    price: number;
    paidAmount: number;
  };
  client?: { id: string; name: string; phone: string; whatsapp: string };
}

/** Telefone no formato internacional, só dígitos (ex.: 5511988887777), como o WhatsApp espera. */
export function toWhatsAppNumber(phone: string | undefined) {
  let digits = (phone ?? '').replace(/\D/g, '');
  if (digits && !digits.startsWith('55') && digits.length <= 11) digits = `55${digits}`;
  return digits;
}

export function buildPayload(event: WebhookEvent, data: AppData, job?: Job, client?: Client): WebhookPayload {
  const p = data.profile;
  return {
    event,
    sentAt: new Date().toISOString(),
    business: { name: p.business, professional: p.name, phone: p.phone },
    job: job && {
      id: job.id,
      title: job.title,
      date: job.date,
      durationMin: job.durationMin,
      status: job.status,
      price: job.price,
      paidAmount: job.paidAmount,
    },
    client: client && { id: client.id, name: client.name, phone: client.phone, whatsapp: toWhatsAppNumber(client.whatsapp || client.phone) },
  };
}

export async function postWebhook(url: string, payload: WebhookPayload) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`O webhook respondeu ${res.status}`);
}

/** Dispara o evento em segundo plano, sem esperar e sem mostrar erro. */
export function emitJobEvent(event: WebhookEvent, data: AppData, job: Job) {
  const url = data.profile.webhookUrl;
  if (!url) return;
  const client = data.clients.find((c) => c.id === job.clientId);
  postWebhook(url, buildPayload(event, data, job, client)).catch(() => {});
}

/** Reenvia todos os serviços futuros (útil na primeira configuração ou depois de editar um cliente). */
export async function syncUpcomingJobs(data: AppData, url: string) {
  const now = Date.now();
  const upcoming = data.jobs.filter((j) => new Date(j.date).getTime() > now);
  for (const job of upcoming) {
    const client = data.clients.find((c) => c.id === job.clientId);
    await postWebhook(url, buildPayload('servico.atualizado', data, job, client));
  }
  return upcoming.length;
}
