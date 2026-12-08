// Apps the TV can open. The TV can't list what's installed (proxy_v2 → 403), but Titan's public
// catalog lists every app for a market with the exact code / url / resolution `deeplink_v2` wants:
//   GET https://app.titanos.tv/v1/apps?market=NL&locale=en&device=tv&firmware=…&brand=PHILIPS&model=…
// Categories come from the TV's own Apps page (menu item "apps" → page rows of type app_list →
// list items), the same groups the TV shows; the apps' own category_ids are mostly empty.
// The last catalog is kept on the phone so All Apps opens at once; it refreshes once per session.
// The featured buttons carry the same values (NL catalog, 2026-12-08) so they work without it.
import type { StreamingApp } from './dial';
import { readJson, writeJson } from './json-file';
import type { TitanAppTarget, TitanCreds } from './titan';

export type CatalogApp = TitanAppTarget & { name: string; icon?: string };

export type FeaturedApp = CatalogApp & {
  logo: number;
  /** DIAL fallback when the TV isn't paired for apps. */
  dial?: StreamingApp;
};

export type AppCategory = { name: string; codes: string[] };

export type Catalog = {
  /** A–Z by name. */
  apps: CatalogApp[];
  /** In the TV's order; only groups with at least one app. */
  categories: AppCategory[];
  fetchedAt: number;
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

// Dutch-only apps among the featured ones; left out for TVs in other markets.
const NL_ONLY = new Set(['npo_start', 'videoland']);

/** The Keys tab's apps before the user pins their own. */
export function defaultPins(market: string | undefined): CatalogApp[] {
  return FEATURED.filter((a) => !NL_ONLY.has(a.code) || !market || market === 'NL').map(toCatalogApp);
}

/** The bundled logo and DIAL fallback for an app, when it's one of the featured ones. */
export function featured(code: string): FeaturedApp | undefined {
  return FEATURED.find((a) => a.code === code);
}

/** Just the fields needed to open and show an app (what pins and recents store). */
export function toCatalogApp(a: CatalogApp): CatalogApp {
  return { code: a.code, name: a.name, url: a.url, resolution: a.resolution, icon: a.icon };
}

const BASE = 'https://app.titanos.tv/v1';
const CACHE_FILE = 'app-catalog.json';
const CACHE_VERSION = 1;

type RawApp = { code?: string; name?: string; url?: string; resolution?: string | null; icon?: string | null };
type Cached = Catalog & { v: number; key: string };

function query(creds: TitanCreds): URLSearchParams {
  return new URLSearchParams({
    market: creds.market ?? 'NL',
    locale: 'en',
    device: 'tv',
    firmware: creds.firmware ?? '',
    brand: 'PHILIPS',
    model: creds.model ?? '',
  });
}

const memory = new Map<string, Catalog>();
const inflight = new Map<string, Promise<Catalog>>();
const refreshed = new Set<string>();

/** The last catalog this phone saw for this TV's market, without waiting for the network. */
export function cachedCatalog(creds: TitanCreds): Catalog | null {
  const key = query(creds).toString();
  const hit = memory.get(key);
  if (hit) return hit;
  const disk = readJson<Cached>(CACHE_FILE);
  if (disk?.v !== CACHE_VERSION || disk.key !== key || !Array.isArray(disk.apps)) return null;
  const cat: Catalog = { apps: disk.apps, categories: disk.categories ?? [], fetchedAt: disk.fetchedAt };
  memory.set(key, cat);
  return cat;
}

/** Fetches the catalog (once per app session unless forced) and keeps it on the phone. */
export function refreshCatalog(creds: TitanCreds, force = false): Promise<Catalog> {
  const key = query(creds).toString();
  const done = memory.get(key);
  if (done && refreshed.has(key) && !force) return Promise.resolve(done);
  let p = inflight.get(key);
  if (!p) {
    p = fetchCatalog(creds)
      .then((cat) => {
        memory.set(key, cat);
        refreshed.add(key);
        const cached: Cached = { ...cat, v: CACHE_VERSION, key };
        writeJson(CACHE_FILE, cached);
        return cat;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return p;
}

/** Every item of a paged list. The API caps pages at 50 whatever per_page asks for. */
async function fetchPaged<T>(path: string, q: URLSearchParams): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; page <= 20; page++) {
    const pq = new URLSearchParams(q);
    pq.set('page', String(page));
    pq.set('per_page', '50');
    const res = await fetch(`${BASE}/${path}?${pq}`);
    if (!res.ok) throw new Error(`The app list didn’t load (HTTP ${res.status})`);
    const json: { collection?: T[]; pagination?: { next_page?: number | null } } = await res.json();
    const items = json.collection ?? [];
    out.push(...items);
    if (!json.pagination?.next_page || items.length === 0) break;
  }
  return out;
}

function clean(a: RawApp): CatalogApp | null {
  if (!a.code || !a.url || !a.name) return null;
  return { code: a.code, name: a.name.trim(), url: a.url.trim(), resolution: a.resolution ?? undefined, icon: a.icon ?? undefined };
}

async function fetchCatalog(creds: TitanCreds): Promise<Catalog> {
  const q = query(creds);
  const [raw, groups] = await Promise.all([fetchPaged<RawApp>('apps', q), fetchGroups(q).catch(() => [])]);
  const byCode = new Map<string, CatalogApp>();
  for (const r of raw) {
    const a = clean(r);
    if (a) byCode.set(a.code, a);
  }
  const categories: AppCategory[] = [];
  for (const g of groups) {
    const codes: string[] = [];
    for (const r of g.items) {
      const a = clean(r);
      if (!a) continue;
      if (!byCode.has(a.code)) byCode.set(a.code, a); // the lists can hold apps the A–Z list lacks
      if (!codes.includes(a.code)) codes.push(a.code);
    }
    if (codes.length) categories.push({ name: g.name, codes });
  }
  const apps = [...byCode.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  return { apps, categories, fetchedAt: Date.now() };
}

/** The rows of the TV's Apps page: Featured Apps, Video, Games… with their apps. */
async function fetchGroups(q: URLSearchParams): Promise<{ name: string; items: RawApp[] }[]> {
  type Menu = { id?: number | null; type?: string | null; kind?: string; internal_id?: string };
  const menu = await fetchPaged<Menu>('menu_items', q);
  const page = menu.find((m) => m.type === 'page' && (m.internal_id === 'apps' || m.kind === 'app_store'));
  if (!page?.id) return [];
  const rows = await fetchPaged<{ id?: number; name?: string; type?: string }>(`pages/${page.id}/items`, q);
  const lists = rows.filter((r) => r.type === 'app_list' && r.id && r.name);
  return Promise.all(
    lists.map(async (l) => ({
      name: l.name!.trim().replace(/^Featured Apps$/i, 'Featured'),
      items: await fetchPaged<RawApp>(`lists/${l.id}/items`, q).catch(() => []),
    })),
  );
}
