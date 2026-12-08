// All Apps sheet: every app in Titan's public catalog for this TV's market (catalog.ts). Recently
// opened apps on top, the TV's own categories as filters, search, an A–Z index down the side, and
// a pin on each row that puts the app on the Keys tab. The list shows at once from the copy kept
// on the phone and updates when the fresh one arrives. The TV can't say which apps are installed,
// so one that isn't gets the TV's own message.
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, TextInput, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { cachedCatalog, featured, refreshCatalog, type Catalog, type CatalogApp } from '@/tv/catalog';
import { useTv } from '@/tv/store';
import { AppLogo } from '@/ui/app-logo';
import { Button } from '@/ui/button';
import { GlassButton } from '@/ui/glass';
import { Icon } from '@/ui/icon';
import { T } from '@/ui/text';
import { color, icon, radius, space, type } from '@/ui/theme';

// Fixed heights: the A–Z index jumps by offset, which needs every item's height up front.
const ROW_H = 60;
const LETTER_H = 34;
const RECENT_H = 128;
const INDEX_SLOT = 16;
// Short lists scroll fine without letters.
const MIN_FOR_INDEX = 20;

type Item = { k: 'recent' } | { k: 'letter'; letter: string } | { k: 'app'; app: CatalogApp };

function letterOf(name: string): string {
  const c = name.normalize('NFD').replace(/[̀-ͯ]/g, '').charAt(0).toUpperCase();
  return c >= 'A' && c <= 'Z' ? c : '#';
}

