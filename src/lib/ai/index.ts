/**
 * IA do ServiFlow — API pública usada pelas telas.
 *
 * Cada função devolve também a ORIGEM do resultado, exibida na interface:
 * - 'claude'          → gerado pelo Claude (com chave em Ajustes);
 * - 'local'           → regras locais sobre o catálogo e o histórico (offline, sem custo);
 * - 'template'        → modelo de mensagem padrão preenchido com os dados;
 * - 'custom-template' → modelo de mensagem escrito pelo próprio profissional.
 * Quando o Claude falha, o motivo vem em `fallbackReason` (sem internet, chave inválida...).
 */
import * as z from 'zod/v4';
import type { AIModel, AppData, Client, Job, Payment, Profile } from '@/types';
import { claudeJson, claudeText, classifyError, type FallbackReason } from './claude';
import { findClientInText, jobFacts, keywordsOf, localSummary, matchCatalog, parseServiceDescription, similarJobs, type ParsedDescription, type ParsedItem } from './local';
import { isCustomTemplate, localMessage, templateValues, type MessageContext } from './templates';
import { money, uid } from '../utils';

export { ASSISTANT_EXAMPLES, askAssistant, type AssistantAction, type AssistantAnswer, type ChatTurn } from './assistant';
export { DEFAULT_MODEL, FALLBACK_LABEL, MODEL_OPTIONS, testConnection, type FallbackReason } from './claude';
export { suggestPrice, type ParsedItem, type PriceSource, type PriceSuggestion } from './local';
export { DEFAULT_TEMPLATES, TEMPLATE_VARIABLES, type MessageContext } from './templates';

export type AISource = 'claude' | 'local' | 'template' | 'custom-template';

export interface AIResult<T> {
  value: T;
  source: AISource;
  fallbackReason?: FallbackReason;
}

export interface AIConfig {
  apiKey?: string;
  model: AIModel;
}

async function withFallback<T>(cfg: AIConfig, remote: (key: string) => Promise<T>, local: () => T, localSource: AISource = 'local'): Promise<AIResult<T>> {
  if (!cfg.apiKey) return { value: local(), source: localSource, fallbackReason: 'sem-chave' };
  try {
    return { value: await remote(cfg.apiKey), source: 'claude' };
  } catch (e) {
    console.warn('[ServiFlow IA] usando modo local:', e);
    return { value: local(), source: localSource, fallbackReason: await classifyError(e) };
  }
}

const businessContext = (p: Profile) =>
  `Você é o assistente do ServiFlow, app de gestão para prestadores de serviço. O profissional é ${p.name || 'o usuário'}${p.profession ? `, ${p.profession}` : ''}${p.business ? `, negócio "${p.business}"` : ''}. Escreva sempre em português do Brasil.`;

/* ---------------- 1. orçamento a partir da descrição (voz ou texto) ---------------- */

const QuoteExtraction = z.object({
  title: z.string().describe('Título curto do orçamento'),
  clientName: z.string().nullable().describe('Nome do cliente citado na descrição, exatamente como aparece na lista de clientes; null se nenhum'),
  items: z.array(
    z.object({
      description: z.string().describe('Descrição do serviço ou item'),
      qty: z.number().describe('Quantidade (metros, unidades...)'),
      catalogItem: z.string().nullable().describe('Nome EXATO do item do catálogo correspondente, ou null se não houver'),
    }),
  ),
  materials: z.array(z.string()).describe('Materiais citados na descrição (vazio se nenhum)'),
  observations: z.string().describe('Observações relevantes citadas na descrição (horário, acesso...). Vazio se nenhuma.'),
});

export interface GeneratedQuote extends ParsedDescription {
  materials: string[];
}

/** Preço vem SEMPRE do catálogo ou do histórico; sem referência, fica "a definir". */
function priceItem(description: string, qty: number, catalogName: string | null, data: AppData): ParsedItem {
  const cat = catalogName ? data.catalog.find((c) => c.name.toLowerCase() === catalogName.toLowerCase()) : undefined;
  const byKeyword = cat ?? matchCatalog(description, data.catalog)[0]?.item;
  if (byKeyword) {
    return {
      id: uid(), description: byKeyword.name, qty, unitPrice: byKeyword.price, priceSource: 'catalogo',
      reference: `Catálogo: ${money(byKeyword.price)}${byKeyword.unit !== 'un' ? ` por ${byKeyword.unit}` : ''}`,
    };
  }
  const [similar] = similarJobs(description, data.jobs, undefined, 1, Math.min(2, keywordsOf(description).length));
  if (similar) {
    return { id: uid(), description, qty, unitPrice: similar.job.price, priceSource: 'historico', reference: `Histórico: "${similar.job.title}"` };
  }
  return { id: uid(), description, qty, unitPrice: 0, priceSource: 'definir' };
}

