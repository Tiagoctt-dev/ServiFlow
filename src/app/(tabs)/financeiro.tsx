import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Avatar, Button, Card, EmptyState, ListItem, PageHeader, Row, Screen, SectionTitle } from '@/components/ui';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from '@/lib/constants';
import { debtors, monthOf, monthlySeries, monthSummary, shiftMonth, totalReceivable, type MonthRef } from '@/lib/domain';
import { useNow } from '@/lib/hooks';
import { useClientMap, useStore } from '@/lib/store';
import { cap, fmtDate, fmtMonthYear, money, monthShort, plural } from '@/lib/utils';
import { chartColors, colors, radius, spacing } from '@/theme';

const sameRef = (a: MonthRef, b: MonthRef) => a.year === b.year && a.month === b.month;

export default function Financeiro() {
  const { data } = useStore();
  const clients = useClientMap();
  const now = useNow();
  const current = monthOf(new Date(now));
  const [ref, setRef] = useState<MonthRef>(current);
  const isCurrent = sameRef(ref, current);

  const summary = useMemo(() => monthSummary(data, ref), [data, ref]);
  const series = useMemo(() => monthlySeries(data, ref, 6), [data, ref]);
  const owing = useMemo(() => debtors(data), [data]);
  const receivable = totalReceivable(data.jobs);

  const entries = useMemo(
    () =>
      [
        ...summary.payments.map((p) => ({ kind: 'in' as const, id: p.id, date: p.date, amount: p.amount, item: p })),
        ...summary.expenseList.map((e) => ({ kind: 'out' as const, id: e.id, date: e.date, amount: e.amount, item: e })),
      ].sort((a, b) => +new Date(b.date) - +new Date(a.date)),
    [summary],
  );

  return (
    <Screen safeTop>
      <PageHeader title="Financeiro" subtitle="Faturamento, recebimentos e despesas" />

      <View style={styles.monthNav}>
        <Pressable onPress={() => setRef(shiftMonth(ref, -1))} hitSlop={10} accessibilityRole="button" accessibilityLabel="Mês anterior">
          <Ionicons name="chevron-back" size={22} color={colors.textMuted} />
        </Pressable>
        <Pressable onPress={() => setRef(current)} accessibilityRole="button" accessibilityLabel="Voltar ao mês atual">
          <Text style={styles.monthTitle}>{fmtMonthYear(ref.year, ref.month)}</Text>
          {!isCurrent ? <Text style={styles.monthBack}>voltar ao mês atual</Text> : null}
        </Pressable>
        <Pressable onPress={() => setRef(shiftMonth(ref, 1))} disabled={isCurrent} hitSlop={10} accessibilityRole="button" accessibilityLabel="Próximo mês">
          <Ionicons name="chevron-forward" size={22} color={isCurrent ? colors.border : colors.textMuted} />
        </Pressable>
      </View>

      <View style={styles.hero}>
        <Text style={styles.heroLabel}>Recebido no mês</Text>
        <Text style={styles.heroValue} accessibilityLabel={`Recebido no mês: ${money(summary.received)}`}>{money(summary.received)}</Text>
        <View style={styles.heroRow}>
          <HeroStat label="Faturado" value={money(summary.billed)} />
          <HeroStat label="Despesas" value={money(summary.expenses)} />
          <HeroStat label="Lucro estimado" value={money(summary.profit)} negative={summary.profit < 0} />
        </View>
        <Text style={styles.heroNote}>
          Faturado = serviços concluídos no mês ({summary.completedCount}). Recebido = dinheiro que entrou. Lucro estimado = recebido − despesas.
          {summary.scheduled ? ` Ainda agendado: ${money(summary.scheduled)}.` : ''}
        </Text>
      </View>

      <Row>
        <Button title="Registrar pagamento" icon="cash-outline" variant="success" small flex onPress={() => router.push('/pagamento')} />
        <Button title="Nova despesa" icon="remove-circle-outline" variant="ghost" small flex onPress={() => router.push('/despesa/form')} />
      </Row>

      <Card style={{ gap: spacing.md }}>
        <Text style={styles.cardTitle}>Últimos 6 meses</Text>
        <BarChart series={series} selected={ref} onSelect={setRef} />
      </Card>

      <SectionTitle title="A receber" action={receivable ? money(receivable) : undefined} />
      <Card style={{ paddingVertical: 4 }}>
        {owing.length ? (
          owing.map((d, i) => (
            <View key={d.client.id} style={[styles.debtor, i < owing.length - 1 && styles.divider]}>
              <Pressable onPress={() => router.push(`/cliente/${d.client.id}`)} accessibilityRole="button" style={styles.debtorMain}>
                <Avatar name={d.client.name} size={38} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.title} numberOfLines={1}>{d.client.name}</Text>
                  <Text style={styles.sub} numberOfLines={1}>
                    {plural(d.jobs.length, 'serviço', 'serviços')} • desde {fmtDate(d.since)}
                  </Text>
                </View>
                <Text style={[styles.amount, { color: colors.danger }]}>{money(d.amount)}</Text>
              </Pressable>
              <Row>
                <Button title="Cobrar" icon="logo-whatsapp" variant="secondary" small flex onPress={() => router.push(`/mensagem?jobId=${d.jobs[0].id}&type=cobranca`)} />
                <Button title="Registrar" icon="checkmark" variant="ghost" small flex onPress={() => router.push(`/pagamento?jobId=${d.jobs[0].id}`)} />
              </Row>
            </View>
          ))
        ) : (
          <EmptyState icon="happy-outline" title="Ninguém devendo" subtitle="Todos os serviços concluídos estão pagos." />
        )}
      </Card>

      <SectionTitle title={`Lançamentos de ${cap(monthShort(ref.month))}`} count={entries.length} />
      <Card style={{ paddingVertical: 4 }}>
        {entries.length ? (
          entries.map((e, i) => {
            const last = i === entries.length - 1;
            if (e.kind === 'in') {
              const job = data.jobs.find((j) => j.id === e.item.jobId);
              return (
                <ListItem
                  key={e.id}
                  icon={PAYMENT_METHODS[e.item.method].icon}
                  tone="success"
                  title={clients.get(e.item.clientId)?.name ?? 'Cliente'}
                  subtitle={`${fmtDate(e.date)} • ${PAYMENT_METHODS[e.item.method].label} • ${job?.title ?? 'serviço removido'}`}
                  right={<Text style={[styles.amount, { color: colors.success }]}>+ {money(e.amount)}</Text>}
                  onPress={job ? () => router.push(`/servico/${job.id}`) : undefined}
                  last={last}
                />
              );
            }
            return (
              <ListItem
                key={e.id}
                icon={EXPENSE_CATEGORIES[e.item.category].icon}
                tone="warning"
                title={e.item.description}
                subtitle={`${fmtDate(e.date)} • ${EXPENSE_CATEGORIES[e.item.category].label}`}
                right={<Text style={styles.amount}>− {money(e.amount)}</Text>}
                onPress={() => router.push(`/despesa/form?id=${e.id}`)}
                last={last}
              />
            );
          })
        ) : (
          <Text style={[styles.sub, { padding: spacing.md }]}>Nenhum pagamento ou despesa neste mês.</Text>
        )}
      </Card>
    </Screen>
  );
}

