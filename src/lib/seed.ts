import type { AppData, CatalogItem, Client, Expense, Job, Payment, PaymentMethod, Profile, Quote } from '@/types';
import { withPaidAmounts } from './domain';
import { addDays, startOfDay, uid } from './utils';

/** Perfil neutro, usado quando o profissional começa do zero. */
export const blankProfile: Profile = {
  name: '',
  business: '',
  profession: '',
  phone: '',
  notificationsEnabled: true,
  notifyMinutesBefore: 60,
  dailySummaryHour: 7,
  eveningAgendaHour: 19,
  aiModel: 'claude-opus-5-5',
  messageTemplates: {},
};

/** Perfil dos dados de demonstração (apresentação / onboarding). */
export const demoProfile: Profile = {
  ...blankProfile,
  name: 'Tiago Santos',
  business: 'TS Elétrica & Manutenção',
  profession: 'Eletricista',
  phone: '(11) 98888-7777',
  defaultQuoteNotes: 'Garantia de 90 dias para a mão de obra. Materiais não inclusos, salvo quando listados.',
};

export const demoCatalog: CatalogItem[] = [
  { id: 'c1', name: 'Visita técnica / diagnóstico', price: 80, unit: 'un', keywords: ['visita', 'diagnost', 'avaliac', 'orcament'] },
  { id: 'c2', name: 'Instalação de tomada', price: 60, unit: 'un', keywords: ['tomada'] },
  { id: 'c3', name: 'Instalação de interruptor', price: 55, unit: 'un', keywords: ['interruptor'] },
  { id: 'c4', name: 'Troca de disjuntor', price: 120, unit: 'un', keywords: ['disjuntor'] },
  { id: 'c5', name: 'Instalação de chuveiro elétrico', price: 150, unit: 'un', keywords: ['chuveiro', 'resistencia'] },
  { id: 'c6', name: 'Instalação de ventilador de teto', price: 180, unit: 'un', keywords: ['ventilador'] },
  { id: 'c7', name: 'Instalação de luminária / lustre', price: 75, unit: 'un', keywords: ['luminaria', 'lustre', 'lampada', 'spot', 'plafon'] },
  { id: 'c8', name: 'Revisão de quadro elétrico', price: 250, unit: 'un', keywords: ['quadro', 'revisao'] },
  { id: 'c9', name: 'Passagem de fiação', price: 25, unit: 'metro', keywords: ['fiacao', 'fio', 'cabo', 'cabeamento'] },
  { id: 'c10', name: 'Instalação de ar-condicionado (ponto elétrico)', price: 280, unit: 'un', keywords: ['ar-condicionado', 'ar condicionado', 'split'] },
  { id: 'c11', name: 'Aterramento', price: 220, unit: 'un', keywords: ['aterramento', 'terra'] },
  { id: 'c12', name: 'Instalação de câmera / CFTV', price: 140, unit: 'un', keywords: ['camera', 'cftv'] },
];

const at = (dayOffset: number, h: number, m = 0) => {
  const d = addDays(startOfDay(new Date()), dayOffset);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};

