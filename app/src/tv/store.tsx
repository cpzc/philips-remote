// App-wide TV state: saved TVs, the current TV, its live status (online, volume, activity) and
// actions (keys, volume, power). Status is refreshed every few seconds while the app is active.
import * as Haptics from 'expo-haptics';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { HardwareVolume } from '@/../modules/hardware-volume';

import { TvClient, TvError, type Volume } from './client';
import { launchApp, type StreamingApp } from './dial';
import type { TvKey } from './keys';
import { loadTvs, removeTv, saveCurrentId, saveTv, type SavedTv } from './storage';
import { wakeOnLan } from './wol';

export type TvStatus = 'none' | 'checking' | 'online' | 'offline' | 'unpaired';

export type TvState = {
  loaded: boolean;
  tvs: SavedTv[];
  current: SavedTv | null;
  client: TvClient | null;
  status: TvStatus;
  volume: Volume | null;
  activity: string | null;
  lastError: string | null;
  selectTv: (id: string) => void;
  addTv: (tv: SavedTv) => Promise<void>;
  updateTv: (id: string, patch: Partial<SavedTv>) => Promise<void>;
  forgetTv: (id: string) => Promise<void>;
  sendKey: (key: TvKey) => void;
  openApp: (app: StreamingApp) => void;
  setVolume: (value: number) => void;
  toggleMute: () => void;
  power: () => void;
  refresh: () => Promise<void>;
};

const Ctx = createContext<TvState | null>(null);

const POLL_MS = 4000;

function activityLabel(a: { id?: string; component?: { packageName?: string } }): string | null {
  const id = a.id ?? a.component?.packageName;
  if (!id) return null;
  const known: Record<string, string> = { browser: 'Browser', tv: 'TV', 'org.droidtv.playtv': 'TV' };
  return known[id] ?? id.replace(/^.*\./, '').replace(/^\w/, (c) => c.toUpperCase());
}

