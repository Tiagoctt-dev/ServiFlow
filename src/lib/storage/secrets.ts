/**
 * Segredos (chave da API da Anthropic) ficam fora dos dados do app e fora dos backups.
 * - Android/iOS: Keychain / Keystore via expo-secure-store.
 * - Web: o navegador não tem cofre seguro; usamos o armazenamento local do próprio navegador
 *   (a tela de Ajustes avisa o usuário sobre isso).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const API_KEY = 'serviflow.anthropic_api_key';
export const secretsAreSecure = Platform.OS !== 'web';

export async function getApiKey(): Promise<string | undefined> {
  const value = secretsAreSecure ? await SecureStore.getItemAsync(API_KEY) : await AsyncStorage.getItem(API_KEY);
  return value || undefined;
}

export async function setApiKey(value: string | undefined) {
  if (!value) {
    if (secretsAreSecure) await SecureStore.deleteItemAsync(API_KEY);
    else await AsyncStorage.removeItem(API_KEY);
    return;
  }
  if (secretsAreSecure) await SecureStore.setItemAsync(API_KEY, value);
  else await AsyncStorage.setItem(API_KEY, value);
}
