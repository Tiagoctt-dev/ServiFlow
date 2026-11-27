/**
 * Cliente do Claude (API da Anthropic) usando o SDK oficial.
 *
 * A chave é do próprio profissional (Ajustes → Inteligência artificial) e fica no armazenamento
 * seguro do aparelho; a chamada sai direto do app, por isso `dangerouslyAllowBrowser`.
 * Recusas e falhas viram `ClaudeUnavailable` com um motivo, para a tela explicar por que caiu no
 * modo local em vez de esconder o erro.
 *
 * O SDK só é executado na primeira chamada ao Claude: assim o app abre e o modo offline funciona
 * mesmo que o SDK falhe ao carregar num aparelho. Usamos `require` dentro da função (e não
 * `import()`) de propósito: o Metro inclui o SDK no bundle principal passando pela regra do
 * metro.config.js (build CommonJS); chunks de `import()` no modo dev ignorariam essa regra.
 */
import type Anthropic from '@anthropic-ai/sdk';
import type * as z from 'zod/v4';
import type { AIModel } from '@/types';

export const DEFAULT_MODEL: AIModel = 'claude-opus-5-5';

export const MODEL_OPTIONS: Record<AIModel, { label: string; hint: string }> = {
  'claude-opus-5-5': { label: 'Claude Opus 5.5', hint: 'Mais capaz (recomendado)' },
  'claude-haiku-5-5': { label: 'Claude Haiku 5.5', hint: 'Mais rápido e econômico' },
};

/** Por que a resposta não veio do Claude. */
export type FallbackReason = 'sem-chave' | 'sem-internet' | 'chave-invalida' | 'limite' | 'recusa' | 'erro';

export const FALLBACK_LABEL: Record<FallbackReason, string> = {
  'sem-chave': 'Sem chave do Claude configurada',
  'sem-internet': 'Sem conexão com a internet',
  'chave-invalida': 'Chave do Claude inválida',
  limite: 'Limite de uso do Claude atingido',
  recusa: 'O Claude não respondeu a este pedido',
  erro: 'O Claude não respondeu',
};

export class ClaudeUnavailable extends Error {
  constructor(public reason: FallbackReason) {
    super(FALLBACK_LABEL[reason]);
  }
}

type AnthropicSDK = typeof import('@anthropic-ai/sdk');
type ZodHelpers = typeof import('@anthropic-ai/sdk/helpers/beta/zod');

/** Executa o SDK na primeira chamada. Falha ao carregar vira `ClaudeUnavailable('erro')`. */
function loadSdk(): { sdk: AnthropicSDK; zod: ZodHelpers } {
  try {
    /* eslint-disable @typescript-eslint/no-require-imports -- carregamento sob demanda (ver comentário no topo) */
    const sdk = require('@anthropic-ai/sdk') as AnthropicSDK;
    const zod = require('@anthropic-ai/sdk/helpers/beta/zod') as ZodHelpers;
    /* eslint-enable @typescript-eslint/no-require-imports */
    return { sdk, zod };
  } catch (e) {
    console.warn('[ServiFlow IA] não foi possível carregar o SDK da Anthropic:', e);
    throw new ClaudeUnavailable('erro');
  }
}

export async function classifyError(e: unknown): Promise<FallbackReason> {
  if (e instanceof ClaudeUnavailable) return e.reason;
  try {
    const { sdk: SDK } = loadSdk();
    if (e instanceof SDK.AuthenticationError || e instanceof SDK.PermissionDeniedError) return 'chave-invalida';
    if (e instanceof SDK.RateLimitError) return 'limite';
    if (e instanceof SDK.APIConnectionError) return 'sem-internet';
  } catch {
    // SDK indisponível: o erro original não pode ser classificado
  }
  return 'erro';
}

export type Effort = 'low' | 'medium' | 'high';

export interface ClaudeRequest {
  apiKey: string;
  model: AIModel;
  system: string | Anthropic.Beta.BetaTextBlockParam[];
  messages: Anthropic.Beta.BetaMessageParam[];
  effort?: Effort;
}

function clientFor(apiKey: string) {
  const { sdk } = loadSdk();
  return new sdk.default({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 1, timeout: 60_000 });
}

/** Opus tem recuo automático no servidor quando um pedido é recusado; Haiku não tem. */
const fallbackParams = (model: AIModel) =>
  model === 'claude-opus-5-5' ? { betas: ['server-side-fallback-2026-07-01'] as Anthropic.Beta.AnthropicBeta[], fallbacks: 'default' as const } : {};

export async function claudeText({ apiKey, model, system, messages, effort = 'low' }: ClaudeRequest): Promise<string> {
  const client = clientFor(apiKey);
  const res = await client.beta.messages.create({
    model,
    max_tokens: 16000,
    system,
    messages,
    cache_control: { type: 'ephemeral' },
    output_config: { effort },
    ...fallbackParams(model),
  });
  if (res.stop_reason === 'refusal') throw new ClaudeUnavailable('recusa');
  const text = res.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('')
    .trim();
  if (!text) throw new ClaudeUnavailable('erro');
  return text;
}

/** Resposta estruturada validada pelo schema (structured outputs). */
export async function claudeJson<T extends z.ZodType>(schema: T, { apiKey, model, system, messages, effort = 'medium' }: ClaudeRequest): Promise<z.infer<T>> {
  const client = clientFor(apiKey);
  const { betaZodOutputFormat } = loadSdk().zod;
  const res = await client.beta.messages.parse({
    model,
    max_tokens: 16000,
    system,
    messages,
    output_config: { effort, format: betaZodOutputFormat(schema) },
    ...fallbackParams(model),
  });
  if (res.stop_reason === 'refusal') throw new ClaudeUnavailable('recusa');
  if (res.parsed_output == null) throw new ClaudeUnavailable('erro');
  return res.parsed_output as z.infer<T>;
}

export async function testConnection(apiKey: string, model: AIModel) {
  await claudeText({ apiKey, model, system: 'Responda apenas "ok".', messages: [{ role: 'user', content: 'ping' }] });
  return true;
}
