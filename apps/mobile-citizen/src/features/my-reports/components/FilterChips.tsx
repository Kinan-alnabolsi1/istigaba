// All / In progress / Closed (design 04). The selected chip is filled and announced as selected.
import { LabelText, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import type { ReportFilter } from '../hooks/useMyReports';

const FILTERS: { value: ReportFilter; key: string }[] = [
  { value: 'all', key: 'mobile:reports.list.filterAll' },
  { value: 'open', key: 'mobile:reports.list.filterOpen' },
  { value: 'closed', key: 'mobile:reports.list.filterClosed' },
];

export function FilterChips({
  value,
  onChange,
}: {
  value: ReportFilter;
  onChange: (next: ReportFilter) => void;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t('mobile:reports.list.title')}
      className="flex-row gap-2"
    >
      {FILTERS.map((filter) => {
        const selected = filter.value === value;
        const color = selected ? tokens['primary-foreground'] : tokens.foreground;
        return (
          <Pressable
            key={filter.value}
            accessibilityRole="radio"
            accessibilityLabel={t(filter.key)}
            accessibilityState={{ selected, checked: selected }}
            onPress={() => onChange(filter.value)}
            className={`min-h-11 justify-center rounded-full border-[1.5px] px-4 ${selected ? 'border-primary bg-primary' : 'border-border bg-card'}`}
          >
            <LabelText variant="label" weight={600} style={{ color }}>
              {t(filter.key)}
            </LabelText>
          </Pressable>
        );
      })}
    </View>
  );
}
