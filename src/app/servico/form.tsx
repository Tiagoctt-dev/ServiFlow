import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ClientPicker, DateTimePicker } from '@/components/Pickers';
import { useToast } from '@/components/Toast';
import { AIBadge, Banner, Button, Card, Chip, Field, Row, Screen } from '@/components/ui';
import { suggestPrice, type PriceSuggestion } from '@/lib/ai';
import { findConflicts, quoteTotal, statusPatch } from '@/lib/domain';
import { goBack } from '@/lib/nav';
import { ensurePermission } from '@/lib/notifications';
import { confirm } from '@/lib/platform';
import { useClientMap, useStore } from '@/lib/store';
import { addDays, fmtDuration, fmtTime, money, moneyInput, parseMoney, startOfDay } from '@/lib/utils';
import { colors, radius, spacing } from '@/theme';

const DURATIONS = [30, 60, 90, 120, 180, 240, 480];

function nextSlot() {
  const d = new Date();
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
  if (d.getHours() < 7 || d.getHours() > 19) {
    const t = addDays(startOfDay(new Date()), d.getHours() > 19 ? 1 : 0);
    t.setHours(9, 0, 0, 0);
    return t;
  }
  return d;
}

function initialDate(param?: string) {
  if (!param) return nextSlot();
  const d = new Date(param);
  if (Number.isNaN(d.getTime())) return nextSlot();
  if (d.getHours() === 0) d.setHours(9, 0, 0, 0);
  return d;
}

