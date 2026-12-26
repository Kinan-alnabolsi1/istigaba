// Step 1 (FR-008): report types grouped by category, each group with its suggested authority.
// A selected chip is filled and carries a check icon (never colour alone).
import { toFormErrors } from '@istigaba/mobile-auth';
import { Button, Check, FormMessage, LabelText, Text, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useMessageText } from '../../../lib/messages';
import type { ReportType } from '../api/reports.api';
import { useReportTypes } from '../hooks/useReportTypes';
import { categoryIcon } from './categoryIcon';
import { IconTile } from './IconTile';

interface Group {
  category: string;
  authority: string;
  types: ReportType[];
}

/** Groups in the order the API returns them. */
function groupByCategory(types: ReportType[]): Group[] {
  const groups = new Map<string, Group>();
  for (const type of types) {
    const group = groups.get(type.category);
    if (group) group.types.push(type);
    else {
      groups.set(type.category, {
        category: type.category,
        authority: type.responsible_authority,
        types: [type],
      });
    }
  }
  return [...groups.values()];
}

function TypeChip({
  type,
  selected,
  onPress,
}: {
  type: ReportType;
  selected: boolean;
  onPress: () => void;
}) {
  const tokens = useTokens();
  const box = selected ? 'border-primary bg-primary' : 'border-border bg-card';
  const color = selected ? tokens['primary-foreground'] : tokens.foreground;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={type.name}
      accessibilityState={{ selected, checked: selected }}
      onPress={onPress}
      className={`min-h-11 flex-row items-center gap-1.5 rounded-full border-[1.5px] px-4 ${box}`}
    >
      {selected ? <Check size={16} color={color} strokeWidth={2.5} /> : null}
      <LabelText variant="label" weight={600} style={{ color }}>
        {type.name}
      </LabelText>
    </Pressable>
  );
}

export function TypeStep({
  selectedId,
  onSelect,
  onContinue,
  category,
}: {
  selectedId: number | undefined;
  onSelect: (type: ReportType) => void;
  onContinue: () => void;
  /** Show only this category when it exists (home "Security report" card). */
  category?: string | undefined;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const text = useMessageText();
  const types = useReportTypes();

  if (types.error) {
    const error = toFormErrors(types.error, 'other').form;
    return (
      <View className="gap-3">
        <FormMessage
          tone="danger"
          title={t('mobile:reports.form.typesLoadError')}
          message={text(error ?? { key: 'errors:unknown_error' })}
        />
        <Button
          variant="outline"
          label={t('mobile:reports.form.retry')}
          onPress={() => void types.refetch()}
        />
      </View>
    );
  }
  if (!types.data) return <Text className="text-start">{t('common:loading')}</Text>;

  const all = groupByCategory(types.data);
  const focused = category ? all.filter((g) => g.category === category) : [];
  const groups = focused.length > 0 ? focused : all;

  return (
    <View className="flex-1 gap-4">
      <Text variant="body" className="text-start" style={{ color: tokens['text-secondary'] }}>
        {t('mobile:reports.form.typeHint')}
      </Text>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={t('mobile:reports.form.type')}
        className="gap-4"
      >
        {groups.map((group) => (
          <View key={group.category} className="gap-3 rounded-lg border border-border bg-card p-4">
            <View className="flex-row items-center gap-3">
              <IconTile icon={categoryIcon(group.category)} />
              <View className="flex-1">
                <Text variant="title-sm" className="text-start">
                  {group.category}
                </Text>
                <Text
                  variant="caption"
                  className="text-start"
                  style={{ color: tokens['text-secondary'] }}
                >
                  {t('mobile:reports.form.suggestedAuthority', { authority: group.authority })}
                </Text>
              </View>
            </View>
            <View className="flex-row flex-wrap gap-2">
              {group.types.map((type) => (
                <TypeChip
                  key={type.id}
                  type={type}
                  selected={type.id === selectedId}
                  onPress={() => onSelect(type)}
                />
              ))}
            </View>
          </View>
        ))}
      </View>
      <View className="flex-1" />
      <Button
        label={t('mobile:reports.form.continue')}
        onPress={onContinue}
        disabled={selectedId === undefined}
      />
    </View>
  );
}
