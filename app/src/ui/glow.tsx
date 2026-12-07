// The signature element: light from the TV at the top of every screen. Its hue is the TV's
// state, so the screen tells you at a glance whether the TV is on, waking or needs pairing.
// Content layer only (it scrolls nothing and catches no touches). Cross-fades between states;
// "connecting" breathes slowly unless Reduce Motion is on.
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import type { TvStatus } from '@/tv/store';

import { color, motion, toneColor, type Tone } from './theme';

export function toneFor(status: TvStatus): Tone {
  switch (status) {
    case 'online':
      return 'live';
    case 'checking':
      return 'busy';
    case 'unpaired':
      return 'warn';
    case 'offline':
      return 'off';
    default:
      return 'none';
  }
}

const TONES: Tone[] = ['live', 'busy', 'warn', 'off', 'none'];
const STRENGTH: Record<Tone, number> = { live: 1, busy: 0.75, warn: 0.85, off: 0.55, none: 0.5 };

function field(c: string) {
  // A wide, low "screen" of light with a brighter core: reads as a TV glowing in a dark room.
  return (
    `radial-gradient(130% 62% at 50% -8%, ${c}99 0%, ${c}40 40%, ${c}12 66%, ${c}00 86%), ` +
    `radial-gradient(60% 30% at 50% -4%, ${c}cc 0%, ${c}00 80%), ` +
    `radial-gradient(34% 14% at 50% 0%, #ffffff38 0%, #ffffff00 80%)`
  );
}

export function StatusGlow({ tone, height = 600 }: { tone: Tone; height?: number }) {
  const reduce = useReducedMotion();
  return (
    <View pointerEvents="none" style={[styles.wrap, { height }]}>
      {TONES.map((t) => (
        <ToneLayer key={t} tone={t} on={t === tone} breathe={t === 'busy' && !reduce} />
      ))}
      {/* Fade to canvas so the glow never ends in a hard edge. */}
      <View style={[StyleSheet.absoluteFill, { backgroundImage: `linear-gradient(180deg, ${color.canvas}00 62%, ${color.canvas} 100%)` }]} />
    </View>
  );
}

function ToneLayer({ tone, on, breathe }: { tone: Tone; on: boolean; breathe: boolean }) {
  const o = useSharedValue(on ? STRENGTH[tone] : 0);
  useEffect(() => {
    cancelAnimation(o);
    if (on && breathe) {
      o.set(withRepeat(
        withSequence(
          withTiming(STRENGTH[tone], { duration: motion.breathe, easing: Easing.inOut(Easing.sin) }),
          withTiming(STRENGTH[tone] * 0.45, { duration: motion.breathe, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
      ));
    } else {
      o.set(withTiming(on ? STRENGTH[tone] : 0, { duration: motion.glow, easing: Easing.out(Easing.quad) }));
    }
  }, [on, breathe, tone, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[StyleSheet.absoluteFill, { backgroundImage: field(toneColor[tone]) }, style]} />;
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
});
