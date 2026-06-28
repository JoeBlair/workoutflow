import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library';
import * as FileSystem from 'expo-file-system/legacy';

// Progress photos live in the app's document dir (persist across launches). We also
// best-effort save the original to the camera roll so the user owns it even if the
// app is deleted (there's no cloud sync).
const DIR = FileSystem.documentDirectory + 'progress/';

async function ensureDir() {
  const info = await FileSystem.getInfoAsync(DIR);
  if (!info.exists) await FileSystem.makeDirectoryAsync(DIR, { intermediates: true });
}

// source: 'camera' | 'library'. Returns the persisted in-app uri, or null if cancelled.
export async function capturePhoto(source) {
  if (source === 'camera') {
    const cam = await ImagePicker.requestCameraPermissionsAsync();
    if (!cam.granted) throw new Error('Camera access is needed to take a photo. Enable it in Settings.');
  } else {
    const lib = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!lib.granted) throw new Error('Photo access is needed to choose a photo. Enable it in Settings.');
  }

  const opts = { quality: 0.7, mediaTypes: ['images'] };
  const res =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(opts)
      : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets?.length) return null;
  const srcUri = res.assets[0].uri;

  await ensureDir();
  const dest = `${DIR}p_${Date.now()}.jpg`;
  await FileSystem.copyAsync({ from: srcUri, to: dest });

  // best-effort camera-roll backup (non-fatal if declined)
  try {
    const perm = await MediaLibrary.requestPermissionsAsync();
    if (perm.granted) await MediaLibrary.saveToLibraryAsync(srcUri);
  } catch {
    /* user declined or unavailable — the in-app copy still exists */
  }

  return dest;
}

export async function deletePhotoFile(uri) {
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch {
    /* already gone */
  }
}
