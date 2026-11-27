import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PhotoSection } from '@/components/PhotoSection';
import { useToast } from '@/components/Toast';
import { AIBadge, Badge, Banner, Button, Card, EmptyState, IconButton, InfoLine, ListItem, ProgressBar, Row, Screen, SectionTitle, type IconName } from '@/components/ui';
import { summarizeJob, type AISource, type FallbackReason } from '@/lib/ai';
import { JOB_STATUS, OVERDUE_META, PAYMENT_METHODS, PAYMENT_STATUS } from '@/lib/constants';
import { isOverdue, paymentStatus, remaining } from '@/lib/domain';
import { useNow } from '@/lib/hooks';
import { goBack } from '@/lib/nav';
import { callPhone, confirm, copyText, openMaps } from '@/lib/platform';
import { useAIConfig, useStore } from '@/lib/store';
import { fmtDate, fmtDuration, fmtLong, fmtTime, money, plural } from '@/lib/utils';
import { colors, spacing } from '@/theme';
import type { JobStatus } from '@/types';

const FLOW: JobStatus[] = ['agendado', 'a_caminho', 'andamento', 'concluido'];

function elapsedLabel(startedAt: string, now: number) {
  const mins = Math.max(0, Math.floor((now - +new Date(startedAt)) / 60_000));
  if (mins < 1) return 'há poucos segundos';
  if (mins < 60) return `há ${mins} min`;
  return `há ${fmtDuration(mins)}`;
}

