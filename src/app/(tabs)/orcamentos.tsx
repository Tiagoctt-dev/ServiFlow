import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Badge, Card, Chip, ChipScroller, EmptyState, IconButton, PageHeader, Screen } from '@/components/ui';
import { QUOTE_STATUS } from '@/lib/constants';
import { isAwaitingReply, isExpiringSoon, quoteDisplayStatus, quoteTotal, validUntil } from '@/lib/domain';
import { useNow } from '@/lib/hooks';
import { useClientMap, useStore } from '@/lib/store';
import { fmtDate, money } from '@/lib/utils';
import { colors, radius, spacing } from '@/theme';
import type { QuoteDisplayStatus } from '@/types';

type Filter = QuoteDisplayStatus | 'todos';
const ORDER: QuoteDisplayStatus[] = ['rascunho', 'enviado', 'aprovado', 'recusado', 'expirado'];
const isFilter = (v?: string): v is Filter => v === 'todos' || ORDER.includes(v as QuoteDisplayStatus);

export default function Orcamentos() {
  const params = useLocalSearchParams<{ filter?: string }>();
  const { data } = useStore();
  const clients = useClientMap();
  const now = useNow();
  const [filter, setFilter] = useState<Filter>(isFilter(params.filter) ? params.filter : 'todos');

  // filtro vindo de um link do painel
  const [lastParam, setLastParam] = useState(params.filter);
  if (params.filter !== lastParam) {
    setLastParam(params.filter);
    if (isFilter(params.filter)) setFilter(params.filter);
  }

  const withStatus = useMemo(() => data.quotes.map((q) => ({ q, status: quoteDisplayStatus(q, now) })), [data.quotes, now]);
  const list = withStatus.filter((x) => filter === 'todos' || x.status === filter).sort((a, b) => +new Date(b.q.createdAt) - +new Date(a.q.createdAt));
  const awaitingTotal = data.quotes.filter((q) => isAwaitingReply(q, now)).reduce((s, q) => s + quoteTotal(q), 0);
  const answered = withStatus.filter((x) => x.status === 'aprovado' || x.status === 'recusado').length;
  const approved = withStatus.filter((x) => x.status === 'aprovado').length;
  const conversion = answered ? Math.round((approved / answered) * 100) : 0;

  return (
    <Screen safeTop>
      <PageHeader
        title="Orçamentos"
        subtitle={awaitingTotal ? `${money(awaitingTotal)} aguardando resposta` : 'Nenhum aguardando resposta'}
        right={<IconButton icon="add" color="#fff" bg={colors.primary} label="Novo orçamento" onPress={() => router.push('/orcamento/form')} />}
      />

      <Pressable onPress={() => router.push('/orcamento/form?voice=1')} accessibilityRole="button" style={({ pressed }) => [styles.voice, pressed && { opacity: 0.9 }]}>
        <View style={styles.voiceIcon}>
          <Ionicons name="mic" size={26} color={colors.ai} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.voiceTitle}>Criar orçamento por voz</Text>
          <Text style={styles.voiceSub}>“Trocar 3 tomadas e instalar um chuveiro na casa da Mariana”</Text>
        </View>
        <Ionicons name="sparkles" size={20} color="#fff" />
      </Pressable>

      <View style={styles.hero}>
        <HeroStat label="Total" value={String(data.quotes.length)} />
        <View style={styles.heroDivider} />
        <HeroStat label="Aprovados" value={String(approved)} />
        <View style={styles.heroDivider} />
        <HeroStat label="Conversão" value={answered ? `${conversion}%` : '—'} />
      </View>

      <ChipScroller>
        <Chip label="Todos" selected={filter === 'todos'} onPress={() => setFilter('todos')} />
        {ORDER.map((s) => (
          <Chip key={s} label={QUOTE_STATUS[s].label} count={withStatus.filter((x) => x.status === s).length} selected={filter === s} onPress={() => setFilter(s)} color={QUOTE_STATUS[s].color} />
        ))}
      </ChipScroller>

      {list.length ? (
        list.map(({ q, status }) => {
          const st = QUOTE_STATUS[status];
          const soon = isExpiringSoon(q, 3, now);
          return (
            <Card key={q.id} onPress={() => router.push(`/orcamento/${q.id}`)} style={{ gap: 8 }} accessibilityLabel={`Orçamento ${q.number}, ${q.title}, ${st.label}`}>
              <View style={styles.rowBetween}>
                <Text style={styles.number}>#{String(q.number).padStart(3, '0')} • {fmtDate(q.createdAt)}</Text>
                <Badge label={st.label} color={st.color} bg={st.bg} icon={st.icon} />
              </View>
              <Text style={styles.title} numberOfLines={1}>{q.title}</Text>
              <View style={styles.rowBetween}>
                <Text style={styles.client}>{clients.get(q.clientId)?.name ?? '—'}</Text>
                <Text style={styles.total}>{money(quoteTotal(q))}</Text>
              </View>
              {status === 'enviado' || status === 'expirado' ? (
                <Text style={[styles.validUntil, (soon || status === 'expirado') && { color: colors.warning }]}>
                  {status === 'expirado' ? 'Venceu em' : soon ? '⚠️ Vence em' : 'Válido até'} {fmtDate(validUntil(q).toISOString())}
                </Text>
              ) : null}
            </Card>
          );
        })
      ) : (
        <Card>
          <EmptyState
            icon="document-text-outline"
            title={filter === 'todos' ? 'Nenhum orçamento ainda' : 'Nenhum orçamento com este status'}
            action={filter === 'todos' ? 'Novo orçamento' : undefined}
            onAction={() => router.push('/orcamento/form')}
          />
        </Card>
      )}
    </Screen>
  );
}

function HeroStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={styles.heroValue}>{value}</Text>
      <Text style={styles.heroLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  voice: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.ai, borderRadius: radius.xl, padding: spacing.lg },
  voiceIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  voiceTitle: { color: '#fff', fontSize: 16, fontWeight: '800' },
  voiceSub: { color: 'rgba(255,255,255,0.85)', fontSize: 12, marginTop: 2, fontStyle: 'italic' },
  hero: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.text, borderRadius: radius.xl, paddingVertical: spacing.lg },
  heroDivider: { width: 1, height: 32, backgroundColor: 'rgba(255,255,255,0.15)' },
  heroValue: { color: '#fff', fontSize: 22, fontWeight: '800' },
  heroLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 12, marginTop: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  number: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  client: { fontSize: 13, color: colors.textMuted, flex: 1 },
  total: { fontSize: 16, fontWeight: '800', color: colors.text },
  validUntil: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
});
