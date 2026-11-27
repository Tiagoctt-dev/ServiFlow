import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FALLBACK_LABEL, type AISource, type FallbackReason } from '@/lib/ai';
import { colorFor, initials } from '@/lib/utils';
import { colors, radius, shadow, spacing } from '@/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];
export type Tone = 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'ai' | 'neutral';

export const TONES: Record<Tone, { fg: string; bg: string }> = {
  primary: { fg: colors.primary, bg: colors.primarySoft },
  success: { fg: colors.success, bg: colors.successSoft },
  warning: { fg: colors.warning, bg: colors.warningSoft },
  danger: { fg: colors.danger, bg: colors.dangerSoft },
  info: { fg: colors.info, bg: colors.infoSoft },
  ai: { fg: colors.ai, bg: colors.aiSoft },
  neutral: { fg: colors.textMuted, bg: colors.neutralSoft },
};

/* ---------------- layout ---------------- */

export function Screen({ children, scroll = true, padded = true, safeTop = false }: { children: ReactNode; scroll?: boolean; padded?: boolean; safeTop?: boolean }) {
  const inner = padded ? { padding: spacing.lg, paddingBottom: 48, gap: spacing.lg } : undefined;
  const body = scroll ? (
    <ScrollView contentContainerStyle={inner} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, inner]}>{children}</View>
  );
  return (
    <SafeAreaView edges={safeTop ? ['top'] : []} style={styles.screen}>
      <View style={styles.frame}>{body}</View>
    </SafeAreaView>
  );
}

export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <View style={styles.pageHeader}>
      <View style={{ flex: 1 }}>
        <Text style={styles.pageTitle} accessibilityRole="header">{title}</Text>
        {subtitle ? <Text style={styles.pageSubtitle}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

export function Card({ children, style, onPress, accessibilityLabel }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string }) {
  if (onPress) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={({ pressed }) => [styles.card, style, pressed && styles.pressed]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ title, action, onAction, count }: { title: string; action?: string; onAction?: () => void; count?: number }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title}
        {count !== undefined ? <Text style={styles.sectionCount}>  {count}</Text> : null}
      </Text>
      {action ? (
        <Pressable onPress={onAction} hitSlop={8} accessibilityRole="button">
          <Text style={styles.sectionAction}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Row({ children, gap = spacing.sm, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Divider() {
  return <View style={styles.divider} />;
}

/* ---------------- controls ---------------- */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'ai' | 'danger' | 'success' | 'whatsapp';

const BUTTON_COLORS: Record<ButtonVariant, { bg: string; fg: string; border?: string }> = {
  primary: { bg: colors.primary, fg: colors.white },
  secondary: { bg: colors.primarySoft, fg: colors.primary },
  ghost: { bg: colors.card, fg: colors.text, border: colors.border },
  ai: { bg: colors.ai, fg: colors.white },
  danger: { bg: colors.dangerSoft, fg: colors.danger },
  success: { bg: colors.success, fg: colors.white },
  whatsapp: { bg: colors.whatsapp, fg: colors.white },
};

export function Button({
  title, onPress, icon, variant = 'primary', loading, disabled, small, style, flex,
}: {
  title: string; onPress?: () => void; icon?: IconName; variant?: ButtonVariant; loading?: boolean; disabled?: boolean; small?: boolean; style?: StyleProp<ViewStyle>; flex?: boolean;
}) {
  const c = BUTTON_COLORS[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: c.bg, borderColor: c.border ?? c.bg },
        flex && { flex: 1 },
        (disabled || loading) && { opacity: 0.55 },
        pressed && styles.pressed,
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={c.fg} /> : icon ? <Ionicons name={icon} size={small ? 16 : 18} color={c.fg} /> : null}
      <Text style={[styles.buttonText, small && { fontSize: 13 }, { color: c.fg }]} numberOfLines={1}>
        {title}
      </Text>
    </Pressable>
  );
}

export function IconButton({ icon, onPress, color = colors.text, bg = colors.card, size = 20, label }: { icon: IconName; onPress?: () => void; color?: string; bg?: string; size?: number; label?: string }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.iconButton, { backgroundColor: bg }, bg === 'transparent' && { boxShadow: 'none' }, pressed && styles.pressed]}>
      <Ionicons name={icon} size={size} color={color} />
    </Pressable>
  );
}

