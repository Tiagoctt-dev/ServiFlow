import { Ionicons } from '@expo/vector-icons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ClientPicker } from '@/components/Pickers';
import { useToast } from '@/components/Toast';
import { VoiceInput } from '@/components/VoiceInput';
import { AIBadge, Banner, Button, Card, Chip, ChipScroller, Field, Row, Screen, SectionTitle, SmallInput } from '@/components/ui';
import { generateQuoteFromDescription, type AIResult, type PriceSource } from '@/lib/ai';
import { PAYMENT_TERMS_PRESETS } from '@/lib/constants';
import { goBack } from '@/lib/nav';
import { confirm, notify } from '@/lib/platform';
import { useAIConfig, useStore } from '@/lib/store';
import { money, moneyInput, parseMoney, uid } from '@/lib/utils';
import { colors, radius, spacing } from '@/theme';
import type { QuoteItem } from '@/types';

interface EditableItem {
  id: string;
  description: string;
  qty: string;
  price: string;
  source?: PriceSource;
  reference?: string;
}

const toEditable = (i: QuoteItem, source?: PriceSource, reference?: string): EditableItem => ({
  id: i.id, description: i.description, qty: String(i.qty).replace('.', ','), price: moneyInput(i.unitPrice), source, reference,
});
const fromEditable = (i: EditableItem): QuoteItem => ({
  id: i.id,
  description: i.description.trim(),
  qty: Math.max(0.01, parseFloat(i.qty.replace(',', '.')) || 1),
  unitPrice: parseMoney(i.price),
});

const SOURCE_TAG: Record<PriceSource, { label: string; color: string; bg: string }> = {
  catalogo: { label: 'Preço do catálogo', color: colors.primary, bg: colors.primarySoft },
  historico: { label: 'Preço do histórico', color: colors.aiDark, bg: colors.aiSoft },
  definir: { label: 'Informe o valor', color: colors.danger, bg: colors.dangerSoft },
};