export function buildDemoData(): AppData {
  const now = new Date().toISOString();
  const clients: Client[] = [
    { id: 'cl1', name: 'Mariana Alves', phone: '(11) 91234-5678', address: 'Rua das Acácias, 120 - Vila Mariana', notes: 'Prefere atendimento pela manhã. Tem cachorro.', createdAt: at(-170, 9) },
    { id: 'cl2', name: 'Carlos Henrique', phone: '(11) 99876-5432', address: 'Av. Paulista, 1500, ap 82', createdAt: at(-140, 9) },
    { id: 'cl3', name: 'Padaria Pão Dourado', phone: '(11) 3456-7890', whatsapp: '(11) 97654-3210', address: 'Rua Augusta, 900', notes: 'Falar com o Sr. Jorge (gerente). WhatsApp é o celular dele.', createdAt: at(-165, 9) },
    { id: 'cl4', name: 'Fernanda Costa', phone: '(11) 97777-1212', email: 'fernanda.costa@email.com', address: 'Rua Harmonia, 45 - Pinheiros', createdAt: at(-120, 9) },
    { id: 'cl5', name: 'João Pedro Lima', phone: '(11) 96543-2109', address: 'Rua Vergueiro, 2300', createdAt: at(-110, 9) },
    { id: 'cl6', name: 'Condomínio Jardim Azul', phone: '(11) 3322-1100', whatsapp: '(11) 95555-0101', address: 'Rua dos Pinheiros, 77', notes: 'Síndica: Dona Lúcia. Liberar acesso na portaria.', createdAt: at(-145, 9) },
  ];

  const payments: Payment[] = [];
  const pay = (job: Job, amount: number, method: PaymentMethod, date: string) =>
    payments.push({ id: uid(), jobId: job.id, clientId: job.clientId, amount, method, date, createdAt: date });

  const job = (j: Partial<Job> & Pick<Job, 'clientId' | 'title' | 'date' | 'price' | 'status'>): Job => ({
    id: uid(),
    durationMin: 60,
    paidAmount: 0,
    photosBefore: [],
    photosAfter: [],
    createdAt: now,
    ...j,
  });

  const done = (off: number, clientId: string, title: string, price: number, extra: Partial<Job> = {}) =>
    job({ clientId, title, date: at(off, 10), price, status: 'concluido', completedAt: at(off, 12), ...extra });

  // histórico dos últimos meses (todos pagos)
  const history: [number, string, string, number, PaymentMethod][] = [
    [-160, 'cl3', 'Troca de luminárias do salão', 450, 'transferencia'],
    [-150, 'cl1', 'Instalação de tomadas', 180, 'pix'],
    [-138, 'cl6', 'Revisão de quadro elétrico', 250, 'transferencia'],
    [-125, 'cl2', 'Instalação de chuveiro elétrico', 150, 'dinheiro'],
    [-118, 'cl4', 'Instalação de ventilador de teto', 360, 'pix'],
    [-104, 'cl5', 'Passagem de fiação', 300, 'pix'],
    [-96, 'cl6', 'Aterramento do portão', 220, 'transferencia'],
    [-88, 'cl3', 'Troca de disjuntores', 480, 'pix'],
    [-75, 'cl1', 'Instalação de luminárias', 225, 'cartao'],
    [-68, 'cl4', 'Instalação de interruptores', 165, 'pix'],
    [-60, 'cl2', 'Visita técnica - curto-circuito', 80, 'dinheiro'],
    [-52, 'cl6', 'Instalação de câmeras', 560, 'transferencia'],
    [-46, 'cl5', 'Instalação de chuveiro elétrico', 150, 'pix'],
  ];
  const jobs: Job[] = history.map(([off, clientId, title, price, method]) => {
    const j = done(off, clientId, title, price);
    pay(j, price, method, at(off, 12));
    return j;
  });

  // recentes
  const chuveiro = done(-34, 'cl1', 'Troca de chuveiro elétrico', 150, {
    summary: '• Substituído chuveiro queimado por modelo 7500W.\n• Fiação e disjuntor do circuito verificados, ambos adequados.',
    summarySource: 'local',
  });
  pay(chuveiro, 150, 'pix', at(-34, 11));
  const quadro = done(-27, 'cl3', 'Revisão de quadro elétrico', 370, { durationMin: 180, completedAt: at(-27, 17) });
  pay(quadro, 370, 'transferencia', at(-25, 10));
  const ventilador = done(-20, 'cl2', 'Instalação de ventilador de teto', 180, { durationMin: 120 });
  pay(ventilador, 180, 'dinheiro', at(-20, 12));
  const tomadas = done(-12, 'cl4', 'Instalação de 4 tomadas na cozinha', 240, {
    durationMin: 120,
    date: at(-12, 8, 30),
    completedAt: at(-12, 10, 30),
    notes: 'Cliente pagou 50% e o restante fica para o fim do mês.',
    materials: '4 tomadas 20A, 6 m de cabo 2,5 mm²',
  });
  pay(tomadas, 120, 'pix', at(-12, 11));
  const hall = done(-6, 'cl6', 'Troca de disjuntores do hall', 360, { durationMin: 120, date: at(-6, 9), completedAt: at(-6, 11) });
  const leds = done(-3, 'cl5', 'Instalação de luminárias LED', 225, { durationMin: 90, date: at(-3, 15), completedAt: at(-3, 16, 30) });
  pay(leds, 225, 'cartao', at(-3, 17));
  const interruptores = done(-1, 'cl1', 'Instalação de interruptores', 110, { date: at(-1, 10), completedAt: at(-1, 11) });
  const visita = job({
    clientId: 'cl2', title: 'Visita técnica - disjuntor desarmando', description: 'Disjuntor do banheiro desarma quando liga o chuveiro.',
    date: at(0, 9), price: 80, status: 'concluido', startedAt: at(0, 9), completedAt: at(0, 10),
  });
  pay(visita, 80, 'pix', at(0, 10));

  jobs.push(
    chuveiro, quadro, ventilador, tomadas, hall, leds, interruptores, visita,
    // ficou para trás: agendado ontem e não foi iniciado (aparece como atrasado)
    job({ clientId: 'cl5', title: 'Troca de tomada queimada', date: at(-1, 16), durationMin: 30, price: 60, status: 'agendado' }),
    // hoje e próximos
    job({ clientId: 'cl3', title: 'Instalação de ponto para ar-condicionado', date: at(0, 14), durationMin: 180, price: 280, status: 'agendado', description: 'Ponto 220V dedicado para split de 12.000 BTUs no salão.', materials: 'Disjuntor 20A, 15 m de cabo 4 mm², canaleta' }),
    job({ clientId: 'cl4', title: 'Passagem de fiação - 20 metros', date: at(0, 17, 30), durationMin: 120, price: 500, status: 'agendado' }),
    job({ clientId: 'cl6', title: 'Aterramento da casa de máquinas', date: at(1, 8), durationMin: 240, price: 440, status: 'agendado' }),
    job({ clientId: 'cl5', title: 'Instalação de câmeras de segurança', date: at(2, 13), durationMin: 180, price: 420, status: 'agendado', description: '3 câmeras externas + DVR.' }),
    job({ clientId: 'cl1', title: 'Revisão geral da instalação', date: at(4, 9, 30), durationMin: 120, price: 250, status: 'agendado' }),
  );

  const cameraJob = jobs.find((j) => j.title === 'Instalação de câmeras de segurança')!;
  const quotes: Quote[] = [
    {
      id: uid(), number: 1, clientId: 'cl5', title: 'Instalação de câmeras de segurança', status: 'aprovado', discount: 0, validDays: 15,
      createdAt: at(-8, 10), sentAt: at(-8, 10), respondedAt: at(-7, 9), jobId: cameraJob.id, paymentTerms: '50% na aprovação e 50% na conclusão',
      items: [{ id: uid(), description: 'Instalação de câmera / CFTV', qty: 3, unitPrice: 140 }],
    },
    {
      id: uid(), number: 2, clientId: 'cl2', title: 'Reforma elétrica do banheiro', status: 'enviado', discount: 30, validDays: 10,
      createdAt: at(-8, 16), sentAt: at(-8, 16), paymentTerms: 'À vista no Pix ou em até 3x no cartão',
      items: [
        { id: uid(), description: 'Instalação de chuveiro elétrico', qty: 1, unitPrice: 150 },
        { id: uid(), description: 'Troca de disjuntor', qty: 1, unitPrice: 120 },
        { id: uid(), description: 'Passagem de fiação', qty: 8, unitPrice: 25 },
      ],
    },
    {
      id: uid(), number: 3, clientId: 'cl6', title: 'Iluminação da garagem', status: 'rascunho', discount: 0, validDays: 15, createdAt: at(-1, 18),
      items: [
        { id: uid(), description: 'Instalação de luminária / lustre', qty: 12, unitPrice: 75 },
        { id: uid(), description: 'Instalação de interruptor', qty: 3, unitPrice: 55 },
      ],
    },
  ];
  cameraJob.quoteId = quotes[0].id;

  const expenses: Expense[] = [
    { id: uid(), description: 'Cabos e disjuntores (estoque)', category: 'material', amount: 186.4, date: at(-15, 9), createdAt: now },
    { id: uid(), description: 'Combustível da semana', category: 'combustivel', amount: 150, date: at(-9, 18), createdAt: now },
    { id: uid(), description: 'Broca e fita isolante', category: 'ferramentas', amount: 64.9, date: at(-4, 12), createdAt: now },
    { id: uid(), description: 'Combustível da semana', category: 'combustivel', amount: 140, date: at(-38, 18), createdAt: now },
    { id: uid(), description: 'Material elétrico', category: 'material', amount: 320, date: at(-44, 10), createdAt: now },
  ];

  return {
    clients,
    jobs: withPaidAmounts(jobs, payments),
    quotes,
    payments,
    expenses,
    catalog: demoCatalog,
    profile: demoProfile,
    quoteSeq: 3,
  };
}

export function emptyData(profile: Profile = blankProfile): AppData {
  return { clients: [], jobs: [], quotes: [], payments: [], expenses: [], catalog: [], profile, quoteSeq: 0 };
}
