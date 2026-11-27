import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar, Badge, Button, Card, EmptyState, IconButton, InfoLine, Row, Screen, SectionTitle, Segmented, StatTile } from '@/components/ui';
import { JOB_STATUS, OVERDUE_META, PAYMENT_METHODS, QUOTE_STATUS } from '@/lib/constants';
import { clientStats, isOverdue, quoteDisplayStatus, quoteTotal, remaining } from '@/lib/domain';
import { useNow } from '@/lib/hooks';
import { callPhone, openMaps, sendEmail, staticMapUrl, whatsappOf } from '@/lib/platform';
import { useStore } from '@/lib/store';
import { fmtDate, fmtTime, money, plural, relativeDay } from '@/lib/utils';
import { colors, radius, spacing } from '@/theme';

type Tab = 'tudo' | 'servicos' | 'orcamentos' | 'pagamentos';
type Entry = { kind: 'job' | 'quote' | 'payment'; date: string; id: string };

export default function ClientDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useStore();
  const now = useNow();
  const [tab, setTab] = useState<Tab>('tudo');
  const client = data.clients.find((c) => c.id === id);

  const stats = useMemo(() => clientStats(data, id, now), [data, id, now]);
  const timeline = useMemo(() => {
    const all: Entry[] = [
      ...(tab === 'tudo' || tab === 'servicos' ? stats.jobs.map((j) => ({ kind: 'job' as const, date: j.date, id: j.id })) : []),
      ...(tab === 'tudo' || tab === 'orcamentos' ? stats.quotes.map((q) => ({ kind: 'quote' as const, date: q.createdAt, id: q.id })) : []),
      ...(tab === 'pagamentos' ? stats.payments.map((p) => ({ kind: 'payment' as const, date: p.date, id: p.id })) : []),
    ];
    return all.sort((a, b) => +new Date(b.date) - +new Date(a.date));
  }, [stats, tab]);

  if (!client) {
    return (
      <Screen>
        <EmptyState icon="person-outline" title="Cliente não encontrado" subtitle="Ele pode ter sido excluído." />
      </Screen>
    );
  }

  const coords = client.lat && client.lng ? { lat: client.lat, lng: client.lng } : undefined;

  return (
    <Screen>
      <Stack.Screen
        options={{
          title: '',
          headerRight: () => <IconButton icon="create-outline" bg="transparent" label="Editar cliente" onPress={() => router.push(`/cliente/form?id=${client.id}`)} />,
        }}
      />

      <View style={styles.top}>
        <Avatar name={client.name} size={76} />
        <Text style={styles.name} accessibilityRole="header">{client.name}</Text>
        <Text style={styles.since}>Cliente desde {fmtDate(client.createdAt)}</Text>
      </View>

      <Row>
        <Button title="Ligar" icon="call" variant="secondary" flex small onPress={() => callPhone(client.phone)} />
        <Button title="WhatsApp" icon="logo-whatsapp" variant="whatsapp" flex small onPress={() => router.push(`/mensagem?clientId=${client.id}`)} />
        {client.address ? <Button title="Mapa" icon="map-outline" variant="ghost" flex small onPress={() => openMaps(client.address!, coords)} /> : null}
      </Row>

      <Card style={{ gap: 10 }}>
        <InfoLine icon="call-outline" text={client.phone} onPress={() => callPhone(client.phone)} />
        {client.whatsapp ? <InfoLine icon="logo-whatsapp" text={`WhatsApp: ${whatsappOf(client)}`} /> : null}
        {client.email ? <InfoLine icon="mail-outline" text={client.email} onPress={() => sendEmail(client.email!)} /> : null}
        {client.address ? <InfoLine icon="location-outline" text={client.address} onPress={() => openMaps(client.address!, coords)} /> : null}
        {client.notes ? <InfoLine icon="document-text-outline" text={client.notes} /> : null}
      </Card>

      {coords ? (
        <Pressable onPress={() => openMaps(client.address!, coords)} accessibilityRole="imagebutton" accessibilityLabel="Abrir endereço no mapa">
          <Image source={{ uri: staticMapUrl(coords) }} style={styles.map} />
        </Pressable>
      ) : null}

      <View style={styles.stats}>
        <StatTile label="Faturado" value={money(stats.billed)} caption={plural(stats.completedCount, 'atendimento', 'atendimentos')} />
        <StatTile label="Pago" value={money(stats.paid)} tone="success" />
        <StatTile label="Em aberto" value={money(stats.owed)} tone="danger" />
      </View>

      <Card style={{ gap: spacing.sm }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={styles.label}>Próximo atendimento</Text>
          {stats.nextJob ? (
            <Pressable onPress={() => router.push(`/servico/${stats.nextJob!.id}`)} accessibilityRole="link">
              <Text style={styles.link}>{relativeDay(stats.nextJob.date)}, {fmtTime(stats.nextJob.date)}</Text>
            </Pressable>
          ) : (
            <Text style={styles.muted}>Nenhum</Text>
          )}
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={styles.label}>Último atendimento</Text>
          {stats.lastJob ? (
            <Pressable onPress={() => router.push(`/servico/${stats.lastJob!.id}`)} accessibilityRole="link">
              <Text style={styles.link}>{fmtDate(stats.lastJob.date)} • {money(stats.lastJob.price)}</Text>
            </Pressable>
          ) : (
            <Text style={styles.muted}>Nenhum</Text>
          )}
        </Row>
      </Card>

      <Row>
        <Button title="Novo serviço" icon="add" flex onPress={() => router.push(`/servico/form?clientId=${client.id}`)} />
        <Button title="Orçamento" icon="document-text-outline" variant="secondary" flex onPress={() => router.push(`/orcamento/form?clientId=${client.id}`)} />
      </Row>
      <Button title="Resumir histórico com o assistente" icon="sparkles" variant="ghost" small onPress={() => router.push(`/assistente?clientId=${client.id}&q=${encodeURIComponent(`Resuma o histórico de ${client.name}`)}`)} />

      <SectionTitle title="Histórico" />
      <Segmented
        options={[
          { value: 'tudo', label: 'Tudo' },
          { value: 'servicos', label: 'Serviços' },
          { value: 'orcamentos', label: 'Orçamentos' },
          { value: 'pagamentos', label: 'Pagamentos' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {timeline.length ? (
        <View>
          {timeline.map((e, i) => {
            const last = i === timeline.length - 1;
            if (e.kind === 'job') {
              const j = stats.jobs.find((x) => x.id === e.id)!;
              const st = isOverdue(j, now) ? OVERDUE_META : JOB_STATUS[j.status];
              return (
                <TimelineItem key={e.id} last={last} color={st.color} icon="construct">
                  <Card onPress={() => router.push(`/servico/${j.id}`)} style={styles.tlCard}>
                    <Row style={{ justifyContent: 'space-between' }}>
                      <Text style={styles.tlDate}>{fmtDate(j.date)} • {fmtTime(j.date)}</Text>
                      <Badge label={st.label} color={st.color} bg={st.bg} />
                    </Row>
                    <Text style={styles.tlTitle}>{j.title}</Text>
                    {j.summary ? <Text style={styles.tlSummary} numberOfLines={3}>{j.summary}</Text> : null}
                    <Text style={styles.tlMoney}>
                      {money(j.price)}
                      {remaining(j) > 0 && j.status === 'concluido' ? ` • falta ${money(remaining(j))}` : ''}
                    </Text>
                  </Card>
                </TimelineItem>
              );
            }
            if (e.kind === 'quote') {
              const q = stats.quotes.find((x) => x.id === e.id)!;
              const st = QUOTE_STATUS[quoteDisplayStatus(q, now)];
              return (
                <TimelineItem key={e.id} last={last} color={colors.info} icon="document-text">
                  <Card onPress={() => router.push(`/orcamento/${q.id}`)} style={styles.tlCard}>
                    <Row style={{ justifyContent: 'space-between' }}>
                      <Text style={styles.tlDate}>Orçamento #{q.number} • {fmtDate(q.createdAt)}</Text>
                      <Badge label={st.label} color={st.color} bg={st.bg} />
                    </Row>
                    <Text style={styles.tlTitle}>{q.title}</Text>
                    <Text style={styles.tlMoney}>{money(quoteTotal(q))}</Text>
                  </Card>
                </TimelineItem>
              );
            }
            const p = stats.payments.find((x) => x.id === e.id)!;
            const job = data.jobs.find((j) => j.id === p.jobId);
            return (
              <TimelineItem key={e.id} last={last} color={colors.success} icon="cash">
                <Card onPress={job ? () => router.push(`/servico/${job.id}`) : undefined} style={styles.tlCard}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Text style={styles.tlDate}>{fmtDate(p.date)} • {PAYMENT_METHODS[p.method].label}</Text>
                    <Text style={[styles.tlMoney, { color: colors.success }]}>+ {money(p.amount)}</Text>
                  </Row>
                  <Text style={styles.tlTitle}>{job?.title ?? 'Serviço removido'}</Text>
                </Card>
              </TimelineItem>
            );
          })}
        </View>
      ) : (
        <Card>
          <EmptyState icon="time-outline" title="Sem registros aqui" />
        </Card>
      )}
    </Screen>
  );
}

function TimelineItem({ children, last, color, icon }: { children: ReactNode; last: boolean; color: string; icon: 'construct' | 'document-text' | 'cash' }) {
  return (
    <View style={{ flexDirection: 'row', gap: spacing.md }}>
      <View style={{ alignItems: 'center', width: 28 }}>
        <View style={[styles.tlDot, { backgroundColor: color }]}>
          <Ionicons name={icon} size={13} color="#fff" />
        </View>
        {!last ? <View style={styles.tlLine} /> : null}
      </View>
      <View style={{ flex: 1, paddingBottom: spacing.md }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { width: '100%', height: 140, borderRadius: radius.lg },
  top: { alignItems: 'center', gap: 4 },
  name: { fontSize: 24, fontWeight: '800', color: colors.text, marginTop: 6, textAlign: 'center' },
  since: { fontSize: 13, color: colors.textMuted },
  stats: { flexDirection: 'row', gap: spacing.sm },
  label: { fontSize: 14, fontWeight: '700', color: colors.text },
  link: { fontSize: 14, fontWeight: '700', color: colors.primary },
  muted: { fontSize: 14, color: colors.textMuted },
  tlCard: { gap: 6, padding: spacing.md },
  tlDot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  tlLine: { flex: 1, width: 2, backgroundColor: colors.border, marginTop: 4 },
  tlDate: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
  tlTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  tlSummary: { fontSize: 13, color: colors.textMuted, lineHeight: 18 },
  tlMoney: { fontSize: 13, fontWeight: '700', color: colors.text },
});
