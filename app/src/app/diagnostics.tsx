// Diagnostics for the dev build: proves the TvHttp native module (HTTPS :1926 to the TV's
// self-signed cert), Bonjour discovery and the Local Network permission work on a real iPhone.
// Sends no credentials: it only reads /6/system and checks /6/audio/volume answers 401 Digest.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Zeroconf, { type Service } from 'react-native-zeroconf';

import { TvHttp } from '@/../modules/tv-http';
import { Button } from '@/ui/button';
import { GlassButton } from '@/ui/glass';
import { Icon } from '@/ui/icon';
import { T } from '@/ui/text';
import { color, icon, radius, space, type } from '@/ui/theme';

type Line = { ok: boolean | null; text: string };

const DEFAULT_TV_IP = '192.168.1.50';

export default function Diagnostics() {
  const insets = useSafeAreaInsets();
  const [ip, setIp] = useState(DEFAULT_TV_IP);
  const [lines, setLines] = useState<Line[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [busy, setBusy] = useState(false);
  const zc = useRef<Zeroconf | null>(null);

  const log = useCallback((ok: boolean | null, text: string) => {
    setLines((l) => [...l, { ok, text }]);
  }, []);

  useEffect(() => {
    const z = new Zeroconf();
    zc.current = z;
    z.on('resolved', (s) => {
      setServices((prev) => [...prev.filter((p) => p.name !== s.name), s]);
      if (s.ipv4[0]) setIp(s.ipv4[0]);
    });
    z.on('error', (e) => log(false, `Bonjour error ${e.domain} ${String(e.code)}: ${e.message}`));
    return () => {
      z.stop();
      z.removeDeviceListeners();
    };
  }, [log]);

  const runPermission = async () => {
    try {
      const r = await zc.current!.checkLocalNetworkAccess({ type: 'philipstv_s_rpc', protocol: 'tcp' });
      log(r === 'granted', `Local Network permission: ${r}`);
    } catch (e) {
      log(false, `Local Network check failed: ${(e as Error).message}`);
    }
  };

  const runBonjour = () =>
    new Promise<void>((resolve) => {
      setServices([]);
      log(null, 'Bonjour: scanning _philipstv_s_rpc._tcp for 8 s…');
      zc.current!.scan({ type: 'philipstv_s_rpc', protocol: 'tcp', domain: 'local.' });
      setTimeout(() => {
        zc.current!.stop();
        const found = Object.values(zc.current!.getServices());
        log(found.length > 0, `Bonjour: ${found.length} TV(s) — ${found.map((s) => `${s.name} ${s.ipv4[0] ?? '?'}:${s.port}`).join(', ') || 'none'}`);
        resolve();
      }, 8000);
    });

  const runHttps = async (target: string) => {
    try {
      const r = await TvHttp.request(`https://${target}:1926/6/system`, 'GET', { Accept: 'application/json' }, null, 8);
      if (r.status === 200) {
        const sys = JSON.parse(r.body);
        log(true, `HTTPS /6/system: 200 — ${sys.name ?? '?'}, API ${sys.api_version?.Major}.${sys.api_version?.Minor}, os ${sys.featuring?.systemfeatures?.os_type ?? '?'}`);
      } else {
        log(false, `HTTPS /6/system: HTTP ${r.status}`);
      }
    } catch (e) {
      log(false, `HTTPS /6/system failed: ${(e as Error).message}`);
    }
    try {
      const r = await TvHttp.request(`https://${target}:1926/6/audio/volume`, 'GET', {}, null, 8);
      const challenge = r.headers['www-authenticate'] ?? '';
      log(r.status === 401 && /^Digest/i.test(challenge), `HTTPS /6/audio/volume unauthenticated: ${r.status} ${challenge ? '(Digest challenge received)' : ''}`);
    } catch (e) {
      log(false, `HTTPS /6/audio/volume failed: ${(e as Error).message}`);
    }
  };

  // The module must still reject untrusted certs on public hosts.
  const runNegative = async () => {
    try {
      const r = await TvHttp.request('https://self-signed.badssl.com/', 'GET', {}, null, 8);
      log(false, `Public self-signed host was ACCEPTED (HTTP ${r.status}) — trust check is too loose`);
    } catch (e) {
      log(true, `Public self-signed host rejected as expected (${(e as Error).message})`);
    }
  };

  const runAll = async () => {
    setBusy(true);
    setLines([]);
    await runPermission();
    await runBonjour();
    await runHttps(ip.trim());
    await runNegative();
    setBusy(false);
  };

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, space.l), paddingLeft: Math.max(insets.left, space.l), paddingRight: Math.max(insets.right, space.l) }]}>
        <GlassButton icon="xmark" label="Close" onPress={() => router.back()} />
        <T v="headline">Diagnostics</T>
        <View style={{ width: 44 }} />
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xxl, paddingLeft: Math.max(insets.left, space.xl), paddingRight: Math.max(insets.right, space.xl) }]}>
        <T v="footnote" tint="label2" style={styles.label}>TV IP address (filled in from Bonjour when found)</T>
        <TextInput
          value={ip}
          onChangeText={setIp}
          style={styles.input}
          autoCapitalize="none"
          keyboardType="numbers-and-punctuation"
          keyboardAppearance="dark"
          selectionColor={color.accent}
          accessibilityLabel="TV IP address"
        />
        <Button title={busy ? 'Running…' : 'Run All Tests'} busy={busy} onPress={runAll} />
        {lines.length > 0 && (
          <View style={styles.results}>
            {lines.map((l, i) => (
              <View key={i} style={[styles.line, i > 0 && styles.lineSep]}>
                <Icon
                  name={l.ok === null ? 'circle.dotted' : l.ok ? 'checkmark.circle.fill' : 'xmark.octagon.fill'}
                  size={icon.m}
                  color={l.ok === null ? color.label3 : l.ok ? color.green : color.red}
                />
                <T v="subhead" selectable style={{ flex: 1 }}>{l.text}</T>
              </View>
            ))}
          </View>
        )}
        {services.length > 0 && (
          <T v="footnote" tint="label2" style={styles.label}>Resolved: {services.map((s) => `${s.name} (${s.host})`).join(', ')}</T>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.sheet },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.l, paddingBottom: space.s },
  content: { padding: space.xl, gap: space.m },
  label: { paddingHorizontal: space.xs },
  input: { ...type.body, color: color.label, backgroundColor: color.surfaceRaised, borderRadius: radius.m, paddingHorizontal: space.l, height: 48 },
  results: { backgroundColor: color.surface, borderRadius: radius.xl, borderCurve: 'continuous', paddingHorizontal: space.l, marginTop: space.s },
  line: { flexDirection: 'row', gap: space.m, paddingVertical: space.m, alignItems: 'flex-start' },
  lineSep: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.separator },
});
