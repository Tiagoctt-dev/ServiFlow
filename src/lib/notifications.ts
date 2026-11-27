/**
 * Notificações locais (Android/iOS). No navegador não há agendamento local: as funções viram no-op
 * e a tela de Ajustes avisa o usuário.
 */
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import type { AppData } from '@/types';
import { planNotifications } from './notificationPlan';
import { useStore } from './store';

const CHANNEL = 'agenda';
export const notificationsSupported = Platform.OS !== 'web';

export async function initNotifications() {
  if (!notificationsSupported) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Agenda de serviços',
      importance: AndroidImportance.HIGH,
    });
  }
}

export async function hasPermission() {
  if (!notificationsSupported) return false;
  return (await Notifications.getPermissionsAsync()).granted;
}

/** Pede permissão (mostra o diálogo do sistema apenas se ainda não foi decidido). */
export async function ensurePermission() {
  if (!notificationsSupported) return false;
  if (await hasPermission()) return true;
  const result = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: false, allowSound: true } });
  return result.granted;
}

/** Substitui todos os agendamentos pelo plano atual. Retorna quantas notificações ficaram agendadas. */
export async function syncNotifications(data: AppData): Promise<number> {
  if (!notificationsSupported || !(await hasPermission())) return 0;
  const plan = planNotifications(data);
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const n of plan) {
    await Notifications.scheduleNotificationAsync({
      content: { title: n.title, body: n.body, data: n.data },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.date, channelId: CHANNEL },
    });
  }
  return plan.length;
}

export async function sendTestNotification(title: string, body: string) {
  if (!(await ensurePermission())) return false;
  await Notifications.scheduleNotificationAsync({
    content: { title, body },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 3, channelId: CHANNEL },
  });
  return true;
}

function routeFor(data: Record<string, unknown> | undefined): Href | undefined {
  if (!data) return undefined;
  if (typeof data.jobId === 'string') return `/servico/${data.jobId}`;
  if (typeof data.quoteId === 'string') return `/orcamento/${data.quoteId}`;
  if (typeof data.route === 'string') return data.route as Href;
  return undefined;
}

/**
 * Mantém os agendamentos em dia com os dados e abre a tela certa ao tocar numa notificação.
 * Montado uma única vez no layout raiz.
 */
export function NotificationBridge() {
  const { data, ready, firstRun } = useStore();
  const handled = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!notificationsSupported || !ready || firstRun) return;
    const timer = setTimeout(() => {
      syncNotifications(data).catch((e) => console.warn('[ServiFlow] notificações:', e));
    }, 1500);
    return () => clearTimeout(timer);
  }, [data, ready, firstRun]);

  useEffect(() => {
    if (!notificationsSupported || !ready) return;
    const open = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const id = response.notification.request.identifier;
      if (handled.current === id) return;
      handled.current = id;
      const href = routeFor(response.notification.request.content.data);
      if (href) router.push(href);
    };
    open(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [ready]);

  return null;
}
