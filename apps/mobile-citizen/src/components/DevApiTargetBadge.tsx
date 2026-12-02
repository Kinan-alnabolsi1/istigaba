// Development builds only: shows which API target this bundle talks to (Prism mock or real API),
// as API_ENVIRONMENTS.md asks. Renders nothing in release builds.
import { Badge } from '@istigaba/ui';
import { useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { apiTarget } from '../lib/api';

export function DevApiTargetBadge({ visible = __DEV__ }: { visible?: boolean }) {
  const { t } = useTranslation();
  // Context (not the hook) so the badge also renders without a SafeAreaProvider, e.g. in tests.
  const bottom = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  if (!visible) return null;
  const label = t('mobile:dev.apiTargetBadge', {
    target: t(`mobile:dev.apiTargets.${apiTarget.target}`),
  });
  return (
    <View
      pointerEvents="none"
      accessibilityLabel={label}
      className="absolute start-2"
      style={{ bottom: bottom + 8 }}
      testID="dev-api-target"
    >
      <Badge label={label} />
    </View>
  );
}