export function TvProvider({ children }: { children: ReactNode }) {
  const [loaded, setLoaded] = useState(false);
  const [tvs, setTvs] = useState<SavedTv[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [status, setStatus] = useState<TvStatus>('none');
  const [volume, setVol] = useState<Volume | null>(null);
  const [activity, setActivity] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const volumeWrite = useRef<ReturnType<typeof setTimeout> | null>(null);
  const macTried = useRef(new Set<string>());
  const updateTvRef = useRef<(id: string, patch: Partial<SavedTv>) => Promise<void>>(async () => {});
  const currentRef = useRef<SavedTv | null>(null);

  const current = tvs.find((t) => t.id === currentId) ?? null;
  const client = useMemo(
    () => (current ? new TvClient(current.ip, current.apiVersion, current.creds) : null),
    // Rebuild only when the connection details change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [current?.id, current?.ip, current?.apiVersion, current?.creds.deviceId],
  );

  useEffect(() => {
    loadTvs()
      .then(({ tvs: t, currentId: c }) => {
        setTvs(t);
        setCurrentId(c);
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  // Reset per-TV state when the TV changes (adjusting state during render, not in an effect).
  const [shownClient, setShownClient] = useState(client);
  if (shownClient !== client) {
    setShownClient(client);
    setStatus(client ? 'checking' : 'none');
    setVol(null);
    setActivity(null);
  }

  const refresh = useCallback(async () => {
    if (!client) return;
    // State is only set in the promise callbacks (keeps effects free of synchronous setState).
    await client.volume().then((v) => {
      setVol(v);
      setStatus('online');
      setLastError(null);
      client.currentActivity().then((a) => setActivity(activityLabel(a)), () => setActivity(null));
      const tv = currentRef.current;
      // Once per session: the MAC for Wake-on-LAN and whether the TV has it switched on.
      if (tv && !macTried.current.has(tv.id)) {
        macTried.current.add(tv.id);
        const id = tv.id;
        client.networkInfo().then(
          (info) => {
            if (info && (info.mac !== tv.mac || info.wol !== tv.wolEnabled)) updateTvRef.current(id, { mac: info.mac, wolEnabled: info.wol });
          },
          () => {},
        );
      }
    }, (e: unknown) => {
      if (e instanceof TvError && e.kind === 'auth') setStatus('unpaired');
      else if (e instanceof TvError && e.kind === 'network') setStatus('offline');
      else setStatus('online'); // reachable, endpoint just unsupported
    });
  }, [client]);

  useEffect(() => {
    if (!client) return;
    refresh();
    let timer: ReturnType<typeof setInterval> | null = setInterval(refresh, POLL_MS);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        refresh();
        timer ??= setInterval(refresh, POLL_MS);
      } else if (timer) {
        clearInterval(timer);
        timer = null;
      }
    });
    return () => {
      if (timer) clearInterval(timer);
      sub.remove();
    };
  }, [client, refresh]);

  const fail = useCallback((e: unknown) => {
    const err = e as TvError;
    setLastError(err.message);
    if (err.kind === 'network') setStatus('offline');
    if (err.kind === 'auth') setStatus('unpaired');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  }, []);

  const sendKey = useCallback(
    (key: TvKey) => {
      if (!client) return;
      Haptics.impactAsync(key === 'Confirm' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
      client.sendKey(key).then(() => {
        if (key === 'VolumeUp' || key === 'VolumeDown' || key === 'Mute') refresh();
      }, fail);
    },
    [client, fail, refresh],
  );

  const openApp = useCallback(
    (app: StreamingApp) => {
      if (!current) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      launchApp(current.ip, app).then(
        () => {
          setLastError(null);
          setTimeout(refresh, 2500);
        },
        (e: Error) => {
          setLastError(e.message);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        },
      );
    },
    [current, refresh],
  );

  // iPhone volume buttons → TV volume, only while the app is in front.
  const sendKeyRef = useRef(sendKey);
  useEffect(() => {
    sendKeyRef.current = sendKey;
  });
  const volumeButtons = !!client && (current?.volumeButtons ?? true);
  useEffect(() => {
    const hw = HardwareVolume;
    if (!hw || !volumeButtons) return;
    const press = hw.addListener('onPress', (e) => sendKeyRef.current(e.direction === 'up' ? 'VolumeUp' : 'VolumeDown'));
    const apply = (state: string | null | undefined) => (state === 'active' ? hw.start() : hw.stop()).catch(() => {});
    apply(AppState.currentState);
    const app = AppState.addEventListener('change', apply);
    return () => {
      press.remove();
      app.remove();
      hw.stop().catch(() => {});
    };
  }, [volumeButtons]);

  const setVolume = useCallback(
    (value: number) => {
      if (!client || !volume) return;
      const current = Math.round(Math.min(volume.max, Math.max(volume.min, value)));
      if (current === volume.current && !volume.muted) return;
      Haptics.selectionAsync(); // a tick per volume step while dragging
      setVol({ ...volume, current, muted: false });
      if (volumeWrite.current) clearTimeout(volumeWrite.current);
      volumeWrite.current = setTimeout(() => client.setVolume(current).catch(fail), 120);
    },
    [client, volume, fail],
  );

  const toggleMute = useCallback(() => {
    if (!client) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (volume) {
      const muted = !volume.muted;
      setVol({ ...volume, muted });
      client.setVolume(volume.current, muted).catch(fail);
    } else {
      client.sendKey('Mute').catch(fail);
    }
  }, [client, volume, fail]);

  const power = useCallback(() => {
    if (!client || !current) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (status === 'offline') {
      if (current.wakeWithIphone && current.mac) {
        setLastError(current.wolEnabled === false ? 'Waking… (if nothing happens, turn on “Switch on with Wi-Fi” in the TV’s network settings)' : 'Waking the TV…');
        wakeOnLan(current.mac, current.ip).then(() => {
          setTimeout(refresh, 3000);
          setTimeout(refresh, 7000);
        }, fail);
      } else {
        setLastError(current.mac ? 'Wake with iPhone is off for this TV' : 'This TV can’t be woken from the iPhone yet: turn it on once with its remote');
      }
      return;
    }
    client.sendKey('Standby').then(() => setTimeout(refresh, 2500), fail);
  }, [client, current, status, refresh, fail]);

  const selectTv = useCallback((id: string) => {
    setCurrentId(id);
    saveCurrentId(id);
  }, []);

  const addTv = useCallback(
    async (tv: SavedTv) => {
      const next = [...tvs.filter((t) => t.id !== tv.id && t.ip !== tv.ip), tv];
      await saveTv(tv, next);
      setTvs(next);
      setCurrentId(tv.id);
      await saveCurrentId(tv.id);
    },
    [tvs],
  );

  const updateTv = useCallback(
    async (id: string, patch: Partial<SavedTv>) => {
      const next = tvs.map((t) => (t.id === id ? { ...t, ...patch } : t));
      const tv = next.find((t) => t.id === id);
      if (!tv) return;
      await saveTv(tv, next);
      setTvs(next);
    },
    [tvs],
  );

  useEffect(() => {
    updateTvRef.current = updateTv;
    currentRef.current = current;
  });

  const forgetTv = useCallback(
    async (id: string) => {
      const next = tvs.filter((t) => t.id !== id);
      await removeTv(id, next);
      setTvs(next);
      if (currentId === id) {
        const nid = next[0]?.id ?? null;
        setCurrentId(nid);
        await saveCurrentId(nid);
      }
    },
    [tvs, currentId],
  );

  const value: TvState = {
    loaded, tvs, current, client, status, volume, activity, lastError,
    selectTv, addTv, updateTv, forgetTv, sendKey, openApp, setVolume, toggleMute, power, refresh,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTv(): TvState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTv must be used inside TvProvider');
  return v;
}

export { statusText } from './status-text';
