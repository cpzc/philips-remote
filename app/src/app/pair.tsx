// Pairing sheet: /pair/request puts a PIN on the TV (30 s); the user types it here; /pair/grant.
// Then a second PIN for app access (Titan OS MQTT, titan.ts: 60 s), which unlocks Disney+, Stremio,
// HDMI switching and the Wi-Fi wake toggle. TVs without the Titan channel skip it silently; it can
// be skipped ("Not Now") and opened alone later with ?titan=1.
// Presentation: a TV that glows while it shows the PIN, four PIN cells that shake on a wrong PIN,
// a determinate countdown bar, and a number pad built from the same keys as the remote.
// Landscape: PIN and status on the leading side, the number pad on the trailing side.
import { router, useLocalSearchParams } from 'expo-router';
import * as Crypto from 'expo-crypto';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { probeSystem, type TvSystem } from '@/tv/client';
import { grantPairing, requestPairing, type PairSession } from '@/tv/pairing';
import { useTv } from '@/tv/store';
import { DEFAULT_HDMI_INPUTS, finishTitanPairing, startTitanPairing, titanAvailable, TitanError, type TitanPairing } from '@/tv/titan';
import { Button } from '@/ui/button';
import { GlassButton } from '@/ui/glass';
import { Icon } from '@/ui/icon';
import { Key } from '@/ui/key';
import { useLandscape, useSidePadding } from '@/ui/layout';
import { T } from '@/ui/text';
import { color, icon, material, radius, space, toneColor } from '@/ui/theme';

type Phase = 'connecting' | 'pin' | 'granting' | 'error';
type Stage = 'jointspace' | 'titan';
const PIN_LENGTH = 4;

async function connect(ip: string, known: TvSystem | null): Promise<{ sys: TvSystem; session: PairSession }> {
  const sys = known ?? (await probeSystem(ip));
  return { sys, session: await requestPairing(ip, sys.api_version?.Major ?? 6) };
}

