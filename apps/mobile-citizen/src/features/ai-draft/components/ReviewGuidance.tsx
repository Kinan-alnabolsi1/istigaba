// Guidance on the draft review (Huawei follow-up H2, H3; no design, needs review). Both only show what
// is already there: nothing is changed, compared, inferred or sent.
// - ReviewCheck: above Confirm on every draft. It repeats the severity as it
//   stands and leads to it and to the description. It never blocks Confirm (Q8).
// - VoiceOriginal: the transcript of a voice draft (`input_text`, visible to its author only) beside the
//   location and the description, which are corrected separately.
import { Info, Mic, Text, useTokens } from '@istigaba/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { textDirection } from '../../notifications';
import type { SeverityLevel } from '../schemas/review.schema';

// Layout only. Neither the editable description nor the original text is shortened.
export function isLongTranscript(text: string) {
  return text.trim().length > 160 || text.split('\n').length > 3;
}

function JumpLink({
  label,
  color,
  onPress,
  disabled,
}: {
  label: string;
  color: string;
  onPress: () => void;
  disabled: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="min-h-11 justify-center"
    >
      <Text variant="label" weight={700} className="text-start underline" style={{ color }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function ReviewCheck({
  typeMissing,
  typeNeedsCheck,
  severity,
  suggested,
  onSeverity,
  onDescription,
  disabled,
}: {
  /** No type is chosen yet; otherwise the citizen chose another one than the draft had. */
  typeMissing: boolean;
  typeNeedsCheck: boolean;
  severity: SeverityLevel | null;
  /** The severity is still the assistant's own proposal. */
  suggested: boolean;
  onSeverity: () => void;
  onDescription: () => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const warn = suggested && severity !== null;
  const color = tokens[warn ? 'callout-warning-fg' : 'callout-info-fg'];
  const severityLine =
    severity === null
      ? t('mobile:aiDraft.review.checkSeverityNone')
      : t(
          suggested
            ? 'mobile:aiDraft.review.checkSeveritySuggested'
            : 'mobile:aiDraft.review.checkSeverity',
          { severity: t(`mobile:reports.severity.${severity}`) },
        );
  return (
    <View
      testID={typeNeedsCheck ? 'review-check' : 'review-severity-summary'}
      className="flex-row items-start gap-3 rounded-input-m border p-3"
      style={{
        backgroundColor: tokens[warn ? 'callout-warning-bg' : 'callout-info-bg'],
        borderColor: tokens[warn ? 'callout-warning-border' : 'callout-info-border'],
      }}
    >
      <Info size={20} color={color} strokeWidth={2} />
      <View className="flex-1 gap-1">
        <Text variant="label" weight={700} className="text-start" style={{ color }}>
          {t('mobile:aiDraft.review.checkTitle')}
        </Text>
        {typeNeedsCheck ? (
          <Text variant="body" className="text-start" style={{ color }}>
            {t(
              typeMissing
                ? 'mobile:aiDraft.review.checkTypeMissing'
                : 'mobile:aiDraft.review.checkTypeChanged',
            )}
          </Text>
        ) : null}
        <Text
          accessibilityLiveRegion="polite"
          variant="body-lg"
          weight={700}
          className="text-start"
          style={{ color }}
        >
          {severityLine}
        </Text>
        {warn ? (
          <Text variant="body" className="text-start" style={{ color }}>
            {t('mobile:aiDraft.review.severityReminder')}
          </Text>
        ) : null}
        <View className="flex-row flex-wrap gap-x-6">
          <JumpLink
            color={color}
            label={t('mobile:aiDraft.review.goToSeverity')}
            onPress={onSeverity}
            disabled={disabled}
          />
          <JumpLink
            color={color}
            label={t('mobile:aiDraft.review.goToDescription')}
            onPress={onDescription}
            disabled={disabled}
          />
        </View>
      </View>
    </View>
  );
}

export function VoiceOriginal({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const long = isLongTranscript(text);
  const { t } = useTranslation();
  const tokens = useTokens();
  return (
    <View testID="review-original" className="gap-2 rounded-lg border border-border bg-muted p-4">
      <View className="flex-row items-center gap-2">
        <Mic size={18} color={tokens['text-secondary']} strokeWidth={2} />
        <Text
          variant="label"
          weight={700}
          className="flex-1 text-start"
          style={{ color: tokens['text-secondary'] }}
        >
          {t('mobile:aiDraft.review.originalTitle')}
        </Text>
      </View>
      <Text
        testID="review-original-text"
        variant="body"
        selectable
        numberOfLines={long && !expanded ? 2 : undefined}
        style={{ writingDirection: textDirection(text) }}
      >
        {text}
      </Text>
      {long ? (
        <Pressable
          testID="review-original-toggle"
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          onPress={() => setExpanded(!expanded)}
          className="min-h-11 justify-center"
        >
          <Text
            variant="label"
            weight={700}
            className="text-start underline"
            style={{ color: tokens.primary }}
          >
            {t(
              expanded
                ? 'mobile:aiDraft.review.collapseOriginal'
                : 'mobile:aiDraft.review.expandOriginal',
            )}
          </Text>
        </Pressable>
      ) : null}
      <Text variant="caption" className="text-start" style={{ color: tokens['text-secondary'] }}>
        {t('mobile:aiDraft.review.originalNote')}
      </Text>
    </View>
  );
}
