/**
 * Modelo de dados do ServiFlow (schema v2).
 *
 * Regras importantes:
 * - `Payment` é a fonte da verdade do que foi recebido. `Job.paidAmount` é um valor derivado
 *   (soma dos pagamentos do serviço) mantido exclusivamente pelo store — nunca escreva nele direto.
 * - "Expirado" não é gravado no orçamento: é calculado a partir de `createdAt + validDays`.
 */

export type JobStatus = 'agendado' | 'a_caminho' | 'andamento' | 'aguardando' | 'concluido' | 'cancelado';
export type PaymentStatus = 'pendente' | 'parcial' | 'pago';
export type PaymentMethod = 'pix' | 'dinheiro' | 'cartao' | 'transferencia';
export type QuoteStatus = 'rascunho' | 'enviado' | 'aprovado' | 'recusado';
/** Status exibido: inclui "expirado", que é derivado da validade. */
export type QuoteDisplayStatus = QuoteStatus | 'expirado';
export type ExpenseCategory = 'material' | 'combustivel' | 'ferramentas' | 'alimentacao' | 'impostos' | 'outros';
export type PhotoKind = 'antes' | 'depois';

export interface Client {
  id: string;
  name: string;
  phone: string;
  /** WhatsApp, quando diferente do telefone. Vazio = usa o telefone. */
  whatsapp?: string;
  email?: string;
  address?: string;
  lat?: number;
  lng?: number;
  notes?: string;
  createdAt: string;
}

export interface Job {
  id: string;
  clientId: string;
  title: string;
  description?: string;
  /** ISO date of the appointment */
  date: string;
  durationMin: number;
  status: JobStatus;
  price: number;
  /** Derivado: soma dos `Payment` deste serviço. Mantido pelo store. */
  paidAmount: number;
  photosBefore: string[];
  photosAfter: string[];
  /** Materiais utilizados / necessários (texto livre). */
  materials?: string;
  notes?: string;
  summary?: string;
  summarySource?: 'claude' | 'local';
  quoteId?: string;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
}

export interface Payment {
  id: string;
  jobId: string;
  clientId: string;
  amount: number;
  method: PaymentMethod;
  /** Data em que o dinheiro entrou (ISO). */
  date: string;
  notes?: string;
  createdAt: string;
}

export interface Expense {
  id: string;
  description: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  notes?: string;
  jobId?: string;
  createdAt: string;
}

export interface QuoteItem {
  id: string;
  description: string;
  qty: number;
  unitPrice: number;
}

export interface Quote {
  id: string;
  number: number;
  clientId: string;
  title: string;
  description?: string;
  items: QuoteItem[];
  discount: number;
  status: QuoteStatus;
  notes?: string;
  paymentTerms?: string;
  validDays: number;
  createdAt: string;
  sentAt?: string;
  respondedAt?: string;
  jobId?: string;
}

export interface CatalogItem {
  id: string;
  name: string;
  price: number;
  unit: string;
  /** word stems used to recognise this service in free text */
  keywords: string[];
}

export type MessageType =
  | 'confirmacao'
  | 'lembrete'
  | 'orcamento'
  | 'orcamento_aprovado'
  | 'concluido'
  | 'cobranca'
  | 'agradecimento'
  | 'avaliacao'
  | 'manutencao';

/** Modelos do Claude oferecidos em Ajustes (a chave é do próprio profissional). */
export type AIModel = 'claude-opus-5-5' | 'claude-haiku-5-5';

export interface Profile {
  name: string;
  business: string;
  profession: string;
  phone: string;
  /** Chave Pix exibida nas cobranças (se vazia, usa o telefone). */
  pixKey?: string;
  /** Condições padrão sugeridas em novos orçamentos. */
  defaultQuoteNotes?: string;
  notificationsEnabled: boolean;
  notifyMinutesBefore: number;
  /** Hora do resumo diário da agenda (0–23) ou null para desligar. */
  dailySummaryHour: number | null;
  /** Modelo do Claude usado quando há chave de API. */
  aiModel: AIModel;
  /** Modelos de mensagem personalizados (sobrescrevem os padrões). */
  messageTemplates: Partial<Record<MessageType, string>>;
  /** Hora (na véspera) em que o prestador recebe a agenda de amanhã, ou null para desligar. */
  eveningAgendaHour: number | null;
  /** URL do Webhook do n8n que recebe os serviços (opcional) */
  webhookUrl?: string;
}

export interface AppData {
  clients: Client[];
  jobs: Job[];
  quotes: Quote[];
  payments: Payment[];
  expenses: Expense[];
  catalog: CatalogItem[];
  profile: Profile;
  quoteSeq: number;
}
