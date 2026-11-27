/**
 * Assistente contextual.
 *
 * 1. Perguntas conhecidas ("quem está me devendo?", "quanto faturei este mês?"...) são respondidas
 *    por consultas diretas aos dados do app — números exatos, funcionam offline e mostram a fonte.
 * 2. Perguntas abertas vão para o Claude (se houver chave), junto com um resumo dos dados.
 * 3. Sem chave nem regra que entenda, o assistente diz isso claramente e sugere exemplos.
 */
import type Anthropic from '@anthropic-ai/sdk';
import type { Href } from 'expo-router';
import type { AppData, Job } from '@/types';
import type { IconName } from '../constants';
import { JOB_STATUS } from '../constants';
import {
  byDateAsc, byDateDesc, clientStats, debtors, isAwaitingReply, isExpiringSoon, isOpen, isOverdue, jobStart, monthOf, monthSummary,
  quoteDisplayStatus, quoteTotal, remaining, shiftMonth, totalReceivable, type MonthRef,
} from '../domain';
import { addDays, firstName, fmtDate, fmtMonthYear, fmtTime, isSameDay, money, normalize, plural, relativeDay, startOfDay } from '../utils';
import { claudeText, ClaudeUnavailable, classifyError, type FallbackReason } from './claude';
import { findClientInText, parseServiceDescription, tokenize } from './local';

export interface AssistantAction {
  label: string;
  href: Href;
  icon: IconName;
}

export interface AssistantAnswer {
  text: string;
  actions: AssistantAction[];
  source: 'local' | 'claude' | 'none';
  fallbackReason?: FallbackReason;
}

export interface AssistantContext {
  jobId?: string;
  clientId?: string;
}

export const ASSISTANT_EXAMPLES = [
  'Quais serviços tenho hoje?',
  'Quem está me devendo?',
  'Quanto faturei este mês?',
  'Quais orçamentos ainda não foram aprovados?',
  'Quanto cobrei da Mariana na última instalação?',
  'Resuma o histórico do Carlos',
  'Crie um orçamento para trocar 2 tomadas e instalar um chuveiro para a Fernanda',
];

type LocalAnswer = Omit<AssistantAnswer, 'source'>;

const jobLine = (j: Job, data: AppData, withDay = true) => {
  const c = data.clients.find((x) => x.id === j.clientId);
  return `• ${withDay ? `${relativeDay(j.date)} ` : ''}${fmtTime(j.date)} — ${j.title} (${c?.name ?? 'cliente'}) • ${money(j.price)}`;
};

const MONTHS = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function periodOf(q: string, now: Date): MonthRef {
  const current = monthOf(now);
  if (/mes passado|ultimo mes|mes anterior/.test(q)) return shiftMonth(current, -1);
  const idx = MONTHS.findIndex((m) => q.includes(m));
  if (idx >= 0) return { year: idx > now.getMonth() ? now.getFullYear() - 1 : now.getFullYear(), month: idx };
  return current;
}

/** Texto do pedido depois de uma palavra (normalize preserva posições do texto original). */
function after(question: string, word: string) {
  const idx = normalize(question).indexOf(word);
  if (idx < 0) return '';
  return question.slice(idx + word.length).replace(/^\s*(?:para|pra|de|do|da|com|:|-)\s+/i, '').trim();
}

