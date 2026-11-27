/**
 * Motor local (offline) — regras transparentes, sem simular IA.
 *
 * Interpreta a descrição do serviço comparando palavras com o catálogo e o histórico do próprio
 * profissional. Quando não encontra referência de preço, NÃO inventa: marca o item como
 * "preço a definir" (valor 0) para o profissional preencher.
 */
import type { AppData, CatalogItem, Client, Job, Payment } from '@/types';
import { byDateDesc, paymentStatus } from '../domain';
import { PAYMENT_METHODS, PAYMENT_STATUS } from '../constants';
import { cap, fmtDate, fmtDuration, fmtTime, money, normalize, uid } from '../utils';

/* ---------------- tokenização ---------------- */

const NUMBER_WORDS: Record<string, number> = {
  um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10,
  onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, vinte: 20, trinta: 30,
  quarenta: 40, cinquenta: 50, cem: 100,
};

const STOPWORDS = new Set([
  'para', 'pra', 'com', 'sem', 'uma', 'umas', 'uns', 'dos', 'das', 'nos', 'nas', 'que', 'por', 'pelo', 'pela', 'mais', 'tambem',
  'fazer', 'instalar', 'instalacao', 'trocar', 'troca', 'colocar', 'servico', 'casa', 'preciso', 'precisa', 'cliente',
]);

export const tokenize = (text: string) => normalize(text).replace(/[^a-z0-9\-\s]/g, ' ').split(/\s+/).filter(Boolean);

/** Palavras com significado, sem plural ("tomadas" → "tomada"), para comparar títulos de serviços. */
export const keywordsOf = (text: string) =>
  tokenize(text)
    .filter((w) => w.length > 3 && !STOPWORDS.has(w) && !/^\d+$/.test(w))
    .map((w) => (w.length > 5 ? w.replace(/(oes|aes|es|s)$/, (m) => (m === 'oes' || m === 'aes' ? 'ao' : '')) : w.replace(/s$/, '')));

function numberAt(token: string | undefined): number | undefined {
  if (!token) return undefined;
  if (/^\d+([.,]\d+)?$/.test(token)) return parseFloat(token.replace(',', '.'));
  return NUMBER_WORDS[token];
}

/* ---------------- catálogo ---------------- */

export interface CatalogMatch {
  item: CatalogItem;
  qty: number;
  position: number;
}

function qtyBefore(tokens: string[], idx: number, item: CatalogItem): number {
  // "20 metros de fio", "3 tomadas", "duas tomadas"
  if (item.unit === 'metro') {
    for (let i = 0; i < tokens.length - 1; i++) {
      const n = numberAt(tokens[i]);
      if (n && /^(m|metro|metros|mts)$/.test(tokens[i + 1])) return n;
    }
  }
  for (let back = 1; back <= 3; back++) {
    const n = numberAt(tokens[idx - back]);
    if (n) return n;
  }
  return 1;
}

export function matchCatalog(text: string, catalog: CatalogItem[]): CatalogMatch[] {
  const tokens = tokenize(text);
  const joined = tokens.join(' ');
  const matches: CatalogMatch[] = [];
  for (const item of catalog) {
    let best: CatalogMatch | null = null;
    for (const kw of item.keywords) {
      const kwNorm = normalize(kw);
      if (kwNorm.includes(' ') || kwNorm.includes('-')) {
        const pos = joined.indexOf(kwNorm.replace('-', ' '));
        const p = pos >= 0 ? pos : joined.indexOf(kwNorm);
        if (p >= 0) {
          const idx = joined.slice(0, p).split(' ').filter(Boolean).length;
          best = best ?? { item, qty: qtyBefore(tokens, idx, item), position: idx };
        }
        continue;
      }
      const idx = tokens.findIndex((t) => t.startsWith(kwNorm));
      if (idx >= 0 && (!best || idx < best.position)) best = { item, qty: qtyBefore(tokens, idx, item), position: idx };
    }
    if (best) matches.push(best);
  }
  // "visita"/"orçamento" só conta quando é o único item ou foi pedido explicitamente
  let filtered = matches.length > 1 ? matches.filter((m) => !(m.item.keywords.includes('orcament') && !/visita|diagnost/.test(joined))) : matches;
  // "disjuntor do chuveiro": "chuveiro" complementa o item anterior, não é um novo serviço
  const CONNECTORS = new Set(['do', 'da', 'de', 'dos', 'das', 'no', 'na', 'nos', 'nas']);
  filtered = filtered.filter((m) => !(CONNECTORS.has(tokens[m.position - 1] ?? '') && filtered.some((o) => o !== m && o.position === m.position - 2)));
  return filtered.sort((a, b) => a.position - b.position);
}

/* ---------------- histórico ---------------- */

/**
 * Serviços já realizados com título parecido, do mais parecido/recente para o menos.
 * `minScore` = quantas palavras precisam coincidir.
 */
