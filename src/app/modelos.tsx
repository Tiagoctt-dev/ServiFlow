import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useToast } from '@/components/Toast';
import { Badge, Card, Chip, ChipScroller, Row, Screen, Button } from '@/components/ui';
import { DEFAULT_TEMPLATES, TEMPLATE_VARIABLES } from '@/lib/ai';
import { renderTemplate, templateValues } from '@/lib/ai/templates';
import { MESSAGE_TYPES } from '@/lib/constants';
import { byDateDesc } from '@/lib/domain';
import { useStore } from '@/lib/store';
import { colors, radius, spacing } from '@/theme';
import type { MessageType } from '@/types';

/** Edição dos modelos de mensagem, com variáveis preenchidas automaticamente pelo app. */
export default function Templates() {
  const { data, updateProfile } = useStore();
  const toast = useToast();
  const [open, setOpen] = useState<MessageType | null>(null);
  const [draft, setDraft] = useState('');
  const templates = data.profile.messageTemplates;

  // prévia com dados reais: último serviço e orçamento cadastrados
  const job = [...data.jobs].sort(byDateDesc)[0];
  const quote = data.quotes[0];
  const client = data.clients.find((c) => c.id === (job?.clientId ?? quote?.clientId)) ?? data.clients[0];

  const edit = (t: MessageType) => {
    setOpen(t);
    setDraft(templates[t] ?? DEFAULT_TEMPLATES[t]);
  };
  const save = (t: MessageType) => {
    const value = draft.trim();
    updateProfile({ messageTemplates: { ...templates, [t]: value && value !== DEFAULT_TEMPLATES[t] ? value : undefined } });
    setOpen(null);
    toast('Modelo salvo');
  };
  const reset = (t: MessageType) => {
    setDraft(DEFAULT_TEMPLATES[t]);
    updateProfile({ messageTemplates: { ...templates, [t]: undefined } });
    toast('Modelo padrão restaurado', 'info');
  };

  return (
    <Screen>
      <Text style={styles.intro}>
        Escreva as mensagens do seu jeito. As palavras entre chaves, como {'{primeiro_nome}'} e {'{valor}'}, são trocadas pelos dados reais do cliente e do serviço. Seu modelo sempre tem prioridade, mesmo com o Claude ligado.
      </Text>
      {(Object.keys(MESSAGE_TYPES) as MessageType[]).map((t) => {
        const custom = !!templates[t];
        const isOpen = open === t;
        return (
          <Card key={t} style={{ gap: spacing.sm }}>
            <Pressable onPress={() => (isOpen ? setOpen(null) : edit(t))} accessibilityRole="button" accessibilityState={{ expanded: isOpen }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text style={styles.title}>{MESSAGE_TYPES[t].label}</Text>
                {custom ? <Badge label="Personalizado" color={colors.ai} bg={colors.aiSoft} /> : <Badge label="Padrão" color={colors.textMuted} bg={colors.neutralSoft} />}
              </Row>
            </Pressable>
            {isOpen ? (
              <>
                <TextInput value={draft} onChangeText={setDraft} multiline style={styles.editor} accessibilityLabel={`Modelo: ${MESSAGE_TYPES[t].label}`} />
                <Text style={styles.small}>Inserir variável:</Text>
                <ChipScroller>
                  {TEMPLATE_VARIABLES.map((v) => (
                    <Chip key={v.key} label={`{${v.key}}`} onPress={() => setDraft((d) => `${d}{${v.key}}`)} />
                  ))}
                </ChipScroller>
                <Text style={styles.small}>Prévia{client ? ` com dados de ${client.name}` : ''}:</Text>
                <View style={styles.preview}>
                  <Text style={styles.previewText}>{renderTemplate(draft, templateValues({ type: t, client, job, quote, profile: data.profile }))}</Text>
                </View>
                <Row>
                  <Button title="Restaurar padrão" variant="ghost" small flex onPress={() => reset(t)} />
                  <Button title="Salvar" icon="checkmark" small flex onPress={() => save(t)} />
                </Row>
              </>
            ) : (
              <Text style={styles.small} numberOfLines={2}>{(templates[t] ?? DEFAULT_TEMPLATES[t]).replace(/\n+/g, ' ')}</Text>
            )}
          </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { fontSize: 13, color: colors.textMuted, lineHeight: 19 },
  title: { fontSize: 15, fontWeight: '700', color: colors.text },
  small: { fontSize: 12, color: colors.textMuted },
  editor: { minHeight: 160, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, fontSize: 14, lineHeight: 20, color: colors.text, textAlignVertical: 'top', backgroundColor: colors.bg },
  preview: { backgroundColor: '#E7FFDB', borderRadius: radius.md, padding: spacing.md },
  previewText: { fontSize: 13, lineHeight: 19, color: colors.text },
});
