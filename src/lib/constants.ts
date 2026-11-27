import type { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';
import type { ExpenseCategory, JobStatus, MessageType, PaymentMethod, PaymentStatus, QuoteDisplayStatus } from '@/types';

export type IconName = keyof typeof Ionicons.glyphMap;
type Meta = { label: string; color: string; bg: string; icon: IconName };

export const JOB_STATUS: Record<JobStatus, Meta> = {
  agendado: { label: 'Agendado', color: colors.primary, bg: colors.primarySoft, icon: 'calendar-outline' },
  a_caminho: { label: 'A caminho', color: colors.info, bg: colors.infoSoft, icon: 'car-outline' },
  andamento: { label: 'Em andamento', color: colors.warning, bg: colors.warningSoft, icon: 'construct-outline' },
  aguardando: { label: 'Aguardando material', color: colors.ai, bg: colors.aiSoft, icon: 'hourglass-outline' },
  concluido: { label: 'Concluído', color: colors.success, bg: colors.successSoft, icon: 'checkmark-circle-outline' },
  cancelado: { label: 'Cancelado', color: colors.textMuted, bg: colors.neutralSoft, icon: 'close-circle-outline' },
};

export const OVERDUE_META: Meta = { label: 'Atrasado', color: colors.danger, bg: colors.dangerSoft, icon: 'alert-circle-outline' };

export const PAYMENT_STATUS: Record<PaymentStatus, Meta> = {
  pendente: { label: 'A receber', color: colors.danger, bg: colors.dangerSoft, icon: 'time-outline' },
  parcial: { label: 'Parcial', color: colors.warning, bg: colors.warningSoft, icon: 'pie-chart-outline' },
  pago: { label: 'Pago', color: colors.success, bg: colors.successSoft, icon: 'checkmark-done-outline' },
};

export const QUOTE_STATUS: Record<QuoteDisplayStatus, Meta> = {
  rascunho: { label: 'Rascunho', color: colors.textMuted, bg: colors.neutralSoft, icon: 'create-outline' },
  enviado: { label: 'Enviado', color: colors.info, bg: colors.infoSoft, icon: 'paper-plane-outline' },
  aprovado: { label: 'Aprovado', color: colors.success, bg: colors.successSoft, icon: 'thumbs-up-outline' },
  recusado: { label: 'Recusado', color: colors.danger, bg: colors.dangerSoft, icon: 'thumbs-down-outline' },
  expirado: { label: 'Expirado', color: colors.warning, bg: colors.warningSoft, icon: 'alert-circle-outline' },
};

export const PAYMENT_METHODS: Record<PaymentMethod, { label: string; icon: IconName }> = {
  pix: { label: 'Pix', icon: 'flash-outline' },
  dinheiro: { label: 'Dinheiro', icon: 'cash-outline' },
  cartao: { label: 'Cartão', icon: 'card-outline' },
  transferencia: { label: 'Transferência', icon: 'swap-horizontal-outline' },
};

export const EXPENSE_CATEGORIES: Record<ExpenseCategory, { label: string; icon: IconName }> = {
  material: { label: 'Material', icon: 'cube-outline' },
  combustivel: { label: 'Combustível', icon: 'car-outline' },
  ferramentas: { label: 'Ferramentas', icon: 'hammer-outline' },
  alimentacao: { label: 'Alimentação', icon: 'restaurant-outline' },
  impostos: { label: 'Impostos e taxas', icon: 'receipt-outline' },
  outros: { label: 'Outros', icon: 'ellipsis-horizontal-circle-outline' },
};

export const MESSAGE_TYPES: Record<MessageType, { label: string; icon: IconName }> = {
  confirmacao: { label: 'Confirmar agendamento', icon: 'calendar-outline' },
  lembrete: { label: 'Lembrete', icon: 'alarm-outline' },
  orcamento: { label: 'Enviar orçamento', icon: 'document-text-outline' },
  orcamento_aprovado: { label: 'Orçamento aprovado', icon: 'thumbs-up-outline' },
  concluido: { label: 'Serviço concluído', icon: 'checkmark-circle-outline' },
  cobranca: { label: 'Cobrança gentil', icon: 'wallet-outline' },
  agradecimento: { label: 'Agradecimento', icon: 'heart-outline' },
  avaliacao: { label: 'Pedir avaliação', icon: 'star-outline' },
  manutencao: { label: 'Manutenção preventiva', icon: 'build-outline' },
};

export const PAYMENT_TERMS_PRESETS = [
  'À vista (Pix ou dinheiro)',
  '50% na aprovação e 50% na conclusão',
  'Na conclusão do serviço',
  'Em até 3x no cartão',
];
