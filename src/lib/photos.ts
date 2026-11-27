/**
 * Fotos dos atendimentos.
 *
 * O seletor de imagens devolve arquivos temporários: no celular ficam no cache (o sistema pode
 * apagar), e no navegador são `blob:` que somem ao recarregar a página. Aqui cada foto é copiada
 * para um lugar permanente antes de ser associada ao serviço:
 * - Android/iOS: pasta `photos/` nos documentos do app.
 * - Web: imagem reduzida (máx. 1024px) gravada como data URI, para caber no armazenamento do navegador.
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { uid } from './utils';

const isWeb = Platform.OS === 'web';
const WEB_MAX_SIDE = 1024;

export type PickResult = { ok: true; uri: string } | { ok: false; reason: 'canceled' | 'permission' | 'error'; message?: string };

export async function pickPhoto(source: 'camera' | 'library'): Promise<PickResult> {
  try {
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return { ok: false, reason: 'permission' };
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, allowsEditing: !isWeb, aspect: [4, 3] };
    const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled || !result.assets?.length) return { ok: false, reason: 'canceled' };
    const uri = await persist(result.assets[0].uri);
    return { ok: true, uri };
  } catch (e) {
    return { ok: false, reason: 'error', message: e instanceof Error ? e.message : String(e) };
  }
}

async function persist(tempUri: string): Promise<string> {
  if (isWeb) return downscaleForWeb(tempUri);
  const dir = new Directory(Paths.document, 'photos');
  if (!dir.exists) dir.create({ intermediates: true });
  const source = new File(tempUri);
  const ext = source.extension || '.jpg';
  const dest = new File(dir, `${uid()}${ext.startsWith('.') ? ext : `.${ext}`}`);
  await source.copy(dest);
  return dest.uri;
}

function downscaleForWeb(blobUri: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => {
      const scale = Math.min(1, WEB_MAX_SIDE / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas indisponível'));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.7));
    };
    img.onerror = () => reject(new Error('Não foi possível ler a imagem'));
    img.src = blobUri;
  });
}

/** Remove arquivos de fotos que não são mais usados (no web não há arquivo para apagar). */
export async function deletePhotoFiles(uris: string[]) {
  if (isWeb || !uris.length) return;
  try {
    for (const uri of uris) {
      if (!uri.startsWith('file:')) continue;
      const f = new File(uri);
      if (f.exists) f.delete();
    }
  } catch {
    // arquivo já removido: nada a fazer
  }
}
