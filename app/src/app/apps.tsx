// All Apps sheet: every app in Titan's public catalog for this TV's market (catalog.ts), A–Z with
// search. The TV can't say which ones are installed, so an app that isn't gets the TV's own message.
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { loadCatalog, type CatalogApp } from '@/tv/catalog';
import { useTv } from '@/tv/store';
import { AppLogo } from '@/ui/app-logo';
import { Button } from '@/ui/button';
import { GlassButton } from '@/ui/glass';
import { Icon } from '@/ui/icon';
import { T } from '@/ui/text';
import { color, icon, radius, space, type } from '@/ui/theme';

export default function AppsSheet() {
  const insets = useSafeAreaInsets();
  const { current, openApp } = useTv();
  const [apps, setApps] = useState<CatalogApp[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [attempt, setAttempt] = useState(0);
  const titan = current?.titan;

  useEffect(() => {
    if (!titan) return;
    let alive = true;
    loadCatalog(titan).then(
      (list) => alive && setApps(list),
      (e: Error) => alive && setError(e.message || 'The app list didn’t load'),
    );
    return () => {
      alive = false;
    };
  }, [titan, attempt]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q && apps ? apps.filter((a) => a.name.toLowerCase().includes(q)) : apps;
  }, [apps, query]);

  const open = (a: CatalogApp) => {
    openApp(a);
    router.back();
  };

  // The header and search are the list's pinned header: in an iOS form sheet a list laid out under
  // separate views scrolled up beneath them (seen on the iPhone), so they live inside it.
  const header = (
    <View style={styles.top}>
      <View style={styles.header}>
        <GlassButton icon="xmark" label="Close" onPress={() => router.back()} />
        <T v="headline" style={styles.headerTitle}>All Apps</T>
        <View style={{ width: 44 }} />
      </View>
      <View style={styles.search}>
        <Icon name="magnifyingglass" size={icon.s} color={color.label3} />
        <TextInput
          value={query}
          onChangeText={setQuery}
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
    </View>
  );

  const status = error ? (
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
  ) : !shown ? (
    <View style={styles.center}>
      <ActivityIndicator color={color.label2} />
    </View>
  ) : (
    <T v="subhead" tint="label2" style={{ textAlign: 'center', marginTop: space.xxl }}>No apps match “{query.trim()}”</T>
  );

  return (
    <View style={styles.root}>
      <FlatList
        data={shown ?? []}
        keyExtractor={(a) => a.code}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        stickyHeaderIndices={[0]}
        ListHeaderComponent={header}
        ListEmptyComponent={status}
        contentContainerStyle={{ paddingBottom: insets.bottom + space.xl }}
        ListFooterComponent={
          shown && shown.length > 0 ? (
            <T v="footnote" tint="label3" style={{ textAlign: 'center', marginTop: space.l }}>
              Apps that aren’t installed on the TV show a message there.
            </T>
          ) : undefined
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => open(item)}
            accessibilityRole="button"
            accessibilityLabel={`Open ${item.name}`}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: color.surface }]}>
            <AppLogo uri={item.icon} name={item.name} size={40} />
            <T v="body" numberOfLines={1} style={{ flex: 1 }}>{item.name}</T>
            <Icon name="arrow.up.forward.app" size={icon.s} color={color.label3} />
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.sheet },
  top: { backgroundColor: color.sheet, paddingBottom: space.s },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.l, paddingTop: space.xl },
  headerTitle: { flex: 1, textAlign: 'center' },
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
  center: { alignItems: 'center', justifyContent: 'center', gap: space.l, padding: space.xxl, marginTop: space.xxl },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s, paddingHorizontal: space.s, marginHorizontal: space.l, borderRadius: radius.m, borderCurve: 'continuous' },
});