export function answerLocally(question: string, data: AppData, ctx: AssistantContext = {}, now = new Date()): LocalAnswer | null {
  const q = ` ${normalize(question).replace(/[?!.,]/g, ' ').replace(/\s+/g, ' ')} `;
  const t = now.getTime();
  const contextJob = ctx.jobId ? data.jobs.find((j) => j.id === ctx.jobId) : undefined;
  const mentioned = findClientInText(question, data.clients) ?? data.clients.find((c) => c.id === (ctx.clientId ?? contextJob?.clientId));

  /* criar orçamento */
  if (/\borcamento/.test(q) && /\b(cri[ae]r?|fa[cz]a|fazer|mont[ae]r?|ger[ae]r?|nov[oa])\b/.test(q)) {
    let desc = after(question, 'orcamento');
    let clientId = findClientInText(desc, data.clients)?.id;
    if ((/ (esse|este|desse|deste) servico/.test(q) || desc.length < 5) && contextJob) {
      desc = [contextJob.title, contextJob.description].filter(Boolean).join(', ');
      clientId = contextJob.clientId;
    }
    if (desc.length < 5) {
      return {
        text: 'Claro! Me diga o que precisa ser feito, por exemplo: "orçamento para trocar 3 tomadas e passar 10 metros de fio para a Mariana".',
        actions: [{ label: 'Orçamento por voz', href: '/orcamento/form?voice=1', icon: 'mic' }],
      };
    }
    const parsed = parseServiceDescription(desc, data);
    const client = data.clients.find((c) => c.id === (clientId ?? parsed.clientId));
    const lines = parsed.items.map((i) =>
      i.priceSource === 'definir' ? `• ${i.qty}× ${i.description} — preço a definir` : `• ${i.qty}× ${i.description} — ${money(i.qty * i.unitPrice)}`,
    );
    const missing = parsed.items.filter((i) => i.priceSource === 'definir').length;
    const total = parsed.items.reduce((s, i) => s + i.qty * i.unitPrice, 0);
    // URLSearchParams é incompleto no React Native: monta a query à mão
    const params = `voice=1&auto=1&desc=${encodeURIComponent(desc)}${client ? `&clientId=${client.id}` : ''}`;
    return {
      text: [
        `Montei um rascunho${client ? ` para ${client.name}` : ''}:`,
        ...lines,
        parsed.items.length ? `Total parcial: ${money(total)}` : 'Não reconheci itens do seu catálogo nessa descrição.',
        missing ? `${plural(missing, 'item ficou', 'itens ficaram')} sem preço no catálogo e no histórico — informe o valor antes de enviar.` : '',
        'Abra o orçamento para revisar e salvar.',
      ].filter(Boolean).join('\n'),
      actions: [{ label: 'Revisar orçamento', href: `/orcamento/form?${params}` as Href, icon: 'document-text' }],
    };
  }

  /* agenda do dia */
  const wantsDay = / (hoje|amanha|semana) /.test(q) && /(servic|agenda|atendiment|compromiss|tenho|marcad|visita)/.test(q);
  if (wantsDay) {
    const today = startOfDay(now);
    const isWeek = / semana /.test(q);
    const day = / amanha /.test(q) ? addDays(today, 1) : today;
    const jobs = data.jobs
      .filter((j) => j.status !== 'cancelado')
      .filter((j) => (isWeek ? jobStart(j) >= today.getTime() && jobStart(j) < addDays(today, 7).getTime() : isSameDay(new Date(j.date), day)))
      .sort(byDateAsc);
    const label = isWeek ? 'nos próximos 7 dias' : / amanha /.test(q) ? 'amanhã' : 'hoje';
    if (!jobs.length) {
      return { text: `Você não tem serviços ${label}.`, actions: [{ label: 'Agendar serviço', href: '/servico/form', icon: 'add-circle' }] };
    }
    const open = jobs.filter(isOpen);
    return {
      text: [
        `Você tem ${plural(jobs.length, 'serviço', 'serviços')} ${label}${open.length !== jobs.length ? ` (${open.length} em aberto)` : ''}:`,
        ...jobs.map((j) => `${jobLine(j, data, isWeek)}${j.status !== 'agendado' ? ` — ${JOB_STATUS[j.status].label.toLowerCase()}` : ''}`),
        `Previsto: ${money(jobs.reduce((s, j) => s + j.price, 0))}`,
      ].join('\n'),
      actions: [{ label: 'Abrir agenda', href: '/agenda', icon: 'calendar' }],
    };
  }

  /* atrasados */
  if (/atrasad/.test(q)) {
    const late = data.jobs.filter((j) => isOverdue(j, t)).sort(byDateAsc);
    return late.length
      ? {
          text: [`${plural(late.length, 'serviço está atrasado', 'serviços estão atrasados')} (agendados e não iniciados):`, ...late.map((j) => jobLine(j, data))].join('\n'),
          actions: [{ label: 'Ver atrasados', href: '/agenda?view=status&status=atrasados', icon: 'alert-circle' }],
        }
      : { text: 'Nenhum serviço atrasado. 👍', actions: [] };
  }

  /* próximo atendimento */
  if (/proxim[oa] (servic|atendiment|visita|cliente|compromiss)/.test(q)) {
    const next = data.jobs.filter((j) => isOpen(j) && jobStart(j) >= t - 3_600_000).sort(byDateAsc)[0];
    if (!next) return { text: 'Você não tem atendimentos agendados.', actions: [{ label: 'Agendar serviço', href: '/servico/form', icon: 'add-circle' }] };
    const c = data.clients.find((x) => x.id === next.clientId);
    return {
      text: `Próximo: ${next.title}\n${relativeDay(next.date)} às ${fmtTime(next.date)} com ${c?.name ?? 'cliente'}${c?.address ? `\n📍 ${c.address}` : ''}\nValor: ${money(next.price)}`,
      actions: [{ label: 'Abrir serviço', href: `/servico/${next.id}`, icon: 'construct' }],
    };
  }

  /* quanto cobrei (antes de "faturamento", que também fala de valores) */
  if (/(quanto|qual (foi )?o? ?valor|que preco).*(cobrei|cobro|cobrado|cobrar|custou|paguei|ficou)/.test(q)) {
    const term = after(question, 'ultima') || after(question, 'ultimo');
    const stems = tokenize(term)
      .filter((w) => w.length > 3 && !['para', 'pela', 'pelo', 'cliente', 'vez'].includes(w))
      .map((w) => w.slice(0, Math.max(4, w.length - 3)));
    const pool = data.jobs
      .filter((j) => j.status === 'concluido' && (!mentioned || j.clientId === mentioned.id))
      .filter((j) => !stems.length || stems.some((s) => normalize(j.title).includes(s)))
      .sort(byDateDesc);
    const last = pool[0];
    if (!last) {
      return { text: `Não encontrei nenhum serviço concluído${mentioned ? ` para ${mentioned.name}` : ''}${term ? ` parecido com "${term}"` : ''}.`, actions: [] };
    }
    const c = data.clients.find((x) => x.id === last.clientId);
    return {
      text: `${term ? `Na última ${term.replace(/[?.!]$/, '')}` : 'No último serviço'}${c ? ` para ${c.name}` : ''} — "${last.title}", em ${fmtDate(last.date)} — você cobrou ${money(last.price)}.${
        remaining(last) > 0 ? `\nAinda falta receber ${money(remaining(last))}.` : ''
      }${pool.length > 1 ? `\nAntes disso: ${pool.slice(1, 3).map((j) => `${money(j.price)} em ${fmtDate(j.date)}`).join('; ')}.` : ''}`,
      actions: [{ label: 'Abrir serviço', href: `/servico/${last.id}`, icon: 'construct' }],
    };
  }

  /* quem deve */
  if (/(deve|devendo|devem|inadimpl|a receber|me pagar|nao pagou|nao pagaram|em aberto|pendente de pagamento|pagamentos? pendente|cobrar)/.test(q)) {
    const list = debtors(data);
    if (!list.length) return { text: 'Ninguém está devendo: todos os serviços concluídos estão pagos. 🎉', actions: [] };
    return {
      text: [
        `${plural(list.length, 'cliente deve', 'clientes devem')} ${money(totalReceivable(data.jobs))} no total:`,
        ...list.map((d) => `• ${d.client.name}: ${money(d.amount)} (${plural(d.jobs.length, 'serviço', 'serviços')}, desde ${fmtDate(d.since)})`),
      ].join('\n'),
      actions: [
        { label: 'Ver no financeiro', href: '/financeiro', icon: 'wallet' },
        { label: `Cobrar ${firstName(list[0].client.name)}`, href: `/mensagem?jobId=${list[0].jobs[0].id}&type=cobranca`, icon: 'logo-whatsapp' },
      ],
    };
  }

  /* faturamento / recebimentos / despesas */
  if (/(fatur|recebi|receb|ganhei|entrou|lucr|despes|gastei|gastos|financeir)/.test(q)) {
    const ref = periodOf(q, now);
    const s = monthSummary(data, ref);
    return {
      text: [
        `${fmtMonthYear(ref.year, ref.month)}:`,
        `• Faturado: ${money(s.billed)} (${plural(s.completedCount, 'serviço concluído', 'serviços concluídos')})`,
        `• Recebido: ${money(s.received)} (${plural(s.payments.length, 'pagamento', 'pagamentos')})`,
        `• Despesas: ${money(s.expenses)}`,
        `• Lucro estimado: ${money(s.profit)} (recebido − despesas)`,
        s.scheduled ? `• Ainda agendado no mês: ${money(s.scheduled)}` : '',
        `A receber de serviços concluídos: ${money(totalReceivable(data.jobs))}.`,
      ].filter(Boolean).join('\n'),
      actions: [{ label: 'Abrir financeiro', href: '/financeiro', icon: 'wallet' }],
    };
  }

  /* orçamentos pendentes */
  if (/orcamento/.test(q)) {
    const awaiting = data.quotes.filter((x) => isAwaitingReply(x, t));
    const drafts = data.quotes.filter((x) => quoteDisplayStatus(x, t) === 'rascunho');
    const expired = data.quotes.filter((x) => quoteDisplayStatus(x, t) === 'expirado');
    const name = (id: string) => data.clients.find((c) => c.id === id)?.name ?? 'cliente';
    if (!awaiting.length && !drafts.length && !expired.length) return { text: 'Nenhum orçamento pendente: todos já foram respondidos.', actions: [] };
    return {
      text: [
        awaiting.length ? `Aguardando resposta (${money(awaiting.reduce((s, x) => s + quoteTotal(x), 0))}):` : '',
        ...awaiting.map((x) => `• #${x.number} ${x.title} — ${name(x.clientId)} • ${money(quoteTotal(x))}${isExpiringSoon(x, 3, t) ? ' ⚠️ vence em breve' : ''}`),
        drafts.length ? 'Rascunhos ainda não enviados:' : '',
        ...drafts.map((x) => `• #${x.number} ${x.title} — ${name(x.clientId)} • ${money(quoteTotal(x))}`),
        expired.length ? `Expirados sem resposta: ${expired.map((x) => `#${x.number}`).join(', ')}` : '',
      ].filter(Boolean).join('\n'),
      actions: [{ label: 'Abrir orçamentos', href: '/orcamentos', icon: 'document-text' }],
    };
  }

  /* resumo / histórico de um cliente */
  if (mentioned && /(resum|historic|ficha|sobre|cliente|como esta)/.test(q)) {
    const s = clientStats(data, mentioned.id, t);
    return {
      text: [
        `${mentioned.name} — cliente desde ${fmtDate(mentioned.createdAt)}`,
        `• ${plural(s.completedCount, 'atendimento concluído', 'atendimentos concluídos')}, faturado ${money(s.billed)}, pago ${money(s.paid)}`,
        s.owed ? `• Em aberto: ${money(s.owed)}` : '• Nada em aberto',
        s.lastJob ? `• Último: ${s.lastJob.title} em ${fmtDate(s.lastJob.date)} (${money(s.lastJob.price)})` : '',
        s.nextJob ? `• Próximo: ${s.nextJob.title} — ${relativeDay(s.nextJob.date)} às ${fmtTime(s.nextJob.date)}` : '',
        s.quotes.length ? `• ${plural(s.quotes.length, 'orçamento', 'orçamentos')} no histórico` : '',
        mentioned.notes ? `• Observações: ${mentioned.notes}` : '',
      ].filter(Boolean).join('\n'),
      actions: [{ label: 'Abrir cliente', href: `/cliente/${mentioned.id}`, icon: 'person' }],
    };
  }

  /* ajuda */
  if (/(ajuda|o que voce (faz|sabe)|exemplo|como funciona)/.test(q)) {
    return { text: `Posso consultar seus dados. Experimente:\n${ASSISTANT_EXAMPLES.map((e) => `• ${e}`).join('\n')}`, actions: [] };
  }

  return null;
}