export function Chip({ label, selected, onPress, icon, color = colors.primary, count }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName; color?: string; count?: number }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => [styles.chip, selected ? { backgroundColor: color, borderColor: color } : null, pressed && styles.pressed]}
    >
      {icon ? <Ionicons name={icon} size={14} color={selected ? colors.white : colors.textMuted} /> : null}
      <Text style={[styles.chipText, selected && { color: colors.white }]}>{label}</Text>
      {count ? (
        <View style={[styles.chipCount, selected && { backgroundColor: 'rgba(255,255,255,0.25)' }]}>
          <Text style={[styles.chipCountText, selected && { color: colors.white }]}>{count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** Linha de chips com rolagem horizontal. */
export function ChipScroller({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
      {children}
    </ScrollView>
  );
}

export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={styles.segment} accessibilityRole="tablist">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="tab" accessibilityState={{ selected: active }} style={[styles.segItem, active && styles.segActive]}>
            <Text style={[styles.segText, active && styles.segTextActive]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Badge({ label, color, bg, icon }: { label: string; color: string; bg: string; icon?: IconName }) {
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      {icon ? <Ionicons name={icon} size={12} color={color} /> : null}
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

export function Field({ label, hint, error, prefix, style, ...props }: TextInputProps & { label?: string; hint?: string; error?: string; prefix?: string }) {
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.inputWrap, props.multiline && { alignItems: 'flex-start' }, !!error && { borderColor: colors.danger }]}>
        {prefix ? <Text style={styles.prefix}>{prefix}</Text> : null}
        <TextInput
          placeholderTextColor={colors.textSoft}
          accessibilityLabel={label}
          {...props}
          style={[styles.input, props.multiline && { minHeight: 90, textAlignVertical: 'top', paddingTop: 12 }, style]}
        />
      </View>
      {error ? <Text style={[styles.hint, { color: colors.danger }]}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

/** Campo compacto (usado dentro de cards e listas). */
export function SmallInput(props: TextInputProps) {
  return <TextInput placeholderTextColor={colors.textSoft} {...props} style={[styles.smallInput, props.style]} />;
}

export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const bg = colorFor(name);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg + '22', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: bg, fontWeight: '800', fontSize: size * 0.36 }}>{initials(name) || '?'}</Text>
    </View>
  );
}

/* ---------------- feedback ---------------- */

export function EmptyState({ icon, title, subtitle, action, onAction }: { icon: IconName; title: string; subtitle?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={30} color={colors.primary} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={styles.emptySubtitle}>{subtitle}</Text> : null}
      {action ? <Button title={action} onPress={onAction} small icon="add" style={{ marginTop: spacing.sm }} /> : null}
    </View>
  );
}

export function Banner({ tone = 'info', icon, title, text, action, onAction }: { tone?: Tone; icon: IconName; title?: string; text: string; action?: string; onAction?: () => void }) {
  const t = TONES[tone];
  return (
    <View style={[styles.banner, { backgroundColor: t.bg }]}>
      <Ionicons name={icon} size={18} color={t.fg} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, gap: 2 }}>
        {title ? <Text style={[styles.bannerTitle, { color: t.fg }]}>{title}</Text> : null}
        <Text style={styles.bannerText}>{text}</Text>
        {action ? (
          <Pressable onPress={onAction} hitSlop={6} accessibilityRole="button">
            <Text style={[styles.bannerAction, { color: t.fg }]}>{action}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function InfoLine({ icon, text, onPress }: { icon: IconName; text: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'link' : undefined} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Ionicons name={icon} size={16} color={colors.textMuted} />
      <Text style={[styles.infoText, onPress && { color: colors.primary }]} numberOfLines={2}>
        {text}
      </Text>
    </Pressable>
  );
}

/** Item de lista com ícone, título, subtítulo e um elemento à direita. */
export function ListItem({
  icon, tone = 'primary', title, subtitle, right, onPress, last,
}: { icon: IconName; tone?: Tone; title: string; subtitle?: string; right?: ReactNode; onPress?: () => void; last?: boolean }) {
  const t = TONES[tone];
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} style={({ pressed }) => [styles.listItem, !last && styles.listDivider, pressed && { opacity: 0.7 }]}>
      <View style={[styles.listIcon, { backgroundColor: t.bg }]}>
        <Ionicons name={icon} size={18} color={t.fg} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={styles.listTitle} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={styles.listSubtitle} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      {right ?? (onPress ? <Ionicons name="chevron-forward" size={18} color={colors.textSoft} /> : null)}
    </Pressable>
  );
}

export function StatTile({ label, value, tone = 'primary', icon, caption, onPress }: { label: string; value: string; tone?: Tone; icon?: IconName; caption?: string; onPress?: () => void }) {
  const t = TONES[tone];
  return (
    <Card onPress={onPress} style={styles.stat} accessibilityLabel={`${label}: ${value}`}>
      {icon ? (
        <View style={[styles.statIcon, { backgroundColor: t.bg }]}>
          <Ionicons name={icon} size={16} color={t.fg} />
        </View>
      ) : null}
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={styles.statLabel} numberOfLines={1}>{label}</Text>
      {caption ? <Text style={styles.statCaption} numberOfLines={1}>{caption}</Text> : null}
    </Card>
  );
}

const SOURCE_LABEL: Record<AISource, string> = {
  claude: 'Gerado pelo Claude',
  local: 'Regras locais (offline)',
  template: 'Modelo padrão',
  'custom-template': 'Seu modelo',
};

