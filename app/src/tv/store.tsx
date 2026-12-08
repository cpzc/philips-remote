// App-wide TV state: saved TVs, the current TV, its live status (online, volume, activity) and
// actions (keys, volume, power, apps, HDMI). Status is refreshed every few seconds while the app is
// active. Apps and HDMI go over Titan MQTT (titan.ts) once the TV is paired for it; without that,
// Netflix / YouTube / Prime still open over DIAL.
import * as Haptics from 'expo-haptics';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { HardwareVolume } from '@/../modules/hardware-volume';

import { TvClient, TvError, type Volume } from './client';
import { defaultPins, featured, refreshCatalog, toCatalogApp, type CatalogApp } from './catalog';
import { launchApp } from './dial';
import { readJson, writeJson } from './json-file';
import type { TvKey } from './keys';
import { loadTvs, removeTv, saveCurrentId, saveTv, type SavedTv } from './storage';
import { DEFAULT_HDMI_INPUTS, getWakeOnWifi, launchTitanApp, setWakeOnWifi as setTitanWakeOnWifi, switchToHdmi, titanAvailable, TitanError } from './titan';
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
  /** The last thing that went wrong; clears itself after a few seconds. */
  lastError: string | null;
  /** A wake packet went out and the TV hasn't answered yet. */
  waking: boolean;
  /** The TV is paired for Titan MQTT and this build can use it (apps, HDMI, Wi-Fi wake). */
  titanReady: boolean;
  /** A longer action in progress ("Switching to HDMI 2…"), or null. */
  busy: string | null;
  selectTv: (id: string) => void;
  addTv: (tv: SavedTv) => Promise<void>;
  updateTv: (id: string, patch: Partial<SavedTv>) => Promise<void>;
  forgetTv: (id: string) => Promise<void>;
  sendKey: (key: TvKey) => void;
  /** Opens an app on the TV; resolves once the TV has accepted it, rejects with a readable error. */
  openApp: (app: CatalogApp) => Promise<void>;
  /** The app being opened (its code), or null. */
  opening: string | null;
  /** The current TV's apps on the Keys tab: the user's pins, or the featured ones until they pin. */
  pinned: CatalogApp[];
  /** The current TV's last opened apps, newest first. */
  recent: CatalogApp[];
  togglePin: (app: CatalogApp) => void;
  switchHdmi: (n: number) => void;
  /** Wake with iPhone on/off. With app access, turning it on also switches on the TV's own "Switch on with Wi-Fi". */
  setWakeWithIphone: (enable: boolean) => Promise<void>;
  setVolume: (value: number) => void;
  toggleMute: () => void;
  power: () => void;
  refresh: () => Promise<void>;
};

const Ctx = createContext<TvState | null>(null);

const POLL_MS = 4000;
const ERROR_MS = 8000;
const WAKE_MS = 20000;
const MAX_RECENT = 8;

