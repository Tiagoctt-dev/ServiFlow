import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { JOB_STATUS, OVERDUE_META, PAYMENT_STATUS } from '@/lib/constants';
import { isOverdue, paymentStatus } from '@/lib/domain';
import { fmtDuration, fmtTime, money, relativeDay } from '@/lib/utils';
import { colors, spacing } from '@/theme';
import type { Client, Job } from '@/types';
import { Avatar, Badge, Card } from './ui';

/** `now` vem da tela (não chamamos Date.now() durante a renderização). */
export function JobCard({ job, client, now, showDay = true, showAddress = true }: { job: Job; client?: Client; now: number; showDay?: boolean; showAddress?: boolean }) {
  const overdue = isOverdue(job, now);
  const st = overdue ? OVERDUE_META : JOB_STATUS[job.status];
  const pay = PAYMENT_STATUS[paymentStatus(job)];
  return (
    <Card
      onPress={() => router.push(`/servico/${job.id}`)}
      style={styles.card}
      accessibilityLabel={`${job.title}, ${client?.name ?? 'cliente'}, ${relativeDay(job.date)} às ${fmtTime(job.date)}, ${st.label}`}
    >
      <View style={[styles.stripe, { backgroundColor: st.color }]} />
      <View style={styles.time}>
        <Text style={[styles.hour, job.status === 'cancelado' && styles.strike]}>{fmtTime(job.date)}</Text>
        <Text style={styles.day}>{showDay ? relativeDay(job.date) : fmtDuration(job.durationMin)}</Text>
      </View>
      <Avatar name={client?.name ?? '?'} size={38} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={styles.title} numberOfLines={1}>{job.title}</Text>
        <Text style={styles.sub} numberOfLines={1}>{client?.name ?? 'Cliente removido'}</Text>
        {showAddress && client?.address ? <Text style={styles.address} numberOfLines={1}>📍 {client.address}</Text> : null}
        <View style={styles.badges}>
          <Badge label={st.label} color={st.color} bg={st.bg} icon={st.icon} />
          {job.status === 'concluido' ? <Badge label={pay.label} color={pay.color} bg={pay.bg} /> : null}
        </View>
      </View>
      <Text style={styles.price}>{money(job.price)}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingLeft: spacing.lg + 4, paddingVertical: spacing.lg, overflow: 'hidden' },
  stripe: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  time: { width: 56 },
  hour: { fontSize: 17, fontWeight: '800', color: colors.text },
  strike: { textDecorationLine: 'line-through', color: colors.textMuted },
  day: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
  title: { fontSize: 15, fontWeight: '700', color: colors.text },
  sub: { fontSize: 13, color: colors.textMuted, flexShrink: 1 },
  address: { fontSize: 12, color: colors.textSoft },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2, flexWrap: 'wrap' },
  price: { fontSize: 14, fontWeight: '800', color: colors.text, alignSelf: 'flex-start' },
});
