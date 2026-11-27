import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Avatar, Card, Chip, ChipScroller, EmptyState, IconButton, PageHeader, Screen } from '@/components/ui';
import { clientStats, daysSinceLastJob } from '@/lib/domain';
import { useNow } from '@/lib/hooks';
import { useStore } from '@/lib/store';
import { fmtTime, money, normalize, plural, relativeDay } from '@/lib/utils';
import { colors, radius, spacing } from '@/theme';

type Filter = 'todos' | 'devendo' | 'agendados' | 'retorno';
const RETURN_AFTER_DAYS = 90;

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'devendo', label: 'Com pendência' },
  { value: 'agendados', label: 'Com agendamento' },
  { value: 'retorno', label: `Sem visita há ${RETURN_AFTER_DAYS}+ dias` },
];

export default function Clientes() {
  const { data } = useStore();
  const now = useNow();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('todos');

  const rows = useMemo(
    () =>
      data.clients
        .map((c) => {
          const stats = clientStats(data, c.id, now);
          return { c, stats, idle: daysSinceLastJob(stats, now) };
        })
        .sort((a, b) => a.c.name.localeCompare(b.c.name)),
    [data, now],
  );

  const test: Record<Filter, (r: (typeof rows)[number]) => boolean> = {
    todos: () => true,
    devendo: (r) => r.stats.owed > 0,
    agendados: (r) => !!r.stats.nextJob,
    retorno: (r) => !r.stats.nextJob && r.idle !== undefined && r.idle >= RETURN_AFTER_DAYS,
  };

  const term = normalize(q.trim());
  const list = rows.filter((r) => test[filter](r)).filter((r) => !term || normalize(`${r.c.name} ${r.c.phone} ${r.c.whatsapp ?? ''} ${r.c.email ?? ''} ${r.c.address ?? ''}`).includes(term));

  return (
    <Screen safeTop>
      <PageHeader
        title="Clientes"
        subtitle={plural(data.clients.length, 'cadastrado', 'cadastrados')}
        right={<IconButton icon="person-add" color="#fff" bg={colors.primary} size={18} label="Novo cliente" onPress={() => router.push('/cliente/form')} />}
      />
      <View style={styles.search}>
        <Ionicons name="search" size={18} color={colors.textSoft} />
        <TextInput value={q} onChangeText={setQ} placeholder="Buscar por nome, telefone ou endereço" placeholderTextColor={colors.textSoft} style={styles.searchInput} accessibilityLabel="Buscar clientes" />
        {q ? <Ionicons name="close-circle" size={18} color={colors.textSoft} onPress={() => setQ('')} /> : null}
      </View>
      <ChipScroller>
        {FILTERS.map((f) => (
          <Chip key={f.value} label={f.label} selected={filter === f.value} count={f.value === 'todos' ? undefined : rows.filter(test[f.value]).length} onPress={() => setFilter(f.value)} />
        ))}
      </ChipScroller>

      {list.length ? (
        list.map(({ c, stats, idle }) => (
          <Card key={c.id} onPress={() => router.push(`/cliente/${c.id}`)} style={styles.row} accessibilityLabel={c.name}>
            <Avatar name={c.name} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.name} numberOfLines={1}>{c.name}</Text>
              <Text style={styles.sub} numberOfLines={1}>{c.phone}</Text>
              <Text style={styles.meta} numberOfLines={1}>
                {stats.nextJob
                  ? `📅 ${relativeDay(stats.nextJob.date)} às ${fmtTime(stats.nextJob.date)} • ${stats.nextJob.title}`
                  : stats.lastJob
                    ? `Último atendimento há ${idle} ${idle === 1 ? 'dia' : 'dias'} • ${plural(stats.completedCount, 'serviço', 'serviços')}`
                    : 'Nenhum atendimento ainda'}
              </Text>
            </View>
            {stats.owed > 0 ? (
              <View style={styles.owed}>
                <Text style={styles.owedLabel}>deve</Text>
                <Text style={styles.owedValue}>{money(stats.owed)}</Text>
              </View>
            ) : (
              <Ionicons name="chevron-forward" size={18} color={colors.textSoft} />
            )}
          </Card>
        ))
      ) : (
        <Card>
          <EmptyState
            icon="people-outline"
            title={q || filter !== 'todos' ? 'Nenhum cliente encontrado' : 'Nenhum cliente ainda'}
            subtitle={!data.clients.length ? 'Cadastre seu primeiro cliente para agendar serviços e enviar orçamentos.' : undefined}
            action={!data.clients.length ? 'Cadastrar cliente' : undefined}
            onAction={() => router.push('/cliente/form')}
          />
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderRadius: radius.md,
    paddingHorizontal: 14, borderWidth: 1, borderColor: colors.border,
  },
  searchInput: { flex: 1, height: 46, fontSize: 15, color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md },
  name: { fontSize: 15, fontWeight: '700', color: colors.text },
  sub: { fontSize: 13, color: colors.textMuted },
  meta: { fontSize: 12, color: colors.textSoft },
  owed: { alignItems: 'flex-end', backgroundColor: colors.dangerSoft, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm },
  owedLabel: { fontSize: 10, color: colors.danger, fontWeight: '600' },
  owedValue: { fontSize: 13, color: colors.danger, fontWeight: '800' },
});
