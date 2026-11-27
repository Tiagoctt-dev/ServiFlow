import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { ClientPicker } from '@/components/Pickers';
import { useToast } from '@/components/Toast';
import { AIBadge, Avatar, Button, Card, Chip, ChipScroller, Row, Screen, SectionTitle } from '@/components/ui';
import { generateClientMessage, type AIResult } from '@/lib/ai';
import { MESSAGE_TYPES } from '@/lib/constants';
import { byDateAsc, byDateDesc, isOpen, remaining } from '@/lib/domain';
import { copyText, openWhatsApp, whatsappOf } from '@/lib/platform';
import { useAIConfig, useStore } from '@/lib/store';
import { fmtDate } from '@/lib/utils';
import { colors, radius, spacing } from '@/theme';
import type { AppData, Job, MessageType, Quote } from '@/types';

/** Serviço mais relevante do cliente: o próximo agendado ou, se não houver, o último. */
function pickJobForClient(jobs: Job[], clientId: string): Job | undefined {
  const mine = jobs.filter((j) => j.clientId === clientId && j.status !== 'cancelado');
  return mine.filter((j) => isOpen(j) && new Date(j.date) >= new Date()).sort(byDateAsc)[0] ?? [...mine].sort(byDateDesc)[0];
}

function defaultType(job?: Job, quote?: Quote): MessageType {
  if (quote) return quote.status === 'aprovado' ? 'orcamento_aprovado' : 'orcamento';
  if (!job) return 'agradecimento';
  if (job.status === 'concluido') return remaining(job) > 0 ? 'cobranca' : 'agradecimento';
  return 'confirmacao';
}

const isMessageType = (t?: string): t is MessageType => !!t && t in MESSAGE_TYPES;

function contextFor(data: AppData, clientId: string | undefined, paramJob: Job | undefined, paramQuote: Quote | undefined, type: MessageType) {
  const client = data.clients.find((c) => c.id === clientId);
  const quote =
    type === 'orcamento' || type === 'orcamento_aprovado'
      ? paramQuote ?? [...data.quotes].filter((q) => q.clientId === clientId).sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))[0]
      : undefined;
  const job = paramJob ?? (quote?.jobId ? data.jobs.find((j) => j.id === quote.jobId) : undefined) ?? (clientId ? pickJobForClient(data.jobs, clientId) : undefined);
  return { client, job, quote };
}

