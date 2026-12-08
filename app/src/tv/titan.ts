// Titan OS MQTT channel (port 8883): the protocol of the official "Titan OS Mobile" app. It opens any
// installed app (Disney+, Stremio…: JointSpace and DIAL can't), sends remote keys, and reads/sets
// "Switch on with Wi-Fi". Confirmed on the 40PFS6000 (fw 057.010.032.001), which offers the v2
// topics only (deeplink_v2, proxy_v2); older Titan TVs offer v1 `deeplink`.
// Pairing: anonymous session → pairing/start {"type":"mobile"} → 4-digit PIN on the TV →
// pairing/finish {username, challenge_result = hex(HMAC-SHA256(key = PIN, msg = challenge))}.
import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import * as Crypto from 'expo-crypto';

import { TitanMqtt } from '@/../modules/titan-mqtt';

export type TitanCreds = {
  username: string;
  password: string;
  /** Launch topic this TV offers: v2 on newer firmware. */
  deeplink: 'deeplink_v2' | 'deeplink';
  market?: string;
  firmware?: string;
  model?: string;
};

export type TitanAppTarget = { code: string; url: string; resolution?: string };

export class TitanError extends Error {
  constructor(message: string, readonly kind: 'unavailable' | 'auth' | 'network' | 'tv' = 'tv') {
    super(message);
  }
}

/** Linux input keycodes the TV expects on the `rc` topic. */
export const RC = {
  home: 102, ok: 352, back: 158, up: 103, down: 108, left: 105, right: 106, sources: 394,
} as const;

const native = () => {
  if (!TitanMqtt) throw new TitanError('This build of the app can’t open apps yet. Install the latest version.', 'unavailable');
  return TitanMqtt;
};

function asTitanError(e: unknown): TitanError {
  if (e instanceof TitanError) return e;
  const err = e as { code?: string; message?: string };
  const msg = err.message ?? 'Couldn’t reach the TV';
  if (err.code === 'ERR_AUTH') return new TitanError('The TV no longer accepts this iPhone for apps. Pair App Access again in TVs.', 'auth');
  if (err.code === 'ERR_TLS') return new TitanError(msg, 'unavailable');
  return new TitanError(msg, 'network');
}

/** The TV sometimes answers with not-quite-JSON (`"body":Forbidden`); treat that as an error reply. */
function parseReply(text: string): { data?: unknown; error?: { code?: number; message?: string } } {
  try {
    return JSON.parse(text);
  } catch {
    return { error: { message: 'The TV sent an unreadable reply' } };
  }
}

export class TitanSession {
  private constructor(readonly id: string) {}

  static async open(ip: string, creds?: Pick<TitanCreds, 'username' | 'password'>): Promise<TitanSession> {
    const m = native();
    try {
      return new TitanSession(await m.open(ip, creds?.username ?? null, creds?.password ?? null));
    } catch (e) {
      throw asTitanError(e);
    }
  }

  get open(): boolean {
    return !!TitanMqtt?.isOpen(this.id);
  }

  async request<T = unknown>(topic: string, payload: object, timeoutSec = 10): Promise<T> {
    let text: string;
    try {
      text = await native().request(this.id, topic, JSON.stringify(payload), timeoutSec);
    } catch (e) {
      throw asTitanError(e);
    }
    const reply = parseReply(text);
    if (reply.error) throw new TitanError(reply.error.message || `The TV refused (${reply.error.code ?? '?'})`);
    return reply.data as T;
  }

  async publish(topic: string, payload: object): Promise<void> {
    try {
      await native().publish(this.id, topic, JSON.stringify(payload));
    } catch (e) {
      throw asTitanError(e);
    }
  }

  async retained<T = unknown>(topic: string, timeoutSec = 3): Promise<T | null> {
    const text = await native().retained(this.id, topic, timeoutSec).catch(() => null);
    if (!text) return null;
    try {
      return JSON.parse(text) as T;
    } catch {
      return null;
    }
  }

  close() {
    TitanMqtt?.close(this.id);
  }
}

/** True when this build has the native module (older IPAs don't). */
export const titanAvailable = () => !!TitanMqtt;

// ---- pairing -------------------------------------------------------------------------------

export type TitanPairing = { session: TitanSession; challenge: string; timeoutSec: number };

/** Step 1: the TV shows a 4-digit PIN. Keep the session open for step 2. */
export async function startTitanPairing(ip: string): Promise<TitanPairing> {
  const session = await TitanSession.open(ip);
  try {
    const data = await session.request<{ challenge?: string; timeout?: number }>('pairing/start', { type: 'mobile' });
    if (!data?.challenge) throw new TitanError('The TV didn’t start pairing');
    return { session, challenge: data.challenge, timeoutSec: data.timeout ?? 60 };
  } catch (e) {
    session.close();
    throw e;
  }
}

type Info = { mqttv_topics?: string[]; market?: string; fw_version?: string; model?: string };

