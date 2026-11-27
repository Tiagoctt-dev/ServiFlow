import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { DateTimePicker } from '@/components/Pickers';
import { useToast } from '@/components/Toast';
import { Button, Card, Chip, Field, Row, Screen } from '@/components/ui';
import { EXPENSE_CATEGORIES } from '@/lib/constants';
import { goBack } from '@/lib/nav';
import { confirm } from '@/lib/platform';
import { useStore } from '@/lib/store';
import { moneyInput, parseMoney } from '@/lib/utils';
import { colors, spacing } from '@/theme';
import type { ExpenseCategory } from '@/types';

export default function ExpenseForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, addExpense, updateExpense, deleteExpense } = useStore();
  const toast = useToast();
  const editing = data.expenses.find((e) => e.id === id);

  const [description, setDescription] = useState(editing?.description ?? '');
  const [category, setCategory] = useState<ExpenseCategory>(editing?.category ?? 'material');
  const [amount, setAmount] = useState(moneyInput(editing?.amount ?? 0));
  const [date, setDate] = useState(() => (editing ? new Date(editing.date) : new Date()));
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = () => {
    const value = parseMoney(amount);
    const e: Record<string, string> = {};
    if (!description.trim()) e.description = 'Descreva a despesa.';
    if (value <= 0) e.amount = 'Informe um valor maior que zero.';
    setErrors(e);
    if (Object.keys(e).length) return;
    const payload = { description: description.trim(), category, amount: value, date: date.toISOString(), notes: notes.trim() || undefined };
    if (editing) updateExpense(editing.id, payload);
    else addExpense(payload);
    toast(editing ? 'Despesa atualizada' : 'Despesa registrada');
    goBack('/financeiro');
  };

  const remove = () =>
    editing &&
    confirm('Excluir despesa', `Excluir "${editing.description}"?`, () => {
      deleteExpense(editing.id);
      toast('Despesa excluída', 'info');
      goBack('/financeiro');
    }, 'Excluir');

  return (
    <Screen>
      <Stack.Screen options={{ title: editing ? 'Editar despesa' : 'Nova despesa' }} />
      <Field label="Descrição" value={description} onChangeText={setDescription} placeholder="Ex.: Cabos e disjuntores" autoFocus={!editing} error={errors.description} />
      <Field label="Valor" prefix="R$" value={amount} onChangeText={setAmount} placeholder="0,00" keyboardType="decimal-pad" error={errors.amount} />
      <View style={{ gap: spacing.sm }}>
        <Text style={styles.label}>Categoria</Text>
        <Row style={{ flexWrap: 'wrap' }}>
          {(Object.keys(EXPENSE_CATEGORIES) as ExpenseCategory[]).map((c) => (
            <Chip key={c} label={EXPENSE_CATEGORIES[c].label} icon={EXPENSE_CATEGORIES[c].icon} selected={category === c} onPress={() => setCategory(c)} color={colors.warning} />
          ))}
        </Row>
      </View>
      <Card>
        <DateTimePicker value={date} onChange={setDate} daysBack={90} daysForward={7} showTime={false} />
      </Card>
      <Field label="Observações (opcional)" value={notes} onChangeText={setNotes} placeholder="Fornecedor, nota fiscal..." multiline />
      <Button title={editing ? 'Salvar alterações' : 'Registrar despesa'} icon="checkmark-circle" onPress={save} />
      {editing ? <Button title="Excluir despesa" icon="trash-outline" variant="danger" onPress={remove} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '700', color: colors.text },
});
