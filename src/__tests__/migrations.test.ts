import { describe, expect, it } from '@jest/globals';
import { buildBackup, migrateV1, parseBackup, sanitize } from '@/lib/storage/migrations';

const v1 = {
  clients: [{ id: 'c1', name: 'Mariana', phone: '(11) 91234-5678', createdAt: '2026-01-01T00:00:00.000Z' }],
  jobs: [
    {
      id: 'j1', clientId: 'c1', title: 'Tomadas', date: '2026-10-10T13:00:00.000Z', durationMin: 60, status: 'concluido', price: 240,
      paidAmount: 120, paymentMethod: 'cartao', paidAt: '2026-10-12T13:00:00.000Z', photosBefore: [], photosAfter: [], notificationId: 'n1', createdAt: '2026-10-01T00:00:00.000Z',
    },
    { id: 'j2', clientId: 'c1', title: 'Visita', date: '2026-11-10T13:00:00.000Z', durationMin: 60, status: 'agendado', price: 80, paidAmount: 0, photosBefore: [], photosAfter: [], createdAt: '2026-10-01T00:00:00.000Z' },
  ],
  quotes: [{ id: 'q1', number: 7, clientId: 'c1', title: 'Q', items: [], discount: 0, status: 'rascunho', validDays: 15, createdAt: '2026-10-01T00:00:00.000Z' }],
  catalog: [{ id: 'k1', name: 'Tomada', price: 60, unit: 'un', keywords: ['tomada'] }],
  profile: { name: 'Tiago', business: 'TS', profession: 'Eletricista', phone: '11', apiKey: '  sk-ant-123  ', notifyMinutesBefore: 30 },
  quoteSeq: 3,
};

describe('migração v1 → v2', () => {
  it('transforma o valor pago em lançamento, preservando data e forma de pagamento', () => {
    const { data } = migrateV1(v1);
    expect(data.payments).toHaveLength(1);
    expect(data.payments[0]).toMatchObject({ jobId: 'j1', clientId: 'c1', amount: 120, method: 'cartao', date: '2026-10-12T13:00:00.000Z' });
    expect(data.jobs.find((j) => j.id === 'j1')!.paidAmount).toBe(120);
    expect(data.jobs[0]).not.toHaveProperty('paidAt');
    expect(data.jobs[0]).not.toHaveProperty('notificationId');
  });

  it('tira a chave da API dos dados (vai para o armazenamento seguro)', () => {
    const { data, apiKey } = migrateV1(v1);
    expect(apiKey).toBe('sk-ant-123');
    expect(JSON.stringify(data)).not.toContain('sk-ant');
  });

  it('preenche campos novos com padrões neutros, sem misturar dados de demonstração', () => {
    const { data } = migrateV1(v1);
    expect(data.clients.map((c) => c.id)).toEqual(['c1']);
    expect(data.expenses).toEqual([]);
    expect(data.profile).toMatchObject({ name: 'Tiago', notifyMinutesBefore: 30, notificationsEnabled: true, aiModel: 'claude-opus-5-5', messageTemplates: {} });
    expect(data.quoteSeq).toBe(7); // nunca reutiliza um número já emitido
  });

  it('descarta registros quebrados em vez de travar o app', () => {
    const data = sanitize({ clients: [{ id: 'x' }, null], jobs: [{ id: 'j' }], payments: [{ id: 'p', jobId: 'j', amount: -5 }] });
    expect(data.clients).toEqual([]);
    expect(data.jobs).toEqual([]);
    expect(data.payments).toEqual([]);
  });
});

describe('backup', () => {
  it('ida e volta mantém os dados', () => {
    const { data } = migrateV1(v1);
    const restored = parseBackup(JSON.stringify(buildBackup(data)));
    expect(restored).toEqual(data);
  });

  it('aceita o formato bruto da v1 e recusa arquivos estranhos', () => {
    expect(parseBackup(JSON.stringify(v1)).payments).toHaveLength(1);
    expect(() => parseBackup('{ nada')).toThrow(/JSON inválido/);
    expect(() => parseBackup('{"foo": 1}')).toThrow(/não parece/);
  });
});
