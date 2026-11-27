import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { pickPhoto } from '@/lib/photos';
import { confirm, notify } from '@/lib/platform';
import { colors, radius, spacing } from '@/theme';
import type { PhotoKind } from '@/types';

type Viewing = { kind: PhotoKind; index: number } | null;

function choose(onSource: (s: 'camera' | 'library') => void) {
  if (Platform.OS === 'web') return onSource('library'); // navegador: o seletor de arquivo já oferece a câmera no celular
  Alert.alert('Adicionar foto', 'De onde vem a foto?', [
    { text: 'Câmera', onPress: () => onSource('camera') },
    { text: 'Galeria', onPress: () => onSource('library') },
    { text: 'Cancelar', style: 'cancel' },
  ]);
}

function PhotoStrip({
  label, color, photos, busy, onAdd, onOpen,
}: { label: string; color: string; photos: string[]; busy: boolean; onAdd: () => void; onOpen: (index: number) => void }) {
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.count}>{photos.length}</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Pressable onPress={onAdd} disabled={busy} accessibilityRole="button" accessibilityLabel={`Adicionar foto do ${label.toLowerCase()}`} style={styles.add}>
          {busy ? <ActivityIndicator color={colors.primary} /> : <Ionicons name="camera-outline" size={24} color={colors.primary} />}
          <Text style={styles.addText}>{busy ? 'Salvando...' : 'Adicionar'}</Text>
        </Pressable>
        {photos.map((uri, i) => (
          <Pressable key={uri.slice(-40) + i} onPress={() => onOpen(i)} accessibilityRole="imagebutton" accessibilityLabel={`Foto ${i + 1} do ${label.toLowerCase()}`}>
            <Image source={{ uri }} style={styles.thumb} />
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

/** Fotos "antes" e "depois" de um atendimento. As imagens são copiadas para um local permanente. */
export function PhotoSection({ before, after, onChange }: { before: string[]; after: string[]; onChange: (before: string[], after: string[]) => void }) {
  const [viewing, setViewing] = useState<Viewing>(null);
  const [busy, setBusy] = useState<PhotoKind | null>(null);

  const add = (kind: PhotoKind) =>
    choose(async (source) => {
      setBusy(kind);
      const res = await pickPhoto(source);
      setBusy(null);
      if (res.ok) {
        if (kind === 'antes') onChange([...before, res.uri], after);
        else onChange(before, [...after, res.uri]);
      } else if (res.reason === 'permission') {
        notify('Permissão necessária', 'Libere o acesso à câmera nas configurações do celular para registrar as fotos.');
      } else if (res.reason === 'error') {
        notify('Não foi possível salvar a foto', res.message);
      }
    });

  const list = viewing ? (viewing.kind === 'antes' ? before : after) : [];
  const current = viewing ? list[viewing.index] : undefined;

  const remove = () => {
    if (!viewing) return;
    const { kind, index } = viewing;
    confirm('Excluir foto', 'Esta foto será removida do serviço.', () => {
      if (kind === 'antes') onChange(before.filter((_, j) => j !== index), after);
      else onChange(before, after.filter((_, j) => j !== index));
      setViewing(null);
    }, 'Excluir');
  };

  return (
    <View style={{ gap: spacing.md }}>
      <PhotoStrip label="Antes" color={colors.warning} photos={before} busy={busy === 'antes'} onAdd={() => add('antes')} onOpen={(index) => setViewing({ kind: 'antes', index })} />
      <PhotoStrip label="Depois" color={colors.success} photos={after} busy={busy === 'depois'} onAdd={() => add('depois')} onOpen={(index) => setViewing({ kind: 'depois', index })} />
      <Modal visible={!!current} transparent animationType="fade" onRequestClose={() => setViewing(null)}>
        <View style={styles.viewer}>
          {current ? <Image source={{ uri: current }} style={styles.full} resizeMode="contain" accessibilityIgnoresInvertColors /> : null}
          <View style={styles.viewerTop}>
            <View style={[styles.tag, { backgroundColor: viewing?.kind === 'antes' ? colors.warning : colors.success }]}>
              <Text style={styles.tagText}>
                {viewing?.kind === 'antes' ? 'Antes' : 'Depois'} • {(viewing?.index ?? 0) + 1}/{list.length}
              </Text>
            </View>
            <Pressable onPress={() => setViewing(null)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Fechar">
              <Ionicons name="close" size={28} color="#fff" />
            </Pressable>
          </View>
          <View style={styles.viewerBottom}>
            <Pressable
              disabled={!viewing || viewing.index === 0}
              onPress={() => viewing && setViewing({ ...viewing, index: viewing.index - 1 })}
              accessibilityRole="button"
              accessibilityLabel="Foto anterior"
              style={styles.viewerBtn}
            >
              <Ionicons name="chevron-back" size={24} color={viewing && viewing.index > 0 ? '#fff' : 'rgba(255,255,255,0.25)'} />
            </Pressable>
            <Pressable onPress={remove} accessibilityRole="button" style={[styles.viewerBtn, styles.deleteBtn]}>
              <Ionicons name="trash-outline" size={20} color="#fff" />
              <Text style={styles.deleteText}>Excluir</Text>
            </Pressable>
            <Pressable
              disabled={!viewing || viewing.index >= list.length - 1}
              onPress={() => viewing && setViewing({ ...viewing, index: viewing.index + 1 })}
              accessibilityRole="button"
              accessibilityLabel="Próxima foto"
              style={styles.viewerBtn}
            >
              <Ionicons name="chevron-forward" size={24} color={viewing && viewing.index < list.length - 1 ? '#fff' : 'rgba(255,255,255,0.25)'} />
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  dot: { width: 8, height: 8, borderRadius: 4 },
  label: { fontSize: 14, fontWeight: '700', color: colors.text },
  count: { fontSize: 12, color: colors.textMuted },
  add: {
    width: 96, height: 96, borderRadius: radius.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.primary,
    backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', gap: 4,
  },
  addText: { fontSize: 12, fontWeight: '600', color: colors.primary },
  thumb: { width: 96, height: 96, borderRadius: radius.md, backgroundColor: colors.border },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.94)', alignItems: 'center', justifyContent: 'center' },
  full: { width: '100%', height: '75%' },
  viewerTop: { position: 'absolute', top: 48, left: 20, right: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  tagText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  viewerBottom: { position: 'absolute', bottom: 48, left: 20, right: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  viewerBtn: { padding: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  deleteBtn: { backgroundColor: 'rgba(220,38,38,0.85)', borderRadius: radius.pill, paddingHorizontal: 18 },
  deleteText: { color: '#fff', fontWeight: '700' },
});
