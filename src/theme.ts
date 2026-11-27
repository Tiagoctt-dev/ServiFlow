export const colors = {
  primary: '#2347E8',
  primaryDark: '#1A35B5',
  primarySoft: '#E9EEFF',
  ai: '#7C3AED',
  aiDark: '#5B21B6',
  aiSoft: '#F3EDFF',
  bg: '#F4F6FB',
  card: '#FFFFFF',
  text: '#0F172A',
  textMuted: '#64748B',
  textSoft: '#94A3B8',
  border: '#E5E9F2',
  success: '#16A34A',
  successSoft: '#DCFCE7',
  warning: '#D97706',
  warningSoft: '#FEF3C7',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  info: '#0284C7',
  infoSoft: '#E0F2FE',
  whatsapp: '#25D366',
  white: '#FFFFFF',
  neutralSoft: '#EEF1F6',
  aiBorder: '#E4D7FF',
  overlay: 'rgba(15, 23, 42, 0.45)',
};

/** Cores de séries de gráfico (validadas para daltonismo e contraste; não reutilizar cores de status). */
export const chartColors = {
  billed: '#2347E8',
  received: '#EB6834',
  baseline: '#D5DBE7',
};

export const font = {
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.6 },
  h2: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  h3: { fontSize: 16, fontWeight: '700' },
  body: { fontSize: 15 },
  label: { fontSize: 13, fontWeight: '700' },
  caption: { fontSize: 12 },
} as const;

export const radius = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 };

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 };

export const shadow = {
  card: { boxShadow: '0px 2px 10px rgba(15, 23, 42, 0.06)' },
  raised: { boxShadow: '0px 8px 24px rgba(35, 71, 232, 0.25)' },
} as const;
