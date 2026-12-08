// Root: always dark. A remote is used in a dim room with the TV as the light source (Apple's own
// TV Remote is dark-only too), and the glow-based identity depends on a dark canvas. Forcing the
// scheme also gives sheets, keyboards, alerts and Liquid Glass their dark appearance.
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { Appearance, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { PreviewFrame } from '@/preview/frame';
import { TvProvider } from '@/tv/store';
import { color } from '@/ui/theme';

if (Platform.OS === 'ios') Appearance.setColorScheme('dark');

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: color.canvas, card: color.sheet, primary: color.accent } };

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: color.canvas }}>
      <ThemeProvider value={theme}>
        <TvProvider>
          <PreviewFrame>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.canvas } }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen
              name="pair"
              options={{ presentation: 'formSheet', sheetAllowedDetents: [1], sheetGrabberVisible: true, sheetCornerRadius: 38, contentStyle: { backgroundColor: color.sheet } }}
            />
            <Stack.Screen
              name="type"
              options={{ presentation: 'formSheet', sheetAllowedDetents: [0.3, 0.6], sheetGrabberVisible: true, sheetCornerRadius: 38, contentStyle: { backgroundColor: color.sheet } }}
            />
            {/* A page sheet, not a formSheet: react-native-screens forces a formSheet's first scroll view to
                the sheet's frame, which put the app list under its header (first build) and then off
                screen entirely (iPhone, 2026-12-08). */}
            <Stack.Screen name="apps" options={{ presentation: 'modal', contentStyle: { backgroundColor: color.sheet } }} />
            <Stack.Screen name="diagnostics" options={{ presentation: 'modal', contentStyle: { backgroundColor: color.sheet } }} />
          </Stack>
          </PreviewFrame>
        </TvProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
