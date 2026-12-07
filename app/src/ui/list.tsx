// Inset grouped lists (content layer): opaque surface, 26 pt corners, separators inset to the text.
import type { SFSymbol } from 'expo-symbols';
import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from './icon';
import { T } from './text';
import { color, icon as iconSize, radius, space } from './theme';

export function Section({ title, footer, children, style }: { title?: string; footer?: ReactNode; children: ReactNode; style?: object }) {
  return (
    <View style={[styles.section, style]}>
      {title && <T v="subhead" tint="label2" style={styles.header} accessibilityRole="header">{title}</T>}
      {children}
      {footer ? typeof footer === 'string' ? <T v="footnote" tint="label2" style={styles.footer}>{footer}</T> : <View style={styles.footer}>{footer}</View> : null}
    </View>
  );
}

/** A grouped list: rows separated by inset hairlines. */
export function Group({ children }: { children: ReactNode }) {
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={styles.group}>
      {rows.map((row, i) => (
        <Fragment key={i}>
          {i > 0 && <View style={[styles.sep, { marginLeft: (row.props as { icon?: unknown }).icon ? space.l + 32 + space.m : space.l }]} />}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

export function Row({
  title,
  subtitle,
  value,
  icon,
  iconTint = '#262A32',
  trailing,
  chevron,
  destructive,
  onPress,
  center,
  a11y,
}: {
  title: string;
  subtitle?: string;
  value?: string;
  icon?: SFSymbol;
  iconTint?: string;
  trailing?: ReactNode;
  chevron?: boolean;
  destructive?: boolean;
  onPress?: () => void;
  center?: boolean;
  a11y?: string;
}) {
  const body = (
    <View style={[styles.row, center && { justifyContent: 'center' }]}>
      {icon && (
        <View style={[styles.iconTile, { backgroundColor: iconTint }]}>
          <Icon name={icon} size={iconSize.s} color={color.label} />
        </View>
      )}
      <View style={center ? undefined : styles.text}>
        <T v="body" style={destructive ? { color: color.red } : center ? { color: color.accent } : undefined}>{title}</T>
        {subtitle && <T v="footnote" tint="label2" style={{ marginTop: space.xxs }}>{subtitle}</T>}
      </View>
      {value !== undefined && <T v="body" tint="label2" numberOfLines={1} style={styles.value}>{value}</T>}
      {trailing}
      {chevron && <Icon name="chevron.right" size={iconSize.xs} color={color.label3} />}
    </View>
  );
  if (!onPress) return <View accessible accessibilityLabel={a11y}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} style={({ pressed }) => pressed && { backgroundColor: 'rgba(235,240,255,0.07)' }}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space.xxl },
  header: { fontWeight: '600', paddingHorizontal: space.l, marginBottom: space.s },
  footer: { paddingHorizontal: space.l, marginTop: space.s },
  group: { backgroundColor: color.surface, borderRadius: radius.xl, borderCurve: 'continuous', overflow: 'hidden' },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: color.separator },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: space.l, paddingVertical: space.m, gap: space.m },
  // Neutral tiles: the icon carries the meaning, not a rainbow of fills.
  iconTile: { width: 32, height: 32, borderRadius: 8, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1 },
  value: { maxWidth: '55%', textAlign: 'right' },
});
