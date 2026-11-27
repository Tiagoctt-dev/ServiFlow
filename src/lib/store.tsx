/**
 * Estado global do app.
 *
 * - Toda escrita passa por `commit`, que calcula o próximo estado de forma síncrona. Assim, duas
 *   ações seguidas (ex.: criar serviço e marcar o orçamento) sempre enxergam uma à outra.
 * - `Job.paidAmount` é recalculado aqui a partir dos pagamentos — nenhuma tela escreve nele.
 * - A gravação no aparelho é feita em segundo plano (com debounce) e só das coleções alteradas.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import type { AppData, CatalogItem, Client, Expense, Job, JobStatus, Payment, Profile, Quote, QuoteStatus } from '@/types';
import { statusPatch, validatePayment, withPaidAmounts } from './domain';
import { deletePhotoFiles } from './photos';
import { buildDemoData, emptyData } from './seed';
import { loadData, saveChanged, saveMeta, type Meta } from './storage/persistence';
import { getApiKey, setApiKey as persistApiKey } from './storage/secrets';
import { SCHEMA_VERSION } from './storage/migrations';
import { uid } from './utils';
import { emitJobEvent } from './webhook';

type NewClient = Omit<Client, 'id' | 'createdAt'>;
type NewJob = Omit<Job, 'id' | 'createdAt' | 'paidAmount'>;
export type JobPatch = Partial<Omit<Job, 'id' | 'createdAt' | 'paidAmount'>>;
type NewQuote = Omit<Quote, 'id' | 'createdAt' | 'number'>;
type NewPayment = Omit<Payment, 'id' | 'createdAt' | 'clientId'>;
type NewExpense = Omit<Expense, 'id' | 'createdAt'>;

export type PaymentResult = { ok: true; payment: Payment } | { ok: false; error: string };

interface Store {
  data: AppData;
  ready: boolean;
  /** Primeira abertura: ainda não escolheu entre demonstração e começar do zero. */
  firstRun: boolean;
  isDemo: boolean;
  /** Chave da API (armazenamento seguro, fora dos dados e dos backups). */
  apiKey?: string;
  saveError?: string;

  addClient: (c: NewClient) => Client;
  updateClient: (id: string, patch: Partial<Omit<Client, 'id' | 'createdAt'>>) => void;
  deleteClient: (id: string) => void;

  addJob: (j: NewJob) => Job;
  updateJob: (id: string, patch: JobPatch) => void;
  setJobStatus: (id: string, status: JobStatus) => void;
  deleteJob: (id: string) => void;

  addPayment: (p: NewPayment) => PaymentResult;
  deletePayment: (id: string) => void;

  addExpense: (e: NewExpense) => Expense;
  updateExpense: (id: string, patch: Partial<NewExpense>) => void;
  deleteExpense: (id: string) => void;

  addQuote: (q: NewQuote) => Quote;
  updateQuote: (id: string, patch: Partial<NewQuote>) => void;
  setQuoteStatus: (id: string, status: QuoteStatus) => void;
  duplicateQuote: (id: string) => Quote | undefined;
  deleteQuote: (id: string) => void;

  setCatalog: (items: CatalogItem[]) => void;
  updateProfile: (patch: Partial<Profile>) => void;
  setApiKey: (key: string | undefined) => Promise<void>;

  startDemo: () => void;
  startEmpty: (profile?: Partial<Profile>) => void;
  replaceAll: (data: AppData) => void;
  clearAll: () => void;
}