export default function QuoteForm() {
  const params = useLocalSearchParams<{ id?: string; clientId?: string; voice?: string; desc?: string; auto?: string }>();
  const { data, addQuote, updateQuote } = useStore();
  const ai = useAIConfig();
  const toast = useToast();
  const editing = data.quotes.find((q) => q.id === params.id);
  const autoRun = !!(params.auto && params.desc && !editing);

  const [clientId, setClientId] = useState(editing?.clientId ?? params.clientId);
  const [title, setTitle] = useState(editing?.title ?? '');
  const [items, setItems] = useState<EditableItem[]>(() => (editing ? editing.items.map((i) => toEditable(i)) : []));
  const [discount, setDiscount] = useState(moneyInput(editing?.discount ?? 0));
  const [validDays, setValidDays] = useState(editing?.validDays ?? 15);
  const [paymentTerms, setPaymentTerms] = useState(editing?.paymentTerms ?? '');
  const [notes, setNotes] = useState(editing?.notes ?? data.profile.defaultQuoteNotes ?? '');
  const [description, setDescription] = useState(editing?.description ?? params.desc ?? '');
  const [materials, setMaterials] = useState<string[]>([]);
  const [showAI, setShowAI] = useState(!editing);
  const [loading, setLoading] = useState(autoRun);
  const [meta, setMeta] = useState<Pick<AIResult<unknown>, 'source' | 'fallbackReason'>>();
  const started = useRef(false);

  const parsed = items.map(fromEditable);
  const subtotal = parsed.reduce((s, i) => s + i.qty * i.unitPrice, 0);
  const total = Math.max(0, subtotal - parseMoney(discount));
  const missing = items.filter((i) => i.description.trim() && parseMoney(i.price) <= 0).length;

  /** Chamado por botão ou pelo link do assistente. O primeiro setState vem depois do await. */
  const run = async (text: string) => {
    const res = await generateQuoteFromDescription(text, data, ai);
    setLoading(false);
    setTitle(res.value.title);
    setItems(res.value.items.map((i) => toEditable(i, i.priceSource, i.reference)));
    setMaterials(res.value.materials);
    if (res.value.notes && !notes.trim()) setNotes(res.value.notes);
    if (res.value.clientId && !clientId) setClientId(res.value.clientId);
    setMeta({ source: res.source, fallbackReason: res.fallbackReason });
  };

  const generate = () => {
    if (description.trim().length < 5) return notify('Descreva o serviço', 'Fale ou digite o que precisa ser feito.');
    setLoading(true);
    run(description);
  };

  useEffect(() => {
    if (!autoRun || started.current) return;
    started.current = true;
    run(params.desc!);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const updateItem = (id: string, patch: Partial<EditableItem>) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const persist = () => {
    const clean = parsed.filter((i) => i.description);
    const payload = {
      clientId: clientId!,
      title: title.trim() || clean[0].description,
      description: description.trim() || undefined,
      items: clean,
      discount: Math.min(parseMoney(discount), subtotal),
      validDays,
      paymentTerms: paymentTerms.trim() || undefined,
      notes: notes.trim() || undefined,
    };
    if (editing) {
      updateQuote(editing.id, payload);
      toast('Orçamento atualizado');
      goBack(`/orcamento/${editing.id}`);
    } else {
      const q = addQuote({ ...payload, status: 'rascunho' });
      toast(`Orçamento #${q.number} salvo como rascunho`);
      router.replace(`/orcamento/${q.id}`);
    }
  };

  const save = () => {
    if (!clientId) return notify('Selecione o cliente', 'Escolha um cliente ou cadastre um novo.');
    if (!parsed.some((i) => i.description)) return notify('Adicione itens', 'O orçamento precisa de pelo menos um item.');
    if (parseMoney(discount) > subtotal) return notify('Desconto inválido', 'O desconto não pode ser maior que o subtotal.');
    if (missing) {
      return confirm('Itens sem valor', `${missing} item(ns) estão sem preço. Salvar assim mesmo? Você pode completar depois, antes de enviar.`, persist, 'Salvar', false);
    }
    persist();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: editing ? `Editar orçamento #${editing.number}` : 'Novo orçamento' }} />

      {showAI ? (
        <View style={styles.aiBox}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <Row>
              <Ionicons name="sparkles" size={18} color={colors.ai} />
              <Text style={styles.aiTitle}>Montar com IA</Text>
            </Row>
            {meta?.source ? <AIBadge source={meta.source} fallbackReason={meta.fallbackReason} /> : null}
          </Row>
          <Text style={styles.aiSub}>
            Toque no microfone e descreva o serviço como se estivesse falando com o cliente. Os preços vêm do seu catálogo e do seu histórico; o que não tiver referência fica para você preencher.
          </Text>
          <VoiceInput value={description} onChangeText={setDescription} placeholder="Ex.: Instalar 3 tomadas na cozinha, trocar o disjuntor e passar 10 metros de fio para a Mariana" />
          <Button title={items.length ? 'Gerar novamente' : 'Gerar orçamento'} icon="sparkles" variant="ai" loading={loading} onPress={generate} />
        </View>
      ) : (
        <Button title="Gerar itens com IA (voz ou texto)" icon="sparkles" variant="ai" onPress={() => setShowAI(true)} />
      )}

      {meta && missing ? (
        <Banner tone="warning" icon="pricetag-outline" text={`${missing} item(ns) sem referência de preço no catálogo ou no histórico. Informe o valor antes de enviar.`} />
      ) : null}

      <ClientPicker value={clientId} onChange={setClientId} />
      <Field label="Título do orçamento" value={title} onChangeText={setTitle} placeholder="Ex.: Reforma elétrica da cozinha" />

      <SectionTitle title="Itens" count={items.length} />
      <View style={{ gap: spacing.sm }}>
        {items.map((it, idx) => {
          const tag = it.source ? SOURCE_TAG[it.source] : undefined;
          const needsPrice = it.description.trim() && parseMoney(it.price) <= 0;
          return (
            <Card key={it.id} style={[{ padding: spacing.md, gap: 8 }, needsPrice ? { borderWidth: 1, borderColor: colors.danger } : null]}>
              <Row>
                <Text style={styles.itemIdx}>{idx + 1}</Text>
                <SmallInput value={it.description} onChangeText={(t) => updateItem(it.id, { description: t })} placeholder="Descrição do item" style={{ flex: 1 }} accessibilityLabel={`Descrição do item ${idx + 1}`} />
                <Pressable onPress={() => setItems((l) => l.filter((x) => x.id !== it.id))} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remover item ${idx + 1}`}>
                  <Ionicons name="close-circle" size={22} color={colors.textSoft} />
                </Pressable>
              </Row>
              <Row style={{ alignItems: 'flex-end' }}>
                <View style={{ width: 70 }}>
                  <Text style={styles.smallLabel}>Qtd.</Text>
                  <SmallInput value={it.qty} onChangeText={(t) => updateItem(it.id, { qty: t })} keyboardType="decimal-pad" accessibilityLabel="Quantidade" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.smallLabel}>Valor unit. (R$)</Text>
                  <SmallInput
                    value={it.price}
                    onChangeText={(t) => updateItem(it.id, { price: t, source: undefined, reference: undefined })}
                    keyboardType="decimal-pad"
                    placeholder="0,00"
                    accessibilityLabel="Valor unitário"
                  />
                </View>
                <View style={{ alignItems: 'flex-end', minWidth: 90 }}>
                  <Text style={styles.smallLabel}>Subtotal</Text>
                  <Text style={styles.itemTotal}>{money(fromEditable(it).qty * fromEditable(it).unitPrice)}</Text>
                </View>
              </Row>
              {tag ? (
                <Row gap={6}>
                  <View style={[styles.tag, { backgroundColor: tag.bg }]}>
                    <Text style={[styles.tagText, { color: tag.color }]}>{tag.label}</Text>
                  </View>
                  {it.reference ? <Text style={styles.reference} numberOfLines={1}>{it.reference}</Text> : null}
                </Row>
              ) : null}
            </Card>
          );
        })}
        <Button title="Adicionar item" icon="add" variant="ghost" small onPress={() => setItems((l) => [...l, { id: uid(), description: '', qty: '1', price: '' }])} />
        {materials.length ? (
          <>
            <Text style={styles.smallLabel}>Materiais citados — toque para incluir como item:</Text>
            <ChipScroller>
              {materials.map((m) => (
                <Chip key={m} label={m} icon="add" onPress={() => {
                  setItems((l) => [...l, { id: uid(), description: m, qty: '1', price: '', source: 'definir' }]);
                  setMaterials((list) => list.filter((x) => x !== m));
                }} />
              ))}
            </ChipScroller>
          </>
        ) : null}
        {data.catalog.length ? (
          <>
            <Text style={styles.smallLabel}>Ou adicione do seu catálogo:</Text>
            <ChipScroller>
              {data.catalog.map((c) => (
                <Chip key={c.id} label={`${c.name} • ${money(c.price)}`} icon="add" onPress={() => setItems((l) => [...l, { id: uid(), description: c.name, qty: '1', price: moneyInput(c.price), source: 'catalogo' }])} />
              ))}
            </ChipScroller>
          </>
        ) : (
          <Text style={styles.smallLabel}>Cadastre seus serviços e preços em Ajustes → Catálogo para montar orçamentos mais rápido.</Text>
        )}
      </View>

      <Card style={{ gap: spacing.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={styles.muted}>Subtotal</Text>
          <Text style={styles.muted}>{money(subtotal)}</Text>
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={styles.muted}>Desconto (R$)</Text>
          <SmallInput value={discount} onChangeText={setDiscount} keyboardType="decimal-pad" placeholder="0,00" style={{ width: 110, textAlign: 'right' }} accessibilityLabel="Desconto" />
        </Row>
        <View style={styles.divider} />
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.total}>{money(total)}</Text>
        </Row>
      </Card>

      <View style={{ gap: 8 }}>
        <Text style={styles.label}>Validade</Text>
        <Row>
          {[7, 15, 30].map((d) => (
            <Chip key={d} label={`${d} dias`} selected={validDays === d} onPress={() => setValidDays(d)} />
          ))}
        </Row>
      </View>
      <View style={{ gap: 8 }}>
        <Field label="Condições de pagamento" value={paymentTerms} onChangeText={setPaymentTerms} placeholder="Ex.: 50% na aprovação e 50% na conclusão" />
        <ChipScroller>
          {PAYMENT_TERMS_PRESETS.map((p) => (
            <Chip key={p} label={p} selected={paymentTerms === p} onPress={() => setPaymentTerms(p)} />
          ))}
        </ChipScroller>
      </View>
      <Field label="Observações" value={notes} onChangeText={setNotes} placeholder="Garantia, prazo de execução, o que está incluso..." multiline />

      <Button title={editing ? 'Salvar alterações' : 'Salvar orçamento'} icon="checkmark-circle" onPress={save} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  aiBox: { backgroundColor: colors.aiSoft, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md, borderWidth: 1, borderColor: colors.aiBorder },
  aiTitle: { fontSize: 16, fontWeight: '800', color: colors.aiDark },
  aiSub: { fontSize: 13, color: colors.aiDark, lineHeight: 18 },
  label: { fontSize: 13, fontWeight: '700', color: colors.text },
  smallLabel: { fontSize: 11, color: colors.textMuted, marginBottom: 4 },
  itemIdx: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primarySoft, color: colors.primary, fontSize: 12, fontWeight: '800', textAlign: 'center', lineHeight: 22 },
  itemTotal: { fontSize: 15, fontWeight: '800', color: colors.text, marginBottom: 10 },
  tag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill },
  tagText: { fontSize: 11, fontWeight: '700' },
  reference: { fontSize: 11, color: colors.textMuted, flex: 1 },
  muted: { fontSize: 14, color: colors.textMuted },
  divider: { height: 1, backgroundColor: colors.border },
  totalLabel: { fontSize: 16, fontWeight: '700', color: colors.text },
  total: { fontSize: 24, fontWeight: '800', color: colors.primary },
});
