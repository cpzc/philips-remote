// The real app icons for the streaming buttons (256 px PNGs from each app's App Store listing,
// in assets/images/apps). The Netflix artwork came with a grey rim baked in, which is cropped off.
import { Image, StyleSheet, type ImageSourcePropType } from 'react-native';

import type { StreamingApp } from '@/tv/dial';

const ICONS: Record<StreamingApp, ImageSourcePropType> = {
  Netflix: require('@/../assets/images/apps/netflix.png'),
  YouTube: require('@/../assets/images/apps/youtube.png'),
  PrimeVideo: require('@/../assets/images/apps/primevideo.png'),
};

export function AppLogo({ app, size = 40 }: { app: StreamingApp; size?: number }) {
  return (
    <Image
      source={ICONS[app]}
      accessibilityIgnoresInvertColors
      resizeMode="cover"
      style={[styles.icon, { width: size, height: size, borderRadius: size * 0.225 }]}
    />
  );
}

const styles = StyleSheet.create({
  icon: { borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(127,127,127,0.35)' },
});