const StoreContext = createContext<Store | null>(null);
const SAVE_DEBOUNCE_MS = 300;

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(() => emptyData());
  const [ready, setReady] = useState(false);
  const [firstRun, setFirstRun] = useState(false);
  const [meta, setMeta] = useState<Meta>({ version: SCHEMA_VERSION, demo: false });
  const [apiKey, setApiKeyState] = useState<string>();
  const [saveError, setSaveError] = useState<string>();

  const dataRef = useRef(data);
  const savedRef = useRef<AppData | undefined>(undefined);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  /* ---------- carregar ---------- */
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [result, key] = await Promise.all([loadData(), getApiKey().catch(() => undefined)]);
        if (!alive) return;
        if (result.legacyApiKey && !key) {
          await persistApiKey(result.legacyApiKey).catch(() => {});
          setApiKeyState(result.legacyApiKey);
        } else {
          setApiKeyState(key);
        }
        if (result.data && result.meta) {
          dataRef.current = result.data;
          savedRef.current = result.data;
          setData(result.data);
          setMeta(result.meta);
        } else {
          setFirstRun(true);
        }
      } catch (e) {
        // Dados corrompidos: não sobrescrevemos nada; o usuário vê o erro e pode restaurar um backup.
        setSaveError(`Não foi possível ler os dados salvos: ${e instanceof Error ? e.message : String(e)}`);
        setFirstRun(true);
      } finally {
        if (alive) setReady(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  /* ---------- salvar ---------- */
  const flush = useCallback(async () => {
    clearTimeout(timerRef.current);
    const next = dataRef.current;
    if (next === savedRef.current) return;
    try {
      await saveChanged(next, savedRef.current);
      savedRef.current = next;
      setSaveError(undefined);
    } catch (e) {
      setSaveError(`Falha ao salvar no aparelho: ${e instanceof Error ? e.message : String(e)}`);
    }
  }, []);

  useEffect(() => {
    if (!ready || firstRun) return;
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(flush, SAVE_DEBOUNCE_MS);
  }, [data, ready, firstRun, flush]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') flush();
    });
    return () => sub.remove();
  }, [flush]);

  const commit = useCallback((fn: (d: AppData) => AppData) => {
    const next = fn(dataRef.current);
    dataRef.current = next;
    setData(next);
    return next;
  }, []);

  /* ---------- clientes ---------- */
  const addClient = useCallback(
    (c: NewClient) => {
      const client: Client = { ...c, id: uid(), createdAt: new Date().toISOString() };
      commit((d) => ({ ...d, clients: [client, ...d.clients] }));
      return client;
    },
    [commit],
  );
  const updateClient = useCallback(
    (id: string, patch: Partial<Omit<Client, 'id' | 'createdAt'>>) => {
      const next = commit((d) => ({ ...d, clients: d.clients.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
      // O n8n guarda nome e telefone junto de cada serviço: reenvia os serviços futuros desse cliente.
      if (patch.name !== undefined || patch.phone !== undefined || patch.whatsapp !== undefined) {
        const now = Date.now();
        next.jobs.filter((j) => j.clientId === id && new Date(j.date).getTime() > now).forEach((j) => emitJobEvent('servico.atualizado', next, j));
      }
    },
    [commit],
  );
  const deleteClient = useCallback(
    (id: string) => {
      const before = dataRef.current;
      const jobs = before.jobs.filter((j) => j.clientId === id);
      const jobIds = new Set(jobs.map((j) => j.id));
      jobs.forEach((j) => emitJobEvent('servico.excluido', before, j));
      deletePhotoFiles(jobs.flatMap((j) => [...j.photosBefore, ...j.photosAfter]));
      commit((d) => ({
        ...d,
        clients: d.clients.filter((c) => c.id !== id),
        jobs: d.jobs.filter((j) => j.clientId !== id),
        quotes: d.quotes.filter((q) => q.clientId !== id),
        payments: d.payments.filter((p) => p.clientId !== id && !jobIds.has(p.jobId)),
        expenses: d.expenses.map((e) => (e.jobId && jobIds.has(e.jobId) ? { ...e, jobId: undefined } : e)),
      }));
    },
    [commit],
  );

  /* ---------- serviços ---------- */
  const addJob = useCallback(
    (j: NewJob) => {
      const job: Job = { ...j, id: uid(), paidAmount: 0, createdAt: new Date().toISOString() };
      const next = commit((d) => ({ ...d, jobs: [...d.jobs, job] }));
      emitJobEvent('servico.criado', next, job);
      return job;
    },
    [commit],
  );
  const updateJob = useCallback(
    (id: string, patch: JobPatch) => {
      const next = commit((d) => ({ ...d, jobs: d.jobs.map((j) => (j.id === id ? { ...j, ...patch } : j)) }));
      const job = next.jobs.find((j) => j.id === id);
      if (job) emitJobEvent('servico.atualizado', next, job);
    },
    [commit],
  );
  const setJobStatus = useCallback(
    (id: string, status: JobStatus) => {
      const job = dataRef.current.jobs.find((j) => j.id === id);
      if (job) updateJob(id, statusPatch(job, status));
    },
    [updateJob],
  );
  const deleteJob = useCallback(
    (id: string) => {
      const before = dataRef.current;
      const job = before.jobs.find((j) => j.id === id);
      if (!job) return;
      emitJobEvent('servico.excluido', before, job);
      deletePhotoFiles([...job.photosBefore, ...job.photosAfter]);
      commit((d) => ({
        ...d,
        jobs: d.jobs.filter((j) => j.id !== id),
        payments: d.payments.filter((p) => p.jobId !== id),
        quotes: d.quotes.map((q) => (q.jobId === id ? { ...q, jobId: undefined } : q)),
        expenses: d.expenses.map((e) => (e.jobId === id ? { ...e, jobId: undefined } : e)),
      }));
    },
    [commit],
  );

  /* ---------- pagamentos ---------- */
  const addPayment = useCallback(
    (p: NewPayment): PaymentResult => {
      const job = dataRef.current.jobs.find((j) => j.id === p.jobId);
      if (!job) return { ok: false, error: 'Serviço não encontrado.' };
      const error = validatePayment(job, p.amount);
      if (error) return { ok: false, error };
      const payment: Payment = { ...p, amount: Math.round(p.amount * 100) / 100, clientId: job.clientId, id: uid(), createdAt: new Date().toISOString() };
      const next = commit((d) => {
        const payments = [...d.payments, payment];
        return { ...d, payments, jobs: withPaidAmounts(d.jobs, payments) };
      });
      const updated = next.jobs.find((j) => j.id === job.id);
      if (updated) emitJobEvent('servico.atualizado', next, updated);
      return { ok: true, payment };
    },
    [commit],
  );
  const deletePayment = useCallback(
    (id: string) => {
      commit((d) => {
        const payments = d.payments.filter((p) => p.id !== id);
        return { ...d, payments, jobs: withPaidAmounts(d.jobs, payments) };
      });
    },
    [commit],
  );

  /* ---------- despesas ---------- */
  const addExpense = useCallback(
    (e: NewExpense) => {
      const expense: Expense = { ...e, id: uid(), createdAt: new Date().toISOString() };
      commit((d) => ({ ...d, expenses: [expense, ...d.expenses] }));
      return expense;
    },
    [commit],
  );
  const updateExpense = useCallback(
    (id: string, patch: Partial<NewExpense>) => commit((d) => ({ ...d, expenses: d.expenses.map((e) => (e.id === id ? { ...e, ...patch } : e)) })),
    [commit],
  );
  const deleteExpense = useCallback((id: string) => commit((d) => ({ ...d, expenses: d.expenses.filter((e) => e.id !== id) })), [commit]);

  /* ---------- orçamentos ---------- */
  const addQuote = useCallback(
    (q: NewQuote) => {
      const number = dataRef.current.quoteSeq + 1;
      const quote: Quote = { ...q, id: uid(), number, createdAt: new Date().toISOString() };
      commit((d) => ({ ...d, quoteSeq: Math.max(d.quoteSeq, number), quotes: [quote, ...d.quotes] }));
      return quote;
    },
    [commit],
  );
  const updateQuote = useCallback(
    (id: string, patch: Partial<NewQuote>) => commit((d) => ({ ...d, quotes: d.quotes.map((q) => (q.id === id ? { ...q, ...patch } : q)) })),
    [commit],
  );
  const setQuoteStatus = useCallback(
    (id: string, status: QuoteStatus) => {
      const now = new Date().toISOString();
      const q = dataRef.current.quotes.find((x) => x.id === id);
      if (!q) return;
      const patch: Partial<Quote> = { status };
      if (status === 'enviado' && !q.sentAt) patch.sentAt = now;
      if (status === 'aprovado' || status === 'recusado') patch.respondedAt = now;
      if (status === 'rascunho' || status === 'enviado') patch.respondedAt = undefined;
      updateQuote(id, patch);
    },
    [updateQuote],
  );
  const duplicateQuote = useCallback(
    (id: string) => {
      const q = dataRef.current.quotes.find((x) => x.id === id);
      if (!q) return undefined;
      const { id: _id, number: _n, createdAt: _c, jobId: _j, sentAt: _s, respondedAt: _r, ...rest } = q;
      return addQuote({ ...rest, title: `${q.title} (cópia)`, status: 'rascunho', items: q.items.map((i) => ({ ...i, id: uid() })) });
    },
    [addQuote],
  );
  const deleteQuote = useCallback(
    (id: string) =>
      commit((d) => ({
        ...d,
        quotes: d.quotes.filter((q) => q.id !== id),
        jobs: d.jobs.map((j) => (j.quoteId === id ? { ...j, quoteId: undefined } : j)),
      })),
    [commit],
  );

  /* ---------- configurações ---------- */
  const setCatalog = useCallback((catalog: CatalogItem[]) => commit((d) => ({ ...d, catalog })), [commit]);
  const updateProfile = useCallback((patch: Partial<Profile>) => commit((d) => ({ ...d, profile: { ...d.profile, ...patch } })), [commit]);
  const setApiKey = useCallback(async (key: string | undefined) => {
    await persistApiKey(key);
    setApiKeyState(key);
  }, []);

  /* ---------- conjunto de dados ---------- */
  const replace = useCallback(
    (next: AppData, demo: boolean) => {
      const m: Meta = { version: SCHEMA_VERSION, demo };
      setMeta(m);
      setFirstRun(false);
      saveMeta(m).catch(() => {});
      commit(() => next);
    },
    [commit],
  );
  const startDemo = useCallback(() => replace(buildDemoData(), true), [replace]);
  const startEmpty = useCallback((profile?: Partial<Profile>) => replace(emptyData({ ...emptyData().profile, ...profile }), false), [replace]);
  const replaceAll = useCallback((next: AppData) => replace(next, false), [replace]);
  const clearAll = useCallback(() => {
    const d = dataRef.current;
    deletePhotoFiles(d.jobs.flatMap((j) => [...j.photosBefore, ...j.photosAfter]));
    // mantém o perfil e o catálogo de preços para não obrigar a digitar tudo de novo
    replace({ ...emptyData({ ...d.profile }), catalog: d.catalog }, false);
  }, [replace]);

  const value = useMemo<Store>(
    () => ({
      data, ready, firstRun, isDemo: meta.demo, apiKey, saveError,
      addClient, updateClient, deleteClient,
      addJob, updateJob, setJobStatus, deleteJob,
      addPayment, deletePayment,
      addExpense, updateExpense, deleteExpense,
      addQuote, updateQuote, setQuoteStatus, duplicateQuote, deleteQuote,
      setCatalog, updateProfile, setApiKey,
      startDemo, startEmpty, replaceAll, clearAll,
    }),
    [
      data, ready, firstRun, meta.demo, apiKey, saveError,
      addClient, updateClient, deleteClient, addJob, updateJob, setJobStatus, deleteJob, addPayment, deletePayment,
      addExpense, updateExpense, deleteExpense, addQuote, updateQuote, setQuoteStatus, duplicateQuote, deleteQuote,
      setCatalog, updateProfile, setApiKey, startDemo, startEmpty, replaceAll, clearAll,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}

export function useClientMap() {
  const { data } = useStore();
  return useMemo(() => new Map(data.clients.map((c) => [c.id, c])), [data.clients]);
}

/** Configuração da IA (chave segura + modelo escolhido em Ajustes). */
export function useAIConfig() {
  const { apiKey, data } = useStore();
  return useMemo(() => ({ apiKey, model: data.profile.aiModel }), [apiKey, data.profile.aiModel]);
}