export async function generateQuoteFromDescription(description: string, data: AppData, cfg: AIConfig): Promise<AIResult<GeneratedQuote>> {
  return withFallback<GeneratedQuote>(
    cfg,
    async (key) => {
      const catalog = data.catalog.map((c) => `- ${c.name} (por ${c.unit})`).join('\n') || '(catálogo vazio)';
      const clients = data.clients.map((c) => `- ${c.name}`).join('\n') || '(nenhum cliente)';
      const out = await claudeJson(QuoteExtraction, {
        apiKey: key,
        model: cfg.model,
        effort: 'medium',
        system: `${businessContext(data.profile)} Você transforma a descrição falada do profissional em itens de orçamento. Associe cada item ao catálogo quando houver correspondência. Não estime preços: os valores vêm do catálogo do profissional.`,
        messages: [
          {
            role: 'user',
            content: `Catálogo:\n${catalog}\n\nClientes cadastrados:\n${clients}\n\nDescrição do serviço:\n"""${description}"""`,
          },
        ],
      });
      const client = out.clientName ? findClientInText(out.clientName, data.clients) : findClientInText(description, data.clients);
      const items = out.items.map((i) => priceItem(i.description, Math.max(1, Number(i.qty) || 1), i.catalogItem, data));
      return {
        title: out.title,
        items,
        clientId: client?.id,
        materials: out.materials,
        notes: [out.observations.trim(), data.profile.defaultQuoteNotes ?? ''].filter(Boolean).join('\n'),
      };
    },
    () => ({ ...parseServiceDescription(description, data), materials: [] as string[] }),
  );
}

/* ---------------- 2. resumo do atendimento ---------------- */

export async function summarizeJob(job: Job, client: Client | undefined, payments: Payment[], profile: Profile, cfg: AIConfig): Promise<AIResult<string>> {
  const facts = jobFacts(job, client, payments).join('\n');
  return withFallback(
    cfg,
    (key) =>
      claudeText({
        apiKey: key,
        model: cfg.model,
        effort: 'low',
        system: `${businessContext(profile)} Gere um resumo profissional e objetivo de um atendimento, para ficar no histórico do cliente. Use 3 a 5 tópicos curtos começando com "•". Use SOMENTE os fatos fornecidos: não acrescente testes, garantias, diagnósticos ou resultados que não estejam nos fatos.`,
        messages: [{ role: 'user', content: facts }],
      }),
    () => localSummary(job, client, payments),
  );
}

/* ---------------- 3. mensagens para clientes ---------------- */

export async function generateClientMessage(ctx: MessageContext, cfg: AIConfig): Promise<AIResult<string>> {
  // O modelo escrito pelo profissional tem prioridade: é a "voz" dele.
  if (isCustomTemplate(ctx.type, ctx.profile)) return { value: localMessage(ctx), source: 'custom-template' };
  return withFallback(
    cfg,
    (key) => {
      const v = templateValues(ctx);
      const details = Object.entries(v)
        .filter(([, value]) => value)
        .map(([k, value]) => `${k}: ${value}`)
        .join('\n');
      return claudeText({
        apiKey: key,
        model: cfg.model,
        effort: 'low',
        system: `${businessContext(ctx.profile)} Escreva mensagens de WhatsApp para clientes: cordiais, curtas, com no máximo 2 emojis, usando *negrito* do WhatsApp para o essencial. Use apenas os dados fornecidos. Assine com o nome e o negócio. Responda apenas com a mensagem.`,
        messages: [{ role: 'user', content: `Tipo de mensagem: ${ctx.type}\nModelo de referência:\n${localMessage(ctx)}\n\nDados:\n${details}` }],
      });
    },
    () => localMessage(ctx),
    'template',
  );
}
