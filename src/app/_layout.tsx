import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from '@/components/Toast';
import { Welcome } from '@/components/Welcome';
import { initNotifications, NotificationBridge } from '@/lib/notifications';
import { StoreProvider, useStore } from '@/lib/store';
import { colors } from '@/theme';

function RootStack() {
  const { ready, firstRun } = useStore();
  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }
  if (firstRun) return <Welcome />;
  return (
    <>
      <NotificationBridge />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '700' },
          headerBackTitle: 'Voltar',
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Início' }} />
        <Stack.Screen name="servico/[id]" options={{ title: 'Serviço' }} />
        <Stack.Screen name="servico/form" options={{ title: 'Novo serviço', presentation: 'modal' }} />
        <Stack.Screen name="cliente/[id]" options={{ title: 'Cliente' }} />
        <Stack.Screen name="cliente/form" options={{ title: 'Novo cliente', presentation: 'modal' }} />
        <Stack.Screen name="orcamento/[id]" options={{ title: 'Orçamento' }} />
        <Stack.Screen name="orcamento/form" options={{ title: 'Novo orçamento', presentation: 'modal' }} />
        <Stack.Screen name="pagamento" options={{ title: 'Registrar pagamento', presentation: 'modal' }} />
        <Stack.Screen name="despesa/form" options={{ title: 'Nova despesa', presentation: 'modal' }} />
        <Stack.Screen name="mensagem" options={{ title: 'Mensagem para o cliente', presentation: 'modal' }} />
        <Stack.Screen name="assistente" options={{ title: 'Assistente' }} />
        <Stack.Screen name="ajustes" options={{ title: 'Ajustes' }} />
        <Stack.Screen name="modelos" options={{ title: 'Modelos de mensagem' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  useEffect(() => {
    initNotifications().catch((e) => console.warn('[ServiFlow] notificações:', e));
  }, []);
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <ToastProvider>
          <StatusBar style="dark" />
          <RootStack />
        </ToastProvider>
      </StoreProvider>
    </SafeAreaProvider>
  );
}
