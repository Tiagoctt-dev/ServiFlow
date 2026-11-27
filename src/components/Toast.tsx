/**
 * Avisos rápidos e não bloqueantes ("Pagamento registrado"), no lugar de alertas que exigem toque.
 * Erros e confirmações destrutivas continuam usando diálogos.
 */
import { Ionicons } from '@expo/vector-icons';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Platform, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius } from '@/theme';

type ToastKind = 'success' | 'info' | 'error';
interface ToastState {
  id: number;
  message: string;
  kind: ToastKind;
}

const ToastContext = createContext<(message: string, kind?: ToastKind) => void>(() => {});

const ICONS: Record<ToastKind, 'checkmark-circle' | 'information-circle' | 'alert-circle'> = {
  success: 'checkmark-circle',
  info: 'information-circle',
  error: 'alert-circle',
};
const COLORS: Record<ToastKind, string> = { success: colors.success, info: colors.primary, error: colors.danger };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const [opacity] = useState(() => new Animated.Value(0));
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const insets = useSafeAreaInsets();

  const show = useCallback((message: string, kind: ToastKind = 'success') => {
    clearTimeout(timer.current);
    setToast({ id: Date.now(), message, kind });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const native = Platform.OS !== 'web';
    Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: native }).start();
    timer.current = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: native }).start(() => setToast(null));
    }, 2400);
    return () => clearTimeout(timer.current);
  }, [toast, opacity]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast ? (
        <Animated.View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          style={[
            styles.toast,
            { bottom: insets.bottom + 72, opacity, transform: [{ translateY: opacity.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] },
          ]}
        >
          <Ionicons name={ICONS[toast.kind]} size={20} color={COLORS[toast.kind]} />
          <Text style={styles.text}>{toast.message}</Text>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

const styles = StyleSheet.create({
  toast: {
    position: 'absolute', alignSelf: 'center', maxWidth: 520, marginHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.text, paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.pill, boxShadow: '0px 8px 24px rgba(15,23,42,0.25)',
  },
  text: { color: colors.white, fontSize: 14, fontWeight: '600', flexShrink: 1 },
});
