// Scroll edge effect: content fades out under the status bar instead of colliding with it.
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { color } from './theme';

export function ScrollEdge() {
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="none"
      style={[styles.edge, { height: insets.top + 32, backgroundImage: `linear-gradient(180deg, ${color.canvas} 0%, ${color.canvas} 55%, ${color.canvas}00 100%)` }]}
    />
  );
}

const styles = StyleSheet.create({ edge: { position: 'absolute', top: 0, left: 0, right: 0 } });