/** Step 2: answers the challenge with the PIN, then logs in once to read what the TV offers. */
export async function finishTitanPairing(ip: string, pairing: TitanPairing, pin: string): Promise<TitanCreds> {
  const result = bytesToHex(hmac(sha256, utf8ToBytes(pin), utf8ToBytes(pairing.challenge)));
  let data: { username?: string; password?: string } | undefined;
  try {
    data = await pairing.session.request('pairing/finish', { username: Crypto.randomUUID(), challenge_result: result });
  } catch (e) {
    throw e instanceof TitanError && e.kind === 'tv' ? new TitanError('Wrong PIN, or the PIN expired.', 'auth') : e;
  } finally {
    pairing.session.close();
  }
  if (!data?.username || !data.password) throw new TitanError('Wrong PIN, or the PIN expired.', 'auth');
  const creds: TitanCreds = { username: data.username, password: data.password, deeplink: 'deeplink_v2' };
  return { ...creds, ...(await readInfo(ip, creds).catch(() => ({}))) };
}

/** The retained `info` topic (only visible once paired): launch topic, market and firmware for the catalog. */
export async function readInfo(ip: string, creds: TitanCreds): Promise<Partial<TitanCreds>> {
  const s = await TitanSession.open(ip, creds);
  try {
    const info = await s.retained<Info>('info');
    if (!info) return {};
    const topics = info.mqttv_topics ?? [];
    return {
      deeplink: topics.includes('deeplink_v2') || !topics.includes('deeplink') ? 'deeplink_v2' : 'deeplink',
      market: info.market,
      firmware: info.fw_version,
      model: info.model,
    };
  } finally {
    s.close();
  }
}

// ---- actions -------------------------------------------------------------------------------

async function withSession<T>(ip: string, creds: TitanCreds, fn: (s: TitanSession) => Promise<T>): Promise<T> {
  const s = await TitanSession.open(ip, creds);
  try {
    return await fn(s);
  } finally {
    s.close();
  }
}

/** Opens an app by its Titan catalog code. `type: 0` was confirmed for web and special apps alike. */
export function launchTitanApp(ip: string, creds: TitanCreds, app: TitanAppTarget): Promise<void> {
  return withSession(ip, creds, async (s) => {
    const payload =
      creds.deeplink === 'deeplink'
        ? { app_code: app.code, url: app.url }
        : { app_code: app.code, type: 0, resolution: app.resolution ?? '', url: app.url };
    await s.request(creds.deeplink, payload);
  });
}

export function getWakeOnWifi(ip: string, creds: TitanCreds): Promise<boolean | null> {
  return withSession(ip, creds, async (s) => {
    const data = await s.request<{ enable?: boolean }>('settings', { method: 'wowlan.get' });
    return typeof data?.enable === 'boolean' ? data.enable : null;
  });
}

export function setWakeOnWifi(ip: string, creds: TitanCreds, enable: boolean): Promise<void> {
  return withSession(ip, creds, async (s) => {
    await s.request('settings', { method: 'wowlan.set', params: { enable } });
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** HDMI entries in the 40PFS6000's Sources list (seen on the TV; the macro below switched it to HDMI 1, 2026-12-08). */
export const DEFAULT_HDMI_INPUTS = 3;

/**
 * Switches to HDMI n (1-based) by walking the TV's Sources list, which has no API.
 * The list is vertical, doesn't wrap, opens on the current source and ends with the HDMI inputs.
 * On the 40PFS6000: Home, Satellite, Antenna, Streaming, USB, Network, HDMI 1, HDMI 2, HDMI 3
 * (no Screen mirroring entry). So: go to the bottom (Down ×12 covers any start), step up to HDMI n,
 * press OK. `hdmiCount` is how many HDMI entries the list shows; too high a count would step past
 * HDMI 1 onto Network/USB (other Titan TVs also list Screen mirroring, which drops the TV off the
 * network), so the count is a per-TV setting.
 */
export function switchToHdmi(ip: string, creds: TitanCreds, n: number, hdmiCount: number): Promise<void> {
  if (n < 1 || n > hdmiCount) return Promise.reject(new TitanError(`This TV has no HDMI ${n}`));
  return withSession(ip, creds, async (s) => {
    const key = (code: number) => s.publish('rc', { key_code: code });
    await key(RC.home);
    await sleep(2000);
    await key(RC.sources);
    await sleep(2000);
    for (let i = 0; i < 12; i++) {
      await key(RC.down);
      await sleep(350);
    }
    for (let i = 0; i < hdmiCount - n; i++) {
      await key(RC.up);
      await sleep(400);
    }
    await sleep(300);
    await key(RC.ok);
  });
}

/**
 * Typing into apps that draw their own keyboard (YouTube): the `keyboard` topic types into
 * whatever is focused. Confirmed on the 40PFS6000 in YouTube search: `{"opcode":0,"text":"ab"}`
 * types a whole string, `{"opcode":1}` is one backspace. (JointSpace per-letter unicode keys answer
 * 200 there but YouTube ignores them.) Keeps one session open while the Type sheet is up.
 */
export class TitanKeyboard {
  private session: Promise<TitanSession> | null = null;

  constructor(private readonly ip: string, private readonly creds: TitanCreds) {}

  private async get(): Promise<TitanSession> {
    if (this.session) {
      const s = await this.session.catch(() => null);
      if (s?.open) return s;
    }
    this.session = TitanSession.open(this.ip, this.creds);
    return this.session;
  }

  async type(text: string): Promise<void> {
    if (text) await (await this.get()).request('keyboard', { opcode: 0, text });
  }

  async backspace(count = 1): Promise<void> {
    const s = await this.get();
    for (let i = 0; i < count; i++) await s.request('keyboard', { opcode: 1, text: '' });
  }

  close() {
    this.session?.then((s) => s.close(), () => {});
    this.session = null;
  }
}