/* ---------------- Claude ---------------- */

/** Resumo compacto dos dados para o Claude responder perguntas abertas. */
export function buildDataContext(data: AppData, now = new Date()) {
  const t = now.getTime();
  const name = (id: string) => data.clients.find((c) => c.id === id)?.name ?? '—';
  const recent = data.jobs
    .filter((j) => jobStart(j) >= t - 180 * 86_400_000 || isOpen(j))
    .sort(byDateDesc)
    .slice(0, 150);
  const month = monthSummary(data, monthOf(now));
  return [
    `Hoje: ${fmtDate(now.toISOString())} ${fmtTime(now.toISOString())}`,
    `Profissional: ${data.profile.name} (${data.profile.profession}), negócio "${data.profile.business}"`,
    `Mês atual: faturado ${money(month.billed)}, recebido ${money(month.received)}, despesas ${money(month.expenses)}. A receber total: ${money(totalReceivable(data.jobs))}.`,
    '',
    'CLIENTES (nome | telefone | endereço | observações):',
    ...data.clients.map((c) => `${c.name} | ${c.phone} | ${c.address ?? '-'} | ${c.notes ?? '-'}`),
    '',
    'SERVIÇOS (data | cliente | título | status | valor | pago):',
    ...recent.map((j) => `${fmtDate(j.date)} ${fmtTime(j.date)} | ${name(j.clientId)} | ${j.title} | ${isOverdue(j, t) ? 'atrasado' : j.status} | ${money(j.price)} | ${money(j.paidAmount)}`),
    '',
    'ORÇAMENTOS (número | cliente | título | status | total):',
    ...data.quotes.map((x) => `#${x.number} | ${name(x.clientId)} | ${x.title} | ${quoteDisplayStatus(x, t)} | ${money(quoteTotal(x))}`),
    '',
    'CATÁLOGO DE PREÇOS:',
    ...data.catalog.map((c) => `${c.name}: ${money(c.price)} por ${c.unit}`),
  ].join('\n');
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export async function askAssistant(
  question: string,
  history: ChatTurn[],
  data: AppData,
  cfg: { apiKey?: string; model: AppData['profile']['aiModel'] },
  ctx: AssistantContext = {},
): Promise<AssistantAnswer> {
  const local = answerLocally(question, data, ctx);
  if (local) return { ...local, source: 'local' };

  const unknown = (reason: FallbackReason): AssistantAnswer => ({
    text:
      reason === 'sem-chave'
        ? `No modo offline eu respondo perguntas sobre agenda, pagamentos, faturamento, orçamentos e clientes. Por exemplo:\n${ASSISTANT_EXAMPLES.slice(0, 4).map((e) => `• ${e}`).join('\n')}\n\nPara perguntas abertas, conecte o Claude em Ajustes.`
        : `Não consegui responder agora (${reason === 'sem-internet' ? 'sem conexão' : 'o Claude não respondeu'}). Perguntas sobre agenda, pagamentos e orçamentos funcionam offline.`,
    actions: reason === 'sem-chave' ? [{ label: 'Conectar o Claude', href: '/ajustes', icon: 'settings' }] : [],
    source: 'none',
    fallbackReason: reason,
  });

  if (!cfg.apiKey) return unknown('sem-chave');
  try {
    const messages: Anthropic.Beta.BetaMessageParam[] = [
      ...history.slice(-8).map((h) => ({ role: h.role, content: h.text })),
      { role: 'user', content: question },
    ];
    // a primeira mensagem precisa ser do usuário
    while (messages.length && messages[0].role !== 'user') messages.shift();
    const text = await claudeText({
      apiKey: cfg.apiKey,
      model: cfg.model,
      effort: 'low',
      system: [
        {
          type: 'text',
          text:
            'Você é o assistente do ServiFlow, app de gestão para prestadores de serviço autônomos. Responda em português do Brasil, de forma curta e prática, ' +
            'usando apenas os dados abaixo. Se a informação não estiver nos dados, diga que não encontrou — nunca invente clientes, valores ou datas. ' +
            'Quando falar de preço que não está nos dados, deixe claro que é uma sugestão. Não use markdown com tabelas; use listas com "•".',
        },
        { type: 'text', text: `DADOS DO APP:\n${buildDataContext(data)}` },
      ],
      messages,
    });
    return { text, actions: [], source: 'claude' };
  } catch (e) {
    const reason = e instanceof ClaudeUnavailable ? e.reason : await classifyError(e);
    return unknown(reason);
  }
}
