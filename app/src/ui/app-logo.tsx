// App icons for the app buttons. Featured apps use bundled 256 px PNGs (assets/images/apps: the
// first three from each app's App Store listing, the rest from Titan's app catalog); the All Apps
// list loads catalog icons from the network. The Netflix artwork came with a grey rim baked in,
// which is cropped off.
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { T } from './text';
import { color } from './theme';

export function AppLogo({ source, uri, name, size = 40 }: { source?: number; uri?: string; name?: string; size?: number }) {
  const box = [styles.icon, { width: size, height: size, borderRadius: size * 0.225 }];
  if (!source && !uri) {
    return (
      <View style={[box, styles.blank]}>
        <T v="headline" style={{ color: color.label2 }}>{(name ?? '?').slice(0, 1).toUpperCase()}</T>
      </View>
    );
  }
  return <Image source={source ?? { uri }} contentFit="cover" transition={150} cachePolicy="memory-disk" accessibilityIgnoresInvertColors style={box} />;
}

const styles = StyleSheet.create({
  icon: { borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(127,127,127,0.35)', overflow: 'hidden' },
  blank: { backgroundColor: color.surface, alignItems: 'center', justifyContent: 'center' },
});
