import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useStore } from '@/lib/store';
import { colors, radius, spacing } from '@/theme';
import { Banner, Button, Card, Field, Screen } from './ui';

/** Primeira abertura: o profissional escolhe explorar com dados de exemplo ou começar do zero. */
export function Welcome() {
  const { startDemo, startEmpty, saveError } = useStore();
  const [mode, setMode] = useState<'choose' | 'empty'>('choose');
  const [name, setName] = useState('');
  const [business, setBusiness] = useState('');
  const [profession, setProfession] = useState('');
  const [phone, setPhone] = useState('');

  return (
    <Screen safeTop>
      <View style={styles.hero}>
        <View style={styles.logo}>
          <Ionicons name="flash" size={34} color={colors.white} />
        </View>
        <Text style={styles.title}>ServiFlow</Text>
        <Text style={styles.subtitle}>Clientes, agenda, orçamentos, fotos e pagamentos num só lugar — com IA para o trabalho chato.</Text>
      </View>

      {saveError ? <Banner tone="danger" icon="alert-circle" title="Problema com os dados salvos" text={saveError} /> : null}

      {mode === 'choose' ? (
        <View style={{ gap: spacing.md }}>
          <Card style={{ gap: spacing.sm }}>
            <Text style={styles.cardTitle}>Começar do zero</Text>
            <Text style={styles.cardText}>Cadastre seus clientes, serviços e preços. Recomendado para usar no dia a dia.</Text>
            <Button title="Começar do zero" icon="rocket-outline" onPress={() => setMode('empty')} />
          </Card>
          <Card style={{ gap: spacing.sm }}>
            <Text style={styles.cardTitle}>Explorar com dados de exemplo</Text>
            <Text style={styles.cardText}>
              Um eletricista fictício com clientes, agenda e pagamentos prontos para testar o app. Você pode apagar tudo depois em Ajustes.
            </Text>
            <Button title="Ver demonstração" icon="play-outline" variant="secondary" onPress={startDemo} />
          </Card>
        </View>
      ) : (
        <Card style={{ gap: spacing.md }}>
          <Text style={styles.cardTitle}>Seu perfil profissional</Text>
          <Field label="Seu nome" value={name} onChangeText={setName} placeholder="Como os clientes te chamam" autoFocus />
          <Field label="Profissão / especialidade" value={profession} onChangeText={setProfession} placeholder="Eletricista, técnico de informática, diarista..." />
          <Field label="Nome do negócio (opcional)" value={business} onChangeText={setBusiness} placeholder="Ex.: Silva Manutenção" />
          <Field label="Telefone / WhatsApp" value={phone} onChangeText={setPhone} placeholder="(11) 90000-0000" keyboardType="phone-pad" />
          <Text style={styles.cardText}>Você pode mudar isso depois em Ajustes, onde também cadastra seu catálogo de preços.</Text>
          <Button
            title="Entrar no app"
            icon="checkmark-circle"
            disabled={!name.trim()}
            onPress={() => startEmpty({ name: name.trim(), business: business.trim() || name.trim(), profession: profession.trim(), phone: phone.trim() })}
          />
          <Button title="Voltar" variant="ghost" small onPress={() => setMode('choose')} />
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: 8, marginTop: spacing.xxl, marginBottom: spacing.md },
  logo: { width: 72, height: 72, borderRadius: radius.xl, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', boxShadow: '0px 8px 24px rgba(35, 71, 232, 0.35)' },
  title: { fontSize: 30, fontWeight: '800', color: colors.text, letterSpacing: -0.6, marginTop: 8 },
  subtitle: { fontSize: 15, color: colors.textMuted, textAlign: 'center', lineHeight: 21, maxWidth: 420 },
  cardTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  cardText: { fontSize: 13, color: colors.textMuted, lineHeight: 19 },
});
