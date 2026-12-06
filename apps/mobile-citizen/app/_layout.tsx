import '../global.css';
import {
  IBMPlexSansArabic_400Regular,
  IBMPlexSansArabic_500Medium,
  IBMPlexSansArabic_600SemiBold,
  IBMPlexSansArabic_700Bold,
} from '@expo-google-fonts/ibm-plex-sans-arabic';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { AppProviders } from '../src/components/AppProviders';
import { DevApiTargetBadge } from '../src/components/DevApiTargetBadge';
import { ThemedStatusBar } from '../src/components/ThemedStatusBar';
import { AuthGate } from '../src/features/auth';
import { ForegroundLocationUpdates } from '../src/features/profile';

void SplashScreen.preventAutoHideAsync();

// The splash stays until fonts are loaded and the stored session has been checked.
const hideSplash = () => void SplashScreen.hideAsync();

export default function RootLayout() {
  const [loaded] = useFonts({
    IBMPlexSansArabic_400Regular,
    IBMPlexSansArabic_500Medium,
    IBMPlexSansArabic_600SemiBold,
    IBMPlexSansArabic_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  if (!loaded) return null;
  return (
    <AppProviders>
      <ThemedStatusBar />
      <AuthGate onReady={hideSplash} />
      <ForegroundLocationUpdates />
      <DevApiTargetBadge />
    </AppProviders>
  );
}