// Pinned and recent apps per TV id. Not secret, so a plain file rather than the Keychain.
const PREFS_FILE = 'app-prefs.json';
type AppPrefs = Record<string, { pinned?: CatalogApp[]; recent?: CatalogApp[] }>;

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
  const [busy, setBusy] = useState<string | null>(null);
  const [waking, setWaking] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<AppPrefs>(() => readJson<AppPrefs>(PREFS_FILE) ?? {});
  const prefsRef = useRef(prefs);
  const prefsWrite = useRef<Promise<void>>(Promise.resolve());
  const volumeWrite = useRef<ReturnType<typeof setTimeout> | null>(null);
  const macTried = useRef(new Set<string>());
  const tvsRef = useRef<SavedTv[]>([]); // the latest list, ahead of renders (see commit below)
  const writes = useRef<Promise<unknown>>(Promise.resolve());
  const updateTvRef = useRef<(id: string, patch: Partial<SavedTv>) => Promise<void>>(async () => {});
  const currentRef = useRef<SavedTv | null>(null);

  const current = tvs.find((t) => t.id === currentId) ?? null;
  const titanReady = !!current?.titan && titanAvailable();
  const tvPrefs = current ? prefs[current.id] : undefined;
  const pinned = useMemo(() => tvPrefs?.pinned ?? defaultPins(current?.titan?.market), [tvPrefs?.pinned, current?.titan?.market]);
  const recent = useMemo(() => tvPrefs?.recent ?? [], [tvPrefs?.recent]);

  // Like the TV list: each change builds on the latest prefs and the file writes stay in order.
  const changePrefs = useCallback((id: string, f: (p: AppPrefs[string]) => AppPrefs[string] | undefined) => {
    const next = { ...prefsRef.current };
    const v = f(next[id] ?? {});
    if (v) next[id] = v;
    else delete next[id];
    prefsRef.current = next;
    setPrefs(next);
    prefsWrite.current = prefsWrite.current.then(() => writeJson(PREFS_FILE, next));
  }, []);

  // Fetch the app list in the background once app access is there, so All Apps opens at once.
  const titanCreds = titanReady ? current?.titan : undefined;
  useEffect(() => {
    if (titanCreds) refreshCatalog(titanCreds).catch(() => {});
  }, [titanCreds]);
  const client = useMemo(
    () => (current ? new TvClient(current.ip, current.apiVersion, current.creds) : null),
    // Rebuild only when the connection details change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [current?.id, current?.ip, current?.apiVersion, current?.creds.deviceId],
  );

  useEffect(() => {
    loadTvs()
      .then(({ tvs: t, currentId: c }) => {
        tvsRef.current = t;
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
      // Once per session (and again after app-access pairing): the MAC for Wake-on-LAN and whether
      // the TV has "Switch on with Wi-Fi" on. With app access, Wake with iPhone keeps it on.
      const once = tv ? `${tv.id}:${tv.titan?.username ?? ''}` : '';
      if (tv && !macTried.current.has(once)) {
        macTried.current.add(once);
        const id = tv.id;
        client.networkInfo().then(
          async (info) => {
            const titan = tv.titan && titanAvailable() ? tv.titan : null;
            // JointSpace's per-interface flag can lag; the Titan setting is the one the TV acts on.
            let wol = titan ? await getWakeOnWifi(tv.ip, titan).catch(() => null) : null;
            if (titan && wol === false && tv.wakeWithIphone) {
              wol = await setTitanWakeOnWifi(tv.ip, titan, true).then(() => true, () => false);
            }
            const patch: Partial<SavedTv> = {};
            if (info && info.mac !== tv.mac) patch.mac = info.mac;
            const enabled = wol ?? info?.wol;
            if (enabled !== undefined && enabled !== tv.wolEnabled) patch.wolEnabled = enabled;
            if (Object.keys(patch).length) updateTvRef.current(id, patch);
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

  // Messages don't outstay their moment: an error clears after a few seconds.
  useEffect(() => {
    if (!lastError) return;
    const t = setTimeout(() => setLastError(null), ERROR_MS);
    return () => clearTimeout(t);
  }, [lastError]);

  // Waking ends when the TV answers, or after WAKE_MS with a hint about the TV's setting.
  const statusRef = useRef(status);
  useEffect(() => {
    statusRef.current = status;
  });
  const [shownWakeStatus, setShownWakeStatus] = useState(status);
  if (waking && shownWakeStatus !== status) {
    setShownWakeStatus(status);
    if (status === 'online' || status === 'unpaired') setWaking(false);
  }
  useEffect(() => {
    if (!waking) return;
    const t = setTimeout(() => {
      setWaking(false);
      if (statusRef.current !== 'online') {
        setLastError('The TV didn’t wake up. On the TV, check that “Switch on with Wi‑Fi” is on.');
      }
    }, WAKE_MS);
    return () => clearTimeout(t);
  }, [waking]);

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

  const openingRef = useRef(false);
  const openApp = useCallback(
    async (app: CatalogApp) => {
      if (!current) throw new TitanError('Choose a TV first');
      if (openingRef.current) return;
      openingRef.current = true;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setOpening(app.code);
      const tv = current;
      const dial = featured(app.code)?.dial;
      const viaDial = () => {
        if (!dial) throw new TitanError(`Set up app access for this TV to open ${app.name}`);
        return launchApp(tv.ip, dial);
      };
      try {
        if (tv.titan && titanAvailable()) {
          await launchTitanApp(tv.ip, tv.titan, app).catch((e: TitanError) => {
            // DIAL still opens the big three if the Titan channel is down; a refused login means re-pair.
            if (e.kind !== 'auth' && dial) return viaDial();
            throw e;
          });
        } else {
          await viaDial();
        }
        setLastError(null);
        const entry = toCatalogApp(app);
        changePrefs(tv.id, (p) => ({ ...p, recent: [entry, ...(p?.recent ?? []).filter((r) => r.code !== app.code)].slice(0, MAX_RECENT) }));
        setTimeout(refresh, 2500);
      } catch (e) {
        const msg = (e as Error).message || `${app.name} didn’t open`;
        setLastError(msg);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        throw new Error(msg);
      } finally {
        openingRef.current = false;
        setOpening(null);
      }
    },
    [current, refresh, changePrefs],
  );

  const togglePin = useCallback(
    (app: CatalogApp) => {
      if (!current) return;
      Haptics.selectionAsync();
      const market = current.titan?.market;
      changePrefs(current.id, (p) => {
        const list = p?.pinned ?? defaultPins(market);
        const next = list.some((a) => a.code === app.code) ? list.filter((a) => a.code !== app.code) : [...list, toCatalogApp(app)];
        return { ...p, pinned: next };
      });
    },
    [current, changePrefs],
  );

  const busyRef = useRef(false);
  const switchHdmi = useCallback(
    (n: number) => {
      if (!current?.titan || !titanAvailable() || busyRef.current) return;
      busyRef.current = true;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setBusy(`Switching to HDMI ${n}…`);
      setLastError(null);
      switchToHdmi(current.ip, current.titan, n, current.hdmiInputs ?? DEFAULT_HDMI_INPUTS)
        .then(
          () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            setTimeout(refresh, 1500);
          },
          (e: Error) => {
            setLastError(e.message);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          },
        )
        .finally(() => {
          busyRef.current = false;
          setBusy(null);
        });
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
    // Still checking (the first seconds after opening the app) counts as off: a wake packet to a TV
    // that is on does nothing, but Standby to one that is off just fails.
    if (status === 'offline' || status === 'checking') {
      if (current.wakeWithIphone && current.mac) {
        setLastError(null);
        setWaking(true);
        wakeOnLan(current.mac, current.ip).then(
          () => {
            setTimeout(refresh, 3000);
            setTimeout(refresh, 7000);
            setTimeout(refresh, 12000);
          },
          (e: Error) => {
            setWaking(false);
            fail(e);
          },
        );
      } else {
        setLastError(current.mac ? 'Wake with iPhone is off for this TV' : 'This TV can’t be woken from the iPhone yet: turn it on once with its remote');
      }
      return;
    }
    client.sendKey('Standby').then(() => setTimeout(refresh, 2500), fail);
  }, [client, current, status, refresh, fail]);

  const setWakeWithIphone = useCallback(
    async (enable: boolean) => {
      if (!current) return;
      const tv = current;
      await updateTvRef.current(tv.id, { wakeWithIphone: enable });
      // Turning it off leaves the TV's own setting alone (it's harmless, and the TV remote may rely on it).
      if (!enable || !tv.titan || !titanAvailable()) return;
      await setTitanWakeOnWifi(tv.ip, tv.titan, true);
      const now = await getWakeOnWifi(tv.ip, tv.titan).catch(() => true);
      await updateTvRef.current(tv.id, { wakeWithIphone: true, wolEnabled: now ?? true });
    },
    [current],
  );

  const selectTv = useCallback((id: string) => {
    setCurrentId(id);
    saveCurrentId(id);
  }, []);

  // Changes build on the latest list (not the one from the last render) and reach the Keychain in
  // order, so quick successive updates (pairing then app access, a toggle then the TV's reply)
  // never drop each other.
  const commit = useCallback((next: SavedTv[], write: () => Promise<void>) => {
    tvsRef.current = next;
    setTvs(next);
    const done = writes.current.then(write);
    writes.current = done.catch(() => {});
    return done;
  }, []);

  const addTv = useCallback(
    async (tv: SavedTv) => {
      const next = [...tvsRef.current.filter((t) => t.id !== tv.id && t.ip !== tv.ip), tv];
      setCurrentId(tv.id);
      await commit(next, () => saveTv(tv, next));
      await saveCurrentId(tv.id);
    },
    [commit],
  );

  const updateTv = useCallback(
    async (id: string, patch: Partial<SavedTv>) => {
      const next = tvsRef.current.map((t) => (t.id === id ? { ...t, ...patch } : t));
      const tv = next.find((t) => t.id === id);
      if (!tv) return;
      await commit(next, () => saveTv(tv, next));
    },
    [commit],
  );

  useEffect(() => {
    updateTvRef.current = updateTv;
    currentRef.current = current;
  });

  const forgetTv = useCallback(
    async (id: string) => {
      const next = tvsRef.current.filter((t) => t.id !== id);
      await commit(next, () => removeTv(id, next));
      changePrefs(id, () => undefined);
      if (currentId === id) {
        const nid = next[0]?.id ?? null;
        setCurrentId(nid);
        await saveCurrentId(nid);
      }
    },
    [commit, currentId, changePrefs],
  );

  const value: TvState = {
    loaded, tvs, current, client, status, volume, activity, lastError, waking, titanReady, busy, opening, pinned, recent,
    selectTv, addTv, updateTv, forgetTv, sendKey, openApp, togglePin, switchHdmi, setWakeWithIphone, setVolume, toggleMute, power, refresh,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTv(): TvState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTv must be used inside TvProvider');
  return v;
}

export { statusText } from './status-text';