export default function JobDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, updateJob, setJobStatus, deleteJob, deletePayment } = useStore();
  const ai = useAIConfig();
  const toast = useToast();
  const now = useNow(30_000);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiMeta, setAiMeta] = useState<{ source?: AISource; reason?: FallbackReason }>({});

  const job = data.jobs.find((j) => j.id === id);
  const client = data.clients.find((c) => c.id === job?.clientId);

  if (!job) {
    return (
      <Screen>
        <EmptyState icon="alert-circle-outline" title="Serviço não encontrado" subtitle="Ele pode ter sido excluído." />
      </Screen>
    );
  }

  const payments = data.payments.filter((p) => p.jobId === job.id).sort((a, b) => +new Date(b.date) - +new Date(a.date));
  const quote = job.quoteId ? data.quotes.find((q) => q.id === job.quoteId) : undefined;
  const overdue = isOverdue(job, now);
  const st = overdue ? OVERDUE_META : JOB_STATUS[job.status];
  const pay = PAYMENT_STATUS[paymentStatus(job)];
  const open = remaining(job);
  const flowIndex = FLOW.indexOf(job.status === 'aguardando' ? 'andamento' : job.status);
  const coords = client?.lat && client?.lng ? { lat: client.lat, lng: client.lng } : undefined;

  const change = (status: JobStatus, message: string) => {
    setJobStatus(job.id, status);
    toast(message);
  };

  const complete = () =>
    confirm('Concluir serviço', `Marcar "${job.title}" como concluído?`, () => change('concluido', 'Serviço concluído ✅'), 'Concluir', false);

  const cancel = () =>
    confirm('Cancelar serviço', 'O serviço fica no histórico como cancelado e o lembrete é removido.', () => change('cancelado', 'Serviço cancelado'), 'Cancelar serviço');

  const generateSummary = async () => {
    setAiLoading(true);
    try {
      const res = await summarizeJob(job, client, payments, data.profile, ai);
      updateJob(job.id, { summary: res.value, summarySource: res.source === 'claude' ? 'claude' : 'local' });
      setAiMeta({ source: res.source, reason: res.fallbackReason });
      toast('Resumo salvo no histórico do cliente');
    } finally {
      setAiLoading(false);
    }
  };

  const removePayment = (pid: string, amount: number) =>
    confirm('Estornar pagamento', `Remover o pagamento de ${money(amount)}? O valor volta a ficar em aberto.`, () => {
      deletePayment(pid);
      toast('Pagamento estornado', 'info');
    }, 'Estornar');

  const remove = () =>
    confirm(
      'Excluir serviço',
      `Excluir "${job.title}"?${payments.length ? ` ${plural(payments.length, 'pagamento registrado também será removido', 'pagamentos registrados também serão removidos')} do financeiro.` : ''} Esta ação não pode ser desfeita.`,
      () => {
        deleteJob(job.id);
        toast('Serviço excluído', 'info');
        goBack('/agenda');
      },
      'Excluir',
    );

  const nextSteps: { icon: IconName; title: string; done: boolean; href?: Href; onPress?: () => void }[] =
    job.status === 'concluido'
      ? [
          { icon: 'cash-outline', title: open > 0 ? `Registrar pagamento (${money(open)} em aberto)` : 'Pagamento recebido', done: open <= 0, href: `/pagamento?jobId=${job.id}` },
          { icon: 'camera-outline', title: job.photosAfter.length ? 'Fotos do depois registradas' : 'Adicionar fotos do depois', done: job.photosAfter.length > 0 },
          { icon: 'sparkles-outline', title: job.summary ? 'Resumo salvo no histórico' : 'Gerar resumo do atendimento', done: !!job.summary, onPress: job.summary ? undefined : generateSummary },
          { icon: 'logo-whatsapp', title: 'Enviar mensagem de conclusão', done: false, href: `/mensagem?jobId=${job.id}&type=concluido` },
        ]
      : [];

  return (
    <Screen>
      <Stack.Screen
        options={{
          title: 'Serviço',
          headerRight: () => (
            <Row gap={4}>
              <IconButton icon="create-outline" bg="transparent" label="Editar" onPress={() => router.push(`/servico/form?id=${job.id}`)} />
              <IconButton icon="trash-outline" bg="transparent" color={colors.danger} label="Excluir" onPress={remove} />
            </Row>
          ),
        }}
      />

      {/* Cabeçalho */}
      <Card style={{ gap: spacing.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Badge label={st.label} color={st.color} bg={st.bg} icon={st.icon} />
          <Text style={styles.price}>{money(job.price)}</Text>
        </Row>
        <Text style={styles.title} accessibilityRole="header">{job.title}</Text>
        {job.description ? <Text style={styles.desc}>{job.description}</Text> : null}
        <View style={{ gap: 8 }}>
          <InfoLine icon="calendar-outline" text={`${fmtLong(new Date(job.date))} • ${fmtTime(job.date)} (${fmtDuration(job.durationMin)})`} />
          {client ? <InfoLine icon="person-outline" text={client.name} onPress={() => router.push(`/cliente/${client.id}`)} /> : null}
          {client?.address ? <InfoLine icon="location-outline" text={client.address} onPress={() => openMaps(client.address!, coords)} /> : null}
          {quote ? <InfoLine icon="document-text-outline" text={`Orçamento #${quote.number} aprovado`} onPress={() => router.push(`/orcamento/${quote.id}`)} /> : null}
        </View>
        {client ? (
          <Row>
            <Button title="Ligar" icon="call-outline" variant="ghost" small flex onPress={() => callPhone(client.phone)} />
            <Button title="Mensagem" icon="logo-whatsapp" variant="whatsapp" small flex onPress={() => router.push(`/mensagem?jobId=${job.id}`)} />
          </Row>
        ) : null}
      </Card>

      {overdue ? (
        <Banner
          tone="danger"
          icon="alert-circle"
          title="Atendimento atrasado"
          text={`Estava marcado para ${fmtDate(job.date)} às ${fmtTime(job.date)} e ainda não foi iniciado.`}
          action="Reagendar"
          onAction={() => router.push(`/servico/form?id=${job.id}&reagendar=1`)}
        />
      ) : null}

      {/* Andamento */}
      <SectionTitle title="Andamento" />
      <Card style={{ gap: spacing.md }}>
        {job.status !== 'cancelado' ? (
          <View style={styles.steps}>
            {FLOW.map((s, i) => {
              const done = i <= flowIndex;
              const meta = JOB_STATUS[s];
              return (
                <View key={s} style={styles.step}>
                  <View style={[styles.stepDot, done && { backgroundColor: meta.color, borderColor: meta.color }]}>
                    <Ionicons name={done ? 'checkmark' : meta.icon} size={16} color={done ? '#fff' : colors.textSoft} />
                  </View>
                  <Text style={[styles.stepLabel, done && { color: colors.text }]} numberOfLines={2}>{meta.label}</Text>
                  {i < FLOW.length - 1 ? <View style={[styles.stepLine, i < flowIndex && { backgroundColor: colors.success }]} /> : null}
                </View>
              );
            })}
          </View>
        ) : (
          <Row>
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            <Text style={styles.desc}>Cancelado{job.cancelledAt ? ` em ${fmtDate(job.cancelledAt)}` : ''}.</Text>
          </Row>
        )}

        {job.status === 'agendado' ? (
          <Row>
            <Button title="A caminho" icon="car-outline" variant="secondary" flex onPress={() => change('a_caminho', 'Marcado como a caminho')} />
            <Button title="Iniciar" icon="play" flex onPress={() => change('andamento', 'Atendimento iniciado')} />
          </Row>
        ) : job.status === 'a_caminho' ? (
          <>
            <Button title="Iniciar atendimento" icon="play" onPress={() => change('andamento', 'Atendimento iniciado')} />
            <Button title="Avisar o cliente que estou a caminho" icon="logo-whatsapp" variant="ghost" small onPress={() => router.push(`/mensagem?jobId=${job.id}&type=lembrete`)} />
          </>
        ) : job.status === 'andamento' || job.status === 'aguardando' ? (
          <>
            {job.status === 'aguardando' ? (
              <Banner tone="ai" icon="hourglass-outline" text="Pausado: aguardando material ou outra pendência." />
            ) : job.startedAt ? (
              <Row gap={6} style={{ justifyContent: 'center' }}>
                <Ionicons name="time-outline" size={14} color={colors.textMuted} />
                <Text style={styles.elapsed}>Iniciado {elapsedLabel(job.startedAt, now)}</Text>
              </Row>
            ) : null}
            <Button title="Concluir serviço" icon="checkmark-done" variant="success" onPress={complete} />
            {job.status === 'andamento' ? (
              <Button title="Aguardando material / pendência" icon="hourglass-outline" variant="ghost" small onPress={() => change('aguardando', 'Serviço pausado')} />
            ) : (
              <Button title="Retomar atendimento" icon="play" variant="secondary" small onPress={() => change('andamento', 'Atendimento retomado')} />
            )}
          </>
        ) : job.status === 'cancelado' ? (
          <Button title="Reagendar" icon="refresh" variant="secondary" onPress={() => router.push(`/servico/form?id=${job.id}&reagendar=1`)} />
        ) : null}

        {job.status === 'agendado' || job.status === 'a_caminho' ? (
          <Row style={{ justifyContent: 'center', gap: spacing.xl }}>
            <Pressable onPress={() => router.push(`/servico/form?id=${job.id}&reagendar=1`)} accessibilityRole="button" hitSlop={6}>
              <Text style={styles.link}>Reagendar</Text>
            </Pressable>
            <Pressable onPress={cancel} accessibilityRole="button" hitSlop={6}>
              <Text style={styles.cancel}>Cancelar serviço</Text>
            </Pressable>
          </Row>
        ) : job.status === 'andamento' || job.status === 'aguardando' ? (
          <Pressable onPress={cancel} accessibilityRole="button" hitSlop={6}>
            <Text style={styles.cancel}>Cancelar serviço</Text>
          </Pressable>
        ) : null}
      </Card>

      {nextSteps.length ? (
        <>
          <SectionTitle title="Próximos passos" />
          <Card style={{ paddingVertical: 4 }}>
            {nextSteps.map((s, i) => (
              <ListItem
                key={s.title}
                icon={s.done ? 'checkmark-circle' : s.icon}
                tone={s.done ? 'success' : 'primary'}
                title={s.title}
                onPress={s.done ? undefined : s.onPress ?? (s.href ? () => router.push(s.href!) : undefined)}
                last={i === nextSteps.length - 1}
              />
            ))}
          </Card>
        </>
      ) : null}

      {/* Materiais e anotações */}
      {job.materials || job.notes ? (
        <Card style={{ gap: spacing.sm }}>
          {job.materials ? (
            <View style={{ gap: 2 }}>
              <Text style={styles.label}>Materiais</Text>
              <Text style={styles.desc}>{job.materials}</Text>
            </View>
          ) : null}
          {job.notes ? (
            <View style={{ gap: 2 }}>
              <Text style={styles.label}>Anotações internas</Text>
              <Text style={styles.desc}>{job.notes}</Text>
            </View>
          ) : null}
        </Card>
      ) : null}

      {/* Fotos */}
      <SectionTitle title="Fotos antes e depois" />
      <Card>
        <PhotoSection before={job.photosBefore} after={job.photosAfter} onChange={(photosBefore, photosAfter) => updateJob(job.id, { photosBefore, photosAfter })} />
      </Card>

      {/* Pagamento */}
      <SectionTitle title="Pagamento" />
      <Card style={{ gap: spacing.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View>
            <Text style={styles.payLabel}>Recebido</Text>
            <Text style={styles.payValue}>
              {money(job.paidAmount)} <Text style={styles.payOf}>de {money(job.price)}</Text>
            </Text>
          </View>
          <Badge label={pay.label} color={pay.color} bg={pay.bg} icon={pay.icon} />
        </Row>
        <ProgressBar value={job.price ? job.paidAmount / job.price : 0} color={pay.color} />
        {payments.map((p) => (
          <Row key={p.id} style={styles.paymentRow}>
            <Ionicons name={PAYMENT_METHODS[p.method].icon} size={16} color={colors.success} />
            <View style={{ flex: 1 }}>
              <Text style={styles.paymentText}>{money(p.amount)} • {PAYMENT_METHODS[p.method].label}</Text>
              <Text style={styles.payLabel}>{fmtDate(p.date)}{p.notes ? ` • ${p.notes}` : ''}</Text>
            </View>
            <Pressable onPress={() => removePayment(p.id, p.amount)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Estornar pagamento">
              <Text style={styles.cancel}>Estornar</Text>
            </Pressable>
          </Row>
        ))}
        {open > 0 && job.price > 0 ? (
          <>
            <Button title={`Registrar pagamento • ${money(open)} em aberto`} icon="cash-outline" variant="success" onPress={() => router.push(`/pagamento?jobId=${job.id}`)} />
            {job.status === 'concluido' ? (
              <Button title="Enviar cobrança gentil" icon="chatbubble-ellipses-outline" variant="secondary" small onPress={() => router.push(`/mensagem?jobId=${job.id}&type=cobranca`)} />
            ) : null}
          </>
        ) : job.price <= 0 ? (
          <Text style={styles.desc}>Defina o valor do serviço (Editar) para registrar pagamentos.</Text>
        ) : null}
      </Card>

      {/* Resumo */}
      <SectionTitle title="Resumo do atendimento" />
      <Card style={{ gap: spacing.md, borderWidth: 1, borderColor: colors.aiBorder }}>
        {job.summary ? (
          <>
            <AIBadge source={aiMeta.source ?? job.summarySource ?? 'local'} fallbackReason={aiMeta.reason} />
            <Text style={styles.summary}>{job.summary}</Text>
            <Row>
              <Button title="Copiar" icon="copy-outline" variant="ghost" small flex onPress={() => copyText(job.summary!).then(() => toast('Resumo copiado'))} />
              <Button title="Gerar novamente" icon="refresh" variant="ai" small flex loading={aiLoading} onPress={generateSummary} />
            </Row>
          </>
        ) : (
          <>
            <Text style={styles.desc}>
              Cria um resumo organizado com os dados registrados (descrição, materiais, fotos e pagamentos) e salva no histórico do cliente.
              {ai.apiKey ? ' O texto é escrito pelo Claude.' : ' Sem chave do Claude, o resumo é montado por regras locais, só com os fatos registrados.'}
            </Text>
            <Button title="Gerar resumo" icon="sparkles" variant="ai" loading={aiLoading} onPress={generateSummary} />
          </>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '800', color: colors.text, letterSpacing: -0.4 },
  desc: { fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  label: { fontSize: 13, fontWeight: '700', color: colors.text },
  price: { fontSize: 18, fontWeight: '800', color: colors.text },
  steps: { flexDirection: 'row' },
  step: { flex: 1, alignItems: 'center', gap: 6 },
  stepDot: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  stepLabel: { fontSize: 11, fontWeight: '600', color: colors.textSoft, textAlign: 'center' },
  stepLine: { position: 'absolute', top: 16, left: '62%', right: '-38%', height: 2, backgroundColor: colors.border },
  link: { fontSize: 13, color: colors.primary, fontWeight: '700', textAlign: 'center' },
  cancel: { fontSize: 13, color: colors.danger, fontWeight: '600', textAlign: 'center' },
  elapsed: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
  payLabel: { fontSize: 12, color: colors.textMuted },
  payValue: { fontSize: 20, fontWeight: '800', color: colors.text },
  payOf: { fontSize: 14, fontWeight: '500', color: colors.textMuted },
  paymentRow: { paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border, gap: 10 },
  paymentText: { fontSize: 14, fontWeight: '700', color: colors.text },
  summary: { fontSize: 14, color: colors.text, lineHeight: 21 },
});
