// TVs: the current TV as a lit "screen", other saved TVs, TVs found on the Wi-Fi, and settings
// for the current TV. Saved/discovered logic is unchanged; the presentation is new.
// Landscape: the lit TV stays put on the leading side; the lists scroll on the trailing side.
import { router } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, Alert, Linking, ScrollView, StyleSheet, Switch, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HardwareVolume } from '@/../modules/hardware-volume';
import { useTvDiscovery, type FoundTv } from '@/tv/discovery';
import type { SavedTv } from '@/tv/storage';
import { useTv, type TvStatus } from '@/tv/store';
import { DEFAULT_HDMI_INPUTS, titanAvailable } from '@/tv/titan';
import { Button } from '@/ui/button';
import { GlassButton } from '@/ui/glass';
import { toneFor } from '@/ui/glow';
import { Icon } from '@/ui/icon';
import { useWide, useSidePadding, useTabBarClearance } from '@/ui/layout';
import { Group, Row, Section } from '@/ui/list';
import { openAppAccessPairing, openPairing } from '@/ui/nav';
import { ScrollEdge } from '@/ui/scroll-edge';
import { T } from '@/ui/text';
import { color, icon, margin, radius, space, toneColor } from '@/ui/theme';

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;

export default function TvsScreen() {
  const insets = useSafeAreaInsets();
  const bottom = useTabBarClearance();
  const { tvs, current, status, activity, titanReady, selectTv, updateTv, forgetTv, power, setWakeOnWifi } = useTv();
  const { found, permissionDenied } = useTvDiscovery(true);
  const land = useWide();
  const side = useSidePadding();
  const { height } = useWindowDimensions();

  // Follow a saved TV to its new IP when Bonjour sees it under the same name.
  useEffect(() => {
    for (const f of found) {
      const tv = tvs.find((t) => t.serviceName && t.serviceName === f.serviceName && t.ip !== f.ip);
      if (tv) updateTv(tv.id, { ip: f.ip });
    }
  }, [found, tvs, updateTv]);

  const unpaired = found.filter((f) => !tvs.some((t) => t.ip === f.ip || (t.serviceName && t.serviceName === f.serviceName)));
  const others = tvs.filter((t) => t.id !== current?.id);
  const seen = (tv: SavedTv) => found.some((f) => f.ip === tv.ip);

  const addByIp = () =>
    Alert.prompt(
      'Add a TV',
      'Enter the TV’s IP address. You can find it on the TV under Settings › Network.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Pair',
          onPress: (ip?: string) => {
            const v = (ip ?? '').trim();
            if (IPV4.test(v)) openPairing(v);
            else Alert.alert('That doesn’t look like an IP address', 'Use the form 192.168.1.20.');
          },
        },
      ],
      'plain-text',
      '',
      'numbers-and-punctuation',
    );

  const searchNote = permissionDenied ? (
    <T v="footnote" tint="label2">
      Local Network access is off, so TVs can’t be found.{' '}
      <T v="footnote" tint="accent" onPress={() => Linking.openSettings()} accessibilityRole="link">Turn it on in Settings</T>, or add a TV by its IP address.
    </T>
  ) : (
    <View style={styles.searching}>
      <ActivityIndicator size="small" color={color.label3} />
      <T v="footnote" tint="label2" style={{ flex: 1 }}>Looking for TVs on this Wi‑Fi…</T>
    </View>
  );

  const heading = (
    <>
        <View style={styles.titleRow}>
          <T v="largeTitle" accessibilityRole="header">TVs</T>
          <GlassButton icon="plus" label="Add a TV by IP address" onPress={addByIp} />
        </View>

        {current ? (
          <Hero
            tv={current}
            status={status}
            activity={activity}
            onWake={power}
            onPair={() => openPairing(current.ip, current.serviceName)}
          />
        ) : (
          <View style={styles.emptyCard}>
            <Icon name="tv" size={icon.xl} color={color.label3} />
            <T v="headline" style={{ textAlign: 'center' }}>No TVs Yet</T>
            <T v="subhead" tint="label2" style={{ textAlign: 'center' }}>
              TVs that are on and on the same Wi‑Fi show up below. Tap one to pair.
            </T>
            <Button title="Add by IP Address" variant="gray" size="medium" onPress={addByIp} style={{ marginTop: space.s }} />
          </View>
        )}

    </>
  );

  const lists = (
    <>
        {others.length > 0 && (
          <Section title="Your TVs">
            <Group>
              {others.map((tv) => (
                <Row
                  key={tv.id}
                  icon="tv"
                  title={tv.name}
                  subtitle={`${tv.model ?? 'Philips TV'} · ${seen(tv) ? 'On this Wi‑Fi' : 'Not seen'}`}
                  trailing={<Button title="Switch" size="small" variant="gray" onPress={() => selectTv(tv.id)} />}
                  a11y={`${tv.name}, ${seen(tv) ? 'on this Wi-Fi' : 'not seen'}`}
                />
              ))}
            </Group>
          </Section>
        )}

        <Section title={unpaired.length ? 'Found on Wi‑Fi' : undefined} footer={searchNote}>
          {unpaired.length > 0 && (
            <Group>
              {unpaired.map((f) => (
                <Row
                  key={f.ip}
                  icon="tv"
                  title={prettyServiceName(f)}
                  subtitle={`Philips TV · ${f.ip}`}
                  trailing={<Button title="Pair" size="small" variant="tinted" onPress={() => openPairing(f.ip, f.serviceName)} />}
                />
              ))}
            </Group>
          )}
        </Section>

        {current && (
          <>
            <Section title={`${current.name} Settings`}>
              <Group>
                <Row
                  icon="power"
                  title="Wake with iPhone"
                  subtitle={
                    !current.mac
                      ? 'Available once the TV reports its network address'
                      : current.wolEnabled === false
                        ? titanReady
                          ? 'Turn on “Switch On with Wi‑Fi” below first'
                          : 'On the TV, turn on “Switch on with Wi‑Fi” (Settings › Wireless and networks)'
                        : 'The power button turns the TV on over Wi‑Fi'
                  }
                  trailing={
                    <Switch
                      value={current.wakeWithIphone && !!current.mac}
                      disabled={!current.mac}
                      onValueChange={(v) => updateTv(current.id, { wakeWithIphone: v })}
                      trackColor={{ true: color.green }}
                      accessibilityLabel="Wake with iPhone"
                    />
                  }
                />
                {titanReady && (
                  <Row
                    icon="wifi"
                    title="Switch On with Wi‑Fi"
                    subtitle="The TV’s own setting: lets the iPhone wake it from standby"
                    trailing={
                      <Switch
                        value={current.wolEnabled === true}
                        onValueChange={(v) =>
                          setWakeOnWifi(v).catch((e: Error) => Alert.alert('Couldn’t change the TV setting', e.message))
                        }
                        trackColor={{ true: color.green }}
                        accessibilityLabel="Switch on with Wi-Fi"
                      />
                    }
                  />
                )}
                <Row
                  icon="speaker.wave.2.fill"
                  title="iPhone Volume Buttons"
                  subtitle={HardwareVolume ? 'Change the TV volume while this app is open' : 'Needs the latest app build'}
                  trailing={
                    <Switch
                      value={!!HardwareVolume && (current.volumeButtons ?? true)}
                      disabled={!HardwareVolume}
                      onValueChange={(v) => updateTv(current.id, { volumeButtons: v })}
                      trackColor={{ true: color.green }}
                      accessibilityLabel="iPhone volume buttons"
                    />
                  }
                />
              </Group>
            </Section>

            {titanAvailable() && (
              <Section
                title="Apps and Inputs"
                footer={
                  <T v="footnote" tint="label2">
                    {current.titan
                      ? 'This iPhone can open any app on the TV and switch HDMI inputs. The HDMI buttons walk the TV’s Sources list, so set how many HDMI entries it shows.'
                      : 'Pair once more with a code from the TV to open apps like Disney+ and Stremio and switch HDMI inputs.'}
                  </T>
                }>
                <Group>
                  <Row
                    icon="square.grid.2x2"
                    title="App Access"
                    subtitle={current.titan ? 'Paired' : 'Not set up'}
                    trailing={
                      <Button
                        title={current.titan ? 'Pair Again' : 'Set Up'}
                        size="small"
                        variant={current.titan ? 'gray' : 'tinted'}
                        onPress={() => openAppAccessPairing(current.ip)}
                      />
                    }
                  />
                  {current.titan && (
                    <Row
                      icon="rectangle.connected.to.line.below"
                      title="HDMI Inputs"
                      value={String(current.hdmiInputs ?? DEFAULT_HDMI_INPUTS)}
                      chevron
                      onPress={() =>
                        Alert.alert('HDMI Inputs', 'How many HDMI entries does the TV’s Sources list show?', [
                          ...[1, 2, 3, 4].map((n) => ({ text: String(n), onPress: () => updateTv(current.id, { hdmiInputs: n }) })),
                          { text: 'Cancel', style: 'cancel' as const },
                        ])
                      }
                    />
                  )}
                </Group>
              </Section>
            )}

            <Section>
              <Group>
                <Row
                  title="Name"
                  value={current.name}
                  chevron
                  onPress={() => Alert.prompt('Rename TV', undefined, (name?: string) => name?.trim() && updateTv(current.id, { name: name.trim() }), 'plain-text', current.name)}
                />
                <Row title="Model" value={current.model ?? '—'} />
                <Row title="IP Address" value={current.ip} />
              </Group>
            </Section>

            <Section>
              <Group>
                <Row
                  title="Forget This TV"
                  destructive
                  onPress={() =>
                    Alert.alert(`Forget ${current.name}?`, 'This iPhone will need to pair with the TV again to control it.', [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Forget TV', style: 'destructive', onPress: () => forgetTv(current.id) },
                    ])
                  }
                />
              </Group>
            </Section>
          </>
        )}

        <Section>
          <Group>
            <Row icon="wrench.and.screwdriver" title="Diagnostics" chevron onPress={() => router.push('/diagnostics')} />
          </Group>
        </Section>
    </>
  );

  const top = Math.max(insets.top, space.m) + space.l;
  if (land) {
    // The leading column doesn't scroll, so size the TV card to the height it gets:
    // title row 60, card padding 24, gap 16, name and status 48, bezel 8.
    const screenH = height - top - 60 - bottom - (24 + 16 + 48 + 8);
    const lead = Math.round(Math.max(240, Math.min(340, (screenH * 16) / 9 + 8 + 24)));
    return (
      <View style={[styles.root, styles.split, side]}>
        <View style={{ width: lead, paddingTop: top, paddingBottom: bottom }}>{heading}</View>
        <View style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={{ paddingTop: top + 44 + space.l - space.xxl, paddingBottom: bottom + space.l }}>{lists}</ScrollView>
          <ScrollEdge />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: top, paddingBottom: bottom + space.l }]}>
        {heading}
        {lists}
      </ScrollView>
      <ScrollEdge />
    </View>
  );
}

