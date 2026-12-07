// Three tabs on the system Liquid Glass tab bar (NativeTabs = UITabBarController on iOS 26).
// The Touchpad tab is gone: its swipe surface now lives in the Remote's clickpad.
import { NativeTabs } from 'expo-router/native-tabs';

import { color } from '@/ui/theme';

export default function TabsLayout() {
  return (
    <NativeTabs tintColor={color.accent} minimizeBehavior="never">
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Remote</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'av.remote', selected: 'av.remote.fill' }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="keys">
        <NativeTabs.Trigger.Label>Keys</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'square.grid.3x3', selected: 'square.grid.3x3.fill' }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="tvs">
        <NativeTabs.Trigger.Label>TVs</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'tv', selected: 'tv.fill' }} />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
