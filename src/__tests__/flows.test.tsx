/**
 * Testes de fluxo: renderizam o app de verdade (rotas do Expo Router + store + telas) e percorrem
 * o caminho Cliente → Orçamento → Aprovação → Agenda → Serviço → Pagamento → Financeiro.
 * Só os módulos nativos são simulados.
 */
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { Alert } from 'react-native';
import { configure, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

configure({ asyncUtilTimeout: 5000 });
jest.setTimeout(60_000);

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
// eslint-disable-next-line @typescript-eslint/no-require-imports -- padrão do jest.mock
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('expo-secure-store', () => ({ getItemAsync: async () => null, setItemAsync: async () => {}, deleteItemAsync: async () => {} }));
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: async () => ({ granted: false }),
  requestForegroundPermissionsAsync: async () => ({ granted: false }),
  geocodeAsync: async () => [],
}));
jest.mock('expo-image-picker', () => ({ requestCameraPermissionsAsync: async () => ({ granted: false }), launchCameraAsync: async () => ({ canceled: true }), launchImageLibraryAsync: async () => ({ canceled: true }) }));
jest.mock('expo-file-system', () => ({ Directory: class {}, File: class {}, Paths: {} }));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  SchedulableTriggerInputTypes: { DATE: 'date', TIME_INTERVAL: 'timeInterval' },
  setNotificationHandler: () => {},
  setNotificationChannelAsync: async () => {},
  getPermissionsAsync: async () => ({ granted: false }),
  requestPermissionsAsync: async () => ({ granted: false }),
  cancelAllScheduledNotificationsAsync: async () => {},
  scheduleNotificationAsync: async () => 'id',
  getLastNotificationResponse: () => null,
  addNotificationResponseReceivedListener: () => ({ remove: () => {} }),
}));

/** Confirma automaticamente os diálogos (botão que não é "Cancelar"). */
function autoConfirm() {
  return jest.spyOn(Alert, 'alert').mockImplementation((_title, _msg, buttons) => {
    buttons?.find((b) => b.style !== 'cancel')?.onPress?.();
  });
}

beforeEach(async () => {
  await AsyncStorage.clear();
});
afterEach(() => {
  jest.restoreAllMocks();
});

async function startDemo() {
  await renderRouter('./src/app', { initialUrl: '/' });
  await fireEvent.press(await screen.findByText('Ver demonstração'));
  await screen.findByText('Precisa da sua atenção');
}

describe('primeira abertura', () => {
  it('oferece começar do zero sem dados de exemplo', async () => {
    await renderRouter('./src/app', { initialUrl: '/' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Começar do zero' }));
    await fireEvent.changeText(screen.getByLabelText('Seu nome'), 'Joana Lima');
    await fireEvent.press(screen.getByText('Entrar no app'));
    const all = () => screen.queryAllByText(/./).map((n) => { const c = n.props.children; return Array.isArray(c) ? c.join('') : String(c); });
    await waitFor(() => expect(all().join('|')).toMatch(/Joana/));
    expect(screen.getByText('Tudo em dia')).toBeTruthy();
    expect(screen.queryByText(/demonstração/)).toBeNull();
  });
});

describe('painel com dados de demonstração', () => {
  it('prioriza o que exige ação: atraso, cobranças e orçamentos', async () => {
    await startDemo();
    // a quantidade depende do horário em que o teste roda (o serviço das 14h de hoje também atrasa à tarde)
    expect(screen.getByText(/^\d serviços? atrasados?$/)).toBeTruthy();
    expect(screen.getByText('R$ 590,00 a receber')).toBeTruthy();
    expect(screen.getByText('1 orçamento aguardando resposta')).toBeTruthy();
    expect(screen.getByText(/vence em até 3 dias/)).toBeTruthy();
    expect(screen.getByText('Faturado')).toBeTruthy();
    expect(screen.getByText('Recebido')).toBeTruthy();
  });

  it('abre todas as telas principais sem erro', async () => {
    await startDemo();
    for (const [path, text] of [
      ['/agenda?view=mes', 'Agenda'],
      ['/agenda?view=status&status=atrasados', 'Troca de tomada queimada'],
      ['/clientes', 'Mariana Alves'],
      ['/orcamentos', 'Reforma elétrica do banheiro'],
      ['/financeiro', 'Últimos 6 meses'],
      ['/ajustes', /Catálogo de serviços e preços/],
      ['/modelos', 'Cobrança gentil'],
      ['/cliente/cl1', 'Próximo atendimento'],
      ['/assistente', 'Como posso ajudar?'],
    ] as [string, string | RegExp][]) {
      router.push(path);
      expect(await screen.findAllByText(text)).not.toHaveLength(0);
    }
  });
});

describe('fluxo completo', () => {
  it('orçamento por voz → aprovação → agenda → execução → pagamento → financeiro', async () => {
    autoConfirm();
    await startDemo();

    // 1. Orçamento gerado a partir da fala (motor local, offline)
    router.push(`/orcamento/form?voice=1&auto=1&clientId=cl4&desc=${encodeURIComponent('trocar 2 tomadas e instalar um chuveiro')}`);
    expect(await screen.findByDisplayValue('Instalação de chuveiro elétrico')).toBeTruthy();
    expect(screen.getByDisplayValue('Instalação de tomada')).toBeTruthy();
    expect(screen.getAllByText('Preço do catálogo')).toHaveLength(2);
    expect(screen.getByText('Regras locais (offline)')).toBeTruthy();
    await fireEvent.press(screen.getByText('Salvar orçamento'));

    // 2. Aprovar → agendar com os dados reaproveitados
    await fireEvent.press(await screen.findByText('Aprovado'));
    expect(await screen.findByText(/já foram preenchidos/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Agendar serviço'));

    // 3. Execução do serviço
    await fireEvent.press(await screen.findByText('Iniciar'));
    await fireEvent.press(await screen.findByText('Concluir serviço'));
    expect(await screen.findByText('Próximos passos')).toBeTruthy();

    // 4. Pagamento parcial (metade) com forma de pagamento escolhida
    await fireEvent.press(screen.getByText(/Registrar pagamento •/));
    await fireEvent.press(await screen.findByText(/^Metade/));
    await fireEvent.press(screen.getByText('Dinheiro'));
    await fireEvent.press(screen.getByText(/^Registrar R\$/));

    // 5. O serviço mostra o lançamento e o saldo restante
    expect(await screen.findByText(/R\$ 135,00 • Dinheiro/)).toBeTruthy();
    // aparece no botão de pagamento e no checklist "Próximos passos"
    expect(screen.getAllByText(/R\$ 135,00 em aberto/).length).toBeGreaterThanOrEqual(1);

    // 6. Financeiro: entra como recebido no mês e a cliente aparece em "A receber"
    router.push('/financeiro');
    await screen.findByText('Últimos 6 meses');
    await waitFor(() => expect(screen.getAllByText('Fernanda Costa').length).toBeGreaterThan(0));
    expect(screen.getByText('+ R$ 135,00')).toBeTruthy();
  });
});
