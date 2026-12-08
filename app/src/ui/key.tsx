// The remote's keys: opaque graphite "key" material (content layer, not glass). Pressing one
// sinks it with a spring and lights it from inside with the accent, like a backlit key.
import { useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { usePress } from './motion';
import { material, radius } from './theme';

const KEY_LIGHT = 'radial-gradient(110% 90% at 50% 0%, rgba(60,140,255,0.42) 0%, rgba(60,140,255,0) 72%)';

/** Calls `fire` once, then repeats while held (arrows, volume, channel). */
export function useRepeat(fire: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const start = () => {
    stop();
    fire();
    const tick = (delay: number) => {
      timer.current = setTimeout(() => {
        fire();
        tick(140);
      }, delay);
    };
    tick(450);
  };
  return { start, stop };
}

type KeyProps = {
  label: string; // VoiceOver label
  onPress: () => void;
  children?: ReactNode;
  /** Fire on touch-down and repeat while held. Use only outside scroll views. */
  repeat?: boolean;
  raised?: boolean;
  disabled?: boolean;
  selected?: boolean;
  width?: number | `${number}%`;
  height?: number;
  round?: boolean; // circle (width = height)
  r?: number; // corner radius, default capsule
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  hint?: string;
};

export function Key({ label, onPress, children, repeat, raised, disabled, selected, width, height = 60, round, r, style, contentStyle, hint }: KeyProps) {
  const p = usePress();
  const rep = useRepeat(onPress);
  const w = round ? height : width;
  const br = r ?? (round ? height / 2 : Math.min(height / 2, radius.pill));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPressIn={() => {
        p.down();
        if (repeat) rep.start();
      }}
      onPressOut={() => {
        p.up();
        if (repeat) rep.stop();
      }}
      onPress={repeat ? undefined : onPress}
      style={[{ width: w, height }, disabled && { opacity: 0.38 }, style]}>
      <Animated.View style={[styles.fill, raised ? material.keyRaised : material.key, { borderRadius: br, borderCurve: 'continuous' }, p.style]}>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: br, backgroundImage: KEY_LIGHT }, p.light]} />
        {selected && <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.selected, { borderRadius: br }]} />}
        <View style={[styles.content, contentStyle]}>{children}</View>
      </Animated.View>
    </Pressable>
  );
}

/** A pressable that only scales and lights (for rows of tiles that draw their own surface). */
export function PressScale({ onPress, onLongPress, label, hint, children, style, disabled }: { onPress: () => void; onLongPress?: () => void; label: string; hint?: string; children: ReactNode; style?: StyleProp<ViewStyle>; disabled?: boolean }) {
  const p = usePress(0.96);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} disabled={disabled} onPressIn={p.down} onPressOut={p.up} onPress={onPress} onLongPress={onLongPress} delayLongPress={400}>
      <Animated.View style={[style, p.style]}>{children}</Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: 'hidden' },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  selected: { borderWidth: 1.5, borderColor: 'rgba(60,140,255,0.9)' },
});
