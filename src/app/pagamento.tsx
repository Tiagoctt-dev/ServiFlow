import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { DateTimePicker } from '@/components/Pickers';
import { useToast } from '@/components/Toast';
import { Avatar, Banner, Button, Card, Chip, EmptyState, Field, ListItem, ProgressBar, Row, Screen, SectionTitle } from '@/components/ui';
import { PAYMENT_METHODS } from '@/lib/constants';
import { byDateAsc, cents, remaining, validatePayment } from '@/lib/domain';
import { goBack } from '@/lib/nav';
import { useClientMap, useStore } from '@/lib/store';
import { fmtDate, money, moneyInput, parseMoney } from '@/lib/utils';
import { colors, spacing } from '@/theme';
import type { PaymentMethod } from '@/types';

export default function PaymentScreen() {
  const params = useLocalSearchParams<{ jobId?: string }>();
  const { data, addPayment } = useStore();
  const clients = useClientMap();
  const toast = useToast();
  const [jobId, setJobId] = useState(params.jobId);
  const job = data.jobs.find((j) => j.id === jobId);

  const [amount, setAmount] = useState(() => moneyInput(job ? remaining(job) : 0));
  const [method, setMethod] = useState<PaymentMethod>('pix');
  const [date, setDate] = useState(() => new Date());
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string>();

  const pending = useMemo(
    () =>
      data.jobs
        .filter((j) => j.status !== 'cancelado' && j.price > 0 && remaining(j) > 0)
        .sort((a, b) => (a.status === 'concluido' ? 0 : 1) - (b.status === 'concluido' ? 0 : 1) || byDateAsc(a, b)),
    [data.jobs],
  );

  const pick = (id: string) => {
    const j = data.jobs.find((x) => x.id === id);
    setJobId(id);
    setAmount(moneyInput(j ? remaining(j) : 0));
    setError(undefined);
  };

  if (!job) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Registrar pagamento' }} />
        <SectionTitle title="Qual serviço foi pago?" />
        {pending.length ? (
          <Card style={{ paddingVertical: 4 }}>
            {pending.map((j, i) => (
              <ListItem
                key={j.id}
                icon={j.status === 'concluido' ? 'checkmark-circle-outline' : 'calendar-outline'}
                tone={j.status === 'concluido' ? 'danger' : 'primary'}
                title={`${clients.get(j.clientId)?.name ?? 'Cliente'} • ${money(remaining(j))}`}
                subtitle={`${j.title} • ${fmtDate(j.date)}${j.status !== 'concluido' ? ' • ainda não concluído (sinal/entrada)' : ''}`}
                onPress={() => pick(j.id)}
                last={i === pending.length - 1}
              />
            ))}
          </Card>
        ) : (
          <Card>
            <EmptyState icon="happy-outline" title="Nada a receber" subtitle="Todos os serviços com valor definido já estão pagos." />
          </Card>
        )}
      </Screen>
    );
  }

  const client = clients.get(job.clientId);
  const open = remaining(job);
  const value = cents(parseMoney(amount));
  const after = Math.max(0, cents(open - value));

  const save = () => {
    const err = validatePayment(job, value);
    if (err) return setError(err);
    const res = addPayment({ jobId: job.id, amount: value, method, date: date.toISOString(), notes: notes.trim() || undefined });
    if (!res.ok) return setError(res.error);
    toast(after <= 0 ? `Pago! ${money(value)} via ${PAYMENT_METHODS[method].label}` : `${money(value)} registrado • faltam ${money(after)}`);
    goBack('/financeiro');
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Registrar pagamento' }} />
      <Card style={{ gap: spacing.md }}>
        <Row gap={spacing.md}>
          <Avatar name={client?.name ?? '?'} size={42} />
          <View style={{ flex: 1 }}>
            <Text style={styles.title} numberOfLines={1}>{job.title}</Text>
            <Text style={styles.sub}>{client?.name} • {fmtDate(job.date)}</Text>
          </View>
          {!params.jobId ? <Button title="Trocar" variant="ghost" small onPress={() => setJobId(undefined)} /> : null}
        </Row>
        <ProgressBar value={job.paidAmount / job.price} />
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={styles.sub}>Recebido {money(job.paidAmount)} de {money(job.price)}</Text>
          <Text style={[styles.sub, { color: colors.danger, fontWeight: '700' }]}>Em aberto {money(open)}</Text>
        </Row>
      </Card>

      {job.status !== 'concluido' ? (
        <Banner tone="info" icon="information-circle-outline" text="Este serviço ainda não foi concluído. O valor entra como sinal/entrada no mês de hoje." />
      ) : null}

      <View style={{ gap: spacing.sm }}>
        <Field
          label="Valor recebido"
          prefix="R$"
          value={amount}
          onChangeText={(t) => {
            setAmount(t);
            setError(undefined);
          }}
          keyboardType="decimal-pad"
          error={error}
          hint={value > 0 && !error ? (after > 0 ? `Pagamento parcial: ainda faltarão ${money(after)}.` : 'Quita o serviço.') : undefined}
        />
        <Row>
          <Chip label={`Total ${money(open)}`} selected={value === open} onPress={() => setAmount(moneyInput(open))} />
          <Chip label={`Metade ${money(cents(open / 2))}`} selected={value === cents(open / 2)} onPress={() => setAmount(moneyInput(cents(open / 2)))} />
        </Row>
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text style={styles.label}>Forma de pagamento</Text>
        <Row style={{ flexWrap: 'wrap' }}>
          {(Object.keys(PAYMENT_METHODS) as PaymentMethod[]).map((m) => (
            <Chip key={m} label={PAYMENT_METHODS[m].label} icon={PAYMENT_METHODS[m].icon} selected={method === m} onPress={() => setMethod(m)} color={colors.success} />
          ))}
        </Row>
      </View>

      <Card>
        <DateTimePicker value={date} onChange={setDate} daysBack={60} daysForward={0} showTime={false} label="Data do recebimento" />
      </Card>

      <Field label="Observação (opcional)" value={notes} onChangeText={setNotes} placeholder="Ex.: comprovante enviado no WhatsApp" />

      <Button title={`Registrar ${money(value)}`} icon="checkmark-circle" variant="success" disabled={value <= 0} onPress={save} />
      <Button title="Cancelar" variant="ghost" small onPress={() => (router.canGoBack() ? router.back() : router.replace('/financeiro'))} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 16, fontWeight: '800', color: colors.text },
  sub: { fontSize: 12, color: colors.textMuted },
  label: { fontSize: 13, fontWeight: '700', color: colors.text },
});