export default function PairSheet() {
  const { ip, serviceName, titan: titanOnly } = useLocalSearchParams<{ ip: string; serviceName?: string; titan?: string }>();
  const { tvs, addTv, updateTv } = useTv();
  const [stage, setStage] = useState<Stage>(titanOnly === '1' ? 'titan' : 'jointspace');
  const [phase, setPhase] = useState<Phase>('connecting');
  const [titanPairing, setTitanPairing] = useState<TitanPairing | null>(null);
  const titanRef = useRef<TitanPairing | null>(null);
  const tvIdRef = useRef<string | null>(tvs.find((t) => t.ip === ip)?.id ?? null);
  const [system, setSystem] = useState<TvSystem | null>(null);
  const [session, setSession] = useState<PairSession | null>(null);
  const [pin, setPin] = useState('');
  const [remaining, setRemaining] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  const reduce = useReducedMotion();
  const land = useLandscape();
  const side = useSidePadding();
  const jolt = useSharedValue(0);
  const shake = useCallback(() => {
    if (reduce) return;
    jolt.set(withSequence(...[10, -9, 7, -5, 3, 0].map((x) => withTiming(x, { duration: 55 }))));
  }, [reduce, jolt]);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: jolt.value }] }));

  const apiVersion = system?.api_version?.Major ?? 6;
  const saved = tvs.find((t) => t.ip === ip);
  const title = system?.name ?? saved?.name ?? serviceName?.replace(/\s*\(\d+\)$/, '') ?? ip;

  const closeTitan = () => {
    titanRef.current?.session.close();
    titanRef.current = null;
  };

  // Second step. `optional`: coming straight from the first PIN, so a TV without the channel just finishes.
  const runTitan = useCallback((optional: boolean) => {
    closeTitan();
    startTitanPairing(ip).then(
      (p) => {
        if (!alive.current) {
          p.session.close();
          return;
        }
        titanRef.current = p;
        setTitanPairing(p);
        setRemaining(p.timeoutSec);
        setPhase('pin');
      },
      (e: TitanError) => {
        if (!alive.current) return;
        if (optional && e.kind !== 'tv') {
          router.dismissTo('/');
          return;
        }
        setError(e.message || 'Couldn’t reach the TV');
        setPhase('error');
      },
    );
  }, [ip]);

  // Network work stays pure; state is only set in the promise callbacks below.
  const run = useCallback(() => {
    connect(ip, system).then(
      ({ sys, session: s }) => {
        if (!alive.current) return;
        setSystem(sys);
        setSession(s);
        setRemaining(s.timeoutSec);
        setPhase('pin');
      },
      (e: Error) => {
        if (!alive.current) return;
        setError(e.message || 'Couldn’t reach the TV');
        setPhase('error');
      },
    );
  }, [ip, system]);

  const start = () => {
    setPhase('connecting');
    setError(null);
    setPin('');
    if (stage === 'titan') runTitan(false);
    else run();
  };

  useEffect(() => {
    alive.current = true;
    if (titanOnly === '1') runTitan(false);
    else run();
    return () => {
      alive.current = false;
      closeTitan();
    };
    // Start once when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase !== 'pin') return;
    const t = setInterval(() => setRemaining((r) => Math.max(0, r - 1)), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const submit = useCallback(
    async (code: string) => {
      if (!session) return;
      setPhase('granting');
      try {
        const creds = await grantPairing(ip, session, code, apiVersion);
        const existing = tvs.find((t) => t.ip === ip);
        const id = existing?.id ?? Crypto.randomUUID();
        tvIdRef.current = id;
        await addTv({
          ...existing,
          id,
          name: existing?.name ?? title,
          model: (system?.model as string | undefined) ?? system?.name,
          ip,
          apiVersion,
          mac: existing?.mac,
          wakeWithIphone: existing?.wakeWithIphone ?? true,
          serviceName: serviceName ?? existing?.serviceName,
          creds,
        });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        // Already paired for apps, or a build without the module: done.
        if (existing?.titan || !titanAvailable()) {
          router.dismissTo('/');
          return;
        }
        setStage('titan');
        setPin('');
        setPhase('connecting');
        runTitan(true);
      } catch (e) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        shake();
        setError((e as Error).message);
        setPhase('error');
      }
    },
    [session, ip, apiVersion, tvs, addTv, title, system, serviceName, shake, runTitan],
  );

  const submitTitan = useCallback(
    async (code: string) => {
      const p = titanRef.current;
      const id = tvIdRef.current;
      if (!p || !id) return;
      setPhase('granting');
      titanRef.current = null; // finishTitanPairing closes the session
      try {
        const titan = await finishTitanPairing(ip, p, code);
        const tv = tvs.find((t) => t.id === id);
        await updateTv(id, { titan, hdmiInputs: tv?.hdmiInputs ?? DEFAULT_HDMI_INPUTS });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        router.dismissTo('/');
      } catch (e) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        shake();
        setError((e as Error).message);
        setPhase('error');
      }
    },
    [ip, tvs, updateTv, shake],
  );

  const press = (d: string) => {
    if (phase !== 'pin') return;
    Haptics.selectionAsync();
    const next = d === 'del' ? pin.slice(0, -1) : (pin + d).slice(0, PIN_LENGTH);
    setPin(next);
    if (next.length === PIN_LENGTH) (stage === 'titan' ? submitTitan : submit)(next);
  };

  const waiting = phase === 'connecting' || phase === 'granting';
  const total = stage === 'titan' ? (titanPairing?.timeoutSec ?? 60) : (session?.timeoutSec ?? 30);
  const live = toneColor.live;

  return (
    <View style={styles.root}>
      <View style={[styles.header, land && side]}>
        <GlassButton icon="xmark" label="Close" onPress={() => router.back()} />
        <T v="headline" numberOfLines={1} style={styles.headerTitle}>{title}</T>
        <View style={{ width: 44 }} />
      </View>

      <View style={[{ flex: 1 }, land && [styles.split, side]]}>
      <View style={[styles.body, land && styles.bodyLand]}>
        {!land && (
        <View style={styles.tv}>
          <View style={[styles.tvScreen, phase === 'pin' && { backgroundImage: `radial-gradient(90% 110% at 50% 0%, ${live}88 0%, ${live}00 75%)` }]}>
            {waiting ? <ActivityIndicator color={color.label2} /> : <T v="headline" style={styles.tvPin}>{phase === 'error' ? '– – – –' : '• • • •'}</T>}
          </View>
        </View>
        )}
        <T v="title2" style={styles.center}>{phase === 'connecting' ? 'Connecting to Your TV' : stage === 'titan' ? 'Enter the Code for Apps' : 'Enter the PIN on Your TV'}</T>
        <T v="subhead" tint="label2" style={[styles.center, { maxWidth: 300 }]}>
          {stage === 'titan'
            ? 'One more code from the TV. It lets this iPhone open apps like Disney+ and Stremio and switch HDMI inputs.'
            : 'You only do this once. After that, this iPhone controls the TV right away.'}
        </T>

        <Animated.View style={[styles.cells, shakeStyle]} accessible accessibilityLabel={`PIN, ${pin.length} of ${PIN_LENGTH} digits entered`}>
          {Array.from({ length: PIN_LENGTH }, (_, i) => {
            const active = phase === 'pin' && i === pin.length;
            const filled = i < pin.length;
            return (
              <View key={i} style={[styles.cell, active && styles.cellActive, phase === 'error' && styles.cellError]}>
                <T v="pin">{pin[i] ?? ''}</T>
                {active && <View style={styles.caret} />}
                {!filled && !active && <View style={styles.cellDot} />}
              </View>
            );
          })}
        </Animated.View>

        <View style={styles.statusLine}>
          {phase === 'pin' && (
            <View style={{ alignItems: 'center', gap: 8 }}>
              <View style={styles.bar} accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: remaining }}>
                <View style={[styles.barFill, { width: `${(remaining / Math.max(1, total)) * 100}%`, backgroundColor: remaining > 8 ? color.accent : color.amber }]} />
              </View>
              <T v="footnote" tint="label2">{remaining > 0 ? `PIN expires in ${remaining} s` : 'The PIN has expired'}</T>
            </View>
          )}
          {phase === 'granting' && <T v="footnote" tint="label2">Checking PIN…</T>}
          {phase === 'error' && (
            <View style={styles.errorRow}>
              <Icon name="exclamationmark.triangle.fill" size={icon.xs} color={color.red} />
              <T v="footnote" style={{ color: color.red, textAlign: 'center', flexShrink: 1 }}>{error}</T>
            </View>
          )}
        </View>
        {(phase === 'pin' || phase === 'error') && <Button title="Show a New PIN" variant={phase === 'error' ? 'tinted' : 'plain'} size="medium" onPress={start} />}
        {stage === 'titan' && titanOnly !== '1' && <Button title="Not Now" variant="plain" size="medium" onPress={() => router.dismissTo('/')} />}
      </View>

      <View style={[styles.pad, land && styles.padLand]}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((d, i) =>
          d === '' ? (
            <View key={i} style={styles.padSlot} />
          ) : (
            <View key={i} style={styles.padSlot}>
              <Key height={52} width="100%" r={radius.m} label={d === 'del' ? 'Delete' : d} onPress={() => press(d)} disabled={phase !== 'pin'}>
                {d === 'del' ? <Icon name="delete.left" size={icon.l} color={color.label} /> : <T v="digit" maxFontSizeMultiplier={1.2}>{d}</T>}
              </Key>
            </View>
          ),
        )}
      </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.sheet },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.l, paddingTop: space.xl },
  headerTitle: { flex: 1, textAlign: 'center' },
  body: { flex: 1, alignItems: 'center', paddingHorizontal: space.xxxl, paddingTop: space.l, gap: space.s },
  split: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.xxl },
  bodyLand: { flex: 1, paddingHorizontal: 0, paddingTop: 0, justifyContent: 'center' },
  padLand: { width: 300, paddingHorizontal: 0, paddingTop: 0, paddingBottom: space.l },
  center: { textAlign: 'center' },
  tv: { width: 168, borderRadius: radius.key, backgroundColor: '#020304', padding: space.xs, marginBottom: space.m, boxShadow: '0 0 0 1px rgba(255,255,255,0.08)' },
  tvScreen: { aspectRatio: 16 / 9, borderRadius: radius.key - space.xs, backgroundColor: '#06080D', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  tvPin: { color: '#FFFFFF', letterSpacing: 4 },
  cells: { flexDirection: 'row', gap: space.m, marginTop: space.l },
  cell: { width: 56, height: 64, borderRadius: radius.m, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center', ...material.well },
  cellActive: { boxShadow: `inset 0 2px 8px rgba(0,0,0,0.6), 0 0 0 2px ${color.accent}` },
  cellError: { boxShadow: `inset 0 2px 8px rgba(0,0,0,0.6), 0 0 0 1.5px ${color.red}` },
  cellDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: color.label4 },
  caret: { position: 'absolute', width: 2, height: 28, borderRadius: 1, backgroundColor: color.accent },
  statusLine: { minHeight: 44, justifyContent: 'center', marginTop: space.s },
  bar: { width: 180, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.10)', overflow: 'hidden' },
  barFill: { height: 4, borderRadius: 2 },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: space.l },
  pad: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: space.m, paddingTop: space.m, paddingBottom: 40, rowGap: space.s },
  padSlot: { width: '33.333%', paddingHorizontal: space.xs },
});
