// Keys: everything that doesn't belong on the remote's face, ordered by how often it's used:
// streaming apps (DIAL), number pad, playback, TV functions, colour keys.
// Landscape: two columns, apps and numbers on the leading side, the rest on the trailing side.
import type { SFSymbol } from 'expo-symbols';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { StreamingApp } from '@/tv/dial';
import type { TvKey } from '@/tv/keys';
import { useTv } from '@/tv/store';
import { AppLogo } from '@/ui/app-logo';
import { Icon } from '@/ui/icon';
import { Key, PressScale } from '@/ui/key';
import { useWide, useSidePadding, useTabBarClearance } from '@/ui/layout';
import { ScrollEdge } from '@/ui/scroll-edge';
import { T } from '@/ui/text';
import { color, icon, margin, radius, space } from '@/ui/theme';

// Streaming apps open through DIAL (tv/dial.ts); the TV has no key for them that works.
const APPS: { app: StreamingApp; label: string }[] = [
  { app: 'Netflix', label: 'Netflix' },
  { app: 'YouTube', label: 'YouTube' },
  { app: 'PrimeVideo', label: 'Prime Video' },
];

// All confirmed on the 40PFS6000 by pressing them. QuickMenu = the remote's settings button.
const TV_KEYS: { key: TvKey; label: string; icon: SFSymbol }[] = [
  { key: 'Source', label: 'Source', icon: 'arrow.right.square' },
  { key: 'TvGuide', label: 'Guide', icon: 'list.bullet.rectangle' },
  { key: 'QuickMenu', label: 'Settings', icon: 'gearshape' },
  { key: 'Find', label: 'Search', icon: 'magnifyingglass' },
  { key: 'Subtitle', label: 'Subtitles', icon: 'captions.bubble' },
  { key: 'Teletext', label: 'Teletext', icon: 'doc.plaintext' },
];

const COLOURS: { key: TvKey; label: string; dot: string }[] = [
  { key: 'RedColour', label: 'Red', dot: color.keyRed },
  { key: 'GreenColour', label: 'Green', dot: color.keyGreen },
  { key: 'YellowColour', label: 'Yellow', dot: color.keyYellow },
  { key: 'BlueColour', label: 'Blue', dot: color.keyBlue },
];

const PLAYBACK: { key: TvKey; label: string; icon: SFSymbol }[] = [
  { key: 'Rewind', label: 'Rewind', icon: 'backward.fill' },
  { key: 'Play', label: 'Play', icon: 'play.fill' },
  { key: 'Pause', label: 'Pause', icon: 'pause.fill' },
  { key: 'Stop', label: 'Stop', icon: 'stop.fill' },
  { key: 'FastForward', label: 'Fast forward', icon: 'forward.fill' },
];

const GAP = 12;
const COLUMN_GAP = 32;
// Keeps keys hand-sized on iPad; the two columns centre in the extra width.
const MAX_COLUMN = 440;

