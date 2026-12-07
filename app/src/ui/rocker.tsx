// Volume and channel rockers: tall keys you tap at the top or bottom (hold to repeat). The
// volume rocker is also a level meter: the TV's volume fills it with light, and sliding a finger
// up or down it sets the volume directly.
import { useEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import type { Volume } from '@/tv/client';

import { Icon } from './icon';
import { T } from './text';
import { color, icon, material, motion } from './theme';

type Half = 'up' | 'down';
const ACCENT = 'rgba(60,140,255,';

function useRockerGesture({ height, onStep, onScrub, onGrant, immediate }: { height: number; onStep: (h: Half) => void; onScrub?: (dy: number) => void; onGrant?: () => void; immediate: boolean }) {
  const lightUp = useSharedValue(0);
  const lightDown = useSharedValue(0);
  const g = useRef({ y0: 0, half: 'up' as Half, mode: 'tap' as 'tap' | 'hold' | 'scrub', timer: null as ReturnType<typeof setTimeout> | null });
  const light = (h: Half, on: boolean) => {
    (h === 'up' ? lightUp : lightDown).set(withTiming(on ? 1 : 0, { duration: on ? motion.lightIn : motion.lightOut }));
  };
  const clear = () => {
    if (g.current.timer) clearTimeout(g.current.timer);
    g.current.timer = null;
  };
  const handlers = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => {
      const s = g.current;
      onGrant?.();
      s.y0 = e.nativeEvent.locationY;
      s.half = s.y0 < height / 2 ? 'up' : 'down';
      s.mode = 'tap';
      light(s.half, true);
      clear();
      if (immediate) {
        s.mode = 'hold';
        onStep(s.half);
      }
      const tick = (delay: number) => {
        s.timer = setTimeout(() => {
          if (s.mode === 'scrub') return;
          s.mode = 'hold';
          onStep(s.half);
          tick(140);
        }, delay);
      };
      tick(450);
    },
    onResponderMove: (e: GestureResponderEvent) => {
      const s = g.current;
      if (!onScrub) return;
      const dy = e.nativeEvent.locationY - s.y0;
      if (s.mode === 'tap' && Math.abs(dy) > 8) {
        s.mode = 'scrub';
        clear();
        light(s.half, false);
      }
      if (s.mode === 'scrub') onScrub(dy);
    },
    onResponderRelease: () => {
      const s = g.current;
      clear();
      light(s.half, false);
      if (s.mode === 'tap') onStep(s.half);
    },
    onResponderTerminate: () => {
      clear();
      light(g.current.half, false);
    },
  };
  const upStyle = useAnimatedStyle(() => ({ opacity: lightUp.value }));
  const downStyle = useAnimatedStyle(() => ({ opacity: lightDown.value }));
  return { handlers, upStyle, downStyle };
}

function Shell({ width, height, children, upStyle, downStyle }: { width: number; height: number; children: ReactNode; upStyle: object; downStyle: object }) {
  const r = width / 2;
  return (
    <View style={[material.key, styles.shell, { width, height, borderRadius: r }]}>
      {children}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: r, backgroundImage: `radial-gradient(90% 45% at 50% 0%, ${ACCENT}0.5) 0%, ${ACCENT}0) 100%)` }, upStyle]} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: r, backgroundImage: `radial-gradient(90% 45% at 50% 100%, ${ACCENT}0.5) 0%, ${ACCENT}0) 100%)` }, downStyle]} />
    </View>
  );
}

export function VolumeRocker({
  volume,
  onStep,
  onSet,
  width = 64,
  height = 152,
}: {
  volume: Volume | null;
  onStep: (h: Half) => void;
  onSet: (value: number) => void;
  width?: number;
  height?: number;
}) {
  const reduce = useReducedMotion();
  const range = volume ? Math.max(1, volume.max - volume.min) : 1;
  const fraction = volume ? (volume.muted ? 0 : (volume.current - volume.min) / range) : 0;
  const level = useSharedValue(fraction);
  useEffect(() => {
    level.set(reduce ? withTiming(fraction, { duration: 120 }) : withSpring(fraction, motion.settle));
  }, [fraction, reduce, level]);
  const start = useRef(0);
  const { handlers, upStyle, downStyle } = useRockerGesture({
    height,
    immediate: false,
    onStep,
    onGrant: () => {
      start.current = volume ? (volume.muted ? volume.min : volume.current) : -1;
    },
    onScrub: volume
      ? (dy) => {
          if (start.current < 0) return;
          // One step per 6 pt: a deliberate slide, never a sudden jump in loudness.
          onSet(start.current - dy / 6);
        }
      : undefined,
  });
  const fillStyle = useAnimatedStyle(() => ({ height: `${level.value * 100}%` }));

  return (
    <View
      {...handlers}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Volume"
      accessibilityValue={volume ? { min: volume.min, max: volume.max, now: volume.current, text: volume.muted ? 'Muted' : String(volume.current) } : undefined}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onStep(e.nativeEvent.actionName === 'increment' ? 'up' : 'down')}>
      <Shell width={width} height={height} upStyle={upStyle} downStyle={downStyle}>
        <Animated.View pointerEvents="none" style={[styles.fill, fillStyle]} />
        <View pointerEvents="none" style={styles.col}>
          <Icon name="plus" size={icon.m} color={color.label} />
          <View style={styles.mid}>
            {volume?.muted ? (
              <Icon name="speaker.slash.fill" size={icon.m} color={color.label2} />
            ) : volume ? (
              <T v="numeral" maxFontSizeMultiplier={1.3}>{volume.current}</T>
            ) : (
              <Icon name="speaker.wave.2.fill" size={icon.s} color={color.label3} />
            )}
          </View>
          <Icon name="minus" size={icon.m} color={color.label} />
        </View>
      </Shell>
    </View>
  );
}

export function ChannelRocker({ onStep, width = 64, height = 152 }: { onStep: (h: Half) => void; width?: number; height?: number }) {
  const { handlers, upStyle, downStyle } = useRockerGesture({ height, onStep, immediate: true });
  return (
    <View
      {...handlers}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Channel"
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onStep(e.nativeEvent.actionName === 'increment' ? 'up' : 'down')}>
      <Shell width={width} height={height} upStyle={upStyle} downStyle={downStyle}>
        <View pointerEvents="none" style={styles.col}>
          <Icon name="chevron.up" size={icon.m} color={color.label} />
          <View style={styles.mid}>
            <Icon name="rectangle.stack" size={icon.s} color={color.label3} />
          </View>
          <Icon name="chevron.down" size={icon.m} color={color.label} />
        </View>
      </Shell>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { overflow: 'hidden' },
  fill: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundImage: `linear-gradient(0deg, ${ACCENT}0.34) 0%, ${ACCENT}0.16) 100%)`,
    boxShadow: `inset 0 1px 0 ${ACCENT}0.55)`,
  },
  col: { flex: 1, alignItems: 'center', justifyContent: 'space-between', paddingVertical: 20 },
  mid: { height: 24, alignItems: 'center', justifyContent: 'center' },
});
