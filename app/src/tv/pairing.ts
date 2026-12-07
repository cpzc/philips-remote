// JointSpace v6 "digest_auth_pairing": /pair/request shows a PIN on the TV, /pair/grant signs
// timestamp+PIN with HMAC-SHA1 and is itself Digest-authenticated as (device id, auth_key).
import { hmac } from '@noble/hashes/hmac.js';
import { sha1 } from '@noble/hashes/legacy.js';
import { utf8ToBytes } from '@noble/hashes/utils.js';
import { getRandomBytes } from 'expo-crypto';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { TvClient, TvError, type Credentials } from './client';
import { JOINTSPACE_KEY_B64 } from './jointspace-key';

const b64ToBytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const bytesToB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));

export function newDeviceId(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  return Array.from(getRandomBytes(16), (b) => chars[b % chars.length]).join('');
}

function deviceInfo(id: string) {
  return {
    id,
    device_name: Device.modelName ?? 'iPhone',
    device_os: `${Platform.OS === 'ios' ? 'iOS' : Platform.OS} ${Device.osVersion ?? ''}`.trim(),
    app_id: 'app.philipsremote',
    app_name: 'Philips Remote',
    type: 'native',
  };
}

export type PairSession = { deviceId: string; authKey: string; timestamp: string; timeoutSec: number };

export class PairingError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
  }
}

/** Step 1: asks the TV to show a PIN. */
export async function requestPairing(ip: string, apiVersion = 6): Promise<PairSession> {
  const deviceId = newDeviceId();
  const res = await new TvClient(ip, apiVersion).json<{
    error_id?: string;
    error_text?: string;
    auth_key?: string;
    timestamp?: number | string;
    timeout?: number;
  }>('POST', '/pair/request', { device: deviceInfo(deviceId) });
  if (res.error_id !== 'SUCCESS' || !res.auth_key || res.timestamp === undefined) {
    if (res.error_id === 'CONCURRENT_PAIRING') throw new PairingError('Another device is pairing with this TV. Try again in a moment.', res.error_id);
    throw new PairingError(res.error_text || `The TV refused to pair (${res.error_id ?? 'unknown'}).`, res.error_id);
  }
  return { deviceId, authKey: res.auth_key, timestamp: String(res.timestamp), timeoutSec: res.timeout ?? 30 };
}

/** Step 2: confirms the PIN. Returns the credentials to store. */
export async function grantPairing(ip: string, session: PairSession, pin: string, apiVersion = 6): Promise<Credentials> {
  const signature = bytesToB64(hmac(sha1, b64ToBytes(JOINTSPACE_KEY_B64), utf8ToBytes(session.timestamp + pin)));
  const creds = { deviceId: session.deviceId, authKey: session.authKey };
  const client = new TvClient(ip, apiVersion, creds);
  let res: { error_id?: string; error_text?: string };
  try {
    res = await client.json('POST', '/pair/grant', {
      device: deviceInfo(session.deviceId),
      auth: { auth_AppId: '1', auth_timestamp: session.timestamp, auth_signature: signature, pin },
    });
  } catch (e) {
    if (e instanceof TvError && e.kind === 'auth') throw new PairingError('Wrong PIN, or the PIN expired.', 'AUTH');
    throw e;
  }
  if (res.error_id === 'SUCCESS') return creds;
  if (res.error_id === 'TIMEOUT') throw new PairingError('The PIN expired. Show a new PIN on the TV.', res.error_id);
  throw new PairingError(res.error_text || `Pairing failed (${res.error_id ?? 'unknown'}).`, res.error_id);
}
