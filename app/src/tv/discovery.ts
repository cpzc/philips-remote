// Bonjour discovery of Philips TVs (_philipstv_s_rpc = HTTPS :1926, _philipstv_rpc = HTTP :1925).
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import Zeroconf from 'react-native-zeroconf';

export type FoundTv = { serviceName: string; ip: string; port: number };

const TYPES = ['philipstv_s_rpc', 'philipstv_rpc'] as const;

/** Scans while `active` and the app is in the foreground. */
export function useTvDiscovery(active: boolean) {
  const [found, setFound] = useState<FoundTv[]>([]);
  const [scanning, setScanning] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const scanners = useRef<Zeroconf[]>([]);

  useEffect(() => {
    if (!active) return;
    let stopped = false;

    const start = () => {
      stop();
      setScanning(true);
      scanners.current = TYPES.map((type) => {
        const z = new Zeroconf();
        z.on('resolved', (s) => {
          const ip = s.ipv4[0];
          if (!ip) return;
          // Prefer the secure service's entry for the same IP.
          setFound((prev) => {
            const others = prev.filter((p) => p.ip !== ip);
            const existing = prev.find((p) => p.ip === ip);
            if (existing && existing.port === 1926 && s.port !== 1926) return prev;
            return [...others, { serviceName: s.name, ip, port: s.port }];
          });
        });
        z.on('remove', (name) => setFound((prev) => prev.filter((p) => p.serviceName !== name)));
        z.on('error', (e) => {
          if (String(e.code) === '-65570') setPermissionDenied(true);
        });
        z.scan({ type, protocol: 'tcp', domain: 'local.' });
        return z;
      });
    };
    const stop = () => {
      scanners.current.forEach((z) => {
        z.stop();
        z.removeDeviceListeners();
      });
      scanners.current = [];
      setScanning(false);
    };

    new Zeroconf()
      .checkLocalNetworkAccess({ type: 'philipstv_s_rpc', protocol: 'tcp' })
      .then((r) => !stopped && setPermissionDenied(r === 'denied'))
      .catch(() => {});
    start();
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? start() : stop()));
    return () => {
      stopped = true;
      sub.remove();
      stop();
    };
  }, [active]);

  return { found, scanning, permissionDenied };
}
