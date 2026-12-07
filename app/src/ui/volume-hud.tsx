// A transient Liquid Glass HUD that drops in when the TV volume changes from anywhere (the
// rocker, the iPhone's own volume buttons, or the TV's remote), like iOS's volume indicator.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import type { Volume } from '@/tv/client';

import { Glass } from './glass';
import { Icon } from './icon';
import { T } from './text';
import { color, icon, motion } from './theme';

export function VolumeHud({ volume, top }: { volume: Volume | null; top: number }) {
  const reduce = useReducedMotion();
  const shown = useSharedValue(0);
  const prev = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [snap, setSnap] = useState<Volume | null>(null);
  const key = volume ? `${volume.current}/${volume.muted}` : null;

  useEffect(() => {
    const before = prev.current;
    prev.current = key;
    if (!volume || before === null || before === key) return;
    setSnap(volume);
    shown.set(reduce ? withTiming(1, { duration: 150 }) : withSpring(1, motion.settle));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      shown.set(withTiming(0, { duration: 260 }));
    }, 1500);
  }, [key, volume, reduce, shown]);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const style = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateY: reduce ? 0 : (shown.value - 1) * 14 }, { scale: reduce ? 1 : 0.94 + 0.06 * shown.value }],
  }));
  const v = snap;
  const fraction = v ? (v.muted ? 0 : (v.current - v.min) / Math.max(1, v.max - v.min)) : 0;
  return (
    <Animated.View pointerEvents="none" style={[styles.wrap, { top }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Glass style={styles.hud}>
        <Icon name={v?.muted ? 'speaker.slash.fill' : 'speaker.wave.2.fill'} size={icon.s} color={color.label} />
        <View style={styles.track}>
          <View style={[styles.bar, { width: `${fraction * 100}%` }]} />
        </View>
        <T v="numeral" style={styles.num}>{v ? (v.muted ? '–' : v.current) : ''}</T>
      </Glass>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 10 },
  hud: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 44, paddingHorizontal: 16, borderRadius: 22, width: 220 },
  track: { flex: 1, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  bar: { height: 6, borderRadius: 3, backgroundColor: color.label },
  num: { width: 28, textAlign: 'right' },
});
