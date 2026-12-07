// Shared motion helpers: a spring press that respects Reduce Motion.
import { useReducedMotion, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { motion } from './theme';

/** Scale-and-light press feedback. `down()` / `up()` from touch handlers; spread `style` on an Animated.View. */
export function usePress(scaleTo: number = motion.pressScale) {
  const reduce = useReducedMotion();
  const p = useSharedValue(0); // 0 = rest, 1 = pressed
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: reduce ? 1 : 1 - (1 - scaleTo) * p.value }],
  }));
  const light = useAnimatedStyle(() => ({ opacity: p.value }));
  return {
    style,
    light,
    down: () => {
      p.set(reduce ? withTiming(1, { duration: motion.lightIn }) : withSpring(1, motion.press));
    },
    up: () => {
      p.set(reduce ? withTiming(0, { duration: motion.lightOut }) : withSpring(0, motion.release));
    },
  };
}
