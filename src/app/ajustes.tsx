import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useToast } from '@/components/Toast';
import { Badge, Banner, Button, Card, Chip, Field, ListItem, Row, Screen, SectionTitle, SmallInput } from '@/components/ui';
import { MODEL_OPTIONS, testConnection } from '@/lib/ai';
import { keywordsOf } from '@/lib/ai/local';
import { notificationsSupported, ensurePermission, sendTestNotification, syncNotifications } from '@/lib/notifications';
import { confirm, downloadTextFile, notify, shareText } from '@/lib/platform';
import { buildBackup, parseBackup } from '@/lib/storage/migrations';
import { secretsAreSecure } from '@/lib/storage/secrets';
import { useStore } from '@/lib/store';
import { fmtDuration, money, moneyInput, parseMoney, plural, uid } from '@/lib/utils';
import { buildPayload, postWebhook, syncUpcomingJobs } from '@/lib/webhook';
import { colors, radius, spacing } from '@/theme';
import type { AIModel } from '@/types';

const UNITS = ['un', 'metro', 'hora', 'm²', 'ponto'];
const LEADS = [15, 30, 60, 120, 1440];
const SUMMARY_HOURS: (number | null)[] = [null, 6, 7, 8, 9];

const EVENING_HOURS: (number | null)[] = [null, 18, 19, 20, 21];
/** Palavras usadas para reconhecer o serviço em descrições faladas (radicais simples). */
const stemsFor = (name: string) => [...new Set(keywordsOf(name).map((w) => w.slice(0, Math.max(4, w.length - 2))))].slice(0, 3);