export default function MessageScreen() {
  const params = useLocalSearchParams<{ jobId?: string; quoteId?: string; clientId?: string; type?: string }>();
  const { data } = useStore();
  const ai = useAIConfig();
  const toast = useToast();

  const paramQuote = data.quotes.find((q) => q.id === params.quoteId);
  const paramJob = data.jobs.find((j) => j.id === params.jobId);
  const [clientId, setClientId] = useState(paramJob?.clientId ?? paramQuote?.clientId ?? params.clientId);
  const [type, setType] = useState<MessageType>(isMessageType(params.type) ? params.type : defaultType(paramJob, paramQuote));
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(!!clientId);
  const [meta, setMeta] = useState<Pick<AIResult<string>, 'source' | 'fallbackReason'>>();
  const reqId = useRef(0);

  const ctx = contextFor(data, clientId, paramJob, paramQuote, type);

  /** O primeiro setState acontece depois do await (seguro para chamar de um efeito). */
  const run = async (nextType: MessageType, nextClientId: string | undefined) => {
    const my = ++reqId.current;
    const c = contextFor(data, nextClientId, paramJob, paramQuote, nextType);
    if (!c.client) return;
    const res = await generateClientMessage({ type: nextType, client: c.client, job: c.job, quote: c.quote, profile: data.profile }, ai);
    if (my !== reqId.current) return;
    setText(res.value);
    setMeta({ source: res.source, fallbackReason: res.fallbackReason });
    setLoading(false);
  };

  const regenerate = (nextType = type, nextClientId = clientId) => {
    setLoading(true);
    run(nextType, nextClientId);
  };

  useEffect(() => {
    run(type, clientId);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const send = () => {
    if (!ctx.client) return;
    openWhatsApp(whatsappOf(ctx.client), text);
  };

  return (
    <Screen>
      {!paramJob && !paramQuote ? (
        <ClientPicker
          value={clientId}
          onChange={(id) => {
            setClientId(id);
            regenerate(type, id);
          }}
        />
      ) : null}

      {ctx.client ? (
        <Card style={styles.context}>
          <Row gap={spacing.md}>
            <Avatar name={ctx.client.name} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={styles.contextValue}>{ctx.client.name}</Text>
              <Text style={styles.contextSub}>WhatsApp: {whatsappOf(ctx.client)}</Text>
            </View>
          </Row>
          {ctx.quote && (type === 'orcamento' || type === 'orcamento_aprovado') ? (
            <Text style={styles.contextSub}>Orçamento #{ctx.quote.number}: {ctx.quote.title}</Text>
          ) : ctx.job ? (
            <Text style={styles.contextSub}>Sobre: {ctx.job.title} ({fmtDate(ctx.job.date)})</Text>
          ) : null}
        </Card>
      ) : (
        <Text style={styles.pick}>Escolha um cliente para preparar a mensagem.</Text>
      )}

      <View style={{ gap: spacing.sm }}>
        <SectionTitle title="Tipo de mensagem" action="Editar modelos" onAction={() => router.push('/modelos')} />
        <ChipScroller>
          {(Object.keys(MESSAGE_TYPES) as MessageType[]).map((t) => (
            <Chip
              key={t}
              label={MESSAGE_TYPES[t].label}
              icon={MESSAGE_TYPES[t].icon}
              selected={type === t}
              color={colors.ai}
              onPress={() => {
                setType(t);
                regenerate(t);
              }}
            />
          ))}
        </ChipScroller>
      </View>

      {ctx.client ? (
        <>
          <View style={styles.bubbleWrap}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <AIBadge source={meta?.source} fallbackReason={meta?.fallbackReason} />
              {loading ? (
                <Row gap={6}>
                  <ActivityIndicator size="small" color={colors.ai} />
                  <Text style={styles.thinking}>{ai.apiKey ? 'Escrevendo...' : 'Preenchendo...'}</Text>
                </Row>
              ) : (
                <Text style={styles.thinking}>Revise e edite antes de enviar</Text>
              )}
            </Row>
            <TextInput
              value={text}
              onChangeText={setText}
              multiline
              style={[styles.bubble, loading && { opacity: 0.4 }]}
              editable={!loading}
              accessibilityLabel="Texto da mensagem"
            />
          </View>
          <Button title="Abrir no WhatsApp" icon="logo-whatsapp" variant="whatsapp" disabled={loading || !text} onPress={send} />
          <Text style={styles.footnote}>A mensagem só é enviada quando você tocar em enviar no WhatsApp.</Text>
          <Row>
            <Button title="Copiar" icon="copy-outline" variant="ghost" flex disabled={!text} onPress={() => copyText(text).then(() => toast('Mensagem copiada'))} />
            <Button title={ai.apiKey ? 'Gerar outra' : 'Recarregar modelo'} icon="refresh" variant="ai" flex loading={loading} onPress={() => regenerate()} />
          </Row>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  context: { gap: 6, padding: spacing.md },
  contextValue: { fontSize: 16, fontWeight: '800', color: colors.text },
  contextSub: { fontSize: 13, color: colors.textMuted },
  pick: { fontSize: 14, color: colors.textMuted },
  bubbleWrap: { gap: 8 },
  thinking: { fontSize: 12, color: colors.textMuted },
  bubble: {
    backgroundColor: '#E7FFDB', borderRadius: radius.lg, borderTopLeftRadius: 4, padding: spacing.lg, fontSize: 15, lineHeight: 22,
    color: colors.text, minHeight: 280, textAlignVertical: 'top',
  },
  footnote: { fontSize: 12, color: colors.textMuted, textAlign: 'center' },
});
