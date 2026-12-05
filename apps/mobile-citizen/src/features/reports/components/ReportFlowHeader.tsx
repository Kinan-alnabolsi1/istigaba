// Header of the two-step report flow: back arrow (mirrored for RTL), title and "Step n of 2".
import { ArrowLeft, ArrowRight, Text, useLang, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export function ReportFlowHeader({
  title,
  step,
  total,
  onBack,
}: {
  title: string;
  step: number;
  total: number;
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
          <Text
            variant="caption"
            className="text-start"
            style={{ color: tokens['text-secondary'] }}
          >
            {t('mobile:reports.form.step', { step, total })}
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}
