// Step 2: the chosen type with its category and authority, and "Change" back to step 1.
import { Text, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import type { ReportType } from '../api/reports.api';
import { categoryIcon } from './categoryIcon';
import { IconTile } from './IconTile';

export function TypeSummary({
  type,
  onChange,
  error,
}: {
  type: ReportType;
  onChange: () => void;
  error?: string | undefined;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const border = error ? 'border-2 border-destructive' : 'border border-border';
  return (
    <View className="gap-2">
      <View className={`flex-row items-center gap-3 rounded-lg bg-card p-4 ${border}`}>
        <IconTile icon={categoryIcon(type.category)} />
        <View className="flex-1">
          <Text variant="title-sm" className="text-start">
            {type.name}
          </Text>
          <Text
            variant="caption"
            className="text-start"
            style={{ color: tokens['text-secondary'] }}
          >
            {`${type.category} · ${type.responsible_authority}`}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('mobile:reports.form.change')}
          onPress={onChange}
          hitSlop={8}
          className="min-h-11 justify-center"
        >
          <Text
            variant="label"
            weight={600}
            className="underline"
            style={{ color: tokens.primary }}
          >
            {t('mobile:reports.form.change')}
          </Text>
        </Pressable>
      </View>
      {error ? (
        <Text
          testID="type-error"
          variant="caption"
          accessibilityLiveRegion="polite"
          className="text-start"
          style={{ color: tokens['danger-text'] }}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}
