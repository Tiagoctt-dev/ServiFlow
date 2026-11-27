import type { Quote, QuoteDisplayStatus } from '@/types';

export const quoteSubtotal = (q: Pick<Quote, 'items'>) => q.items.reduce((sum, it) => sum + it.qty * it.unitPrice, 0);

export const quoteTotal = (q: Pick<Quote, 'items' | 'discount'>) => Math.max(0, quoteSubtotal(q) - (q.discount || 0));

/** Último instante em que o orçamento ainda é válido (fim do dia). */
export function validUntil(q: Pick<Quote, 'createdAt' | 'validDays'>) {
  const d = new Date(q.createdAt);
  d.setDate(d.getDate() + q.validDays);
  d.setHours(23, 59, 59, 999);
  return d;
}

/** Status para exibição: rascunhos e enviados passam a "expirado" depois da validade. */
export function quoteDisplayStatus(q: Quote, now = Date.now()): QuoteDisplayStatus {
  if ((q.status === 'rascunho' || q.status === 'enviado') && validUntil(q).getTime() < now) return 'expirado';
  return q.status;
}

/** Enviado, ainda válido e vence nos próximos `days` dias. */
export function isExpiringSoon(q: Quote, days = 3, now = Date.now()) {
  if (q.status !== 'enviado') return false;
  const until = validUntil(q).getTime();
  return until >= now && until - now <= days * 86_400_000;
}

/** Aguardando resposta do cliente (enviado e dentro da validade). */
export const isAwaitingReply = (q: Quote, now = Date.now()) => quoteDisplayStatus(q, now) === 'enviado';
