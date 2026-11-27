import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useStore } from '@/lib/store';
import { addDays, firstName, isSameDay, monthShort, normalize, pad, startOfDay, weekdayShort } from '@/lib/utils';
import { colors, radius, spacing } from '@/theme';
import { Avatar, Chip } from './ui';

/* ---------------- Data e hora (igual em Android, iOS e web) ---------------- */

export function DateTimePicker({
  value, onChange, daysBack = 0, daysForward = 60, showTime = true, label = 'Data',
}: { value: Date; onChange: (d: Date) => void; daysBack?: number; daysForward?: number; showTime?: boolean; label?: string }) {
  const [today] = useState(() => startOfDay(new Date()));
  const days = useMemo(() => {
    const list = Array.from({ length: daysBack + daysForward + 1 }, (_, i) => addDays(today, i - daysBack));
    if (!list.some((d) => isSameDay(d, value))) {
      list.push(startOfDay(value));
      list.sort((a, b) => a.getTime() - b.getTime());
    }
    return list;
  }, [value, today, daysBack, daysForward]);
  const selectedIndex = days.findIndex((d) => isSameDay(d, value));

  const times = useMemo(() => {
    const t: { h: number; m: number }[] = [];
    for (let h = 6; h <= 21; h++) for (const m of [0, 30]) t.push({ h, m });
    if (!t.some((x) => x.h === value.getHours() && x.m === value.getMinutes())) {
      t.push({ h: value.getHours(), m: value.getMinutes() });
      t.sort((a, b) => a.h * 60 + a.m - (b.h * 60 + b.m));
    }
    return t;
  }, [value]);

  const setDay = (d: Date) => {
    const next = new Date(d);
    next.setHours(value.getHours(), value.getMinutes(), 0, 0);
    onChange(next);
  };
  const setTime = (h: number, m: number) => {
    const next = new Date(value);
    next.setHours(h, m, 0, 0);
    onChange(next);
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={styles.label}>{label}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
        contentOffset={{ x: Math.max(0, selectedIndex - 2) * 66, y: 0 }}
      >
        {days.map((d) => {
          const sel = isSameDay(d, value);
          return (
            <Pressable key={d.toISOString()} onPress={() => setDay(d)} accessibilityRole="button" accessibilityState={{ selected: sel }} style={[styles.day, sel && styles.daySel]}>
              <Text style={[styles.dayWeek, sel && { color: '#fff' }]}>{isSameDay(d, today) ? 'Hoje' : weekdayShort(d)}</Text>
              <Text style={[styles.dayNum, sel && { color: '#fff' }]}>{d.getDate()}</Text>
              <Text style={[styles.dayWeek, sel && { color: '#fff' }]}>{monthShort(d.getMonth())}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {showTime ? (
        <>
          <Text style={[styles.label, { marginTop: 4 }]}>Horário</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} contentOffset={{ x: 6 * 70, y: 0 }}>
            {times.map(({ h, m }) => (
              <Chip key={`${h}:${m}`} label={`${pad(h)}:${pad(m)}`} selected={value.getHours() === h && value.getMinutes() === m} onPress={() => setTime(h, m)} />
            ))}
          </ScrollView>
        </>
      ) : null}
    </View>
  );
}

/* ---------------- Cliente ---------------- */

export function ClientPicker({ value, onChange, label = 'Cliente' }: { value?: string; onChange: (id: string) => void; label?: string }) {
  const { data } = useStore();
  const [q, setQ] = useState('');
  const showSearch = data.clients.length > 8;
  const clients = useMemo(() => {
    const term = normalize(q.trim());
    const list = [...data.clients].filter((c) => !term || normalize(c.name).includes(term)).sort((a, b) => a.name.localeCompare(b.name));
    const idx = list.findIndex((c) => c.id === value);
    if (idx > 0) list.unshift(...list.splice(idx, 1));
    return list;
  }, [data.clients, value, q]);

  return (
    <View style={{ gap: spacing.sm }}>
      <Text style={styles.label}>{label}</Text>
      {showSearch ? (
        <View style={styles.search}>
          <Ionicons name="search" size={16} color={colors.textSoft} />
          <TextInput value={q} onChangeText={setQ} placeholder="Buscar cliente" placeholderTextColor={colors.textSoft} style={styles.searchInput} />
        </View>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        <Pressable onPress={() => router.push('/cliente/form')} accessibilityRole="button" accessibilityLabel="Cadastrar novo cliente" style={styles.client}>
          <View style={styles.newClient}>
            <Ionicons name="add" size={22} color={colors.primary} />
          </View>
          <Text style={styles.clientName}>Novo</Text>
        </Pressable>
        {clients.map((c) => {
          const sel = c.id === value;
          return (
            <Pressable key={c.id} onPress={() => onChange(c.id)} accessibilityRole="button" accessibilityLabel={c.name} accessibilityState={{ selected: sel }} style={[styles.client, sel && styles.clientSel]}>
              <Avatar name={c.name} size={40} />
              <Text style={[styles.clientName, sel && { color: colors.primary }]} numberOfLines={1}>
                {firstName(c.name)}
              </Text>
              {sel ? <Ionicons name="checkmark-circle" size={18} color={colors.primary} style={styles.check} /> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '700', color: colors.text },
  day: {
    width: 58, paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.card, alignItems: 'center',
    borderWidth: 1, borderColor: colors.border, gap: 2,
  },
  daySel: { backgroundColor: colors.primary, borderColor: colors.primary },
  dayWeek: { fontSize: 11, color: colors.textMuted, fontWeight: '600' },
  dayNum: { fontSize: 20, fontWeight: '800', color: colors.text },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderRadius: radius.md, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.border },
  searchInput: { flex: 1, height: 40, fontSize: 14, color: colors.text },
  client: {
    width: 76, alignItems: 'center', gap: 6, paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.card,
    borderWidth: 1.5, borderColor: colors.border,
  },
  clientSel: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  clientName: { fontSize: 12, fontWeight: '600', color: colors.text, maxWidth: 66 },
  newClient: { width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  check: { position: 'absolute', top: 4, right: 4 },
});
