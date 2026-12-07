// Active / History switch (design 02 and 08). The selected segment is filled and bold and announced
// through accessibilityState. History is disabled until Track A defines `active=false` (owner Q6,
// S7-G3): it is announced as disabled, drawn muted, and a tap only shows why.
import { Text, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

export function MissionTabs({
  activeCount,
  onHistoryPress,
}: {
  /** `meta.total` of the active list; undefined until the first answer. */
  activeCount: number | undefined;
  onHistoryPress: () => void;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const activeLabel =
    activeCount === undefined
      ? t('mobile:missions.active')
      : t('mobile:missions.activeCount', { count: activeCount });
  const historyLabel = t('mobile:missions.history');
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t('mobile:missions.tabsLabel')}
      className="flex-row gap-1 rounded-xl border border-border bg-card p-1"
    >
      <View
        accessible
        accessibilityRole="radio"
        accessibilityLabel={activeLabel}
        accessibilityState={{ selected: true, checked: true }}
        className="min-h-11 flex-1 items-center justify-center rounded-lg bg-primary px-4"
      >
        <Text variant="label" weight={700} style={{ color: tokens['primary-foreground'] }}>
          {activeLabel}
        </Text>
      </View>
      <Pressable
        accessibilityRole="radio"
        accessibilityLabel={historyLabel}
        accessibilityHint={t('mobile:missions.historyUnavailable')}
        accessibilityState={{ selected: false, checked: false, disabled: true }}
        onPress={onHistoryPress}
        className="min-h-11 flex-1 items-center justify-center rounded-lg px-4"
      >
        <Text variant="label" weight={700} style={{ color: tokens['text-disabled'] }}>
          {historyLabel}
        </Text>
      </Pressable>
    </View>
  );
}
