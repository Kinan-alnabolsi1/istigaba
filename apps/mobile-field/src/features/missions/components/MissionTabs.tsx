// Active / History switch (designs 02 and 08; TB-S7-3). The selected segment is filled and bold and
// announced through accessibilityState; both segments are radios.
import { Text, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

export type MissionTab = 'active' | 'history';

export function MissionTabs({
  value,
  activeCount,
  onChange,
}: {
  value: MissionTab;
  /** `meta.total` of the active list; undefined until the first answer. */
  activeCount: number | undefined;
  onChange: (tab: MissionTab) => void;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const labels: Record<MissionTab, string> = {
    active:
      activeCount === undefined
        ? t('mobile:missions.active')
        : t('mobile:missions.activeCount', { count: activeCount }),
    history: t('mobile:missions.history'),
  };
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t('mobile:missions.tabsLabel')}
      className="flex-row gap-1 rounded-xl border border-border bg-card p-1"
    >
      {(['active', 'history'] as const).map((tab) => {
        const selected = value === tab;
        return (
          <Pressable
            key={tab}
            accessibilityRole="radio"
            accessibilityLabel={labels[tab]}
            accessibilityState={{ selected, checked: selected }}
            onPress={() => onChange(tab)}
            className={`min-h-11 flex-1 items-center justify-center rounded-lg px-4 ${selected ? 'bg-primary' : ''}`}
          >
            {/* One line: on Android an Arabic label such as «النشطة (1)» was laid out a pixel too
                narrow after a re-render and wrapped " (1)" onto a hidden second line. */}
            <Text
              numberOfLines={1}
              variant="label"
              weight={700}
              style={{ color: selected ? tokens['primary-foreground'] : tokens.foreground }}
            >
              {labels[tab]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
