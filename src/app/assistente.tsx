import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { VoiceInput } from '@/components/VoiceInput';
import { Badge, ChipScroller } from '@/components/ui';
import { ASSISTANT_EXAMPLES, askAssistant, FALLBACK_LABEL, type AssistantAnswer, type ChatTurn } from '@/lib/ai';
import { useAIConfig, useStore } from '@/lib/store';
import { colors, radius, spacing } from '@/theme';

type Message = { id: number; role: 'user' } & { text: string } | ({ id: number; role: 'assistant' } & AssistantAnswer);

const SOURCE = {
  local: { label: 'Calculado dos seus dados', icon: 'hardware-chip-outline' as const, color: colors.primary, bg: colors.primarySoft },
  claude: { label: 'Claude', icon: 'sparkles' as const, color: colors.ai, bg: colors.aiSoft },
  none: { label: 'Modo offline', icon: 'cloud-offline-outline' as const, color: colors.textMuted, bg: colors.neutralSoft },
};

export default function Assistant() {
  const params = useLocalSearchParams<{ q?: string; clientId?: string; jobId?: string }>();
  const { data } = useStore();
  const ai = useAIConfig();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(!!params.q);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const seq = useRef(0);
  const asked = useRef(false);

  /** Adiciona a pergunta e a resposta. O setState ocorre depois do await. */
  const run = async (question: string, history: ChatTurn[]) => {
    const answer = await askAssistant(question, history, data, ai, { clientId: params.clientId, jobId: params.jobId });
    setMessages((m) => [...m, { id: ++seq.current, role: 'assistant', ...answer }]);
    setBusy(false);
  };

  const ask = (raw: string) => {
    const question = raw.trim();
    if (!question || busy) return;
    const history: ChatTurn[] = messages.map((m) => ({ role: m.role, text: m.text }));
    setMessages((m) => [...m, { id: ++seq.current, role: 'user', text: question }]);
    setInput('');
    setBusy(true);
    run(question, history);
  };

  useEffect(() => {
    if (!params.q || asked.current) return;
    asked.current = true;
    const question = params.q;
    Promise.resolve().then(() => {
      setMessages([{ id: ++seq.current, role: 'user', text: question }]);
      return run(question, []);
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <SafeAreaView edges={['bottom']} style={styles.screen}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }} keyboardVerticalOffset={90}>
        <ScrollView
          ref={scroll}
          contentContainerStyle={styles.list}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
          keyboardShouldPersistTaps="handled"
        >
          {!messages.length ? (
            <View style={styles.intro}>
              <View style={styles.introIcon}>
                <Ionicons name="sparkles" size={26} color={colors.ai} />
              </View>
              <Text style={styles.introTitle}>Como posso ajudar?</Text>
              <Text style={styles.introText}>
                Pergunte sobre sua agenda, pagamentos, faturamento, orçamentos e clientes. Essas respostas são calculadas direto dos seus dados e funcionam sem internet.
                {ai.apiKey ? ' Perguntas abertas são respondidas pelo Claude.' : ' Conecte o Claude em Ajustes para perguntas abertas.'}
              </Text>
              <View style={{ gap: 8, alignSelf: 'stretch' }}>
                {ASSISTANT_EXAMPLES.map((q) => (
                  <Pressable key={q} onPress={() => ask(q)} accessibilityRole="button" style={({ pressed }) => [styles.example, pressed && { opacity: 0.8 }]}>
                    <Text style={styles.exampleText}>{q}</Text>
                    <Ionicons name="arrow-forward" size={16} color={colors.ai} />
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {messages.map((m) =>
            m.role === 'user' ? (
              <View key={m.id} style={[styles.bubble, styles.user]}>
                <Text style={styles.userText}>{m.text}</Text>
              </View>
            ) : (
              <View key={m.id} style={[styles.bubble, styles.bot]}>
                <Badge label={SOURCE[m.source].label} icon={SOURCE[m.source].icon} color={SOURCE[m.source].color} bg={SOURCE[m.source].bg} />
                <Text style={styles.botText} selectable>{m.text}</Text>
                {m.fallbackReason && m.fallbackReason !== 'sem-chave' ? <Text style={styles.reason}>{FALLBACK_LABEL[m.fallbackReason]}</Text> : null}
                {m.actions.length ? (
                  <View style={styles.actions}>
                    {m.actions.map((a) => (
                      <Pressable key={a.label} onPress={() => router.push(a.href)} accessibilityRole="button" style={({ pressed }) => [styles.action, pressed && { opacity: 0.8 }]}>
                        <Ionicons name={a.icon} size={14} color={colors.primary} />
                        <Text style={styles.actionText}>{a.label}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>
            ),
          )}
          {busy ? (
            <View style={[styles.bubble, styles.bot, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
              <ActivityIndicator size="small" color={colors.ai} />
              <Text style={styles.reason}>Consultando seus dados...</Text>
            </View>
          ) : null}
        </ScrollView>

        <View style={styles.composer}>
          {messages.length ? (
            <ChipScroller>
              {ASSISTANT_EXAMPLES.slice(0, 4).map((q) => (
                <Pressable key={q} onPress={() => ask(q)} style={styles.suggestion} accessibilityRole="button">
                  <Text style={styles.suggestionText}>{q}</Text>
                </Pressable>
              ))}
            </ChipScroller>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <VoiceInput compact value={input} onChangeText={setInput} onSubmit={() => ask(input)} placeholder="Pergunte ou peça algo..." />
            </View>
            <Pressable onPress={() => ask(input)} disabled={!input.trim() || busy} accessibilityRole="button" accessibilityLabel="Enviar" style={[styles.send, (!input.trim() || busy) && { opacity: 0.4 }]}>
              <Ionicons name="send" size={18} color="#fff" />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  list: { padding: spacing.lg, gap: spacing.md, maxWidth: 720, width: '100%', alignSelf: 'center' },
  intro: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
  introIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.aiSoft, alignItems: 'center', justifyContent: 'center' },
  introTitle: { fontSize: 20, fontWeight: '800', color: colors.text },
  introText: { fontSize: 13, color: colors.textMuted, textAlign: 'center', lineHeight: 19, marginBottom: spacing.sm },
  example: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, borderWidth: 1, borderColor: colors.aiBorder },
  exampleText: { flex: 1, fontSize: 14, color: colors.text },
  bubble: { borderRadius: radius.lg, padding: spacing.md, maxWidth: '88%', gap: 6 },
  user: { alignSelf: 'flex-end', backgroundColor: colors.primary, borderBottomRightRadius: 4 },
  userText: { color: '#fff', fontSize: 15, lineHeight: 21 },
  bot: { alignSelf: 'flex-start', backgroundColor: colors.card, borderBottomLeftRadius: 4, boxShadow: '0px 2px 10px rgba(15, 23, 42, 0.06)' },
  botText: { color: colors.text, fontSize: 15, lineHeight: 22 },
  reason: { fontSize: 12, color: colors.textMuted },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 7 },
  actionText: { fontSize: 13, fontWeight: '700', color: colors.primary },
  composer: { padding: spacing.md, gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.card },
  suggestion: { backgroundColor: colors.aiSoft, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 },
  suggestionText: { fontSize: 12, color: colors.aiDark, fontWeight: '600' },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.ai, alignItems: 'center', justifyContent: 'center' },
});
