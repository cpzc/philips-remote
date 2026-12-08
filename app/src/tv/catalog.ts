// Apps the TV can open. The TV can't list what's installed (proxy_v2 → 403), but Titan's public
// catalog lists every app for a market with the exact code / url / resolution `deeplink_v2` wants:
//   GET https://app.titanos.tv/v1/apps?market=NL&locale=en&device=tv&firmware=…&brand=PHILIPS&model=…
// The featured buttons carry the same values (NL catalog, 2026-12-08) so they work without it.
import type { StreamingApp } from './dial';
import type { TitanAppTarget, TitanCreds } from './titan';

export type CatalogApp = TitanAppTarget & { name: string; icon?: string };

export type FeaturedApp = CatalogApp & {
  logo: number;
  /** DIAL fallback when the TV isn't paired for apps. */
  dial?: StreamingApp;
};

export const FEATURED: FeaturedApp[] = [
  { code: 'netflix', name: 'Netflix', url: 'localfunction:gotonetflix', resolution: '1080p', dial: 'Netflix', logo: require('@/../assets/images/apps/netflix.png') },
  { code: 'youtube', name: 'YouTube', url: 'https://www.youtube.com/tv', resolution: '1080p', dial: 'YouTube', logo: require('@/../assets/images/apps/youtube.png') },
  { code: 'prime_video', name: 'Prime Video', url: 'localfunction:gotoaiv', resolution: '1080p', dial: 'PrimeVideo', logo: require('@/../assets/images/apps/primevideo.png') },
  { code: 'disney', name: 'Disney+', url: 'disneyplus', resolution: '1080p', logo: require('@/../assets/images/apps/disney.png') },
  { code: 'stremio', name: 'Stremio', url: 'https://relvhgchz5.strem.io/hello-world/index.html', resolution: '1080p', logo: require('@/../assets/images/apps/stremio.png') },
  { code: 'hbomax', name: 'HBO Max', url: 'https://titan.play-hbo.max.com', resolution: '1080p', logo: require('@/../assets/images/apps/hbomax.png') },
  { code: 'plex', name: 'Plex', url: 'https://app.plex.tv/tv-v5-generic?platform=titan', resolution: '1080p', logo: require('@/../assets/images/apps/plex.png') },
  { code: 'npo_start', name: 'NPO Start', url: 'https://smarttv.npoplayer.nl/titanos.html', resolution: '1080p', logo: require('@/../assets/images/apps/npo_start.png') },
  { code: 'videoland', name: 'Videoland', url: 'https://smart-alliance.videoland.com/', resolution: '720p', logo: require('@/../assets/images/apps/videoland.png') },
];

type RawApp = { code?: string; name?: string; url?: string; resolution?: string; icon?: string };

const cache = new Map<string, Promise<CatalogApp[]>>();

/** Every app Titan offers for this TV's market, A–Z. Cached for the app session. */
export function loadCatalog(creds: TitanCreds): Promise<CatalogApp[]> {
  const q = new URLSearchParams({
    market: creds.market ?? 'NL',
    locale: 'en',
    device: 'tv',
    firmware: creds.firmware ?? '',
    brand: 'PHILIPS',
    model: creds.model ?? '',
    per_page: '100',
  });
  const key = q.toString();
  let p = cache.get(key);
  if (!p) {
    p = fetchAll(q).catch((e) => {
      cache.delete(key);
      throw e;
    });
    cache.set(key, p);
  }
  return p;
}

async function fetchAll(q: URLSearchParams): Promise<CatalogApp[]> {
  const out = new Map<string, CatalogApp>();
  for (let page = 1; page <= 20; page++) {
    q.set('page', String(page));
    const res = await fetch(`https://app.titanos.tv/v1/apps?${q}`);
    if (!res.ok) throw new Error(`The app list didn’t load (HTTP ${res.status})`);
    const json: { collection?: RawApp[]; pagination?: { next_page?: number | null } } = await res.json();
    const items = json.collection ?? [];
    for (const a of items) {
      if (a.code && a.url && a.name) {
        out.set(a.code, { code: a.code, name: a.name.trim(), url: a.url.trim(), resolution: a.resolution ?? undefined, icon: a.icon ?? undefined });
      }
    }
    // The API caps pages at 50 whatever per_page asks for; follow its pagination.
    if (!json.pagination?.next_page || items.length === 0) break;
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}
