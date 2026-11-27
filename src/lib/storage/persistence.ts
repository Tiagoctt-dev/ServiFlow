/**
 * Persistência local.
 *
 * Cada coleção fica numa chave própria do AsyncStorage (`serviflow:v2:<coleção>`), então salvar um
 * pagamento não regrava os clientes inteiros e nenhum valor isolado cresce demais (o Android limita
 * itens muito grandes). A chave antiga da v1 é mantida intacta como cópia de segurança.
 *
 * Para volumes muito maiores (milhares de serviços por ano), o próximo passo natural é expo-sqlite;
 * a camada de domínio já é independente do armazenamento.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AppData } from '@/types';
import { migrateV1, sanitize, SCHEMA_VERSION } from './migrations';

const LEGACY_KEY = 'serviflow:data:v1';
const META_KEY = 'serviflow:meta';
const COLLECTIONS = ['clients', 'jobs', 'quotes', 'payments', 'expenses', 'catalog', 'profile', 'quoteSeq'] as const satisfies readonly (keyof AppData)[];
const keyOf = (c: keyof AppData) => `serviflow:v2:${c}`;

export interface Meta {
  version: number;
  /** Os dados atuais são os de demonstração. */
  demo: boolean;
}

export interface LoadResult {
  data?: AppData;
  meta?: Meta;
  /** Chave da API encontrada nos dados antigos (deve ir para o armazenamento seguro). */
  legacyApiKey?: string;
  migratedFrom?: number;
}

export async function loadData(): Promise<LoadResult> {
  const metaRaw = await AsyncStorage.getItem(META_KEY);
  if (metaRaw) {
    const meta = JSON.parse(metaRaw) as Meta;
    const entries = await AsyncStorage.multiGet(COLLECTIONS.map(keyOf));
    const raw: Record<string, unknown> = {};
    entries.forEach(([, value], i) => {
      if (value != null) raw[COLLECTIONS[i]] = JSON.parse(value);
    });
    return { data: sanitize(raw), meta };
  }
  const legacy = await AsyncStorage.getItem(LEGACY_KEY);
  if (legacy) {
    const { data, apiKey } = migrateV1(JSON.parse(legacy));
    const meta: Meta = { version: SCHEMA_VERSION, demo: false };
    await saveAll(data, meta);
    return { data, meta, legacyApiKey: apiKey, migratedFrom: 1 };
  }
  return {};
}

/** Grava só as coleções que mudaram em relação a `prev`. */
export async function saveChanged(data: AppData, prev: AppData | undefined) {
  const pairs: [string, string][] = [];
  for (const c of COLLECTIONS) {
    if (!prev || data[c] !== prev[c]) pairs.push([keyOf(c), JSON.stringify(data[c])]);
  }
  if (pairs.length) await AsyncStorage.multiSet(pairs);
}

export async function saveMeta(meta: Meta) {
  await AsyncStorage.setItem(META_KEY, JSON.stringify(meta));
}

export async function saveAll(data: AppData, meta: Meta) {
  await saveChanged(data, undefined);
  await saveMeta(meta);
}