/** The current TV, drawn as a screen lit in the colour of its state. */
function Hero({ tv, status, activity, onWake, onPair }: { tv: SavedTv; status: TvStatus; activity: string | null; onWake: () => void; onPair: () => void }) {
  const tone = toneFor(status);
  const c = toneColor[tone];
  const on = status === 'online';
  const screenText = on ? (activity ?? 'On') : status === 'checking' ? 'Connecting…' : status === 'unpaired' ? 'Needs Pairing' : 'Off';
  const chip = on ? { dot: color.green, text: 'Connected' } : status === 'checking' ? { dot: color.label3, text: 'Connecting' } : status === 'unpaired' ? { dot: color.amber, text: 'Pairing expired' } : { dot: color.label4, text: 'Off or not on this Wi‑Fi' };
  return (
    <View style={styles.hero} accessible accessibilityLabel={`${tv.name}, ${chip.text}${on && activity ? `, ${activity} open` : ''}`}>
      <View style={styles.bezel}>
        <View
          style={[
            styles.screen,
            {
              // The panel lit in the one hue of the TV's state; brighter when it's on.
              backgroundImage: on
                ? `radial-gradient(110% 130% at 50% 0%, ${c}b3 0%, ${c}40 42%, ${c}00 78%)`
                : `radial-gradient(80% 100% at 50% 0%, ${c}59 0%, ${c}00 75%)`,
            },
          ]}>
          <T v={on ? 'title2' : 'headline'} style={{ color: on ? '#FFFFFF' : color.label3 }}>{screenText}</T>
        </View>
      </View>
      <View style={styles.heroInfo}>
        <View style={{ flex: 1, gap: space.xs }}>
          <T v="title3" numberOfLines={1}>{tv.name}</T>
          <View style={styles.chip}>
            <View style={[styles.dot, { backgroundColor: chip.dot }]} />
            <T v="footnote" tint="label2" numberOfLines={1}>{`${chip.text} · ${tv.model ?? 'Philips TV'}`}</T>
          </View>
        </View>
        {status === 'offline' && tv.wakeWithIphone && !!tv.mac && <Button title="Turn On" icon="power" size="medium" onPress={onWake} />}
        {status === 'unpaired' && <Button title="Pair Again" size="medium" onPress={onPair} />}
      </View>
    </View>
  );
}

