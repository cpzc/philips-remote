// HTTP Digest auth (RFC 2617, MD5, qop=auth) as the Philips TV requires on HTTPS :1926.
import { md5 } from '@noble/hashes/legacy.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { getRandomBytes } from 'expo-crypto';

export type DigestChallenge = {
  realm: string;
  nonce: string;
  qop?: string;
  opaque?: string;
  algorithm?: string;
};

const h = (s: string) => bytesToHex(md5(utf8ToBytes(s)));

/** Parses `WWW-Authenticate: Digest realm="XTV", nonce="…", qop="auth"`. Returns null for other schemes. */
export function parseDigestChallenge(header: string | undefined): DigestChallenge | null {
  if (!header || !/^\s*Digest\s/i.test(header)) return null;
  const params: Record<string, string> = {};
  const re = /(\w+)=(?:"([^"]*)"|([^,\s]*))/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(header.replace(/^\s*Digest\s+/i, '')))) params[m[1].toLowerCase()] = m[2] ?? m[3] ?? '';
  if (!params.nonce) return null;
  return { realm: params.realm ?? '', nonce: params.nonce, qop: params.qop, opaque: params.opaque, algorithm: params.algorithm };
}

/** Builds the `Authorization` header value for one request. `nc` must increase per nonce. */
export function digestAuthorization(opts: {
  username: string;
  password: string;
  method: string;
  uri: string;
  challenge: DigestChallenge;
  nc: number;
}): string {
  const { username, password, method, uri, challenge, nc } = opts;
  const ha1 = h(`${username}:${challenge.realm}:${password}`);
  const ha2 = h(`${method}:${uri}`);
  const useQop = challenge.qop?.split(',').map((q) => q.trim()).includes('auth');
  const ncHex = nc.toString(16).padStart(8, '0');
  const cnonce = bytesToHex(getRandomBytes(8));
  const response = useQop ? h(`${ha1}:${challenge.nonce}:${ncHex}:${cnonce}:auth:${ha2}`) : h(`${ha1}:${challenge.nonce}:${ha2}`);
  const parts = [
    `username="${username}"`,
    `realm="${challenge.realm}"`,
    `nonce="${challenge.nonce}"`,
    `uri="${uri}"`,
    `response="${response}"`,
  ];
  if (challenge.algorithm) parts.push(`algorithm=${challenge.algorithm}`);
  if (challenge.opaque) parts.push(`opaque="${challenge.opaque}"`);
  if (useQop) parts.push('qop=auth', `nc=${ncHex}`, `cnonce="${cnonce}"`);
  return `Digest ${parts.join(', ')}`;
}
