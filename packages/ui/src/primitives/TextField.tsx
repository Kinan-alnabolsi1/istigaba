// Labelled mobile input (48 px, radius input-m). Errors are shown as text below the field plus a
// thicker error border, so they never rely on colour alone. Strings come from the caller (i18n).
import { font, typeScale } from '@istigaba/config';
import { forwardRef, useState } from 'react';
import { Pressable, TextInput, View, type TextInputProps } from 'react-native';
import { Eye, EyeOff } from '../icons';
import { useLang, useTokens } from '../theme/ThemeProvider';
import { Text } from './Text';

export type TextFieldProps = Omit<TextInputProps, 'style' | 'placeholderTextColor'> & {
  label: string;
  error?: string | undefined;
  /** Secure entry with an eye-icon show/hide toggle; the localized labels name it for assistive tech. */
  secure?: { showLabel: string; hideLabel: string };
};

export const TextField = forwardRef<TextInput, TextFieldProps>(function TextField(
  { label, error, secure, testID, ...input },
  ref,
) {
  const tokens = useTokens();
  const lang = useLang();
  const [hidden, setHidden] = useState(true);
  const border = error ? 'border-2 border-destructive' : 'border border-input';

  return (
    <View className="gap-1.5">
      <Text variant="label" style={{ color: tokens['text-secondary'] }}>
        {label}
      </Text>
      <View className={`min-h-12 flex-row items-center rounded-input-m bg-card px-3 ${border}`}>
        <TextInput
          ref={ref}
          {...input}
          {...(testID !== undefined ? { testID } : {})}
          accessibilityLabel={label}
          {...(error ? { accessibilityHint: error } : {})}
          secureTextEntry={secure ? hidden : false}
          placeholderTextColor={tokens['text-placeholder']}
          className="min-h-12 flex-1 text-start"
          style={{
            color: tokens.foreground,
            fontFamily: font.native[lang][400],
            fontSize: typeScale['body-lg'].size,
          }}
        />
        {secure ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? secure.showLabel : secure.hideLabel}
            onPress={() => setHidden((h) => !h)}
            hitSlop={8}
            className="ms-2 min-h-11 min-w-11 items-center justify-center"
          >
            {hidden ? (
              <Eye size={20} color={tokens['text-secondary']} strokeWidth={2} />
            ) : (
              <EyeOff size={20} color={tokens['text-secondary']} strokeWidth={2} />
            )}
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text
          variant="caption"
          accessibilityLiveRegion="polite"
          style={{ color: tokens['danger-text'] }}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
});