function prettyServiceName(f: FoundTv) {
  return f.serviceName.replace(/\s*\(\d+\)$/, '') || f.ip;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.canvas },
  content: { paddingHorizontal: margin, alignSelf: 'center', width: '100%', maxWidth: 560 },
  split: { flexDirection: 'row', gap: space.xxxl, width: '100%', maxWidth: 1040, alignSelf: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.l },
  // Concentric: card 28 − padding 12 = bezel 16; bezel 16 − padding 4 = screen 12.
  hero: { backgroundColor: color.surface, borderRadius: 28, borderCurve: 'continuous', padding: space.m, gap: space.l, boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06)' },
  bezel: { borderRadius: radius.key, borderCurve: 'continuous', backgroundColor: '#020304', padding: space.xs, boxShadow: '0 0 0 1px rgba(255,255,255,0.06)' },
  screen: { aspectRatio: 16 / 9, borderRadius: radius.key - space.xs, borderCurve: 'continuous', backgroundColor: '#05070C', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  heroInfo: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: 4, paddingBottom: 4 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  dot: { width: 8, height: 8, borderRadius: 4 },
  emptyCard: { backgroundColor: color.surface, borderRadius: radius.xl, borderCurve: 'continuous', alignItems: 'center', padding: space.xxl, gap: space.s },
  searching: { flexDirection: 'row', alignItems: 'center', gap: space.s },
});
