import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';
import { colors } from '@/theme';

type Icon = ComponentProps<typeof Ionicons>['name'];

const tab = (title: string, icon: Icon, iconActive: Icon) => ({
  title,
  tabBarIcon: ({ color, focused }: { color: ColorValue; focused: boolean }) => (
    <Ionicons name={focused ? iconActive : icon} size={23} color={color as string} />
  ),
});

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSoft,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarStyle: { borderTopColor: colors.border, backgroundColor: colors.card },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={tab('Início', 'home-outline', 'home')} />
      <Tabs.Screen name="agenda" options={tab('Agenda', 'calendar-outline', 'calendar')} />
      <Tabs.Screen name="clientes" options={tab('Clientes', 'people-outline', 'people')} />
      <Tabs.Screen name="orcamentos" options={tab('Orçamentos', 'document-text-outline', 'document-text')} />
      <Tabs.Screen name="financeiro" options={tab('Financeiro', 'wallet-outline', 'wallet')} />
    </Tabs>
  );
}
