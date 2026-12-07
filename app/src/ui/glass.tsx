// Liquid Glass for the functional layer only: header buttons, the volume HUD, sheet controls.
// iOS 26+: the system material through expo-glass-effect (GlassView / GlassContainer, which
// blend and morph neighbouring shapes). Earlier iOS and the web preview: a blur with a
// translucent fill and a hairline highlight. Reduce Transparency: an opaque fill.
import { BlurView } from 'expo-blur';
import { GlassContainer, GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import * as Haptics from 'expo-haptics';
import type { SFSymbol } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { useReduceTransparency } from './a11y';
import { Icon } from './icon';
import { usePress } from './motion';
import { color, hit, icon as iconSize } from './theme';

export const liquidGlass = isLiquidGlassAvailable();

type GlassProps = { style?: StyleProp<ViewStyle>; children?: ReactNode; interactive?: boolean; tint?: string };

export function Glass({ style, children, interactive = false, tint }: GlassProps) {
  const opaque = useReduceTransparency();
  if (liquidGlass && !opaque) {
    return (
      <GlassView glassEffectStyle="regular" isInteractive={interactive} tintColor={tint} colorScheme="dark" style={style}>
        {children}
      </GlassView>
    );
  }
  if (opaque) return <View style={[styles.opaque, tint ? { backgroundColor: tint } : null, style]}>{children}</View>;
  return (
    <View style={[styles.frost, style]}>
      <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.frostFill, tint ? { backgroundColor: tint } : null]} />
      {children}
    </View>
  );
}

/** Groups glass shapes so iOS 26 can blend them (one lens, several buttons). */
export function GlassGroup({ children, style, spacing = 8 }: { children: ReactNode; style?: StyleProp<ViewStyle>; spacing?: number }) {
  if (liquidGlass) return <GlassContainer spacing={spacing} style={style}>{children}</GlassContainer>;
  return <View style={style}>{children}</View>;
}

/** Circular glass button, 44 pt, SF Symbol inside. */
export function GlassButton({
  icon,
  label,
  onPress,
  tint,
  iconColor = color.label,
  size = hit.min,
  haptic = true,
}: {
  icon: SFSymbol;
  label: string;
  onPress: () => void;
  tint?: string;
  iconColor?: string;
  size?: number;
  haptic?: boolean;
}) {
  return (
    <GlassPressable label={label} onPress={onPress} haptic={haptic}>
      <Glass interactive tint={tint} style={[styles.center, { width: size, height: size, borderRadius: size / 2 }]}>
        <Icon name={icon} size={iconSize.m} color={iconColor} />
      </Glass>
    </GlassPressable>
  );
}

/** Press wrapper for glass: native interactive glass animates itself; the fallback gets a spring. */
export function GlassPressable({ label, onPress, children, haptic = true, hint }: { label: string; onPress: () => void; children: ReactNode; haptic?: boolean; hint?: string }) {
  const p = usePress(0.92);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      hitSlop={4}
      onPressIn={liquidGlass ? undefined : p.down}
      onPressOut={liquidGlass ? undefined : p.up}
      onPress={() => {
        if (haptic) Haptics.selectionAsync();
        onPress();
      }}>
      <Animated.View style={liquidGlass ? undefined : p.style}>{children}</Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  opaque: { backgroundColor: '#1E2128', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  frost: { overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.22)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.12), 0 6px 18px rgba(0,0,0,0.35)' },
  frostFill: { backgroundColor: 'rgba(40,44,54,0.42)' },
});
