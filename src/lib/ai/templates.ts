/**
 * Modelos de mensagem para clientes.
 *
 * Cada modelo usa variáveis entre chaves, preenchidas com dados reais do app. O profissional pode
 * reescrever qualquer modelo em Ajustes → Modelos de mensagem; o texto dele passa a valer no lugar
 * do padrão (inclusive quando o Claude está ligado — o modelo do profissional tem prioridade).
 */
import type { Client, Job, MessageType, Profile, Quote } from '@/types';
import { quoteTotal, remaining, validUntil } from '../domain';
import { firstName, fmtDate, fmtTime, money, relativeDay } from '../utils';

export interface MessageContext {
  type: MessageType;
  client?: Client;
  job?: Job;
  quote?: Quote;
  profile: Profile;
}

export const TEMPLATE_VARIABLES: { key: string; label: string }[] = [
  { key: 'primeiro_nome', label: 'Primeiro nome do cliente' },
  { key: 'cliente', label: 'Nome completo do cliente' },
  { key: 'servico', label: 'Serviço' },
  { key: 'quando', label: 'Dia e horário (ex.: amanhã, 20/11 às 14:00)' },
  { key: 'data', label: 'Data' },
  { key: 'hora', label: 'Horário' },
  { key: 'endereco', label: 'Endereço do cliente' },
  { key: 'valor', label: 'Valor do serviço' },
  { key: 'pendente', label: 'Valor em aberto' },
  { key: 'orcamento', label: 'Número e título do orçamento' },
  { key: 'itens', label: 'Itens do orçamento' },
  { key: 'total', label: 'Total do orçamento' },
  { key: 'validade', label: 'Validade do orçamento' },
  { key: 'condicoes', label: 'Condições de pagamento' },
  { key: 'pix', label: 'Sua chave Pix' },
  { key: 'profissional', label: 'Seu nome' },
  { key: 'empresa', label: 'Nome do negócio' },
];

export const DEFAULT_TEMPLATES: Record<MessageType, string> = {
  confirmacao:
    'Olá, {primeiro_nome}! 😊\n\nPassando para confirmar o serviço *{servico}* para {quando}.\n📍 {endereco}\n\nPode me confirmar se está tudo certo? Qualquer mudança é só avisar.\n\n{profissional}\n{empresa}',
  lembrete:
    'Olá, {primeiro_nome}! 😊\n\nSó lembrando do nosso horário {quando} para *{servico}*. Estarei aí no horário combinado. 👍\n\n{profissional}\n{empresa}',
  orcamento:
    'Olá, {primeiro_nome}! 😊\n\nSegue o orçamento *{orcamento}*:\n\n{itens}\n\n*Total: {total}*\nVálido até {validade}.\nPagamento: {condicoes}\n\nSe estiver de acordo, é só me responder que já agendamos. 🔧\n\n{profissional}\n{empresa}',
  orcamento_aprovado:
    'Olá, {primeiro_nome}! 😊\n\nObrigado por aprovar o orçamento *{orcamento}*! Já reservei o serviço para {quando}.\n\nQualquer dúvida até lá, estou à disposição.\n\n{profissional}\n{empresa}',
  concluido:
    'Olá, {primeiro_nome}! 😊\n\nO serviço *{servico}* foi concluído. ✅\nValor total: {valor}. Em aberto: {pendente}.\n\nQualquer coisa que precisar, estou à disposição.\n\n{profissional}\n{empresa}',
  cobranca:
    'Olá, {primeiro_nome}! Tudo bem?\n\nPassando para lembrar, com todo carinho, do valor de *{pendente}* referente ao serviço *{servico}* realizado em {data}.\n\nPode ser via Pix: {pix}. Se já tiver pago, por favor desconsidere. 🙏\n\n{profissional}\n{empresa}',
  agradecimento:
    'Olá, {primeiro_nome}! 😊\n\nMuito obrigado pela confiança no meu trabalho! Foi um prazer atender você. 🙌\nSempre que precisar, é só chamar.\n\n{profissional}\n{empresa}',
  avaliacao:
    'Olá, {primeiro_nome}! 😊\n\nEspero que tenha gostado do serviço *{servico}*. Se puder, me conte como foi e me indique para amigos e familiares — isso ajuda muito o meu trabalho! ⭐\n\n{profissional}\n{empresa}',
  manutencao:
    'Olá, {primeiro_nome}! 😊\n\nJá faz um tempo desde o serviço *{servico}* ({data}). Que tal agendarmos uma revisão preventiva para evitar problemas? É só me responder com o melhor dia.\n\n{profissional}\n{empresa}',
};

/** Valores das variáveis para um contexto. Ausentes ficam com um texto neutro. */
export function templateValues({ client, job, quote, profile }: MessageContext): Record<string, string> {
  const when = job ? `${relativeDay(job.date).toLowerCase()} (${fmtDate(job.date)}) às ${fmtTime(job.date)}` : 'o horário combinado';
  return {
    primeiro_nome: client ? firstName(client.name) : 'tudo bem',
    cliente: client?.name ?? '',
    servico: job?.title ?? quote?.title ?? 'o serviço',
    quando: when,
    data: job ? fmtDate(job.date) : '',
    hora: job ? fmtTime(job.date) : '',
    endereco: client?.address ?? 'endereço a confirmar',
    valor: money(job?.price ?? (quote ? quoteTotal(quote) : 0)),
    pendente: money(job ? remaining(job) : 0),
    orcamento: quote ? `#${quote.number} - ${quote.title}` : '',
    itens: quote
      ? [
          ...quote.items.map((i) => `• ${i.qty}× ${i.description} — ${money(i.qty * i.unitPrice)}`),
          ...(quote.discount ? [`Desconto: -${money(quote.discount)}`] : []),
        ].join('\n')
      : '',
    total: quote ? money(quoteTotal(quote)) : '',
    validade: quote ? fmtDate(validUntil(quote).toISOString()) : '',
    condicoes: quote?.paymentTerms || 'a combinar',
    pix: profile.pixKey || profile.phone,
    profissional: profile.name,
    empresa: profile.business,
  };
}

export function renderTemplate(template: string, values: Record<string, string>) {
  return template
    .replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? values[key] : match))
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export const templateFor = (type: MessageType, profile: Profile) => profile.messageTemplates[type]?.trim() || DEFAULT_TEMPLATES[type];

export const isCustomTemplate = (type: MessageType, profile: Profile) => !!profile.messageTemplates[type]?.trim();

export const localMessage = (ctx: MessageContext) => renderTemplate(templateFor(ctx.type, ctx.profile), templateValues(ctx));