function HeroStat({ label, value, negative }: { label: string; value: string; negative?: boolean }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.heroSmallLabel}>{label}</Text>
      <Text style={[styles.heroSmall, negative && { color: '#FCA5A5' }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

type Point = { ref: MonthRef; billed: number; received: number; expenses: number };

/** Barras agrupadas (faturado × recebido). Tocar num mês seleciona e mostra os valores. */
function BarChart({ series, selected, onSelect }: { series: Point[]; selected: MonthRef; onSelect: (r: MonthRef) => void }) {
  const max = Math.max(1, ...series.flatMap((p) => [p.billed, p.received]));
  const sel = series.find((p) => sameRef(p.ref, selected)) ?? series[series.length - 1];
  const H = 130;
  return (
    <View style={{ gap: spacing.md }}>
      <Row gap={spacing.lg}>
        <Legend color={chartColors.billed} label="Faturado" />
        <Legend color={chartColors.received} label="Recebido" />
      </Row>
      <View style={[styles.chart, { height: H + 22 }]}>
        {series.map((p) => {
          const active = sameRef(p.ref, sel.ref);
          return (
            <Pressable
              key={`${p.ref.year}-${p.ref.month}`}
              onPress={() => onSelect(p.ref)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${fmtMonthYear(p.ref.year, p.ref.month)}: faturado ${money(p.billed)}, recebido ${money(p.received)}`}
              style={styles.barCol}
            >
              <View style={[styles.bars, { height: H, opacity: active ? 1 : 0.45 }]}>
                <View style={[styles.bar, { height: Math.max(2, (p.billed / max) * H), backgroundColor: chartColors.billed }]} />
                <View style={[styles.bar, { height: Math.max(2, (p.received / max) * H), backgroundColor: chartColors.received }]} />
              </View>
              <Text style={[styles.barLabel, active && { color: colors.text, fontWeight: '800' }]}>{monthShort(p.ref.month)}</Text>
            </Pressable>
          );
        })}
        <View style={[styles.baseline, { bottom: 22 }]} />
      </View>
      <View style={styles.readout}>
        <Text style={styles.readoutTitle}>{fmtMonthYear(sel.ref.year, sel.ref.month)}</Text>
        <Row style={{ justifyContent: 'space-between' }}>
          <Readout color={chartColors.billed} label="Faturado" value={money(sel.billed)} />
          <Readout color={chartColors.received} label="Recebido" value={money(sel.received)} />
          <Readout label="Despesas" value={money(sel.expenses)} />
        </Row>
      </View>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <Row gap={6}>
      <View style={[styles.swatch, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </Row>
  );
}

function Readout({ color, label, value }: { color?: string; label: string; value: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Row gap={5}>
        {color ? <View style={[styles.swatch, { backgroundColor: color }]} /> : null}
        <Text style={styles.sub}>{label}</Text>
      </Row>
      <Text style={styles.readoutValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  monthNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 },
  monthTitle: { fontSize: 16, fontWeight: '800', color: colors.text, textAlign: 'center' },
  monthBack: { fontSize: 11, fontWeight: '700', color: colors.primary, textAlign: 'center' },
  hero: { backgroundColor: colors.text, borderRadius: radius.xl, padding: spacing.xl, gap: 4 },
  heroLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 13, fontWeight: '600' },
  heroValue: { color: '#fff', fontSize: 34, fontWeight: '800', letterSpacing: -1 },
  heroRow: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md },
  heroSmallLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 12 },
  heroSmall: { color: '#fff', fontSize: 15, fontWeight: '700' },
  heroNote: { color: 'rgba(255,255,255,0.55)', fontSize: 11, lineHeight: 16, marginTop: spacing.md },
  cardTitle: { fontSize: 14, fontWeight: '800', color: colors.text },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  barCol: { flex: 1, alignItems: 'center', gap: 6 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 2, width: '100%', justifyContent: 'center' },
  bar: { flex: 1, maxWidth: 18, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  baseline: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: chartColors.baseline },
  barLabel: { fontSize: 12, color: colors.textMuted, textTransform: 'capitalize', height: 16 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  legendText: { fontSize: 12, fontWeight: '600', color: colors.text },
  readout: { backgroundColor: colors.bg, borderRadius: radius.md, padding: spacing.md, gap: 8 },
  readoutTitle: { fontSize: 13, fontWeight: '800', color: colors.text },
  readoutValue: { fontSize: 15, fontWeight: '800', color: colors.text },
  debtor: { paddingVertical: spacing.md, gap: spacing.sm },
  debtorMain: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.border },
  title: { fontSize: 14, fontWeight: '700', color: colors.text },
  sub: { fontSize: 12, color: colors.textMuted },
  amount: { fontSize: 15, fontWeight: '800', color: colors.text },
});