export default function AppsSheet() {
  const insets = useSafeAreaInsets();
  const { current, openApp, opening, pinned, recent, togglePin } = useTv();
  const titan = current?.titan;
  const [catalog, setCatalog] = useState<Catalog | null>(() => (titan ? cachedCatalog(titan) : null));
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [headerH, setHeaderH] = useState(0);
  const list = useRef<FlatList<Item>>(null);
  // Swiping the sheet away while an app opens must not pop the screen underneath.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!titan) return;
    let alive = true;
    refreshCatalog(titan, attempt > 0).then(
      (cat) => {
        if (!alive) return;
        setCatalog(cat);
        setError(null);
      },
      // With a saved list on screen a failed refresh changes nothing; without one, say so.
      (e: Error) => alive && setError(e.message || 'The app list didn’t load'),
    );
    return () => {
      alive = false;
    };
  }, [titan, attempt]);

  const pinnedCodes = useMemo(() => new Set(pinned.map((a) => a.code)), [pinned]);
  const categories = catalog?.categories ?? [];
  const activeCategory = categories.find((c) => c.name === category) ?? null;

  const { items, offsets, letters } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const codes = activeCategory ? new Set(activeCategory.codes) : null;
    const apps = (catalog?.apps ?? []).filter((a) => (!codes || codes.has(a.code)) && (!q || a.name.toLowerCase().includes(q)));
    const out: Item[] = [];
    if (!q && !activeCategory && recent.length > 0 && catalog) out.push({ k: 'recent' });
    const grouped = !q && apps.length >= MIN_FOR_INDEX;
    const idx: { letter: string; index: number }[] = [];
    if (grouped) {
      const groups = new Map<string, CatalogApp[]>();
      for (const a of apps) {
        const l = letterOf(a.name);
        groups.set(l, [...(groups.get(l) ?? []), a]);
      }
      // A–Z, then names starting with a digit or symbol, as in Contacts.
      const order = [...groups.keys()].sort((a, b) => (a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b)));
      for (const l of order) {
        idx.push({ letter: l, index: out.length });
        out.push({ k: 'letter', letter: l });
        for (const a of groups.get(l)!) out.push({ k: 'app', app: a });
      }
    } else {
      for (const a of apps) out.push({ k: 'app', app: a });
    }
    const off: number[] = [];
    let y = 0;
    for (const it of out) {
      off.push(y);
      y += it.k === 'recent' ? RECENT_H : it.k === 'letter' ? LETTER_H : ROW_H;
    }
    return { items: out, offsets: off, letters: idx };
  }, [catalog, query, activeCategory, recent.length]);

  const open = (a: CatalogApp) => {
    if (opening) return;
    setOpenError(null);
    openApp(a).then(
      () => mounted.current && router.back(),
      (e: Error) => mounted.current && setOpenError(e.message),
    );
  };

  const jumpTo = (i: number) => {
    const target = letters[Math.max(0, Math.min(letters.length - 1, i))];
    if (!target) return;
    list.current?.scrollToOffset({ offset: offsets[target.index], animated: false });
  };

  const openingApp = opening ? (catalog?.apps.find((a) => a.code === opening) ?? recent.find((a) => a.code === opening)) : undefined;

  // The header, search and filters are the list's pinned header: in an iOS form sheet a list laid
  // out under separate views scrolled up beneath them (seen on the iPhone), so they live inside it.
  const header = (
    <View style={styles.top} onLayout={(e) => setHeaderH(e.nativeEvent.layout.height)}>
      <View style={styles.header}>
        <GlassButton icon="xmark" label="Close" onPress={() => router.back()} />
        <View style={styles.headerTitle} accessibilityLiveRegion="polite">
          {opening ? (
            <View style={styles.openingTitle}>
              <ActivityIndicator size="small" color={color.label2} />
              <T v="headline" numberOfLines={1} style={{ flexShrink: 1 }}>{`Opening ${openingApp?.name ?? 'app'}…`}</T>
            </View>
          ) : (
            <T v="headline" accessibilityRole="header">All Apps</T>
          )}
        </View>
        <View style={{ width: 44 }} />
      </View>
      <View style={styles.search}>
        <Icon name="magnifyingglass" size={icon.s} color={color.label3} />
        <TextInput
          value={query}
          onChangeText={(t) => {
            setQuery(t);
            setOpenError(null);
          }}
          autoCorrect={false}
          autoCapitalize="none"
          spellCheck={false}
          clearButtonMode="while-editing"
          keyboardAppearance="dark"
          returnKeyType="search"
          placeholder="Search apps"
          placeholderTextColor={color.label3}
          selectionColor={color.accent}
          style={styles.input}
          accessibilityLabel="Search apps"
        />
      </View>
      {categories.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips}>
          {[null, ...categories.map((c) => c.name)].map((name) => {
            const on = (activeCategory?.name ?? null) === name;
            return (
              <Pressable
                key={name ?? 'all'}
                onPress={() => {
                  Haptics.selectionAsync();
                  setCategory(name);
                  setOpenError(null);
                  list.current?.scrollToOffset({ offset: 0, animated: false });
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={[styles.chip, on && styles.chipOn]}>
                <T v="subhead" style={[styles.chipText, on && { color: '#fff' }]}>{name ?? 'All'}</T>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      {openError && (
        <View style={styles.openError} accessibilityLiveRegion="assertive">
          <Icon name="exclamationmark.triangle.fill" size={icon.xs} color={color.red} />
          <T v="footnote" style={{ color: color.red, flexShrink: 1 }}>{openError}</T>
        </View>
      )}
    </View>
  );

  const status = !catalog && error ? (
    <View style={styles.center}>
      <T v="subhead" tint="label2" style={{ textAlign: 'center' }}>{error}</T>
      <Button
        title="Try Again"
        size="medium"
        variant="tinted"
        onPress={() => {
          setError(null);
          setAttempt((n) => n + 1);
        }}
      />
    </View>
  ) : !catalog ? (
    <View style={styles.center}>
      <ActivityIndicator color={color.label2} />
    </View>
  ) : (
    <T v="subhead" tint="label2" style={{ textAlign: 'center', marginTop: space.xxl, paddingHorizontal: space.xl }}>
      {query.trim() ? `No apps match “${query.trim()}”${activeCategory ? ` in ${activeCategory.name}` : ''}` : 'No apps here'}
    </T>
  );

  const showIndex = letters.length > 1;

  const appRow = (a: CatalogApp) => {
    const isPinned = pinnedCodes.has(a.code);
    const busy = opening === a.code;
    return (
      <View style={[styles.row, showIndex && { marginRight: space.xl + space.s }, !!opening && !busy && { opacity: 0.5 }]}>
        <Pressable
          onPress={() => open(a)}
          disabled={!!opening}
          accessibilityRole="button"
          accessibilityLabel={busy ? `Opening ${a.name}` : `Open ${a.name}`}
          style={({ pressed }) => [styles.rowMain, pressed && { backgroundColor: color.surface }]}>
          <AppLogo source={featured(a.code)?.logo} uri={a.icon} name={a.name} size={40} />
          <T v="body" numberOfLines={1} style={{ flex: 1 }}>{a.name}</T>
          {busy && <ActivityIndicator size="small" color={color.label2} />}
        </Pressable>
        <Pressable
          onPress={() => togglePin(a)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={isPinned ? `Remove ${a.name} from Keys` : `Pin ${a.name} to Keys`}
          accessibilityState={{ selected: isPinned }}
          style={({ pressed }) => [styles.pin, pressed && { opacity: 0.5 }]}>
          <Icon name={isPinned ? 'pin.fill' : 'pin'} size={icon.s} color={isPinned ? color.accent : color.label3} />
        </Pressable>
      </View>
    );
  };

  const recentStrip = (
    <View style={{ height: RECENT_H }}>
      <T v="footnote" tint="label2" style={styles.section}>RECENT</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recentRow}>
        {recent.map((a) => (
          <Pressable
            key={a.code}
            onPress={() => open(a)}
            disabled={!!opening}
            accessibilityRole="button"
            accessibilityLabel={opening === a.code ? `Opening ${a.name}` : `Open ${a.name}`}
            style={({ pressed }) => [styles.recent, pressed && { opacity: 0.6 }, !!opening && opening !== a.code && { opacity: 0.5 }]}>
            <View>
              <AppLogo source={featured(a.code)?.logo} uri={a.icon} name={a.name} size={56} />
              {opening === a.code && (
                <View style={styles.recentOpening}>
                  <ActivityIndicator color="#fff" />
                </View>
              )}
            </View>
            <T v="caption1" numberOfLines={1} style={{ width: 72, textAlign: 'center' }}>{a.name}</T>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );

  return (
    <View style={styles.root}>
      <FlatList
        ref={list}
        data={items}
        keyExtractor={(it) => (it.k === 'app' ? it.app.code : it.k === 'letter' ? `letter-${it.letter}` : 'recent')}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        stickyHeaderIndices={[0]}
        ListHeaderComponent={header}
        ListEmptyComponent={status}
        getItemLayout={(_, index) => ({
          index,
          offset: headerH + (offsets[index] ?? 0),
          length: items[index]?.k === 'recent' ? RECENT_H : items[index]?.k === 'letter' ? LETTER_H : ROW_H,
        })}
        initialNumToRender={16}
        windowSize={11}
        contentContainerStyle={{ paddingBottom: insets.bottom + space.xl }}
        ListFooterComponent={
          catalog && items.some((it) => it.k === 'app') ? (
            <T v="footnote" tint="label3" style={styles.footer}>
              Tap the pin to put an app on the Keys tab. Apps that aren’t installed on the TV show a message there.
            </T>
          ) : undefined
        }
        renderItem={({ item }) =>
          item.k === 'recent' ? recentStrip : item.k === 'letter' ? (
            <View style={[styles.letter, showIndex && { marginRight: space.xl + space.s }]}>
              <T v="footnote" style={{ fontWeight: '600', color: color.label2 }}>{item.letter}</T>
            </View>
          ) : (
            appRow(item.app)
          )
        }
      />
      {showIndex && headerH > 0 && (
        <AlphaIndex letters={letters.map((l) => l.letter)} top={headerH} bottom={insets.bottom} onPick={jumpTo} />
      )}
    </View>
  );
}

/** Letters down the right edge, like Contacts: tap or drag along them to jump. */
function AlphaIndex({ letters, top, bottom, onPick }: { letters: string[]; top: number; bottom: number; onPick: (i: number) => void }) {
  const last = useRef(-1);
  // Letters shrink to fit a short sheet (landscape, small phones).
  const [room, setRoom] = useState(0);
  const slot = room ? Math.max(8, Math.min(INDEX_SLOT, Math.floor((room - space.xs * 2) / letters.length))) : INDEX_SLOT;
  const pick = (e: GestureResponderEvent) => {
    const i = Math.max(0, Math.min(letters.length - 1, Math.floor((e.nativeEvent.locationY - space.xs) / slot)));
    if (i === last.current) return;
    last.current = i;
    Haptics.selectionAsync();
    onPick(i);
  };
  return (
    <View
      pointerEvents="box-none"
      onLayout={(e) => setRoom(e.nativeEvent.layout.height)}
      style={[styles.indexWrap, { top: top + space.s, bottom: bottom + space.s }]}>
      <View
        style={styles.index}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => {
          last.current = -1;
          pick(e);
        }}
        onResponderMove={pick}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Jump to letter"
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => {
          const i = Math.max(0, Math.min(letters.length - 1, last.current + (e.nativeEvent.actionName === 'increment' ? 1 : -1)));
          last.current = i;
          onPick(i);
        }}>
        {letters.map((l) => (
          <View key={l} pointerEvents="none" style={[styles.indexSlot, { height: slot }]}>
            <T v="caption2" maxFontSizeMultiplier={1} style={[styles.indexText, slot < 13 && { fontSize: slot - 2, lineHeight: slot }]}>{l}</T>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.sheet },
  top: { backgroundColor: color.sheet, paddingBottom: space.s },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.l, paddingTop: space.xl },
  headerTitle: { flex: 1, alignItems: 'center', paddingHorizontal: space.s },
  openingTitle: { flexDirection: 'row', alignItems: 'center', gap: space.s, maxWidth: '100%' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    marginHorizontal: space.l,
    marginTop: space.l,
    paddingHorizontal: space.m,
    height: 40,
    borderRadius: radius.m,
    borderCurve: 'continuous',
    backgroundColor: color.surface,
  },
  input: { flex: 1, color: color.label, ...type.body, paddingVertical: 0 },
  chips: { gap: space.s, paddingHorizontal: space.l, paddingTop: space.m },
  chip: { height: 32, paddingHorizontal: space.m, borderRadius: 16, justifyContent: 'center', backgroundColor: color.surface },
  chipOn: { backgroundColor: color.accentFill },
  chipText: { fontWeight: '500', color: color.label },
  openError: { flexDirection: 'row', gap: space.s, alignItems: 'center', marginTop: space.m, paddingHorizontal: space.l + space.xs },
  center: { alignItems: 'center', justifyContent: 'center', gap: space.l, padding: space.xxl, marginTop: space.xxl },
  section: { fontWeight: '600', marginHorizontal: space.l + space.s, marginTop: space.m, marginBottom: space.s },
  recentRow: { gap: space.m, paddingHorizontal: space.l + space.s },
  recent: { alignItems: 'center', gap: space.xs, width: 72 },
  recentOpening: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 56 * 0.225,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  letter: { height: LETTER_H, justifyContent: 'flex-end', paddingBottom: space.xs, marginHorizontal: space.l + space.s },
  row: { height: ROW_H, flexDirection: 'row', alignItems: 'center', marginHorizontal: space.l },
  rowMain: {
    flex: 1,
    height: ROW_H - 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    paddingHorizontal: space.s,
    borderRadius: radius.m,
    borderCurve: 'continuous',
  },
  pin: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  footer: { textAlign: 'center', marginTop: space.l, marginHorizontal: space.xl },
  indexWrap: { position: 'absolute', right: 2, width: space.xl + space.xs, justifyContent: 'center' },
  index: { paddingVertical: space.xs, alignItems: 'center', userSelect: 'none' },
  indexSlot: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  indexText: { fontWeight: '600', color: color.accent, fontSize: 11, lineHeight: 13 },
});
