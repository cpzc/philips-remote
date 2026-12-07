// The clickpad: the old d-pad and the old Touchpad tab in one surface, the way a hardware
// clickpad works. Tap the centre for OK, tap an edge for that arrow (hold to repeat), or swipe
// anywhere: every ~40 pt of travel is one arrow step. The edge you press lights up from inside.
import { useRef } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';

import type { TvKey } from '@/tv/keys';

import { Icon } from './icon';
import { T } from './text';
import { color, icon, material, motion } from './theme';

type Dir = 'up' | 'down' | 'left' | 'right';
const KEY: Record<Dir, TvKey> = { up: 'CursorUp', down: 'CursorDown', left: 'CursorLeft', right: 'CursorRight' };
const DIRS: Dir[] = ['up', 'down', 'left', 'right'];
const STEP = 40; // pt of swipe per arrow
const SLOP = 10; // pt before a touch counts as a swipe
const OK_RATIO = 0.4;

// Where each edge's light sits (as a CSS radial-gradient position).
const LIGHT_AT: Record<Dir, string> = { up: '50% 0%', down: '50% 100%', left: '0% 50%', right: '100% 50%' };
const ACCENT = 'rgba(60,140,255,';

export function Clickpad({ size, onKey, light }: { size: number; onKey: (k: TvKey) => void; light: string }) {
  const reduce = useReducedMotion();
  const lights = { up: useSharedValue(0), down: useSharedValue(0), left: useSharedValue(0), right: useSharedValue(0) };
  const ok = useSharedValue(0);
  const fx = useSharedValue(0);
  const fy = useSharedValue(0);
  const finger = useSharedValue(0);
  const s = useRef({ lastX: 0, lastY: 0, accX: 0, accY: 0, moved: 0, region: 'ok' as Dir | 'ok', mode: 'tap' as 'tap' | 'swipe' | 'hold', timer: null as ReturnType<typeof setTimeout> | null });

  const okSize = Math.round(size * OK_RATIO);
  const c = size / 2;

  const regionAt = (x: number, y: number): Dir | 'ok' => {
    const dx = x - c;
    const dy = y - c;
    if (Math.hypot(dx, dy) < okSize / 2 + 6) return 'ok';
    return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
  };
  const lightOn = (d: Dir) => {
    lights[d].set(withTiming(1, { duration: motion.lightIn }));
  };
  const lightOff = (d: Dir) => {
    lights[d].set(withTiming(0, { duration: motion.lightOut }));
  };
  const flash = (d: Dir) => {
    lights[d].set(1);
    lights[d].set(withTiming(0, { duration: motion.lightOut + 120 }));
  };
  const okDown = () => {
    ok.set(reduce ? withTiming(1, { duration: motion.lightIn }) : withSpring(1, motion.press));
  };
  const okUp = () => {
    ok.set(reduce ? withTiming(0, { duration: motion.lightOut }) : withSpring(0, motion.release));
  };
  const clearTimer = () => {
    if (s.current.timer) clearTimeout(s.current.timer);
    s.current.timer = null;
  };

  const onGrant = (e: GestureResponderEvent) => {
    const { locationX: x, locationY: y } = e.nativeEvent;
    const g = s.current;
    Object.assign(g, { lastX: x, lastY: y, accX: 0, accY: 0, moved: 0, mode: 'tap', region: regionAt(x, y) });
    fx.set(x);
    fy.set(y);
    clearTimer();
    if (g.region === 'ok') okDown();
    else {
      const d = g.region;
      lightOn(d);
      // Hold an edge: repeat that arrow.
      const tick = (delay: number) => {
        g.timer = setTimeout(() => {
          if (g.mode === 'swipe') return;
          g.mode = 'hold';
          onKey(KEY[d]);
          tick(140);
        }, delay);
      };
      tick(450);
    }
  };

  const onMove = (e: GestureResponderEvent) => {
    const { locationX: x, locationY: y } = e.nativeEvent;
    const g = s.current;
    const dx = x - g.lastX;
    const dy = y - g.lastY;
    g.lastX = x;
    g.lastY = y;
    g.moved += Math.abs(dx) + Math.abs(dy);
    fx.set(x);
    fy.set(y);
    if (g.mode === 'tap' && g.moved > SLOP) {
      g.mode = 'swipe';
      clearTimer();
      if (g.region === 'ok') okUp();
      else lightOff(g.region);
      finger.set(withTiming(1, { duration: 120 }));
    }
    if (g.mode !== 'swipe') return;
    g.accX += dx;
    g.accY += dy;
    let d: Dir | null = null;
    if (Math.abs(g.accX) >= STEP && Math.abs(g.accX) > Math.abs(g.accY)) d = g.accX > 0 ? 'right' : 'left';
    else if (Math.abs(g.accY) >= STEP) d = g.accY > 0 ? 'down' : 'up';
    if (d) {
      g.accX = 0;
      g.accY = 0;
      onKey(KEY[d]);
      flash(d);
    }
  };

  const onRelease = () => {
    const g = s.current;
    clearTimer();
    finger.set(withTiming(0, { duration: motion.lightOut }));
    if (g.region === 'ok') okUp();
    else if (g.mode !== 'swipe') lightOff(g.region);
    if (g.mode === 'tap') onKey(g.region === 'ok' ? 'Confirm' : KEY[g.region]);
  };

  const okStyle = useAnimatedStyle(() => ({ transform: [{ scale: reduce ? 1 : 1 - 0.07 * ok.value }] }));
  const okLight = useAnimatedStyle(() => ({ opacity: ok.value }));
  const fingerStyle = useAnimatedStyle(() => ({
    opacity: finger.value,
    transform: [{ translateX: fx.value - 70 }, { translateY: fy.value - 70 }],
  }));

  return (
    <View style={[styles.pad, { width: size, height: size, borderRadius: size / 2 }]}>
      {/* The TV's light falls on the top of the pad. */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: size / 2, backgroundImage: `radial-gradient(90% 60% at 50% 0%, ${light}38 0%, ${light}10 45%, ${light}00 75%)`, boxShadow: `inset 0 1px 0 ${light}55` }]} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.track, { margin: size * 0.09, borderRadius: size }]} />
      {DIRS.map((d) => (
        <EdgeLight key={d} at={LIGHT_AT[d]} v={lights[d]} radius={size / 2} />
      ))}
      <Animated.View pointerEvents="none" style={[styles.finger, fingerStyle]} />
      <View pointerEvents="none" style={[styles.chev, { top: size * 0.075, left: c - 14 }]}>
        <Icon name="chevron.up" size={icon.l} color={color.label2} />
      </View>
      <View pointerEvents="none" style={[styles.chev, { bottom: size * 0.075, left: c - 14 }]}>
        <Icon name="chevron.down" size={icon.l} color={color.label2} />
      </View>
      <View pointerEvents="none" style={[styles.chev, { left: size * 0.075, top: c - 14 }]}>
        <Icon name="chevron.left" size={icon.l} color={color.label2} />
      </View>
      <View pointerEvents="none" style={[styles.chev, { right: size * 0.075, top: c - 14 }]}>
        <Icon name="chevron.right" size={icon.l} color={color.label2} />
      </View>
      <Animated.View pointerEvents="none" style={[styles.ok, material.keyRaised, { width: okSize, height: okSize, borderRadius: okSize / 2 }, okStyle]}>
        <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: okSize / 2, backgroundImage: `radial-gradient(80% 80% at 50% 30%, ${ACCENT}0.55) 0%, ${ACCENT}0) 75%)` }, okLight]} />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: okSize / 2, backgroundImage: `radial-gradient(80% 55% at 50% 0%, ${light}30 0%, ${light}00 80%)` }]} />
        <T v="title3" style={styles.okText} maxFontSizeMultiplier={1.4}>OK</T>
      </Animated.View>
      <View
        style={StyleSheet.absoluteFill}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={onGrant}
        onResponderMove={onMove}
        onResponderRelease={onRelease}
        onResponderTerminate={onRelease}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Clickpad"
        accessibilityHint="Swipe or tap an edge to move on the TV. Tap the centre for OK."
        accessibilityActions={[
          { name: 'activate', label: 'OK' },
          { name: 'increment', label: 'Up' },
          { name: 'decrement', label: 'Down' },
          { name: 'left', label: 'Left' },
          { name: 'right', label: 'Right' },
        ]}
        onAccessibilityAction={(e) => {
          const map: Record<string, TvKey> = { activate: 'Confirm', increment: 'CursorUp', decrement: 'CursorDown', left: 'CursorLeft', right: 'CursorRight' };
          const k = map[e.nativeEvent.actionName];
          if (k) onKey(k);
        }}
      />
    </View>
  );
}

function EdgeLight({ at, v, radius }: { at: string; v: SharedValue<number>; radius: number }) {
  const style = useAnimatedStyle(() => ({ opacity: v.value }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { borderRadius: radius, backgroundImage: `radial-gradient(52% 52% at ${at}, ${ACCENT}0.5) 0%, ${ACCENT}0.12) 50%, ${ACCENT}0) 100%)` }, style]}
    />
  );
}

const styles = StyleSheet.create({
  pad: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#111317',
    backgroundImage: 'radial-gradient(75% 75% at 50% 28%, #1E2229 0%, #121418 62%, #0D0F12 100%)',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08), inset 0 -2px 6px rgba(0,0,0,0.5), 0 24px 60px rgba(0,0,0,0.55)',
  },
  track: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.035)' },
  finger: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundImage: 'radial-gradient(50% 50% at 50% 50%, rgba(140,185,255,0.28) 0%, rgba(60,140,255,0.08) 50%, rgba(60,140,255,0) 100%)',
  },
  chev: { position: 'absolute', width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  ok: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  okText: { color: color.label, letterSpacing: 0.5 },
});
