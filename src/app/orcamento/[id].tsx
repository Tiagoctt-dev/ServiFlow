import { router, Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useToast } from '@/components/Toast';
import { Avatar, Badge, Banner, Button, Card, EmptyState, IconButton, Row, Screen, SectionTitle } from '@/components/ui';
import { localMessage } from '@/lib/ai/templates';
import { JOB_STATUS, QUOTE_STATUS } from '@/lib/constants';
import { quoteDisplayStatus, quoteSubtotal, quoteTotal, validUntil } from '@/lib/domain';
import { useNow } from '@/lib/hooks';
import { goBack } from '@/lib/nav';
import { confirm, shareText } from '@/lib/platform';
import { useStore } from '@/lib/store';
import { fmtDate, fmtTime, money, relativeDay } from '@/lib/utils';
import { colors, radius, spacing } from '@/theme';

export default function QuoteDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, setQuoteStatus, duplicateQuote, deleteQuote } = useStore();
  const toast = useToast();
  const now = useNow();
  const quote = data.quotes.find((q) => q.id === id);
  const client = data.clients.find((c) => c.id === quote?.clientId);

  if (!quote) {
    return (
      <Screen>
        <EmptyState icon="document-text-outline" title="Orçamento não encontrado" subtitle="Ele pode ter sido excluído." />
      </Screen>
    );
  }

  const status = quoteDisplayStatus(quote, now);
  const st = QUOTE_STATUS[status];
  const until = validUntil(quote);
  const linkedJob = quote.jobId ? data.jobs.find((j) => j.id === quote.jobId) : undefined;
  const missingPrices = quote.items.filter((i) => i.unitPrice <= 0).length;

  const sendWhatsApp = () => {
    if (quote.status === 'rascunho') setQuoteStatus(quote.id, 'enviado');
    router.push(`/mensagem?quoteId=${quote.id}&type=orcamento`);
  };

  const share = async () => {
    const text = localMessage({ type: 'orcamento', client, quote, profile: data.profile });
    const result = await shareText(text, `Orçamento #${quote.number}`);
    if (quote.status === 'rascunho') setQuoteStatus(quote.id, 'enviado');
    toast(result === 'copied' ? 'Orçamento copiado — cole onde quiser' : 'Orçamento compartilhado');
  };

  const approve = () => {
    setQuoteStatus(quote.id, 'aprovado');
    if (linkedJob) return toast('Orçamento aprovado');
    confirm('Orçamento aprovado! 🎉', 'Deseja agendar o serviço agora? Os itens e o valor já vão preenchidos.', () => router.push(`/servico/form?quoteId=${quote.id}`), 'Agendar agora', false);
  };

  const refuse = () =>
    confirm('Marcar como recusado', `O cliente recusou o orçamento #${quote.number}?`, () => {
      setQuoteStatus(quote.id, 'recusado');
      toast('Orçamento marcado como recusado', 'info');
    }, 'Recusado');

  const duplicate = () => {
    const copy = duplicateQuote(quote.id);
    if (copy) {
      toast(`Cópia criada (#${copy.number})`);
      router.replace(`/orcamento/form?id=${copy.id}`);
    }
  };

  const remove = () =>
    confirm('Excluir orçamento', `Excluir o orçamento #${quote.number}?${linkedJob ? ' O serviço agendado a partir dele continua na agenda.' : ''}`, () => {
      deleteQuote(quote.id);
      toast('Orçamento excluído', 'info');
      goBack('/orcamentos');
    }, 'Excluir');

  return (
    <Screen>
      <Stack.Screen
        options={{
          title: `Orçamento #${String(quote.number).padStart(3, '0')}`,
          headerRight: () => (
            <Row gap={4}>
              <IconButton icon="copy-outline" bg="transparent" label="Duplicar" onPress={duplicate} />
              <IconButton icon="create-outline" bg="transparent" label="Editar" onPress={() => router.push(`/orcamento/form?id=${quote.id}`)} />
              <IconButton icon="trash-outline" bg="transparent" color={colors.danger} label="Excluir" onPress={remove} />
            </Row>
          ),
        }}
      />

      {status === 'expirado' ? (
        <Banner tone="warning" icon="alert-circle-outline" title="Orçamento expirado" text={`A validade terminou em ${fmtDate(until.toISOString())}. Edite a validade ou duplique para reenviar.`} action="Duplicar e atualizar" onAction={duplicate} />
      ) : null}
      {missingPrices ? <Banner tone="danger" icon="pricetag-outline" text={`${missingPrices} item(ns) estão sem valor. Edite o orçamento antes de enviar.`} action="Editar" onAction={() => router.push(`/orcamento/form?id=${quote.id}`)} /> : null}

      {/* Documento */}
      <Card style={{ gap: spacing.lg, padding: 0, overflow: 'hidden' }}>
        <View style={styles.docHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.business}>{data.profile.business || data.profile.name}</Text>
            <Text style={styles.businessSub}>{[data.profile.profession, data.profile.phone].filter(Boolean).join(' • ')}</Text>
          </View>
          <Badge label={st.label} color={st.color} bg={st.bg} icon={st.icon} />
        </View>
        <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
          <Text style={styles.title}>{quote.title}</Text>
          <Row>
            <Avatar name={client?.name ?? '?'} size={36} />
            <View style={{ flex: 1 }}>
              <Text style={styles.clientName}>{client?.name ?? 'Cliente removido'}</Text>
              <Text style={styles.meta}>Emitido em {fmtDate(quote.createdAt)} • válido até {fmtDate(until.toISOString())}</Text>
            </View>
          </Row>
        </View>

        <View style={{ paddingHorizontal: spacing.lg }}>
          <View style={styles.tableHead}>
            <Text style={[styles.th, { flex: 1 }]}>Item</Text>
            <Text style={[styles.th, { width: 40, textAlign: 'center' }]}>Qtd</Text>
            <Text style={[styles.th, { width: 90, textAlign: 'right' }]}>Total</Text>
          </View>
          {quote.items.map((it) => (
            <View key={it.id} style={styles.tr}>
              <View style={{ flex: 1 }}>
                <Text style={styles.td}>{it.description}</Text>
                <Text style={[styles.meta, it.unitPrice <= 0 && { color: colors.danger }]}>{it.unitPrice > 0 ? `${money(it.unitPrice)} cada` : 'sem valor'}</Text>
              </View>
              <Text style={[styles.td, { width: 40, textAlign: 'center' }]}>{it.qty}</Text>
              <Text style={[styles.td, { width: 90, textAlign: 'right', fontWeight: '700' }]}>{money(it.qty * it.unitPrice)}</Text>
            </View>
          ))}
        </View>

        <View style={styles.totals}>
          {quote.discount ? (
            <>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text style={styles.meta}>Subtotal</Text>
                <Text style={styles.meta}>{money(quoteSubtotal(quote))}</Text>
              </Row>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text style={styles.meta}>Desconto</Text>
                <Text style={[styles.meta, { color: colors.success }]}>- {money(quote.discount)}</Text>
              </Row>
            </>
          ) : null}
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.total}>{money(quoteTotal(quote))}</Text>
          </Row>
        </View>
        <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: 6 }}>
          {quote.paymentTerms ? <Text style={styles.meta}><Text style={styles.metaStrong}>Pagamento: </Text>{quote.paymentTerms}</Text> : null}
          {quote.notes ? <Text style={styles.meta}>{quote.notes}</Text> : null}
        </View>
      </Card>

      <Row>
        <Button title={quote.status === 'rascunho' ? 'Enviar no WhatsApp' : 'Reenviar'} icon="logo-whatsapp" variant="whatsapp" flex onPress={sendWhatsApp} />
        <Button title="Compartilhar" icon="share-outline" variant="ghost" flex onPress={share} />
      </Row>

      <SectionTitle title="Resposta do cliente" />
      {quote.status === 'aprovado' ? (
        <Banner tone="success" icon="thumbs-up" text={`Aprovado${quote.respondedAt ? ` em ${fmtDate(quote.respondedAt)}` : ''}.`} action="Desfazer" onAction={() => setQuoteStatus(quote.id, 'enviado')} />
      ) : quote.status === 'recusado' ? (
        <Banner tone="danger" icon="thumbs-down" text={`Recusado${quote.respondedAt ? ` em ${fmtDate(quote.respondedAt)}` : ''}.`} action="Desfazer" onAction={() => setQuoteStatus(quote.id, 'enviado')} />
      ) : (
        <Row>
          <Button title="Aprovado" icon="thumbs-up-outline" variant="success" flex small onPress={approve} />
          <Button title="Recusado" icon="thumbs-down-outline" variant="danger" flex small onPress={refuse} />
        </Row>
      )}

      {linkedJob ? (
        <Card onPress={() => router.push(`/servico/${linkedJob.id}`)} style={{ gap: 4 }}>
          <Text style={styles.metaStrong}>Serviço agendado</Text>
          <Text style={styles.td}>
            {relativeDay(linkedJob.date)} às {fmtTime(linkedJob.date)} • {JOB_STATUS[linkedJob.status].label}
          </Text>
        </Card>
      ) : quote.status === 'aprovado' ? (
        <Button title="Agendar serviço deste orçamento" icon="calendar-outline" onPress={() => router.push(`/servico/form?quoteId=${quote.id}`)} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  docHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.primarySoft, padding: spacing.lg },
  business: { fontSize: 15, fontWeight: '800', color: colors.primaryDark },
  businessSub: { fontSize: 12, color: colors.primary },
  title: { fontSize: 20, fontWeight: '800', color: colors.text },
  clientName: { fontSize: 14, fontWeight: '700', color: colors.text },
  meta: { fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  metaStrong: { fontSize: 12, fontWeight: '700', color: colors.text },
  tableHead: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: 6 },
  th: { fontSize: 11, fontWeight: '700', color: colors.textMuted, textTransform: 'uppercase' },
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  td: { fontSize: 14, color: colors.text },
  totals: { backgroundColor: colors.bg, marginHorizontal: spacing.lg, borderRadius: radius.md, padding: spacing.md, gap: 6 },
  totalLabel: { fontSize: 16, fontWeight: '700', color: colors.text },
  total: { fontSize: 22, fontWeight: '800', color: colors.primary },
});
