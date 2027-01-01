import { ArrowLeft, ArrowRight, KeyboardAvoider, Logo, Text, useTokens } from '@istigaba/ui';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LanguageToggle } from '../../../components/LanguageToggle';

export function AuthLink({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const tokens = useTokens();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      accessibilityState={{ disabled }}
      className="min-h-12 items-center justify-center rounded-lg px-2 active:bg-muted"
    >
      <Text weight={600} variant="body-lg" className="text-center" style={{ color: tokens.link }}>
        {label}
      </Text>
    </Pressable>
  );
}

// One scroll container per step resets the starting position without unmounting the form state.
export function AuthHeader({
  title,
  subtitle,
  children,
  step,
  back,
  locked = false,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  step?: number;
  back?: () => void;
  locked?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const numeral = step && i18n.language === 'ar' ? '٠١٢٣'.charAt(step) : step;
  const tokens = useTokens();
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 375 || fontScale > 1.15;
  const Arrow = I18nManager.isRTL ? ArrowRight : ArrowLeft;
  return (
    <SafeAreaView
      className="flex-1"
      edges={{ top: 'additive', left: 'additive', right: 'additive' }}
      style={{ backgroundColor: tokens.sidebar }}
    >
      <StatusBar style="light" />
      <SafeAreaView className="flex-1 bg-card" edges={['bottom']}>
        <KeyboardAvoider>
          <ScrollView
            key={step ?? 0}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ flexGrow: 1 }}
          >
            <View className="overflow-hidden" style={{ backgroundColor: tokens.sidebar }}>
              {!step ? (
                <View
                  pointerEvents="none"
                  importantForAccessibility="no-hide-descendants"
                  style={{
                    position: 'absolute',
                    end: -152,
                    bottom: -180,
                    width: 330,
                    height: 330,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {[326, 258, 190, 122].map((size) => (
                    <View
                      key={size}
                      style={{
                        position: 'absolute',
                        width: size,
                        height: size,
                        borderRadius: size / 2,
                        borderWidth: 1,
                        borderColor: tokens['sidebar-border'],
                        opacity: 0.45,
                      }}
                    />
                  ))}
                </View>
              ) : null}
              <View className="w-full max-w-lg self-center gap-4 px-6 py-6">
                <View className="flex-row flex-wrap items-center justify-between gap-3">
                  <View className="flex-row items-center gap-3" style={{ maxWidth: '100%' }}>
                    <Logo size={compact ? 44 : 52} />
                    <View className="shrink">
                      <Text
                        variant="title-lg"
                        className="text-start"
                        style={{ color: tokens['text-on-chrome'] }}
                      >
                        {t('common:appName')}
                      </Text>
                      <Text
                        variant="caption"
                        className="text-start"
                        style={{ color: tokens['text-on-chrome-muted'] }}
                      >
                        {t('apps:citizen')}
                      </Text>
                    </View>
                  </View>
                  {step ? (
                    <Text variant="label" style={{ color: tokens['text-on-chrome-muted'] }}>
                      {t('mobile:auth.registerTitle')}
                    </Text>
                  ) : (
                    <LanguageToggle />
                  )}
                </View>
                {!step ? (
                  <View
                    className="mt-3 gap-2 border-t pb-3 pt-6"
                    style={{ borderColor: tokens['sidebar-border'] }}
                  >
                    <Text
                      accessibilityRole="header"
                      variant="headline-lg"
                      className="text-start"
                      style={{ color: tokens['text-on-chrome'] }}
                    >
                      {title}
                    </Text>
                    {subtitle ? (
                      <Text
                        variant="body-lg"
                        className="text-start"
                        style={{ color: tokens['text-on-chrome-muted'] }}
                      >
                        {subtitle}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
            </View>
            <View className="w-full max-w-lg flex-1 self-center px-6 pb-6">
              {step ? (
                <View className="gap-2 pt-3">
                  <View className="flex-row items-center justify-between gap-3">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('common:identity.backStep')}
                      onPress={back}
                      disabled={locked}
                      className="min-h-12 flex-row items-center gap-1"
                    >
                      <Arrow size={18} color={tokens.link} />
                      <Text variant="body" weight={600} style={{ color: tokens.link }}>
                        {t('common:identity.backStep')}
                      </Text>
                    </Pressable>
                    <Text
                      variant="body"
                      weight={600}
                      className="shrink text-end"
                      style={{ color: tokens['text-secondary'] }}
                    >
                      {t('common:identity.step', { step: numeral })}
                    </Text>
                  </View>
                  <View
                    className="flex-row gap-1.5"
                    accessibilityRole="progressbar"
                    accessibilityValue={{ min: 0, max: 3, now: step }}
                    accessibilityLabel={t('mobile:auth.registerTitle')}
                  >
                    {[1, 2, 3].map((n) => (
                      <View
                        key={n}
                        className="h-1 flex-1 rounded-full"
                        style={{ backgroundColor: n <= step ? tokens.primary : tokens.border }}
                      />
                    ))}
                  </View>
                </View>
              ) : null}
              {step ? (
                <Text
                  accessibilityRole="header"
                  accessibilityLiveRegion="polite"
                  variant="headline-lg"
                  className="py-5 text-start"
                >
                  {title}
                </Text>
              ) : null}
              {children}
            </View>
          </ScrollView>
        </KeyboardAvoider>
      </SafeAreaView>
    </SafeAreaView>
  );
}