export default function JobForm() {
  const params = useLocalSearchParams<{ id?: string; clientId?: string; quoteId?: string; date?: string; suggest?: string; reagendar?: string }>();
  const { data, addJob, updateJob, setQuoteStatus, updateQuote } = useStore();
  const clientsById = useClientMap();
  const toast = useToast();
  const editing = data.jobs.find((j) => j.id === params.id);
  const quote = data.quotes.find((q) => q.id === params.quoteId);
  const rescheduling = !!editing && !!params.reagendar;

  const [clientId, setClientId] = useState(editing?.clientId ?? quote?.clientId ?? params.clientId);
  const [title, setTitle] = useState(editing?.title ?? quote?.title ?? '');
  const [description, setDescription] = useState(
    editing?.description ?? (quote ? quote.items.map((i) => `${i.qty}× ${i.description}`).join('\n') : ''),
  );
  const [date, setDate] = useState(() => (editing && !(rescheduling && new Date(editing.date).getTime() < Date.now()) ? new Date(editing.date) : initialDate(params.date)));
  const [duration, setDuration] = useState(editing?.durationMin ?? 60);
  const [price, setPrice] = useState(moneyInput(editing?.price ?? (quote ? quoteTotal(quote) : 0)));
  const [materials, setMaterials] = useState(editing?.materials ?? '');
  const [notes, setNotes] = useState(editing?.notes ?? (quote?.paymentTerms ? `Pagamento combinado: ${quote.paymentTerms}` : ''));
  const [suggestion, setSuggestion] = useState<PriceSuggestion | null | undefined>(undefined);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const client = clientId ? clientsById.get(clientId) : undefined;
  const conflicts = useMemo(
    () => findConflicts(data.jobs, { id: editing?.id, date: date.toISOString(), durationMin: duration }),
    [data.jobs, editing?.id, date, duration],
  );
  const paidAlready = editing?.paidAmount ?? 0;

  const runSuggestion = () => setSuggestion(suggestPrice(`${title} ${description}`, data, { excludeJobId: editing?.id, durationMin: duration }));

  const persist = async () => {
    const base = {
      clientId: clientId!,
      title: title.trim(),
      description: description.trim() || undefined,
      date: date.toISOString(),
      durationMin: duration,
      price: parseMoney(price),
      materials: materials.trim() || undefined,
      notes: notes.trim() || undefined,
    };
    if (editing) {
      updateJob(editing.id, rescheduling ? { ...base, ...statusPatch(editing, 'agendado') } : base);
      toast(rescheduling ? `Reagendado para ${fmtTime(base.date)}` : 'Serviço atualizado');
      goBack(`/servico/${editing.id}`);
      return;
    }
    await ensurePermission().catch(() => false); // pede permissão de notificação uma única vez
    const job = addJob({ ...base, status: 'agendado', photosBefore: [], photosAfter: [], quoteId: quote?.id });
    if (quote) {
      setQuoteStatus(quote.id, 'aprovado');
      updateQuote(quote.id, { jobId: job.id });
    }
    toast(quote ? `Orçamento #${quote.number} aprovado e agendado` : 'Serviço agendado');
    router.replace(`/servico/${job.id}`);
  };

  const save = () => {
    const e: Record<string, string> = {};
    if (!client) e.client = 'Escolha um cliente ou cadastre um novo.';
    if (!title.trim()) e.title = 'Dê um título para o serviço.';
    const value = parseMoney(price);
    if (editing && value < paidAlready) e.price = `Já foram recebidos ${money(paidAlready)}; o valor não pode ser menor.`;
    setErrors(e);
    if (Object.keys(e).length) return;
    if (conflicts.length) {
      const c = conflicts[0];
      return confirm(
        'Conflito de horário',
        `Já existe "${c.title}" (${clientsById.get(c.clientId)?.name ?? 'cliente'}) às ${fmtTime(c.date)}, que ocupa este horário. Agendar mesmo assim?`,
        persist,
        'Agendar mesmo assim',
        false,
      );
    }
    persist();
  };

  const screenTitle = rescheduling ? 'Reagendar serviço' : editing ? 'Editar serviço' : quote ? `Agendar orçamento #${quote.number}` : 'Novo serviço';

  return (
    <Screen>
      <Stack.Screen options={{ title: screenTitle }} />

      {params.suggest ? (
        <Banner tone="ai" icon="sparkles" text="Descreva o serviço e toque em “Sugerir valor”. A sugestão compara com seu catálogo e com os serviços que você já fez." />
      ) : null}
      {quote ? <Banner tone="success" icon="document-text-outline" text={`Os dados do orçamento #${quote.number} já foram preenchidos. Escolha a data e confirme.`} /> : null}
      {rescheduling ? <Banner tone="info" icon="refresh" text="Escolha a nova data e horário. O lembrete será atualizado automaticamente." /> : null}

      {!rescheduling ? (
        <View style={{ gap: 6 }}>
          <ClientPicker value={clientId} onChange={setClientId} />
          {errors.client ? <Text style={styles.error}>{errors.client}</Text> : null}
        </View>
      ) : null}
      {!rescheduling ? (
        <>
          <Field label="Serviço" value={title} onChangeText={setTitle} placeholder="Ex.: Instalação de chuveiro elétrico" error={errors.title} />
          <Field label="Descrição / problema relatado" value={description} onChangeText={setDescription} placeholder="Detalhes do que o cliente precisa" multiline />
        </>
      ) : (
        <Card style={{ gap: 4 }}>
          <Text style={styles.label}>{title}</Text>
          <Text style={styles.muted}>{client?.name}</Text>
        </Card>
      )}

      <Card style={{ gap: spacing.md }}>
        <DateTimePicker value={date} onChange={setDate} daysBack={30} daysForward={90} />
        <Text style={styles.label}>Duração estimada</Text>
        <Row style={{ flexWrap: 'wrap' }}>
          {DURATIONS.map((d) => (
            <Chip key={d} label={fmtDuration(d)} selected={duration === d} onPress={() => setDuration(d)} />
          ))}
        </Row>
        {conflicts.length ? (
          <Banner
            tone="warning"
            icon="warning-outline"
            title="Conflito de horário"
            text={conflicts.map((c) => `${fmtTime(c.date)} — ${c.title} (${clientsById.get(c.clientId)?.name ?? 'cliente'}, ${fmtDuration(c.durationMin)})`).join('\n')}
          />
        ) : (
          <Text style={styles.ok}>✓ Horário livre na sua agenda</Text>
        )}
      </Card>

      {!rescheduling ? (
        <>
          <View style={{ gap: spacing.sm }}>
            <Row style={{ alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <Field label="Valor" prefix="R$" value={price} onChangeText={setPrice} placeholder="0,00" keyboardType="decimal-pad" error={errors.price} />
              </View>
              <Button title="Sugerir" icon="sparkles" variant="ai" onPress={runSuggestion} style={{ marginTop: 22 }} />
            </Row>

            {suggestion === null ? (
              <View style={styles.suggestion}>
                <Text style={styles.suggestionText}>
                  Não encontrei serviços parecidos no seu catálogo nem no histórico, então não há base para sugerir um valor. Descreva com mais detalhes ou cadastre o serviço no catálogo (Ajustes).
                </Text>
              </View>
            ) : suggestion ? (
              <View style={styles.suggestion}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <AIBadge source="local" />
                  <Text style={styles.range}>faixa {money(suggestion.min)} – {money(suggestion.max)}</Text>
                </Row>
                <Text style={styles.suggestedLabel}>Sugestão de valor</Text>
                <Text style={styles.suggested}>{money(suggestion.suggested)}</Text>
                <Text style={styles.suggestionText}>Baseada em:</Text>
                {suggestion.reasons.map((r) => (
                  <Text key={r} style={styles.reason}>• {r}</Text>
                ))}
                <Text style={styles.hint}>É só uma referência — você define o preço final.</Text>
                <Button title="Usar este valor" icon="checkmark" variant="ai" small onPress={() => setPrice(moneyInput(suggestion.suggested))} style={{ marginTop: 6 }} />
              </View>
            ) : null}
          </View>

          <Field label="Materiais" value={materials} onChangeText={setMaterials} placeholder="Ex.: 2 tomadas 20A, 10 m de cabo 2,5 mm²" multiline />
          <Field label="Anotações internas" value={notes} onChangeText={setNotes} placeholder="Acesso ao local, observações..." multiline />
        </>
      ) : null}

      <Button title={rescheduling ? 'Confirmar nova data' : editing ? 'Salvar alterações' : 'Agendar serviço'} icon="checkmark-circle" onPress={save} />
      {data.profile.notificationsEnabled ? (
        <Text style={styles.footnote}>🔔 Você será lembrado {fmtDuration(data.profile.notifyMinutesBefore)} antes do horário.</Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '700', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted },
  error: { fontSize: 12, color: colors.danger },
  ok: { fontSize: 12, color: colors.success, fontWeight: '600' },
  suggestion: { backgroundColor: colors.aiSoft, borderRadius: radius.lg, padding: spacing.lg, gap: 4, borderWidth: 1, borderColor: colors.aiBorder },
  suggestionText: { fontSize: 13, color: colors.aiDark },
  suggestedLabel: { fontSize: 12, color: colors.aiDark, fontWeight: '700', marginTop: 4 },
  suggested: { fontSize: 28, fontWeight: '800', color: colors.aiDark },
  range: { fontSize: 12, color: colors.aiDark, fontWeight: '600' },
  reason: { fontSize: 12, color: colors.text },
  hint: { fontSize: 11, color: colors.textMuted, marginTop: 4 },
  footnote: { fontSize: 12, color: colors.textMuted, textAlign: 'center' },
});
