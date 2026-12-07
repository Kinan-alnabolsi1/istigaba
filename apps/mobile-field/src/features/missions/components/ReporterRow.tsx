// "Reporter" row of the mission summary (design 03, 04). Anonymous (H1, owner Q13): the eye-off chip
// with the app's own localized "Anonymous Reporter" label; nothing of the payload's reporter object is
// read. Identified (D-19): the person icon and `display_name` only. Anything that is not explicitly
// `is_anonymous: false` is treated as anonymous.
import { EyeOff, Text, User, useLang, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import type { MissionDetail } from '../api/missions.api';

export function ReporterRow({ reporter }: { reporter: MissionDetail['reporter'] }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const lang = useLang();
  const caption = t('mobile:missions.detail.reporter');
  const identified = reporter.is_anonymous === false ? reporter.display_name : null;
  const value = identified ?? t('mobile:missions.detail.anonymousReporter');
  return (
    <View
      accessible
      accessibilityLabel={`${caption}${lang === 'ar' ? '، ' : ', '}${value}`}
      className="flex-row items-center gap-3"
    >
      <Text variant="body" style={{ color: tokens['text-secondary'] }}>
        {caption}
      </Text>
      {identified === null ? (
        <View
          testID="reporter-anonymous"
          className="h-[30px] flex-row items-center gap-1.5 rounded-full bg-primary px-3"
        >
          <EyeOff size={16} color={tokens['primary-foreground']} strokeWidth={2.25} />
          <Text
            variant="caption"
            weight={700}
            numberOfLines={1}
            style={{ color: tokens['primary-foreground'] }}
          >
            {value}
          </Text>
        </View>
      ) : (
        <View testID="reporter-identified" className="flex-shrink flex-row items-center gap-1.5">
          <User size={18} color={tokens['text-secondary']} strokeWidth={2} />
          <Text variant="body" weight={700} className="flex-shrink text-start">
            {identified}
          </Text>
        </View>
      )}
    </View>
  );
}
