import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

/**
 * Horário atual como estado: atualiza a cada `intervalMs` e sempre que a tela ganha foco.
 * Evita chamar Date.now() durante a renderização (resultado instável entre renders).
 */
export function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  useFocusEffect(useCallback(() => setNow(Date.now()), []));
  return now;
}