export function similarJobs(text: string, jobs: Job[], excludeJobId?: string, limit = 3, minScore = 1) {
  const words = new Set(keywordsOf(text));
  if (!words.size) return [];
  return jobs
    .filter((j) => j.id !== excludeJobId && j.price > 0 && j.status === 'concluido')
    .map((job) => ({ job, score: new Set(keywordsOf(job.title).filter((w) => words.has(w))).size }))
    .filter((s) => s.score >= minScore)
    .sort((a, b) => b.score - a.score || byDateDesc(a.job, b.job))
    .slice(0, limit);
}

/* ---------------- clientes ---------------- */

/** Procura um cliente citado no texto (nome completo tem prioridade sobre o primeiro nome). */
export function findClientInText(text: string, clients: Client[]): Client | undefined {
  const t = ` ${tokenize(text).join(' ')} `;
  let best: { client: Client; score: number } | undefined;
  for (const c of clients) {
    const parts = tokenize(c.name);
    const full = parts.join(' ');
    let score = 0;
    if (full.length > 2 && t.includes(` ${full} `)) score = 100 + full.length;
    else if (parts[0] && parts[0].length > 2 && t.includes(` ${parts[0]} `)) score = parts[0].length;
    if (score && (!best || score > best.score)) best = { client: c, score };
  }
  return best?.client;
}

/* ---------------- 1. descrição → itens de orçamento ---------------- */

export type PriceSource = 'catalogo' | 'historico' | 'definir';

export interface ParsedItem {
  id: string;
  description: string;
  qty: number;
  unitPrice: number;
  priceSource: PriceSource;
  /** De onde veio o preço (ex.: item do catálogo ou serviço anterior). */
  reference?: string;
}

export interface ParsedDescription {
  title: string;
  items: ParsedItem[];
  clientId?: string;
  notes: string;
}

/** Divide "instalar 3 tomadas, trocar o disjuntor e passar fio" em trechos (vírgula, ";" ou " e "). */
export function splitClauses(text: string) {
  return text
    .split(/[;]|[,.](?!\d)|\s+e\s+|\s+mais\s+|\s+tamb[eé]m\s+/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 1);
}

/** Remove "para a Mariana", "na casa do Carlos"… do trecho. `normalize` preserva o tamanho do texto. */
function stripClientMention(clause: string, client: Client | undefined) {
  if (!client) return clause;
  const first = tokenize(client.name)[0];
  if (!first) return clause;
  const norm = normalize(clause);
  const re = new RegExp(`\\s*(?:\\b(?:para|pra|pro|da|do|de|na|no|com)\\s+)?(?:(?:a|o)\\s+)?(?:casa\\s+d[aoe]\\s+)?\\b${first}\\b.*$`);
  const m = norm.match(re);
  if (!m || m.index === undefined) return clause;
  const before = clause.slice(0, m.index).trim();
  if (before) return before;
  // O nome abre o trecho ("Mariana quer 2 tomadas"): remove só o nome.
  const at = norm.search(new RegExp(`\\b${first}\\b`));
  return `${clause.slice(0, at)}${clause.slice(at + first.length)}`.trim();
}

const leadingQty = (clause: string) => {
  const tokens = tokenize(clause);
  for (let i = 0; i < Math.min(3, tokens.length); i++) {
    const n = numberAt(tokens[i]);
    if (n) return n;
  }
  return 1;
};

export function parseServiceDescription(description: string, data: Pick<AppData, 'catalog' | 'jobs' | 'clients' | 'profile'>): ParsedDescription {
  const client = findClientInText(description, data.clients);
  const items: ParsedItem[] = [];
  for (const raw of splitClauses(description)) {
    const clause = stripClientMention(raw, client);
    if (!clause) continue;
    const matches = matchCatalog(clause, data.catalog);
    if (matches.length) {
      for (const m of matches) {
        items.push({
          id: uid(), description: m.item.name, qty: m.qty, unitPrice: m.item.price, priceSource: 'catalogo',
          reference: `Catálogo: ${money(m.item.price)}${m.item.unit !== 'un' ? ` por ${m.item.unit}` : ''}`,
        });
      }
      continue;
    }
    // Para usar o preço de um serviço anterior, exige pelo menos 2 palavras em comum (ou todas, se houver só 1).
    const [similar] = similarJobs(clause, data.jobs, undefined, 1, Math.min(2, keywordsOf(clause).length));
    if (similar && keywordsOf(clause).length) {
      items.push({
        id: uid(), description: cap(clause), qty: leadingQty(clause), unitPrice: similar.job.price, priceSource: 'historico',
        reference: `Histórico: "${similar.job.title}" (${fmtDate(similar.job.date)})`,
      });
      continue;
    }
    if (keywordsOf(clause).length) {
      items.push({ id: uid(), description: cap(clause), qty: leadingQty(clause), unitPrice: 0, priceSource: 'definir' });
    }
  }
  const title = !items.length
    ? cap(description.trim()).slice(0, 80)
    : items.length === 1
      ? items[0].description
      : `${items[0].description} e mais ${items.length - 1} ${items.length - 1 === 1 ? 'item' : 'itens'}`;
  return { title, items, clientId: client?.id, notes: data.profile.defaultQuoteNotes ?? '' };
}

