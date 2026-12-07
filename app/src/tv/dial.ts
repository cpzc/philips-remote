// Launching streaming apps with DIAL (the protocol phones use to cast). JointSpace can't do it on
// this TV (Netflix key does nothing, /activities/launch → 403), but the TV's DIAL server can.
// Confirmed on the 40PFS6000: description at http://<tv>:56790/dd.xml, whose Application-URL
// header points at http://<tv>:56789/apps/. Its only other apps are YouTubeKids (not wanted) and HbbTV
// (about 120 other names, Disney+ and Spotify included, answer 404). A launch is a POST to <Application-URL><App>; the TV
// answers 403 unless the Origin header is one it allows for that app (201 Created when it starts).
import { TvHttp } from '@/../modules/tv-http';

export type StreamingApp = 'Netflix' | 'YouTube' | 'PrimeVideo';

const APPS: Record<StreamingApp, { dialName: string; origin: string }> = {
  Netflix: { dialName: 'Netflix', origin: 'https://www.netflix.com' },
  YouTube: { dialName: 'YouTube', origin: 'package:com.google.android.youtube' },
  PrimeVideo: { dialName: 'AmazonInstantVideo', origin: 'https://www.primevideo.com' },
};

const DESCRIPTION_PORT = 56790;
const FALLBACK_APPS_PORT = 56789;

const appUrlCache = new Map<string, string>();

/** Reads the DIAL Application-URL from the TV's device description (falls back to the known port). */
async function applicationUrl(ip: string): Promise<string> {
  const cached = appUrlCache.get(ip);
  if (cached) return cached;
  let url = `http://${ip}:${FALLBACK_APPS_PORT}/apps/`;
  try {
    const res = await TvHttp.request(`http://${ip}:${DESCRIPTION_PORT}/dd.xml`, 'GET', {}, null, 4);
    const fromHeader = res.headers['application-url'];
    if (res.status === 200 && fromHeader) url = fromHeader.endsWith('/') ? fromHeader : `${fromHeader}/`;
  } catch {
    // Keep the fallback.
  }
  appUrlCache.set(ip, url);
  return url;
}

export class DialError extends Error {}

export async function launchApp(ip: string, app: StreamingApp): Promise<void> {
  const { dialName, origin } = APPS[app];
  const base = await applicationUrl(ip);
  let res;
  try {
    res = await TvHttp.request(`${base}${dialName}`, 'POST', { Origin: origin, 'Content-Type': 'text/plain; charset=utf-8' }, '', 10);
  } catch (e) {
    appUrlCache.delete(ip);
    throw new DialError(`Couldn’t reach the TV (${(e as Error).message})`);
  }
  if (res.status === 200 || res.status === 201) return;
  if (res.status === 404) throw new DialError(`${app} isn’t installed on this TV`);
  throw new DialError(`The TV refused to open ${app} (HTTP ${res.status})`);
}
