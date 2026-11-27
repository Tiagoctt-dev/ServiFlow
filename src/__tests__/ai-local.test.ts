/**
 * Motor local (offline) e assistente: respostas vêm dos dados reais e nunca inventam preço.
 */
import { describe, expect, it } from '@jest/globals';
import { answerLocally } from '@/lib/ai/assistant';
import { localSummary, parseServiceDescription, suggestPrice } from '@/lib/ai/local';
import { renderTemplate } from '@/lib/ai/templates';
import { buildDemoData } from '@/lib/seed';

const data = buildDemoData();

describe('orçamento a partir da fala', () => {
  it('entende o exemplo do enunciado com quantidades, preços do catálogo e cliente', () => {
    const r = parseServiceDescription('Instalar três tomadas, trocar o disjuntor do chuveiro e passar 12 metros de fio para a Mariana.', data);
    expect(r.clientId).toBe('cl1');
    expect(r.items.map((i) => [i.description, i.qty, i.unitPrice, i.priceSource])).toEqual([
      ['Instalação de tomada', 3, 60, 'catalogo'],
      ['Troca de disjuntor', 1, 120, 'catalogo'],
      ['Passagem de fiação', 12, 25, 'catalogo'],
    ]);
  });

  it('não inventa preço para o que não está no catálogo nem no histórico', () => {
    const r = parseServiceDescription('consertar o portão da garagem', data);
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({ unitPrice: 0, priceSource: 'definir' });
  });

  it('usa o histórico quando o serviço já foi feito antes', () => {
    const r = parseServiceDescription('revisão geral do quadro elétrico', { ...data, catalog: [] });
    expect(r.items[0].priceSource).toBe('historico');
    expect(r.items[0].unitPrice).toBeGreaterThan(0);
  });
});

describe('sugestão de valor', () => {
  it('explica a base da sugestão', () => {
    const s = suggestPrice('instalar 2 tomadas', data)!;
    expect(s.suggested).toBeGreaterThan(0);
    expect(s.reasons.some((r) => r.startsWith('Catálogo'))).toBe(true);
  });
  it('sem base, não sugere nada', () => {
    expect(suggestPrice('pintura de fachada', { catalog: [], jobs: [] })).toBeNull();
  });
});

describe('resumo local', () => {
  it('usa apenas fatos registrados', () => {
    const job = data.jobs.find((j) => j.status === 'concluido' && j.paidAmount === 0)!;
    const text = localSummary(job, data.clients.find((c) => c.id === job.clientId), []);
    expect(text).toContain(job.title);
    expect(text).toContain('nenhum valor recebido');
    expect(text).not.toMatch(/testado|garantia/i);
  });
});

describe('assistente (respostas calculadas dos dados)', () => {
  it('quem está me devendo', () => {
    const a = answerLocally('Quem está me devendo?', data)!;
    expect(a.text).toContain('3 clientes devem R$ 590,00');
    expect(a.text).toContain('Condomínio Jardim Azul: R$ 360,00');
  });

  it('quanto cobrei da Mariana na última instalação', () => {
    const a = answerLocally('Quanto cobrei da Mariana na última instalação?', data)!;
    expect(a.text).toContain('Instalação de interruptores');
    expect(a.text).toContain('R$ 110,00');
  });

  it('faturamento do mês separa faturado e recebido', () => {
    const a = answerLocally('Quanto faturei este mês?', data)!;
    expect(a.text).toMatch(/Faturado: R\$/);
    expect(a.text).toMatch(/Recebido: R\$/);
    expect(a.text).toMatch(/Lucro estimado/);
  });

  it('orçamentos ainda não aprovados', () => {
    const a = answerLocally('Quais orçamentos ainda não foram aprovados?', data)!;
    expect(a.text).toContain('#2');
    expect(a.text).toContain('#3');
    expect(a.text).not.toContain('#1 ');
  });

  it('cria rascunho de orçamento e leva ao formulário já preenchido', () => {
    const a = answerLocally('Crie um orçamento para trocar 2 tomadas e instalar um chuveiro para a Fernanda', data)!;
    expect(a.text).toContain('Fernanda Costa');
    expect(a.text).toContain('2× Instalação de tomada — R$ 120,00');
    expect(String(a.actions[0].href)).toContain('clientId=cl4');
  });

  it('pergunta desconhecida não recebe resposta inventada', () => {
    expect(answerLocally('qual a capital da França?', data)).toBeNull();
  });
});

describe('modelos de mensagem', () => {
  it('troca as variáveis conhecidas e mantém as desconhecidas visíveis', () => {
    expect(renderTemplate('Olá, {primeiro_nome}! Valor: {valor} {xyz}', { primeiro_nome: 'Ana', valor: 'R$ 10,00' })).toBe('Olá, Ana! Valor: R$ 10,00 {xyz}');
  });
});
