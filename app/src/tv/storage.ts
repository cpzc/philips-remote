// Saved TVs. Pairing credentials live in the iOS Keychain (expo-secure-store), one entry per TV.
import * as SecureStore from 'expo-secure-store';

import type { Credentials } from './client';
import type { TitanCreds } from './titan';

export type SavedTv = {
  id: string;
  name: string; // from /system "name"
  model?: string;
  ip: string;
  apiVersion: number;
  mac?: string;
  wolEnabled?: boolean | null; // the TV's own Wake-on-LAN setting, as it last reported it
  wakeWithIphone: boolean;
  volumeButtons?: boolean; // iPhone volume buttons control the TV while the app is open (default on)
  serviceName?: string; // Bonjour name, used to follow the TV if its IP changes
  creds: Credentials;
  /** Titan OS MQTT login (apps, HDMI, Wi-Fi wake). Absent until the second pairing. */
  titan?: TitanCreds;
  /** How many HDMI entries the TV's Sources list shows (for the HDMI buttons; default 3). */
  hdmiInputs?: number;
};

const INDEX = 'tvs.index';
const CURRENT = 'tvs.current';
const itemKey = (id: string) => `tvs.item.${id}`;
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export async function loadTvs(): Promise<{ tvs: SavedTv[]; currentId: string | null }> {
  const ids: string[] = JSON.parse((await SecureStore.getItemAsync(INDEX, opts)) ?? '[]');
  const tvs: SavedTv[] = [];
  for (const id of ids) {
    const raw = await SecureStore.getItemAsync(itemKey(id), opts);
    if (raw) tvs.push(JSON.parse(raw));
  }
  const currentId = await SecureStore.getItemAsync(CURRENT, opts);
  return { tvs, currentId: tvs.some((t) => t.id === currentId) ? currentId : (tvs[0]?.id ?? null) };
}

export async function saveTv(tv: SavedTv, all: SavedTv[]): Promise<void> {
  await SecureStore.setItemAsync(itemKey(tv.id), JSON.stringify(tv), opts);
  await SecureStore.setItemAsync(INDEX, JSON.stringify(all.map((t) => t.id)), opts);
}

export async function removeTv(id: string, remaining: SavedTv[]): Promise<void> {
  await SecureStore.deleteItemAsync(itemKey(id), opts);
  await SecureStore.setItemAsync(INDEX, JSON.stringify(remaining.map((t) => t.id)), opts);
}

export async function saveCurrentId(id: string | null): Promise<void> {
  if (id) await SecureStore.setItemAsync(CURRENT, id, opts);
  else await SecureStore.deleteItemAsync(CURRENT, opts);
}