/** Mostra de onde veio o conteúdo e, se o Claude falhou, por quê. */
export function AIBadge({ source, fallbackReason }: { source?: AISource; fallbackReason?: FallbackReason }) {
  const local = source && source !== 'claude';
  return (
    <View style={{ gap: 4 }}>
      <Badge
        label={source ? SOURCE_LABEL[source] : 'IA'}
        icon={local ? 'hardware-chip-outline' : 'sparkles'}
        color={local ? colors.primary : colors.ai}
        bg={local ? colors.primarySoft : colors.aiSoft}
      />
      {fallbackReason && fallbackReason !== 'sem-chave' ? <Text style={styles.hint}>{FALLBACK_LABEL[fallbackReason]} — usei o modo local.</Text> : null}
    </View>
  );
}

export function ProgressBar({ value, color = colors.success }: { value: number; color?: string }) {
  return (
    <View style={styles.progressTrack} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}>
      <View style={[styles.progressFill, { width: `${Math.min(100, Math.max(0, value * 100))}%`, backgroundColor: color }]} />
    </View>
  );
}

export const text = StyleSheet.create({
  h1: { fontSize: 26, fontWeight: '800', color: colors.text, letterSpacing: -0.5 },
  h2: { fontSize: 20, fontWeight: '800', color: colors.text, letterSpacing: -0.3 },
  h3: { fontSize: 16, fontWeight: '700', color: colors.text },
  body: { fontSize: 15, color: colors.text, lineHeight: 21 },
  muted: { fontSize: 13, color: colors.textMuted, lineHeight: 19 },
  small: { fontSize: 12, color: colors.textMuted },
  label: { fontSize: 13, fontWeight: '700', color: colors.text },
  money: { fontSize: 15, fontWeight: '800', color: colors.text },
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  frame: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
  pageHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  pageTitle: { fontSize: 28, fontWeight: '800', color: colors.text, letterSpacing: -0.6 },
  pageSubtitle: { fontSize: 14, color: colors.textMuted, marginTop: 2 },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.lg, ...shadow.card },
  pressed: { opacity: 0.75, transform: [{ scale: 0.99 }] },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: -4 },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  sectionCount: { fontSize: 14, fontWeight: '700', color: colors.textSoft },
  sectionAction: { fontSize: 14, fontWeight: '700', color: colors.primary },
  divider: { height: 1, backgroundColor: colors.border },
  button: {
    minHeight: 48, borderRadius: radius.md, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 8, borderWidth: 1,
  },
  buttonSmall: { minHeight: 40, paddingHorizontal: spacing.md, borderRadius: radius.sm + 2 },
  buttonText: { fontSize: 15, fontWeight: '700' },
  iconButton: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', ...shadow.card },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill,
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, minHeight: 36,
  },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.text },
  chipCount: { backgroundColor: colors.neutralSoft, borderRadius: radius.pill, paddingHorizontal: 6, minWidth: 20, alignItems: 'center' },
  chipCountText: { fontSize: 11, fontWeight: '800', color: colors.textMuted },
  segment: { flexDirection: 'row', backgroundColor: '#E8ECF4', borderRadius: radius.md, padding: 4 },
  segItem: { flex: 1, paddingVertical: 9, borderRadius: radius.sm, alignItems: 'center' },
  segActive: { backgroundColor: colors.card, boxShadow: '0px 1px 4px rgba(15,23,42,0.1)' },
  segText: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  segTextActive: { color: colors.text },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, alignSelf: 'flex-start' },
  badgeText: { fontSize: 11, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '700', color: colors.text },
  hint: { fontSize: 12, color: colors.textMuted },
  inputWrap: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
  },
  prefix: { paddingLeft: 14, fontSize: 15, fontWeight: '700', color: colors.textMuted },
  input: { flex: 1, paddingHorizontal: 14, minHeight: 48, fontSize: 15, color: colors.text },
  smallInput: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm + 2, paddingHorizontal: 10, height: 40, fontSize: 14, color: colors.text,
    backgroundColor: colors.bg,
  },
  empty: { alignItems: 'center', padding: spacing.xxl, gap: 6 },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: colors.text, textAlign: 'center' },
  emptySubtitle: { fontSize: 13, color: colors.textMuted, textAlign: 'center' },
  banner: { flexDirection: 'row', gap: 10, padding: spacing.md, borderRadius: radius.md },
  bannerTitle: { fontSize: 14, fontWeight: '800' },
  bannerText: { fontSize: 13, color: colors.text, lineHeight: 18 },
  bannerAction: { fontSize: 13, fontWeight: '800', marginTop: 4 },
  infoText: { fontSize: 14, color: colors.textMuted, flexShrink: 1 },
  listItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 12 },
  listDivider: { borderBottomWidth: 1, borderBottomColor: colors.border },
  listIcon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  listTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  listSubtitle: { fontSize: 12, color: colors.textMuted },
  stat: { flexGrow: 1, flexBasis: '30%', gap: 4, padding: spacing.md },
  statIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  statValue: { fontSize: 17, fontWeight: '800', color: colors.text },
  statLabel: { fontSize: 12, color: colors.textMuted },
  statCaption: { fontSize: 11, color: colors.textSoft },
  progressTrack: { height: 8, borderRadius: 4, backgroundColor: colors.neutralSoft, overflow: 'hidden' },
  progressFill: { height: 8, borderRadius: 4 },
});
