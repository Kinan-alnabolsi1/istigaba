// Full-width dark banner under the header of an anonymous report's chat (design 12, FR-009, H1):
// the citizen is told that the operations room sees "Anonymous Reporter". Tokens `anon-banner-*`
// (DESIGN_TOKENS.md: "Full-width banner on the citizen chat for an anonymous report").
import { EyeOff, Text, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

export function AnonymityBanner() {
  const { t } = useTranslation();
  const tokens = useTokens();
  return (
    <View
      testID="chat-anonymity-banner"
      accessible
      accessibilityRole="text"
      className="flex-row items-start gap-3 px-4 py-3"
      style={{ backgroundColor: tokens['anon-banner-bg'] }}
    >
      <EyeOff size={20} color={tokens['anon-banner-fg']} strokeWidth={2} />
      <Text
        variant="body"
        className="flex-1 text-start"
        style={{ color: tokens['anon-banner-fg'] }}
      >
        {t('mobile:chat.anonymityBanner')}
      </Text>
    </View>
  );
}
