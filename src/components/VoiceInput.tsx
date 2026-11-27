import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius } from '@/theme';

/* Minimal typing for the browser Web Speech API (used on web builds). */
type SpeechRec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

function getWebRecognition(): (new () => SpeechRec) | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Text area with a microphone.
 * - Web: uses the browser speech recognition (pt-BR).
 * - Android / iOS: focuses the field so the user can use the keyboard microphone (native dictation).
 */
export function VoiceInput({
  value, onChangeText, placeholder, compact, onSubmit,
}: { value: string; onChangeText: (t: string) => void; placeholder?: string; compact?: boolean; onSubmit?: () => void }) {
  const [listening, setListening] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const recRef = useRef<SpeechRec | null>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const baseText = useRef('');
  const [pulse] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (!listening) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.18, duration: 600, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [listening, pulse]);

  useEffect(() => () => recRef.current?.stop(), []);

  const toggle = () => {
    const Rec = getWebRecognition();
    if (!Rec) {
      inputRef.current?.focus();
      setHint('Toque no 🎤 do teclado do celular e fale a descrição do serviço.');
      return;
    }
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const rec = new Rec();
    rec.lang = 'pt-BR';
    rec.interimResults = true;
    rec.continuous = true;
    baseText.current = value ? `${value.trim()} ` : '';
    rec.onresult = (e) => {
      let transcript = '';
      for (let i = 0; i < e.results.length; i++) transcript += e.results[i][0].transcript;
      onChangeText(baseText.current + transcript);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => {
      setListening(false);
      setHint('Não consegui acessar o microfone. Verifique a permissão do navegador.');
    };
    recRef.current = rec;
    setHint(null);
    setListening(true);
    rec.start();
  };

  return (
    <View style={{ gap: 8 }}>
      <View style={[styles.box, compact && styles.boxCompact, listening && { borderColor: colors.ai }]}>
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textSoft}
          multiline={!compact}
          onSubmitEditing={onSubmit}
          returnKeyType={compact ? 'send' : 'default'}
          blurOnSubmit={compact}
          accessibilityLabel={placeholder}
          style={[styles.input, compact && styles.inputCompact]}
        />
        <Animated.View style={{ transform: [{ scale: pulse }] }}>
          <Pressable
            onPress={toggle}
            accessibilityRole="button"
            accessibilityLabel={listening ? 'Parar de ouvir' : 'Falar'}
            style={[styles.mic, compact && styles.micCompact, listening && { backgroundColor: colors.danger }]}
          >
            <Ionicons name={listening ? 'stop' : 'mic'} size={compact ? 20 : 24} color="#fff" />
          </Pressable>
        </Animated.View>
      </View>
      {listening ? <Text style={[styles.hint, { color: colors.ai }]}>● Ouvindo... fale naturalmente. Toque para parar.</Text> : null}
      {hint && !listening ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 10, backgroundColor: colors.card, borderRadius: radius.lg,
    borderWidth: 1.5, borderColor: colors.border, padding: 12,
  },
  boxCompact: { alignItems: 'center', padding: 6, paddingLeft: 14, borderRadius: radius.pill },
  input: { flex: 1, minHeight: 84, fontSize: 15, color: colors.text, textAlignVertical: 'top' },
  inputCompact: { minHeight: 40, textAlignVertical: 'center' },
  micCompact: { width: 40, height: 40, borderRadius: 20 },
  mic: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.ai, alignItems: 'center', justifyContent: 'center' },
  hint: { fontSize: 12, color: colors.textMuted },
});
