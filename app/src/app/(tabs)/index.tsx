// Remote: the whole remote on one screen, laid out like a premium hardware remote for one hand.
//   header (glass):   TV switcher · Type · Source · Power
//   clickpad:         tap centre = OK, tap edge = arrow (hold repeats), swipe = arrows
//   keys:             Back · Home · Options · Settings
//   lower deck:       volume rocker (level meter, slide to set) · Mute / Play-Pause · channel rocker
// The light at the top is the TV's state (theme.ts › Tone).
// Landscape (compact height): held in two hands. Left thumb: volume, the six keys, channel.
// Right thumb: the clickpad, the control used most. Header and status share one row.
import { router } from 'expo-router';
import type { SFSymbol } from 'expo-symbols';
import type { ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { TvKey } from '@/tv/keys';
import { statusText, useTv } from '@/tv/store';
import { Button } from '@/ui/button';
import { Clickpad } from '@/ui/clickpad';
import { Glass, GlassButton, GlassGroup, GlassPressable } from '@/ui/glass';
import { StatusGlow, toneFor } from '@/ui/glow';
import { Icon } from '@/ui/icon';
import { Key } from '@/ui/key';
import { useLandscape, useSidePadding, useTabBarClearance } from '@/ui/layout';
import { openPairing } from '@/ui/nav';
import { ChannelRocker, VolumeRocker } from '@/ui/rocker';
import { T } from '@/ui/text';
import { color, icon, margin, space, toneColor } from '@/ui/theme';
import { VolumeHud } from '@/ui/volume-hud';

const ROW_KEYS: { key: TvKey; label: string; icon: SFSymbol }[] = [
  { key: 'Back', label: 'Back', icon: 'arrow.uturn.backward' },
  { key: 'Home', label: 'Home', icon: 'house.fill' },
  { key: 'Options', label: 'Options', icon: 'ellipsis' },
  // QuickMenu is the remote's settings button: it opens the TV's settings sidebar.
  { key: 'QuickMenu', label: 'Settings', icon: 'gearshape' },
];

export default function RemoteScreen() {
  const insets = useSafeAreaInsets();
  const bottom = useTabBarClearance();
  const { width, height } = useWindowDimensions();
  const land = useLandscape();
  const side = useSidePadding();
  const { current, status, activity, volume, sendKey, power, lastError, waking, setVolume, toggleMute } = useTv();

  // Size the clickpad to the space left once the fixed parts are placed (SE to Pro Max).
  const headerH = 44 + space.s + 20;
  const fixed = 24 + 84 + 24 + 152 + space.xxl * 2;
  const avail = height - insets.top - space.s - headerH - bottom - fixed;
  const pad = Math.round(Math.max(210, Math.min(width - margin * 2 - 32, avail, width >= 700 ? 400 : 330)));
  const rocker = { width: 64, height: Math.min(152, Math.max(128, avail - pad + 152)) };

  const deckWidth = Math.max(pad + 24, 300);
  const deckMid = deckWidth - rocker.width * 2 - 32;
  const offline = status === 'offline';
  const line = waking ? 'Waking the TV…' : lastError && status !== 'online' ? lastError : statusText(status, activity);
  const statusLine = current && (
    <View style={styles.statusRow} accessibilityLiveRegion="polite">
      <View style={[styles.dot, { backgroundColor: status === 'online' ? color.green : status === 'unpaired' ? color.amber : color.label4 }]} />
      <T v="footnote" tint="label2" numberOfLines={1} style={{ flexShrink: 1 }}>{line}</T>
      {status === 'unpaired' && <Button title="Pair Again" size="small" variant="tinted" onPress={() => openPairing(current.ip, current.serviceName)} />}
    </View>
  );

  const header = (
    <>
      <GlassPressable label={current ? `${current.name}. Choose TV` : 'Choose a TV'} onPress={() => router.navigate('/tvs')}>
        <Glass interactive style={styles.namePill}>
          <T v="headline" numberOfLines={1} style={styles.name}>{current?.name ?? 'No TV'}</T>
          <Icon name="chevron.down" size={icon.xs} color={color.label2} />
        </Glass>
      </GlassPressable>
      {land && current && <View style={{ flex: 1 }}>{statusLine}</View>}
      {current && (
        <GlassGroup style={styles.actions}>
          <GlassButton icon="keyboard" label="Type on TV" onPress={() => router.push('/type')} />
          <GlassButton icon="arrow.right.square" label="Source" onPress={() => sendKey('Source')} haptic={false} />
          <GlassButton
            icon="power"
            label={offline ? 'Turn on TV' : 'Turn off TV'}
            onPress={power}
            haptic={false}
            tint={offline ? color.accentFill : undefined}
          />
        </GlassGroup>
      )}
    </>
  );

  const mute = (size: number) => (
    <Labeled label={volume?.muted ? 'Muted' : 'Mute'} tint={volume?.muted ? color.accent : undefined}>
      <Key round height={size} label={volume?.muted ? 'Unmute' : 'Mute'} selected={!!volume?.muted} onPress={toggleMute}>
        <Icon name={volume?.muted ? 'speaker.slash.fill' : 'speaker.wave.2.fill'} size={icon.l} color={volume?.muted ? color.accent : color.label} />
      </Key>
    </Labeled>
  );
  const playPause = (size: number) => (
    <Labeled label="Play/Pause">
      <Key round height={size} label="Play or pause" onPress={() => sendKey('PlayPause')}>
        <Icon name="playpause.fill" size={icon.l} color={color.label} />
      </Key>
    </Labeled>
  );
  const rowKey = (k: (typeof ROW_KEYS)[number], size: number) => (
    <Labeled key={k.key} label={k.label}>
      <Key round height={size} label={k.label} onPress={() => sendKey(k.key)}>
        <Icon name={k.icon} size={icon.l} color={color.label} />
      </Key>
    </Labeled>
  );

  if (land) {
    // Height left for the controls under the header row and above the tab bar.
    const room = height - Math.max(insets.top, space.m) - 44 - space.m - bottom;
    const lpad = Math.round(Math.max(200, Math.min(room - space.s, 300)));
    const lrocker = { width: 64, height: Math.min(lpad, 240) };
    // Three captioned rows need ~240 pt at large text sizes; on short phones drop to the 44 pt minimum.
    const keySize = lpad < 240 ? 44 : 52;
    return (
      <View style={styles.root}>
        <StatusGlow tone={toneFor(status)} />
        <View style={[styles.header, side, { paddingTop: Math.max(insets.top, space.m) }]}>{header}</View>
        {current ? (
          <View style={[styles.landControls, side, { paddingBottom: bottom }]}>
            <View style={styles.landDeck}>
              <VolumeRocker
                {...lrocker}
                volume={volume}
                onStep={(h) => sendKey(h === 'up' ? 'VolumeUp' : 'VolumeDown')}
                onSet={setVolume}
              />
              <View style={[styles.landGrid, { height: lpad }]}>
                <View style={styles.landGridRow}>{ROW_KEYS.slice(0, 2).map((k) => rowKey(k, keySize))}</View>
                <View style={styles.landGridRow}>{ROW_KEYS.slice(2).map((k) => rowKey(k, keySize))}</View>
                <View style={styles.landGridRow}>
                  {mute(keySize)}
                  {playPause(keySize)}
                </View>
              </View>
              <ChannelRocker {...lrocker} onStep={(h) => sendKey(h === 'up' ? 'ChannelStepUp' : 'ChannelStepDown')} />
            </View>
            <Clickpad size={lpad} onKey={sendKey} light={toneColor[toneFor(status)]} />
          </View>
        ) : (
          <NoTv bottom={bottom} />
        )}
        <VolumeHud volume={volume} top={Math.max(insets.top, space.m)} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusGlow tone={toneFor(status)} />

      <View style={[styles.header, { paddingTop: insets.top + space.s, paddingHorizontal: margin }]}>{header}</View>

      {current && <View style={styles.statusRowWrap}>{statusLine}</View>}

      {current ? (
        <View style={[styles.controls, { paddingBottom: bottom }]}>
          <Clickpad size={pad} onKey={sendKey} light={toneColor[toneFor(status)]} />

          <View style={[styles.keyRow, { width: deckWidth }]}>{ROW_KEYS.map((k) => rowKey(k, 56))}</View>

          <View style={[styles.deck, { width: deckWidth }]}>
            <VolumeRocker
              {...rocker}
              volume={volume}
              onStep={(h) => sendKey(h === 'up' ? 'VolumeUp' : 'VolumeDown')}
              onSet={setVolume}
            />
            <View style={[styles.center, { height: rocker.height }]}>
              <Key width={deckMid} height={(rocker.height - 16) / 2} r={20} label={volume?.muted ? 'Unmute' : 'Mute'} selected={!!volume?.muted} onPress={toggleMute} contentStyle={styles.wide}>
                <Icon name={volume?.muted ? 'speaker.slash.fill' : 'speaker.wave.2.fill'} size={icon.m} color={volume?.muted ? color.accent : color.label} />
                <T v="subhead" style={{ fontWeight: '600', color: volume?.muted ? color.accent : color.label }}>{volume?.muted ? 'Muted' : 'Mute'}</T>
              </Key>
              <Key width={deckMid} height={(rocker.height - 16) / 2} r={20} label="Play or pause" onPress={() => sendKey('PlayPause')} contentStyle={styles.wide}>
                <Icon name="playpause.fill" size={icon.m} color={color.label} />
                <T v="subhead" style={{ fontWeight: '600' }}>Play/Pause</T>
              </Key>
            </View>
            <ChannelRocker {...rocker} onStep={(h) => sendKey(h === 'up' ? 'ChannelStepUp' : 'ChannelStepDown')} />
          </View>
        </View>
      ) : (
        <NoTv bottom={bottom} />
      )}

      <VolumeHud volume={volume} top={insets.top + space.s + 52} />
    </View>
  );
}

/** A round key with its caption under it; the caption is hidden from VoiceOver (the key has the label). */
function Labeled({ label, tint, children }: { label: string; tint?: string; children: ReactNode }) {
  return (
    <View style={styles.labeled}>
      {children}
      <T v="caption1" tint="label2" maxFontSizeMultiplier={1.2} importantForAccessibility="no" accessibilityElementsHidden style={tint ? { color: tint } : undefined}>
        {label}
      </T>
    </View>
  );
}

function NoTv({ bottom }: { bottom: number }) {
  return (
    <View style={[styles.empty, { paddingBottom: bottom }]}>
      <View style={styles.emptyTv}>
        <Icon name="tv" size={icon.xl} color={color.label2} />
      </View>
      <T v="title2" style={styles.centerText}>Set Up Your TV</T>
      <T v="subhead" tint="label2" style={[styles.centerText, { maxWidth: 300 }]}>
        Turn on your Philips TV and make sure it’s on the same Wi‑Fi as this iPhone.
      </T>
      <Button title="Find TVs" icon="magnifyingglass" onPress={() => router.navigate('/tvs')} style={{ marginTop: space.l }} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.canvas },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m },
  namePill: { flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: space.l, height: 44, borderRadius: 22, maxWidth: 188 },
  name: { flexShrink: 1 },
  actions: { flexDirection: 'row', gap: space.s },
  // Starts at the margin, on the same edge as the name pill above it.
  statusRowWrap: { paddingHorizontal: margin, marginTop: space.m },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 20 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  controls: { flex: 1, alignItems: 'center', justifyContent: 'space-evenly' },
  keyRow: { flexDirection: 'row', justifyContent: 'space-between' },
  labeled: { alignItems: 'center', gap: space.s, width: 64 },
  deck: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  center: { justifyContent: 'space-between', alignItems: 'center' },
  landControls: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  landDeck: { flexDirection: 'row', alignItems: 'center', gap: space.xxl },
  landGrid: { justifyContent: 'space-between' },
  landGridRow: { flexDirection: 'row', gap: space.l },
  wide: { flexDirection: 'row', gap: 8 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: margin, gap: space.s },
  emptyTv: {
    width: 120,
    height: 76,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: 'rgba(235,240,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.l,
  },
  centerText: { textAlign: 'center' },
});
