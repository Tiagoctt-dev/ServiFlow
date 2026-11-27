import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { JobCard } from '@/components/JobCard';
import { Banner, Card, ChipScroller, EmptyState, IconButton, ListItem, Screen, SectionTitle, StatTile, type IconName, type Tone } from '@/components/ui';
import { ASSISTANT_EXAMPLES } from '@/lib/ai';
import { JOB_STATUS } from '@/lib/constants';
import {
  byDateAsc, debtors, isAwaitingReply, isExpiringSoon, isOpen, isOverdue, jobStart, monthOf, monthSummary, quoteDisplayStatus, quoteTotal, totalReceivable,
} from '@/lib/domain';
import { useNow } from '@/lib/hooks';
import { openMaps } from '@/lib/platform';
import { useClientMap, useStore } from '@/lib/store';
import { cap, firstName, fmtLong, fmtTime, isSameDay, money, plural, relativeDay } from '@/lib/utils';
import { colors, radius, shadow, spacing } from '@/theme';

interface Attention {
  key: string;
  icon: IconName;
  tone: Tone;
  title: string;
  subtitle?: string;
  href: Href;
}

export default function Home() {
  const { data, isDemo } = useStore();
  const clients = useClientMap();
  const now = useNow();

  const view = useMemo(() => {
    const today = new Date(now);
    const todayJobs = data.jobs.filter((j) => j.status !== 'cancelado' && isSameDay(new Date(j.date), today)).sort(byDateAsc);
    const active = data.jobs.filter((j) => j.status === 'andamento' || j.status === 'a_caminho' || j.status === 'aguardando').sort(byDateAsc);
    const upcoming = data.jobs.filter((j) => (j.status === 'agendado' || j.status === 'a_caminho') && !isOverdue(j, now) && jobStart(j) >= now - 3_600_000).sort(byDateAsc);
    const next = active[0] ?? upcoming[0];
    const overdue = data.jobs.filter((j) => isOverdue(j, now));
    const awaiting = data.quotes.filter((q) => isAwaitingReply(q, now));
    const expiring = awaiting.filter((q) => isExpiringSoon(q, 3, now));
    const drafts = data.quotes.filter((q) => quoteDisplayStatus(q, now) === 'rascunho');
    const owing = debtors(data);
    const month = monthSummary(data, monthOf(today));

    const attention: Attention[] = [];
    for (const j of active.filter((x) => x.id !== next?.id)) {
      attention.push({ key: j.id, icon: JOB_STATUS[j.status].icon, tone: 'warning', title: `${JOB_STATUS[j.status].label}: ${j.title}`, subtitle: clients.get(j.clientId)?.name, href: `/servico/${j.id}` });
    }
    if (overdue.length) {
      attention.push({
        key: 'overdue', icon: 'alert-circle-outline', tone: 'danger',
        title: plural(overdue.length, 'serviço atrasado', 'serviços atrasados'),
        subtitle: overdue.length === 1 ? `${overdue[0].title} • ${relativeDay(overdue[0].date)} às ${fmtTime(overdue[0].date)}` : 'Inicie, conclua ou reagende',
        href: overdue.length === 1 ? `/servico/${overdue[0].id}` : '/agenda?view=status&status=atrasados',
      });
    }
    if (owing.length) {
      attention.push({
        key: 'owing', icon: 'wallet-outline', tone: 'danger',
        title: `${money(totalReceivable(data.jobs))} a receber`,
        subtitle: `${plural(owing.length, 'cliente', 'clientes')} com pagamento pendente`,
        href: '/financeiro',
      });
    }
    if (awaiting.length) {
      attention.push({
        key: 'awaiting', icon: 'paper-plane-outline', tone: 'info',
        title: plural(awaiting.length, 'orçamento aguardando resposta', 'orçamentos aguardando resposta'),
        subtitle: `${money(awaiting.reduce((s, q) => s + quoteTotal(q), 0))}${expiring.length ? ` • ${plural(expiring.length, 'vence', 'vencem')} em até 3 dias` : ''}`,
        href: '/orcamentos?filter=enviado',
      });
    }
    if (drafts.length) {
      attention.push({
        key: 'drafts', icon: 'create-outline', tone: 'neutral',
        title: plural(drafts.length, 'rascunho de orçamento não enviado', 'rascunhos de orçamento não enviados'),
        href: '/orcamentos?filter=rascunho',
      });
    }

    return { todayJobs, next, upcoming: upcoming.filter((j) => j.id !== next?.id).slice(0, 4), attention, month };
  }, [data, now, clients]);

  const { next, month } = view;
  const nextClient = next ? clients.get(next.clientId) : undefined;
  const hour = new Date(now).getHours();
  const greet = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  const todayOpen = view.todayJobs.filter(isOpen).length;

  return (
    <Screen safeTop>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.date}>{cap(fmtLong(new Date(now)))}</Text>
          <Text style={styles.greet} accessibilityRole="header">
            {greet}{data.profile.name ? `, ${firstName(data.profile.name)}` : ''} 👋
          </Text>
        </View>
        <IconButton icon="sparkles" color={colors.ai} label="Assistente" onPress={() => router.push('/assistente')} />
        <IconButton icon="settings-outline" label="Ajustes" onPress={() => router.push('/ajustes')} />
      </View>

      {isDemo ? (
        <Banner tone="info" icon="flask-outline" text="Você está vendo dados de demonstração." action="Começar com meus dados" onAction={() => router.push('/ajustes')} />
      ) : null}

      {/* Próximo atendimento */}
      <View style={styles.hero}>
      <Pressable
        onPress={() => router.push(next ? `/servico/${next.id}` : '/servico/form')}
        accessibilityRole="button"
        style={({ pressed }) => [styles.heroMain, pressed && { opacity: 0.94 }]}
      >
        <View style={styles.heroTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroLabel}>
              Hoje • {view.todayJobs.length ? `${plural(view.todayJobs.length, 'serviço', 'serviços')}, ${todayOpen} em aberto` : 'nenhum serviço'}
            </Text>
            <Text style={styles.heroBig}>{next ? (next.status === 'agendado' ? 'Próximo atendimento' : JOB_STATUS[next.status].label) : 'Agenda livre'}</Text>
          </View>
          <View style={styles.heroIcon}>
            <Ionicons name={next ? 'navigate' : 'add'} size={22} color={colors.primary} />
          </View>
        </View>
        {next ? (
          <View style={[styles.heroNext, styles.heroNextTop]}>
            <Text style={styles.heroNextTitle} numberOfLines={1}>
              {relativeDay(next.date)}, {fmtTime(next.date)} • {next.title}
            </Text>
            <Text style={styles.heroNextSub} numberOfLines={1}>
              {nextClient?.name} • {money(next.price)}
            </Text>
            {nextClient?.address ? (
              <Text style={styles.heroNextSub} numberOfLines={1}>📍 {nextClient.address}</Text>
            ) : null}
          </View>
        ) : (
          <Text style={styles.heroNextSub}>Toque para agendar um serviço.</Text>
        )}
      </Pressable>
        {next ? (
          <View style={[styles.heroNext, styles.heroNextBottom]}>
            <View style={styles.heroActions}>
              {nextClient?.address ? (
                <HeroAction icon="map-outline" label="Rota" onPress={() => openMaps(nextClient.address!, nextClient.lat && nextClient.lng ? { lat: nextClient.lat, lng: nextClient.lng } : undefined)} />
              ) : null}
              <HeroAction icon="logo-whatsapp" label="Avisar cliente" onPress={() => router.push(`/mensagem?jobId=${next.id}&type=lembrete`)} />
            </View>
          </View>
        ) : null}
      </View>

      {/* Pendências */}
      <SectionTitle title="Precisa da sua atenção" />
      <Card style={{ paddingVertical: 4 }}>
        {view.attention.length ? (
          view.attention.map((a, i) => (
            <ListItem key={a.key} icon={a.icon} tone={a.tone} title={a.title} subtitle={a.subtitle} onPress={() => router.push(a.href)} last={i === view.attention.length - 1} />
          ))
        ) : (
          <ListItem icon="checkmark-done" tone="success" title="Tudo em dia" subtitle="Nenhum atraso, cobrança ou orçamento pendente." last />
        )}
      </Card>

      {/* Mês */}
      <SectionTitle title="Este mês" action="Financeiro" onAction={() => router.push('/financeiro')} />
      <View style={styles.grid}>
        <StatTile icon="briefcase-outline" tone="primary" label="Faturado" value={money(month.billed)} caption={plural(month.completedCount, 'concluído', 'concluídos')} onPress={() => router.push('/financeiro')} />
        <StatTile icon="cash-outline" tone="success" label="Recebido" value={money(month.received)} caption={`Lucro est. ${money(month.profit)}`} onPress={() => router.push('/financeiro')} />
        <StatTile icon="hourglass-outline" tone="danger" label="A receber" value={money(totalReceivable(data.jobs))} caption="de concluídos" onPress={() => router.push('/financeiro')} />
      </View>

      {/* Ações rápidas */}
      <View style={styles.quick}>
        <Quick icon="person-add-outline" label="Novo cliente" onPress={() => router.push('/cliente/form')} />
        <Quick icon="document-text-outline" label="Orçamento" onPress={() => router.push('/orcamento/form')} />
        <Quick icon="add-circle-outline" label="Serviço" onPress={() => router.push('/servico/form')} />
        <Quick icon="cash-outline" label="Pagamento" onPress={() => router.push('/pagamento')} />
      </View>

      {/* Assistente */}
      <View style={styles.ai}>
        <Pressable onPress={() => router.push('/assistente')} accessibilityRole="button" style={styles.aiAsk}>
          <Ionicons name="sparkles" size={18} color={colors.ai} />
          <Text style={styles.aiAskText}>Pergunte ao assistente...</Text>
          <Ionicons name="mic" size={18} color={colors.textSoft} />
        </Pressable>
        <ChipScroller>
          <AIChip icon="mic" label="Orçamento por voz" onPress={() => router.push('/orcamento/form?voice=1')} />
          {ASSISTANT_EXAMPLES.slice(0, 3).map((q) => (
            <AIChip key={q} icon="chatbubble-ellipses-outline" label={q} onPress={() => router.push(`/assistente?q=${encodeURIComponent(q)}`)} />
          ))}
        </ChipScroller>
      </View>

      <SectionTitle title="Próximos serviços" action="Ver agenda" onAction={() => router.push('/agenda')} />
      {view.upcoming.length ? (
        view.upcoming.map((j) => <JobCard key={j.id} job={j} client={clients.get(j.clientId)} now={now} showAddress={false} />)
      ) : (
        <Card>
          <EmptyState icon="calendar-outline" title="Nada mais agendado" subtitle="Cadastre um serviço ou transforme um orçamento aprovado em agendamento." action="Agendar serviço" onAction={() => router.push('/servico/form')} />
        </Card>
      )}
    </Screen>
  );
}