export default function Settings() {
  const { data, apiKey, isDemo, updateProfile, setCatalog, setApiKey, startDemo, clearAll, replaceAll } = useStore();
  const toast = useToast();
  const p = data.profile;
  const [keyInput, setKeyInput] = useState(apiKey ?? '');
  const [testing, setTesting] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newUnit, setNewUnit] = useState('un');
  const [webhookUrl, setWebhookUrl] = useState(p.webhookUrl ?? '');
  const [hookBusy, setHookBusy] = useState(false);
  const [importText, setImportText] = useState('');
  const [showImport, setShowImport] = useState(false);

  /* ---------- IA ---------- */
  const saveKey = async () => {
    const key = keyInput.trim();
    if (!key) {
      await setApiKey(undefined);
      return toast('Chave removida — usando o modo local', 'info');
    }
    setTesting(true);
    try {
      await testConnection(key, p.aiModel);
      await setApiKey(key);
      toast('Claude conectado ✨');
    } catch (e) {
      notify('Não foi possível conectar', `Confira a chave e a internet.\n\n${String(e instanceof Error ? e.message : e).slice(0, 200)}`);
    } finally {
      setTesting(false);
    }
  };

  /* ---------- notificações ---------- */
  const toggleNotifications = async (on: boolean) => {
    if (on && notificationsSupported && !(await ensurePermission())) {
      return notify('Permissão negada', 'Ative as notificações do ServiFlow nas configurações do celular.');
    }
    updateProfile({ notificationsEnabled: on });
  };
  const testNotifications = async () => {
    if (!notificationsSupported) return notify('Notificações', 'Os lembretes funcionam no app instalado no celular (Android/iOS). No navegador não há agendamento local.');
    if (!(await sendTestNotification('🔧 Teste do ServiFlow', 'As notificações estão funcionando.'))) {
      return notify('Permissão negada', 'Ative as notificações do ServiFlow nas configurações do celular.');
    }
    const count = await syncNotifications(data);
    toast(`Teste em 3 s • ${plural(count, 'lembrete agendado', 'lembretes agendados')}`, 'info');
  };

  /* ---------- n8n ---------- */
  const saveWebhook = async () => {
    const url = webhookUrl.trim();
    if (!url) {
      updateProfile({ webhookUrl: undefined });
      return toast('Automação desligada', 'info');
    }
    if (!/^https?:\/\//i.test(url)) return notify('URL inválida', 'Cole a URL completa do nó Webhook, começando com http:// ou https://');
    setHookBusy(true);
    try {
      await postWebhook(url, buildPayload('teste', data));
      updateProfile({ webhookUrl: url });
      const sent = await syncUpcomingJobs(data, url);
      toast(`n8n conectado ⚡ ${plural(sent, 'serviço enviado', 'serviços enviados')}`);
    } catch (e) {
      notify('Não foi possível falar com o n8n', String(e instanceof Error ? e.message : e).slice(0, 200));
    } finally {
      setHookBusy(false);
    }
  };

  /* ---------- catálogo ---------- */
  const addCatalogItem = () => {
    const name = newName.trim();
    if (!name) return;
    const price = parseMoney(newPrice);
    if (price <= 0) return notify('Informe o preço', 'Digite o valor cobrado por este serviço.');
    setCatalog([...data.catalog, { id: uid(), name, price, unit: newUnit, keywords: stemsFor(name) }]);
    setNewName('');
    setNewPrice('');
    toast('Serviço adicionado ao catálogo');
  };
  const setPrice = (id: string, text: string) => setCatalog(data.catalog.map((x) => (x.id === id ? { ...x, price: parseMoney(text) } : x)));
  const removeItem = (id: string, name: string) => confirm('Remover do catálogo', `Remover "${name}"? Orçamentos já feitos não mudam.`, () => setCatalog(data.catalog.filter((x) => x.id !== id)), 'Remover');

  /* ---------- backup ---------- */
  const exportBackup = async () => {
    const json = JSON.stringify(buildBackup(data), null, 2);
    const name = `serviflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
    if (downloadTextFile(name, json)) return toast('Backup baixado');
    const r = await shareText(json, name);
    toast(r === 'copied' ? 'Backup copiado' : 'Backup pronto para salvar');
  };
  const importBackup = () => {
    try {
      const next = parseBackup(importText);
      confirm(
        'Restaurar backup',
        `Substituir todos os dados atuais por: ${plural(next.clients.length, 'cliente', 'clientes')}, ${plural(next.jobs.length, 'serviço', 'serviços')}, ${plural(next.quotes.length, 'orçamento', 'orçamentos')} e ${plural(next.payments.length, 'pagamento', 'pagamentos')}?`,
        () => {
          replaceAll(next);
          setImportText('');
          setShowImport(false);
          toast('Backup restaurado');
        },
        'Restaurar',
      );
    } catch (e) {
      notify('Backup inválido', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Screen>
      {isDemo ? (
        <Banner
          tone="info"
          icon="flask-outline"
          title="Dados de demonstração"
          text="Os clientes, serviços e pagamentos atuais são fictícios. Quando quiser usar de verdade, apague-os (seu perfil e o catálogo de preços são mantidos)."
          action="Apagar demonstração e começar"
          onAction={() => confirm('Começar com meus dados', 'Os dados de demonstração serão apagados.', () => { clearAll(); toast('Pronto! Agora é com você.'); router.replace('/'); }, 'Apagar')}
        />
      ) : null}

      <SectionTitle title="Perfil profissional" />
      <Card style={{ gap: spacing.md }}>
        <Field label="Seu nome" value={p.name} onChangeText={(name) => updateProfile({ name })} />
        <Field label="Nome do negócio" value={p.business} onChangeText={(business) => updateProfile({ business })} />
        <Field label="Profissão / especialidade" value={p.profession} onChangeText={(profession) => updateProfile({ profession })} placeholder="Eletricista, técnico de informática, mecânico..." />
        <Field label="Telefone / WhatsApp" value={p.phone} onChangeText={(phone) => updateProfile({ phone })} keyboardType="phone-pad" />
        <Field label="Chave Pix (opcional)" value={p.pixKey ?? ''} onChangeText={(pixKey) => updateProfile({ pixKey: pixKey || undefined })} placeholder="Se vazio, as cobranças usam o telefone" autoCapitalize="none" />
        <Field
          label="Condições padrão dos orçamentos"
          value={p.defaultQuoteNotes ?? ''}
          onChangeText={(defaultQuoteNotes) => updateProfile({ defaultQuoteNotes: defaultQuoteNotes || undefined })}
          placeholder="Ex.: Garantia de 90 dias para a mão de obra."
          multiline
        />
      </Card>

      <SectionTitle title="Notificações" />
      <Card style={{ gap: spacing.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>Lembretes e avisos</Text>
            <Text style={styles.muted}>Próximo atendimento, atraso, pagamento pendente e orçamento vencendo.</Text>
          </View>
          <Switch value={p.notificationsEnabled} onValueChange={toggleNotifications} trackColor={{ true: colors.primary, false: colors.border }} accessibilityLabel="Ativar notificações" />
        </Row>
        {p.notificationsEnabled ? (
          <>
            <Text style={styles.label}>Avisar antes de cada serviço</Text>
            <Row style={{ flexWrap: 'wrap' }}>
              {LEADS.map((m) => (
                <Chip key={m} label={m === 1440 ? '1 dia' : fmtDuration(m)} selected={p.notifyMinutesBefore === m} onPress={() => updateProfile({ notifyMinutesBefore: m })} />
              ))}
            </Row>
            <Text style={styles.label}>Resumo da agenda do dia</Text>
            <Row style={{ flexWrap: 'wrap' }}>
              {SUMMARY_HOURS.map((h) => (
                <Chip key={String(h)} label={h === null ? 'Desligado' : `${h}h`} selected={p.dailySummaryHour === h} onPress={() => updateProfile({ dailySummaryHour: h })} />
              ))}
            </Row>
            <Text style={styles.muted}>Pagamentos pendentes e orçamentos vencendo também são avisados nesse horário.</Text>
          </>
        ) : null}
        {!notificationsSupported ? <Text style={styles.muted}>No navegador não há lembretes agendados — eles funcionam no app instalado no celular.</Text> : null}
        <Button title="Testar notificação" icon="notifications-outline" variant="secondary" small onPress={testNotifications} />
      </Card>

      <SectionTitle title="Inteligência artificial" />
      <Card style={{ gap: spacing.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={styles.cardTitle}>Modo atual</Text>
          {apiKey ? (
            <Badge label={`${MODEL_OPTIONS[p.aiModel].label} (online)`} icon="sparkles" color={colors.ai} bg={colors.aiSoft} />
          ) : (
            <Badge label="Regras locais (offline)" icon="hardware-chip-outline" color={colors.primary} bg={colors.primarySoft} />
          )}
        </Row>
        <Text style={styles.muted}>
          Sem chave, o ServiFlow usa regras locais sobre o seu catálogo e histórico (offline, sem custo) e deixa isso indicado em cada resultado. Com uma chave da API da Anthropic, textos e interpretação passam a ser feitos pelo Claude — os dados necessários para cada pedido são enviados à Anthropic e o uso é cobrado na sua conta.
        </Text>
            <Text style={styles.label}>Agenda de amanhã (na noite anterior)</Text>
            <Row style={{ flexWrap: 'wrap' }}>
              {EVENING_HOURS.map((h) => (
                <Chip key={String(h)} label={h === null ? 'Desligado' : `${h}h`} selected={(p.eveningAgendaHour ?? null) === h} onPress={() => updateProfile({ eveningAgendaHour: h })} />
              ))}
            </Row>
            <Text style={styles.muted}>Na véspera, você recebe os serviços do dia seguinte para conferir e se preparar.</Text>
        <Field
          label="Chave da API Anthropic (opcional)"
          value={keyInput}
          onChangeText={setKeyInput}
          placeholder="sk-ant-..."
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          hint={secretsAreSecure ? 'Guardada no cofre seguro do aparelho e nunca incluída em backups.' : 'No navegador a chave fica no armazenamento local deste navegador. Use só em um computador seu.'}
        />
        <Text style={styles.label}>Modelo</Text>
        <Row style={{ flexWrap: 'wrap' }}>
          {(Object.keys(MODEL_OPTIONS) as AIModel[]).map((m) => (
            <Chip key={m} label={`${MODEL_OPTIONS[m].label} • ${MODEL_OPTIONS[m].hint}`} selected={p.aiModel === m} color={colors.ai} onPress={() => updateProfile({ aiModel: m })} />
          ))}
        </Row>
        <Button title={keyInput.trim() ? 'Testar e salvar' : apiKey ? 'Remover chave e usar o modo local' : 'Usar modo local'} icon="flash-outline" variant="ai" loading={testing} onPress={saveKey} />
      </Card>

      <SectionTitle title="Mensagens" />
      <Card style={{ paddingVertical: 4 }}>
        <ListItem
          icon="chatbubbles-outline"
          tone="ai"
          title="Modelos de mensagem"
          subtitle={`${plural(Object.values(p.messageTemplates).filter(Boolean).length, 'modelo personalizado', 'modelos personalizados')} • confirmação, cobrança, avaliação...`}
          onPress={() => router.push('/modelos')}
          last
        />
      </Card>

      <SectionTitle title="Catálogo de serviços e preços" count={data.catalog.length} />
      <Text style={[styles.muted, { marginTop: -8 }]}>Base dos orçamentos por voz e das sugestões de valor. Sem preço aqui, a IA não inventa: pede para você informar.</Text>
      <Card style={{ paddingVertical: spacing.sm }}>
        {data.catalog.map((c, i) => (
          <View key={c.id} style={[styles.catRow, i < data.catalog.length - 1 && styles.divider]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.catName}>{c.name}</Text>
              <Text style={styles.catUnit}>por {c.unit}</Text>
            </View>
            <SmallInput
              defaultValue={moneyInput(c.price)}
              onEndEditing={(e) => setPrice(c.id, e.nativeEvent.text)}
              onBlur={(e) => {
                const value = (e as unknown as { target?: { value?: string } }).target?.value;
                if (typeof value === 'string') setPrice(c.id, value);
              }}
              keyboardType="decimal-pad"
              style={styles.priceInput}
              accessibilityLabel={`Preço de ${c.name}`}
            />
            <Pressable onPress={() => removeItem(c.id, c.name)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remover ${c.name}`}>
              <Ionicons name="trash-outline" size={18} color={colors.textSoft} />
            </Pressable>
          </View>
        ))}
        <View style={[styles.newItem, data.catalog.length ? { borderTopWidth: 1, borderTopColor: colors.border } : null]}>
          <Row>
            <SmallInput value={newName} onChangeText={setNewName} placeholder="Novo serviço (ex.: Troca de resistência)" style={{ flex: 1 }} />
            <SmallInput value={newPrice} onChangeText={setNewPrice} placeholder="R$" keyboardType="decimal-pad" style={styles.priceInput} />
          </Row>
          <Row style={{ justifyContent: 'space-between' }}>
            <Row gap={6} style={{ flexWrap: 'wrap', flex: 1 }}>
              {UNITS.map((u) => (
                <Chip key={u} label={`por ${u}`} selected={newUnit === u} onPress={() => setNewUnit(u)} />
              ))}
            </Row>
            <Pressable onPress={addCatalogItem} hitSlop={8} accessibilityRole="button" accessibilityLabel="Adicionar ao catálogo">
              <Ionicons name="add-circle" size={30} color={colors.primary} />
            </Pressable>
          </Row>
        </View>
      </Card>

      <SectionTitle title="Automação (n8n)" />
      <Card style={{ gap: spacing.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={styles.cardTitle}>Lembrete automático ao cliente</Text>
          {p.webhookUrl ? <Badge label="Conectado" icon="flash" color={colors.primary} bg={colors.primarySoft} /> : <Badge label="Desligado" icon="flash-off-outline" color={colors.textMuted} bg={colors.bg} />}
        </Row>
        <Text style={styles.muted}>
          Cole a URL do nó Webhook do seu fluxo no n8n. A cada serviço criado, alterado ou excluído, o app envia uma cópia (nome e telefone do cliente, data e valor) — e o n8n avisa o cliente no dia anterior.
        </Text>
        <Field label="URL do Webhook (opcional)" value={webhookUrl} onChangeText={setWebhookUrl} placeholder="https://seu-n8n.com/webhook/serviflow" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <Button title={webhookUrl.trim() ? 'Testar, salvar e sincronizar' : 'Desligar automação'} icon="flash-outline" variant="secondary" loading={hookBusy} onPress={saveWebhook} />
      </Card>

      <SectionTitle title="Dados e backup" />
      <Card style={{ gap: spacing.sm }}>
        <Text style={styles.muted}>
          {plural(data.clients.length, 'cliente', 'clientes')} • {plural(data.jobs.length, 'serviço', 'serviços')} • {plural(data.quotes.length, 'orçamento', 'orçamentos')} • {plural(data.payments.length, 'pagamento', 'pagamentos')} ({money(data.payments.reduce((s, x) => s + x.amount, 0))}) • {plural(data.expenses.length, 'despesa', 'despesas')}
        </Text>
        <Text style={styles.muted}>Os dados ficam só neste aparelho. Faça backup periodicamente. As fotos e a chave da API não entram no arquivo.</Text>
        <Button title="Exportar backup" icon="download-outline" variant="secondary" small onPress={exportBackup} />
        {showImport ? (
          <>
            <Field label="Cole aqui o conteúdo do backup (.json)" value={importText} onChangeText={setImportText} multiline autoCapitalize="none" autoCorrect={false} style={{ minHeight: 120, fontSize: 12 }} />
            <Row>
              <Button title="Cancelar" variant="ghost" small flex onPress={() => setShowImport(false)} />
              <Button title="Restaurar" icon="cloud-upload-outline" small flex disabled={!importText.trim()} onPress={importBackup} />
            </Row>
          </>
        ) : (
          <Button title="Importar backup" icon="cloud-upload-outline" variant="ghost" small onPress={() => setShowImport(true)} />
        )}
        <View style={styles.divider} />
        <Button title="Carregar dados de demonstração" icon="flask-outline" variant="ghost" small onPress={() => confirm('Dados de demonstração', 'Substituir TODOS os seus dados pelos dados de exemplo? Faça um backup antes se precisar.', startDemo, 'Substituir')} />
        <Button title="Apagar todos os dados" icon="trash-outline" variant="danger" small onPress={() => confirm('Apagar tudo', 'Clientes, serviços, orçamentos, pagamentos e despesas serão apagados. Perfil e catálogo são mantidos.', () => { clearAll(); toast('Dados apagados', 'info'); }, 'Apagar')} />
      </Card>
      <Text style={styles.version}>ServiFlow 2.0 • Gestão inteligente de serviços</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cardTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  label: { fontSize: 13, fontWeight: '700', color: colors.text },
  muted: { fontSize: 13, color: colors.textMuted, lineHeight: 19 },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 10 },
  newItem: { gap: spacing.sm, paddingTop: spacing.md, paddingBottom: 4 },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.border },
  catName: { fontSize: 14, fontWeight: '600', color: colors.text },
  catUnit: { fontSize: 11, color: colors.textMuted },
  priceInput: { width: 90, textAlign: 'right', borderRadius: radius.sm },
  version: { textAlign: 'center', fontSize: 12, color: colors.textSoft },
});