/* ---------------- 2. sugestão de valor ---------------- */

export interface PriceSuggestion {
  suggested: number;
  min: number;
  max: number;
  reasons: string[];
}

export function suggestPrice(text: string, data: Pick<AppData, 'catalog' | 'jobs'>, opts: { excludeJobId?: string; durationMin?: number } = {}): PriceSuggestion | null {
  if (!text.trim()) return null;
  const reasons: string[] = [];
  const prices: number[] = [];

  const matches = matchCatalog(text, data.catalog);
  let catalogTotal = 0;
  for (const m of matches) {
    catalogTotal += m.item.price * m.qty;
    reasons.push(`Catálogo: ${m.qty > 1 ? `${m.qty}× ` : ''}${m.item.name} (${money(m.item.price)}${m.item.unit !== 'un' ? `/${m.item.unit}` : ''})`);
  }
  if (catalogTotal > 0) prices.push(catalogTotal);

  const hourly = data.catalog.find((c) => c.unit === 'hora');
  if (hourly && opts.durationMin) {
    const value = (hourly.price * opts.durationMin) / 60;
    prices.push(value);
    reasons.push(`Tempo estimado: ${fmtDuration(opts.durationMin)} × ${money(hourly.price)}/hora`);
  }

  for (const s of similarJobs(text, data.jobs, opts.excludeJobId)) {
    prices.push(s.job.price);
    reasons.push(`Histórico: "${s.job.title}" em ${fmtDate(s.job.date)} por ${money(s.job.price)}`);
  }

  if (!prices.length) return null;
  const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
  const round5 = (n: number) => Math.round(n / 5) * 5;
  return { suggested: round5(avg), min: round5(Math.min(...prices) * 0.9), max: round5(Math.max(...prices) * 1.1), reasons };
}

/* ---------------- 3. resumo do atendimento ---------------- */

/** Fatos do atendimento em texto (base para o resumo local e para o Claude). */
export function jobFacts(job: Job, client: Client | undefined, payments: Payment[]) {
  const pay = PAYMENT_STATUS[paymentStatus(job)].label.toLowerCase();
  return [
    `Cliente: ${client?.name ?? '—'}`,
    client?.address ? `Endereço: ${client.address}` : '',
    `Serviço: ${job.title}`,
    job.description ? `Descrição/problema relatado: ${job.description}` : '',
    `Data: ${fmtDate(job.date)} às ${fmtTime(job.date)} (duração prevista ${fmtDuration(job.durationMin)})`,
    job.startedAt ? `Início: ${fmtDate(job.startedAt)} às ${fmtTime(job.startedAt)}` : '',
    job.completedAt ? `Conclusão: ${fmtDate(job.completedAt)} às ${fmtTime(job.completedAt)}` : '',
    `Status: ${job.status}`,
    job.materials ? `Materiais: ${job.materials}` : '',
    `Fotos: ${job.photosBefore.length} antes, ${job.photosAfter.length} depois`,
    `Valor: ${money(job.price)} — pago ${money(job.paidAmount)} (${pay})`,
    ...payments.map((p) => `Pagamento: ${money(p.amount)} via ${PAYMENT_METHODS[p.method].label} em ${fmtDate(p.date)}`),
    job.notes ? `Anotações do profissional: ${job.notes}` : '',
  ].filter(Boolean);
}

/** Resumo montado só com os fatos registrados — nada é acrescentado. */
export function localSummary(job: Job, client: Client | undefined, payments: Payment[]) {
  const lines = [
    `• ${job.title} para ${client?.name ?? 'cliente'} em ${fmtDate(job.date)}, às ${fmtTime(job.date)}.`,
    job.description ? `• Situação relatada: ${job.description}` : '',
    job.materials ? `• Materiais: ${job.materials}` : '',
    job.notes ? `• Observações: ${job.notes}` : '',
    job.photosBefore.length || job.photosAfter.length
      ? `• Registro fotográfico: ${job.photosBefore.length} foto(s) do antes e ${job.photosAfter.length} do depois.`
      : '',
    `• Valor de ${money(job.price)}; ${
      payments.length
        ? `recebido ${money(job.paidAmount)} (${payments.map((p) => `${PAYMENT_METHODS[p.method].label} em ${fmtDate(p.date)}`).join(', ')})`
        : 'nenhum valor recebido ainda'
    }.`,
    job.status === 'concluido' && job.completedAt ? `• Concluído em ${fmtDate(job.completedAt)} às ${fmtTime(job.completedAt)}.` : '',
  ];
  return lines.filter(Boolean).join('\n');
}
