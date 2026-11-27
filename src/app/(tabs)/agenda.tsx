import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { JobCard } from '@/components/JobCard';
import { Card, Chip, ChipScroller, EmptyState, IconButton, PageHeader, Screen, Segmented } from '@/components/ui';
import { byDateAsc, byDateDesc, isOpen, isOverdue } from '@/lib/domain';
import { useNow } from '@/lib/hooks';
import { useClientMap, useStore } from '@/lib/store';
import { addDays, cap, fmtLong, fmtMonthYear, isSameDay, money, plural, startOfDay, startOfMonth, startOfWeek, weekdayShort } from '@/lib/utils';
import { colors, radius, spacing } from '@/theme';
import type { Job } from '@/types';

type View_ = 'dia' | 'semana' | 'mes' | 'status';
type StatusFilter = 'afazer' | 'andamento' | 'atrasados' | 'concluidos' | 'cancelados';

const VIEWS: { value: View_; label: string }[] = [
  { value: 'dia', label: 'Dia' },
  { value: 'semana', label: 'Semana' },
  { value: 'mes', label: 'Mês' },
  { value: 'status', label: 'Status' },
];

const STATUS_FILTERS: { value: StatusFilter; label: string; color: string; test: (j: Job, now: number) => boolean; desc?: boolean }[] = [
  { value: 'afazer', label: 'A fazer', color: colors.primary, test: (j, now) => isOpen(j) && !isOverdue(j, now) },
  { value: 'andamento', label: 'Em andamento', color: colors.warning, test: (j) => j.status === 'andamento' || j.status === 'a_caminho' || j.status === 'aguardando' },
  { value: 'atrasados', label: 'Atrasados', color: colors.danger, test: (j, now) => isOverdue(j, now) },
  { value: 'concluidos', label: 'Concluídos', color: colors.success, test: (j) => j.status === 'concluido', desc: true },
  { value: 'cancelados', label: 'Cancelados', color: colors.textMuted, test: (j) => j.status === 'cancelado', desc: true },
];

/** Compatibilidade com links antigos (?tab=pendentes / ?tab=concluidos). */
function fromParams(p: { view?: string; status?: string; tab?: string }): { view: View_; status: StatusFilter } {
  if (p.tab === 'pendentes') return { view: 'status', status: 'afazer' };
  if (p.tab === 'concluidos') return { view: 'status', status: 'concluidos' };
  const view = VIEWS.some((v) => v.value === p.view) ? (p.view as View_) : 'dia';
  const status = STATUS_FILTERS.some((s) => s.value === p.status) ? (p.status as StatusFilter) : 'afazer';
  return { view, status };
}

