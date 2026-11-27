import * as Clipboard from 'expo-clipboard';
import { Alert, Linking, Platform, Share } from 'react-native';
import { onlyDigits } from './utils';
import { toWhatsAppNumber } from './webhook';

const isWeb = Platform.OS === 'web';

/* ---------- dialogs (Alert is a no-op on web) ---------- */

export function notify(title: string, message?: string) {
  if (isWeb) window.alert(message ? `${title}\n\n${message}` : title);
  else Alert.alert(title, message);
}

export function confirm(title: string, message: string, onConfirm: () => void, confirmLabel = 'Confirmar', destructive = true) {
  if (isWeb) {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancelar', style: 'cancel' },
    { text: confirmLabel, style: destructive ? 'destructive' : 'default', onPress: onConfirm },
  ]);
}

/* ---------- sharing ---------- */

export async function copyText(text: string) {
  await Clipboard.setStringAsync(text);
}

/** Abre o menu de compartilhar do sistema. Sem suporte (alguns navegadores), copia o texto. */
export async function shareText(text: string, title?: string): Promise<'shared' | 'copied'> {
  if (isWeb && typeof navigator !== 'undefined' && !navigator.share) {
    await copyText(text);
    return 'copied';
  }
  try {
    await Share.share({ message: text, title });
    return 'shared';
  } catch {
    await copyText(text);
    return 'copied';
  }
}

/** Número usado para o WhatsApp do cliente (campo próprio ou, se vazio, o telefone). */
export const whatsappOf = (c: { phone: string; whatsapp?: string }) => c.whatsapp?.trim() || c.phone;

export async function openWhatsApp(phone: string | undefined, text: string) {
  const url = `https://wa.me/${toWhatsAppNumber(phone)}?text=${encodeURIComponent(text)}`;
  try {
    await Linking.openURL(url);
  } catch {
    notify('Não foi possível abrir o WhatsApp');
  }
}

export function callPhone(phone: string) {
  Linking.openURL(`tel:${onlyDigits(phone)}`).catch(() => notify('Não foi possível iniciar a ligação'));
}

export function sendEmail(email: string) {
  Linking.openURL(`mailto:${email}`).catch(() => notify('Não foi possível abrir o e-mail'));
}

export function openMaps(address: string, coords?: { lat: number; lng: number }) {
  const query = coords ? `${coords.lat},${coords.lng}` : address;
  Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`).catch(() => {});
}

/* ---------- address geocoding + static map preview (Expo Go friendly, no native map view) ---------- */

export function staticMapUrl(coords: { lat: number; lng: number }, width = 400, height = 200) {
  return `https://staticmap.openstreetmap.de/staticmap.php?center=${coords.lat},${coords.lng}&zoom=15&size=${width}x${height}&markers=${coords.lat},${coords.lng},red-pushpin`;
}

export async function geocodeAddress(address: string): Promise<{ lat: number; lng: number } | undefined> {
  if (isWeb || !address.trim()) return undefined;
  try {
    const Location = await import('expo-location');
    const perm = await Location.getForegroundPermissionsAsync();
    const granted = perm.granted || (await Location.requestForegroundPermissionsAsync()).granted;
    if (!granted) return undefined;
    const [result] = await Location.geocodeAsync(address);
    return result ? { lat: result.latitude, lng: result.longitude } : undefined;
  } catch {
    return undefined;
  }
}

/* ---------- download (web) ---------- */

/** Baixa um arquivo de texto no navegador. Retorna false fora do web. */
export function downloadTextFile(filename: string, content: string, mime = 'application/json') {
  if (!isWeb) return false;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
