// Extracted-data card inside the assistant's result bubble (FR-015; design 09-ai-assistant): the type
// name, the severity badge and the location description of the draft, then "Review the report before
// sending". Values come only from the draft. A null field (the only low-confidence signal, S8-G4)
// reads "not determined": no value, score or colour is guessed. The description is shown on review.
// The button only opens the review; nothing here updates or confirms the draft (FR-017, H5).
import { Button, MapPin, Text, useTokens } from '@istigaba/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { SeverityBadge } from '../../my-reports';
import type { AiDraft } from '../api/aiDrafts.api';

/** A display string, or null when missing or only spaces (an empty string carries no location). */
function present(value: string | null | undefined): string | null {
  const text = value?.trim();
  return text ? text : null;
}

/** Neutral pill for a severity the assistant could not determine (text, no alarm colour). */
function UnknownSeverityBadge({ label }: { label: string }) {
  const tokens = useTokens();
  return (
    <View className="h-[26px] flex-row items-center self-start rounded-[13px] border border-border bg-muted px-2.5">
      <Text
        variant="caption"
        weight={700}
        numberOfLines={1}
        style={{ color: tokens['muted-foreground'] }}
      >
        {label}
      </Text>
    </View>
  );
}

export function ExtractedDraftCard({
  draft,
  onReview,
}: {
  draft: AiDraft;
  onReview: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const type = present(draft.extracted_type?.name);
  const location = present(draft.extracted_location_text);
  const severity = draft.extracted_severity ?? null;
  return (
    <View
      testID="ai-draft-card"
      accessibilityLabel={t('mobile:aiDraft.card.label')}
      className="gap-3 rounded-lg border border-border bg-muted p-4"
    >
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Text
          variant="title-sm"
          weight={700}
          className="shrink text-start"
          style={type ? undefined : { color: tokens['text-secondary'] }}
        >
          {type ?? t('mobile:aiDraft.card.typeUnknown')}
        </Text>
        {severity ? (
          <SeverityBadge level={severity} />
        ) : (
          <UnknownSeverityBadge label={t('mobile:aiDraft.card.severityUnknown')} />
        )}
      </View>
      <View className="flex-row items-start gap-2">
        <MapPin
          size={18}
          color={tokens['text-secondary']}
          strokeWidth={2}
          style={{ marginTop: 2 }}
        />
        <Text
          variant="body"
          className="flex-1 text-start"
          style={{ color: tokens['text-secondary'] }}
        >
          {location ?? t('mobile:aiDraft.card.locationUnknown')}
        </Text>
      </View>
      {onReview ? <Button label={t('mobile:aiDraft.card.review')} onPress={onReview} /> : null}
    </View>
  );
}
