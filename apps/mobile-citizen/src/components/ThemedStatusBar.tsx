import { useScheme } from '@istigaba/ui';
import { StatusBar } from 'expo-status-bar';

/**
 * App-wide status bar that follows the app theme (dark icons on light, light icons on dark). A
 * screen that renders its own status bar (the SOS countdown) wins while it is open; this style
 * returns when that screen closes.
 */
export function ThemedStatusBar() {
  const scheme = useScheme();
  return <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />;
}
