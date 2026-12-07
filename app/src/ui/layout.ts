import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { margin } from './theme';

/**
 * Compact height: an iPhone turned sideways. Layouts switch on the space they get (HIG: size
 * classes, not orientation), so a short, wide window gets the side-by-side layouts.
 */
export function useLandscape() {
  const { width, height } = useWindowDimensions();
  return width > height && height < 500;
}

/** Room for two columns: an iPhone on its side, or any iPad size. */
export function useWide() {
  const { width } = useWindowDimensions();
  return useLandscape() || width >= 700;
}

/** Leading/trailing padding that clears the Dynamic Island side in landscape. */
export function useSidePadding() {
  const insets = useSafeAreaInsets();
  return { paddingLeft: Math.max(insets.left, margin), paddingRight: Math.max(insets.right, margin) };
}

/** Space to leave at the bottom so content clears the floating tab bar. */
export function useTabBarClearance() {
  const insets = useSafeAreaInsets();
  const landscape = useLandscape();
  // Inside the native tab controller the safe area may already include the bar.
  if (insets.bottom > 60) return insets.bottom + 12;
  // In compact height the tab bar is shorter and sits in the home-indicator band.
  return landscape ? 72 : insets.bottom + 78;
}
