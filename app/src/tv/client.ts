// JointSpace client over the TvHttp native module (HTTPS :1926, TV's self-signed cert accepted
// for LAN hosts only) with Digest auth. Credentials never go to logs or errors.
import { TvHttp, type TvHttpResponse } from '@/../modules/tv-http';

import { digestAuthorization, parseDigestChallenge, type DigestChallenge } from './digest';
import type { TvKey } from './keys';

export type Credentials = { deviceId: string; authKey: string };

export type TvSystem = {
  name?: string;
  model?: string;
  api_version?: { Major: number; Minor: number; Patch: number };
  featuring?: {
    jsonfeatures?: Record<string, string[]>;
    systemfeatures?: { pairing_type?: string; secured_transport?: string; os_type?: string; [k: string]: unknown };
  };
  [k: string]: unknown;
};

export type Volume = { muted: boolean; current: number; min: number; max: number };

export class TvError extends Error {
  constructor(message: string, readonly status?: number, readonly kind: 'network' | 'http' | 'auth' = 'http') {
    super(message);
  }
}

export class TvClient {
  private challenge: DigestChallenge | null = null;
  private nc = 0;

  constructor(
    readonly ip: string,
    readonly apiVersion = 6,
    private creds?: Credentials,
    readonly port = 1926,
  ) {}

  setCredentials(creds: Credentials | undefined) {
    this.creds = creds;
    this.challenge = null;
  }

  private url(path: string) {
    const host = this.ip.includes(':') ? `[${this.ip}]` : this.ip;
    return `https://${host}:${this.port}${path}`;
  }

  private authHeader(method: string, uri: string): Record<string, string> {
    if (!this.creds || !this.challenge) return {};
    this.nc += 1;
    return {
      Authorization: digestAuthorization({
        username: this.creds.deviceId,
        password: this.creds.authKey,
        method,
        uri,
        challenge: this.challenge,
        nc: this.nc,
      }),
    };
  }

  /** Raw request; path without version prefix is versioned (e.g. `/input/key` → `/6/input/key`). */
  async request(method: 'GET' | 'POST', path: string, body?: unknown, timeout = 6): Promise<TvHttpResponse> {
    const uri = path.startsWith('/') && /^\/\d+\//.test(path) ? path : `/${this.apiVersion}${path}`;
    const payload = body === undefined ? null : JSON.stringify(body);
    const base = { 'Content-Type': 'application/json; charset=UTF-8', Accept: 'application/json' };
    const send = async () => {
      try {
        return await TvHttp.request(this.url(uri), method, { ...base, ...this.authHeader(method, uri) }, payload, timeout);
      } catch (e) {
        throw new TvError((e as Error).message || 'TV not reachable', undefined, 'network');
      }
    };
    let res = await send();
    if (res.status === 401 && this.creds) {
      const ch = parseDigestChallenge(res.headers['www-authenticate']);
      if (ch) {
        this.challenge = ch;
        this.nc = 0;
        res = await send();
      }
    }
    if (res.status === 401) throw new TvError('Not paired with this TV', 401, 'auth');
    return res;
  }

  async json<T>(method: 'GET' | 'POST', path: string, body?: unknown, timeout?: number): Promise<T> {
    const res = await this.request(method, path, body, timeout);
    if (res.status < 200 || res.status >= 300) throw new TvError(`TV answered HTTP ${res.status}`, res.status);
    return (res.body ? JSON.parse(res.body) : {}) as T;
  }

  async ok(method: 'GET' | 'POST', path: string, body?: unknown): Promise<void> {
    const res = await this.request(method, path, body);
    if (res.status < 200 || res.status >= 300) throw new TvError(`TV answered HTTP ${res.status}`, res.status);
  }

  system() {
    return this.json<TvSystem>('GET', '/system');
  }
  sendKey(key: TvKey) {
    return this.ok('POST', '/input/key', { key });
  }
  volume() {
    return this.json<Volume>('GET', '/audio/volume');
  }
  setVolume(current: number, muted = false) {
    return this.ok('POST', '/audio/volume', { muted, current });
  }
  currentActivity() {
    return this.json<{ id?: string; component?: { packageName?: string; className?: string } }>('GET', '/activities/current');
  }
  /**
   * Types one character as a key event (`inputkey: unicode` in /system). Reaches apps that draw
   * their own keyboard, such as YouTube, where /input/textentry is "not requested".
   */
  sendUnicode(ch: string) {
    return this.ok('POST', '/input/key', { unicode: ch });
  }
  /** Replaces the text of the focused text field on the TV. */
  textEntry(text: string) {
    return this.ok('POST', '/input/textentry', { currentstring: text });
  }
  textEntryState() {
    return this.json<{ textentry?: string; currentstring?: string }>('GET', '/input/textentry');
  }
  /**
   * Asks notifychange for network/devices: the MAC of the interface the TV is reached on, and
   * whether its Wake-on-LAN is switched on ("Switch on with Wi-Fi" in the TV's network settings).
   * Confirmed on the 40PFS6000: [{"mac":"…","ip":"<tv ip>","type":"Wifi","wake-on-lan":"Disabled"}].
   */
  async networkInfo(): Promise<{ mac: string; wol: boolean | null } | null> {
    const res = await this.json<Record<string, unknown>>(
      'POST',
      '/notifychange',
      { notification: { 'network/devices': [], powerstate: { powerstate: '' } } },
      4,
    );
    const devices = res['network/devices'];
    const list = Array.isArray(devices) ? (devices as Record<string, unknown>[]) : [];
    const pick = list.find((d) => d.ip === this.ip) ?? list.find((d) => String(d['wake-on-lan'] ?? '').toLowerCase() === 'enabled') ?? list[0];
    const mac = pick && typeof pick.mac === 'string' ? pick.mac : null;
    if (!mac || !/^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i.test(mac)) return null;
    const state = String(pick['wake-on-lan'] ?? '').toLowerCase();
    return { mac: mac.toUpperCase(), wol: state === 'enabled' ? true : state === 'disabled' ? false : null };
  }
}

/** Unauthenticated `/system` probe used before pairing. Tries the versioned path, then v1. */
export async function probeSystem(ip: string): Promise<TvSystem> {
  const c = new TvClient(ip);
  try {
    return await c.json<TvSystem>('GET', '/6/system');
  } catch (e) {
    if (e instanceof TvError && e.kind === 'network') throw e;
    return c.json<TvSystem>('GET', '/1/system');
  }
}