function HeroAction({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={4} style={({ pressed }) => [styles.heroAction, pressed && { opacity: 0.8 }]}>
      <Ionicons name={icon} size={15} color={colors.primary} />
      <Text style={styles.heroActionText}>{label}</Text>
    </Pressable>
  );
}

function Quick({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.quickItem, pressed && { opacity: 0.7 }]}>
      <View style={styles.quickIcon}>
        <Ionicons name={icon} size={22} color={colors.primary} />
      </View>
      <Text style={styles.quickLabel} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

function AIChip({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.aiChip, pressed && { opacity: 0.8 }]}>
      <Ionicons name={icon} size={14} color={colors.aiDark} />
      <Text style={styles.aiChipText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  date: { fontSize: 13, color: colors.textMuted },
  greet: { fontSize: 24, fontWeight: '800', color: colors.text, letterSpacing: -0.5, marginTop: 2 },
  hero: { backgroundColor: colors.primary, borderRadius: radius.xl, padding: spacing.xl, ...shadow.raised },
  heroMain: { gap: spacing.lg },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.md },
  heroLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 13, fontWeight: '600' },
  heroBig: { color: '#fff', fontSize: 22, fontWeight: '800', marginTop: 2 },
  heroIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  heroNext: { backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: radius.md, padding: spacing.md, gap: 3 },
  heroNextTop: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingBottom: 0 },
  heroNextBottom: { borderTopLeftRadius: 0, borderTopRightRadius: 0, paddingTop: 0 },
  heroNextTitle: { color: '#fff', fontSize: 15, fontWeight: '700' },
  heroNextSub: { color: 'rgba(255,255,255,0.88)', fontSize: 13 },
  heroActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  heroAction: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill },
  heroActionText: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  quick: { flexDirection: 'row', justifyContent: 'space-between' },
  quickItem: { alignItems: 'center', gap: 6, flex: 1 },
  quickIcon: { width: 54, height: 54, borderRadius: 18, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', ...shadow.card },
  quickLabel: { fontSize: 12, fontWeight: '600', color: colors.text },
  ai: { backgroundColor: colors.aiSoft, borderRadius: radius.xl, padding: spacing.md, gap: spacing.md, borderWidth: 1, borderColor: colors.aiBorder },
  aiAsk: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: radius.pill, paddingHorizontal: 16, height: 48 },
  aiAskText: { flex: 1, fontSize: 15, color: colors.textMuted },
  aiChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.card, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 8 },
  aiChipText: { fontSize: 12, fontWeight: '600', color: colors.aiDark },
});