export default function KeysScreen() {
  const insets = useSafeAreaInsets();
  const bottom = useTabBarClearance();
  const { width } = useWindowDimensions();
  const { sendKey, openApp, lastError } = useTv();
  const land = useWide();
  const side = useSidePadding();
  // Width of one column: the whole content in portrait, half of it (less the gutter) in landscape.
  const column = land
    ? Math.min(MAX_COLUMN, Math.floor((width - side.paddingLeft - side.paddingRight - COLUMN_GAP) / 2))
    : Math.min(width, 500) - margin * 2;
  const col3 = Math.floor((column - GAP * 2) / 3);
  const col4 = Math.floor((column - GAP * 3) / 4);

  const lead = (
    <>
      <Heading first={land}>Apps</Heading>
        <View style={styles.row}>
          {APPS.map((a) => (
            <PressScale key={a.app} label={`Open ${a.label}`} onPress={() => openApp(a.app)} style={[styles.app, { width: col3 }]}>
              <AppLogo app={a.app} size={56} />
              <T v="footnote" numberOfLines={1} style={styles.appLabel}>{a.label}</T>
            </PressScale>
          ))}
        </View>
        {lastError && (
          <View style={styles.error}>
            <Icon name="exclamationmark.triangle.fill" size={icon.xs} color={color.red} />
            <T v="footnote" style={{ color: color.red, flexShrink: 1 }}>{lastError}</T>
          </View>
        )}

        <Heading>Numbers</Heading>
        <View style={styles.grid}>
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
            <Key key={n} width={col3} height={56} r={radius.key} label={String(n)} onPress={() => sendKey(`Digit${n}` as TvKey)}>
              <T v="digit" maxFontSizeMultiplier={1.2}>{n}</T>
            </Key>
          ))}
          <Key width={col3} height={56} r={radius.key} label="Info" onPress={() => sendKey('Info')}>
            <Icon name="info.circle" size={icon.l} color={color.label2} />
          </Key>
          <Key width={col3} height={56} r={radius.key} label="0" onPress={() => sendKey('Digit0')}>
            <T v="digit" maxFontSizeMultiplier={1.2}>0</T>
          </Key>
          <Key width={col3} height={56} r={radius.key} label="Watch TV" onPress={() => sendKey('WatchTV')}>
            <Icon name="tv" size={icon.l} color={color.label2} />
          </Key>
        </View>

    </>
  );
  const trail = (
    <>
        <Heading first={land}>Playback</Heading>
        <View style={styles.transport}>
          {PLAYBACK.map((p) => (
            <Key key={p.key} round height={p.key === 'Play' ? 60 : 52} raised={p.key === 'Play'} label={p.label} onPress={() => sendKey(p.key)}>
              <Icon name={p.icon} size={p.key === 'Play' ? icon.l : icon.m} color={color.label} />
            </Key>
          ))}
        </View>

        <Heading>TV</Heading>
        <View style={styles.grid}>
          {TV_KEYS.map((k) => (
            <Key key={k.key} width={col3} height={76} r={radius.key} label={k.label} onPress={() => sendKey(k.key)} contentStyle={styles.tile}>
              <Icon name={k.icon} size={icon.l} color={color.label} />
              <T v="footnote" numberOfLines={1} style={{ fontWeight: '500' }}>{k.label}</T>
            </Key>
          ))}
        </View>

        <Heading>Colour Keys</Heading>
        <View style={styles.row}>
          {COLOURS.map((c) => (
            <Key key={c.key} width={col4} height={48} r={radius.key} label={`${c.label} key`} onPress={() => sendKey(c.key)} contentStyle={styles.colour}>
              <View style={[styles.colourBar, { backgroundColor: c.dot }]} />
              <T v="footnote" style={{ fontWeight: '500' }}>{c.label}</T>
            </Key>
          ))}
        </View>
    </>
  );

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={[
          land ? [styles.contentLand, side] : styles.content,
          { paddingTop: Math.max(insets.top, space.m) + space.l, paddingBottom: bottom + space.l },
        ]}>
        <T v="largeTitle" accessibilityRole="header">Keys</T>
        {land ? (
          <View style={styles.columns}>
            <View style={{ width: column }}>{lead}</View>
            <View style={{ width: column }}>{trail}</View>
          </View>
        ) : (
          <>
            {lead}
            {trail}
          </>
        )}
      </ScrollView>
      <ScrollEdge />
    </View>
  );
}

function Heading({ children, first }: { children: string; first?: boolean }) {
  return (
    <T v="headline" accessibilityRole="header" style={[styles.heading, first && { marginTop: space.xl }]}>
      {children}
    </T>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.canvas },
  content: { paddingHorizontal: margin, alignSelf: 'center', width: '100%', maxWidth: 500 },
  contentLand: { width: '100%', maxWidth: MAX_COLUMN * 2 + COLUMN_GAP + 124, alignSelf: 'center' },
  columns: { flexDirection: 'row', gap: COLUMN_GAP, alignItems: 'flex-start' },
  heading: { marginTop: space.xxxl, marginBottom: space.m },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  app: {
    backgroundColor: color.surface,
    borderRadius: radius.l,
    borderCurve: 'continuous',
    alignItems: 'center',
    paddingVertical: space.l,
    gap: space.s,
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06)',
  },
  appLabel: { fontWeight: '500' },
  error: { flexDirection: 'row', gap: space.s, alignItems: 'center', marginTop: space.m, paddingHorizontal: space.xs },
  transport: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: space.xs },
  tile: { gap: space.s },
  colour: { flexDirection: 'row', gap: space.s },
  colourBar: { width: 4, height: 16, borderRadius: 2 },
});
