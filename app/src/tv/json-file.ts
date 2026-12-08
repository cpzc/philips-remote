// Small JSON files in the app's Documents folder (app list cache, pinned and recent apps). Nothing
// secret goes here: credentials stay in the Keychain (storage.ts). Failures read as "no file".
import { File, Paths } from 'expo-file-system';

export function readJson<T>(name: string): T | null {
  try {
    const f = new File(Paths.document, name);
    return f.exists ? (JSON.parse(f.textSync()) as T) : null;
  } catch {
    return null;
  }
}

export async function writeJson(name: string, value: unknown): Promise<void> {
  try {
    const f = new File(Paths.document, name);
    if (!f.exists) f.create();
    await f.write(JSON.stringify(value));
  } catch {
    // A lost cache write only costs a reload next time.
  }
}