export default function Agenda() {
  const params = useLocalSearchParams<{ view?: string; status?: string; tab?: string }>();
  const { data } = useStore();
  const clients = useClientMap();
  const now = useNow();

  const initial = fromParams(params);
  const [view, setView] = useState<View_>(initial.view);
  const [status, setStatus] = useState<StatusFilter>(initial.status);
  const [selected, setSelected] = useState(() => startOfDay(new Date()));

  // Abrir a aba por um link (ex.: "Ver atrasados") troca a visão sem efeito colateral.
  const paramKey = `${params.view}|${params.status}|${params.tab}`;
  const [lastParamKey, setLastParamKey] = useState(paramKey);
  if (paramKey !== lastParamKey) {
    setLastParamKey(paramKey);
    const next = fromParams(params);
    setView(next.view);
    setStatus(next.status);
  }

  const visible = useMemo(() => data.jobs.filter((j) => j.status !== 'cancelado'), [data.jobs]);
  const onDay = (d: Date) => visible.filter((j) => isSameDay(new Date(j.date), d)).sort(byDateAsc);

  const today = startOfDay(new Date(now));
  const weekStart = startOfWeek(selected);
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const statusList = useMemo(() => {
    const f = STATUS_FILTERS.find((s) => s.value === status)!;
    return data.jobs.filter((j) => f.test(j, now)).sort(f.desc ? byDateDesc : byDateAsc);
  }, [data.jobs, status, now]);

  const counts = useMemo(
    () => Object.fromEntries(STATUS_FILTERS.map((f) => [f.value, data.jobs.filter((j) => f.test(j, now)).length])) as Record<StatusFilter, number>,
    [data.jobs, now],
  );

  const shift = (dir: 1 | -1) => {
    if (view === 'mes') setSelected(new Date(selected.getFullYear(), selected.getMonth() + dir, 1));
    else setSelected(addDays(selected, 7 * dir));
  };

  const subtitle = view === 'status' ? `${plural(counts.afazer + counts.atrasados, 'serviço a realizar', 'serviços a realizar')}` : fmtMonthYear(selected.getFullYear(), selected.getMonth());

  const renderList = (jobs: Job[], showDay: boolean, emptyTitle: string, emptyAction = true) =>
    jobs.length ? (
      jobs.map((j) => <JobCard key={j.id} job={j} client={clients.get(j.clientId)} now={now} showDay={showDay} />)
    ) : (
      <Card>
        <EmptyState
          icon="sunny-outline"
          title={emptyTitle}
          action={emptyAction ? 'Agendar neste dia' : undefined}
          onAction={() => router.push(`/servico/form?date=${selected.toISOString()}`)}
        />
      </Card>
    );

  return (
    <Screen safeTop>
      <PageHeader
        title="Agenda"
        subtitle={subtitle}
        right={<IconButton icon="add" color="#fff" bg={colors.primary} label="Novo serviço" onPress={() => router.push(`/servico/form?date=${selected.toISOString()}`)} />}
      />

      <Segmented options={VIEWS} value={view} onChange={setView} />

      {view !== 'status' ? (
        <Card style={{ padding: spacing.md, gap: spacing.sm }}>
          <View style={styles.nav}>
            <Pressable onPress={() => shift(-1)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Anterior">
              <Ionicons name="chevron-back" size={20} color={colors.textMuted} />
            </Pressable>
            <Pressable onPress={() => setSelected(today)} accessibilityRole="button">
              <Text style={styles.todayLink}>Hoje</Text>
            </Pressable>
            <Pressable onPress={() => shift(1)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Próximo">
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </Pressable>
          </View>
          {view === 'mes' ? (
            <MonthGrid selected={selected} today={today} jobs={visible} now={now} onSelect={setSelected} />
          ) : (
            <View style={styles.week}>
              {week.map((d) => {
                const sel = isSameDay(d, selected);
                const jobs = onDay(d);
                const late = jobs.some((j) => isOverdue(j, now));
                return (
                  <Pressable key={d.toISOString()} onPress={() => setSelected(d)} accessibilityRole="button" accessibilityLabel={`${fmtLong(d)}, ${plural(jobs.length, 'serviço', 'serviços')}`} style={[styles.day, sel && styles.daySel]}>
                    <Text style={[styles.dayWeek, sel && { color: '#fff' }]}>{weekdayShort(d)}</Text>
                    <Text style={[styles.dayNum, sel && { color: '#fff' }, !sel && isSameDay(d, today) && { color: colors.primary }]}>{d.getDate()}</Text>
                    <View style={styles.dots}>
                      {jobs.slice(0, 3).map((j) => (
                        <View key={j.id} style={[styles.dot, { backgroundColor: sel ? '#fff' : late ? colors.danger : colors.primary }]} />
                      ))}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </Card>
      ) : (
        <ChipScroller>
          {STATUS_FILTERS.map((f) => (
            <Chip key={f.value} label={f.label} count={counts[f.value]} selected={status === f.value} color={f.color} onPress={() => setStatus(f.value)} />
          ))}
        </ChipScroller>
      )}

      {view === 'semana' ? (
        week.map((d) => {
          const jobs = onDay(d);
          return (
            <View key={d.toISOString()} style={{ gap: spacing.sm }}>
              <DayHeader date={d} jobs={jobs} today={today} />
              {jobs.length ? jobs.map((j) => <JobCard key={j.id} job={j} client={clients.get(j.clientId)} now={now} showDay={false} showAddress={false} />) : <Text style={styles.free}>Livre</Text>}
            </View>
          );
        })
      ) : view === 'status' ? (
        renderList(statusList, true, status === 'atrasados' ? 'Nenhum serviço atrasado' : 'Nada por aqui', false)
      ) : (
        <>
          <DayHeader date={selected} jobs={onDay(selected)} today={today} />
          {renderList(onDay(selected), false, 'Dia livre')}
        </>
      )}
    </Screen>
  );
}

function DayHeader({ date, jobs, today }: { date: Date; jobs: Job[]; today: Date }) {
  return (
    <View style={styles.listHeader}>
      <Text style={[styles.listTitle, isSameDay(date, today) && { color: colors.primary }]}>{cap(fmtLong(date))}</Text>
      <Text style={styles.listMeta}>
        {plural(jobs.length, 'serviço', 'serviços')}
        {jobs.length ? ` • ${money(jobs.reduce((s, j) => s + j.price, 0))}` : ''}
      </Text>
    </View>
  );
}

function MonthGrid({ selected, today, jobs, now, onSelect }: { selected: Date; today: Date; jobs: Job[]; now: number; onSelect: (d: Date) => void }) {
  const first = startOfMonth(selected);
  const gridStart = startOfWeek(first);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const byDay = new Map<string, Job[]>();
  for (const j of jobs) {
    const key = startOfDay(new Date(j.date)).toDateString();
    byDay.set(key, [...(byDay.get(key) ?? []), j]);
  }
  return (
    <View style={{ gap: 4 }}>
      <View style={styles.monthRow}>
        {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((w) => (
          <Text key={w} style={styles.monthWeek}>{w}</Text>
        ))}
      </View>
      {Array.from({ length: 6 }, (_, row) => (
        <View key={row} style={styles.monthRow}>
          {cells.slice(row * 7, row * 7 + 7).map((d) => {
            const inMonth = d.getMonth() === first.getMonth();
            const sel = isSameDay(d, selected);
            const list = byDay.get(d.toDateString()) ?? [];
            const late = list.some((j) => isOverdue(j, now));
            return (
              <Pressable key={d.toISOString()} onPress={() => onSelect(d)} accessibilityRole="button" accessibilityLabel={`${d.getDate()}, ${plural(list.length, 'serviço', 'serviços')}`} style={[styles.monthCell, sel && styles.daySel]}>
                <Text style={[styles.monthNum, !inMonth && { color: colors.textSoft }, isSameDay(d, today) && !sel && { color: colors.primary, fontWeight: '800' }, sel && { color: '#fff' }]}>
                  {d.getDate()}
                </Text>
                {list.length ? (
                  <View style={[styles.monthBadge, { backgroundColor: sel ? '#fff' : late ? colors.dangerSoft : colors.primarySoft }]}>
                    <Text style={[styles.monthBadgeText, { color: late ? colors.danger : colors.primary }]}>{list.length}</Text>
                  </View>
                ) : (
                  <View style={{ height: 16 }} />
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 4 },
  todayLink: { fontSize: 13, fontWeight: '700', color: colors.primary },
  week: { flexDirection: 'row', gap: 4 },
  day: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: radius.md, gap: 2 },
  daySel: { backgroundColor: colors.primary },
  dayWeek: { fontSize: 11, color: colors.textMuted, fontWeight: '600' },
  dayNum: { fontSize: 18, fontWeight: '800', color: colors.text },
  dots: { flexDirection: 'row', gap: 2, height: 5 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  monthRow: { flexDirection: 'row', gap: 4 },
  monthWeek: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '700', color: colors.textMuted },
  monthCell: { flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: radius.sm, gap: 2 },
  monthNum: { fontSize: 14, fontWeight: '600', color: colors.text },
  monthBadge: { minWidth: 18, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  monthBadgeText: { fontSize: 10, fontWeight: '800' },
  listHeader: { gap: 2 },
  listTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  listMeta: { fontSize: 13, color: colors.textMuted },
  free: { fontSize: 13, color: colors.textSoft, marginLeft: 4 },
});
