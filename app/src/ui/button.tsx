// Text buttons. One prominent (accent-filled) button per screen; everything else is tinted or plain.
import type { SFSymbol } from 'expo-symbols';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon } from './icon';
import { usePress } from './motion';
import { T } from './text';
import { color, icon as iconSize } from './theme';

type Variant = 'prominent' | 'tinted' | 'gray' | 'plain';

export function Button({
  title,
  onPress,
  variant = 'prominent',
  icon,
  size = 'large',
  busy,
  disabled,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: Variant;
  icon?: SFSymbol;
  size?: 'large' | 'medium' | 'small';
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const p = usePress(0.96);
  const h = size === 'large' ? 50 : size === 'medium' ? 44 : 34;
  const fg = variant === 'prominent' ? color.onAccent : variant === 'gray' ? color.label : color.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPressIn={p.down}
      onPressOut={p.up}
      onPress={onPress}
      hitSlop={size === 'small' ? 8 : 0}
      style={style}>
      <Animated.View style={[styles.base, { height: h, borderRadius: h / 2, paddingHorizontal: size === 'small' ? 16 : 24 }, styles[variant], disabled && { opacity: 0.4 }, p.style]}>
        {busy ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} size={size === 'small' ? iconSize.xs : iconSize.s} color={fg} /> : null}
        <T v={size === 'small' ? 'subhead' : 'headline'} style={{ color: fg, fontWeight: '600' }}>{title}</T>
      </Animated.View>
    </Pressable>
  );
}

export function Spacer({ h }: { h: number }) {
  return <View style={{ height: h }} />;
}

const styles = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  prominent: { backgroundColor: color.accentFill, boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.18)' },
  tinted: { backgroundColor: 'rgba(60,140,255,0.16)' },
  gray: { backgroundColor: 'rgba(235,240,255,0.10)' },
  plain: { backgroundColor: 'transparent' },
});
