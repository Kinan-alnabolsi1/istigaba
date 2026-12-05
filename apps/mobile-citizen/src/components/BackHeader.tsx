// Stack screen header: back arrow (mirrored for RTL), title, optional subtitle and trailing text.
import { ArrowLeft, ArrowRight, Text, useLang, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export function BackHeader({
  title,
  subtitle,
  trailing,
  trailingLabel,
  onBack,
}: {
  title: string;
  subtitle?: string | undefined;
  /** Short text at the end of the bar, e.g. a report number. */
  trailing?: string | undefined;
  trailingLabel?: string | undefined;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const Back = useLang() === 'ar' ? ArrowRight : ArrowLeft;
  return (
    <SafeAreaView edges={['top']} className="border-b border-border bg-card">
      <View className="flex-row items-center gap-2 px-2 py-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('mobile:reports.form.back')}
          onPress={onBack}
          hitSlop={8}
          className="min-h-11 min-w-11 items-center justify-center"
        >
          <Back size={24} color={tokens.foreground} strokeWidth={2} />
        </Pressable>
        <View className="flex-1">
          <Text variant="title-md" accessibilityRole="header" className="text-start">
            {title}
          </Text>
          {subtitle ? (
            <Text
              variant="caption"
              className="text-start"
              style={{ color: tokens['text-secondary'] }}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
        {trailing ? (
          <Text
            variant="caption"
            accessibilityLabel={trailingLabel}
            className="pe-2"
            style={{ color: tokens['text-secondary'] }}
          >
            {trailing}
          </Text>
        ) : null}
      </View>
    </SafeAreaView>
  );
}
