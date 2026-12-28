// Field action reports on the mission detail (FR-033, D-04; design 07). Shown for on_site and
// mission_completed missions only. Each card: title, time, the report text (its own direction), the
// submitter (StaffRef full_name: a staff member, never the reporter) and "1 attachment" opening the
// signed download URL in the system app. Order as the server sends it (the contract defines none).
// An on-site mission with no report shows nothing (design 05); a completed one shows a short empty
// line; loading, empty and error states have no design.
import { toFormErrors } from '@istigaba/mobile-auth';
import { Button, FormMessage, ImageIcon, Text, User, useTokens } from '@istigaba/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useMessageText } from '../../../lib/messages';
import { openExternalUrl } from '../../../services/external-links';
import { textDirection } from '../../../lib/textDirection';
import { useDayTime } from '../../../lib/useDayTime';
import type { FieldAction } from '../api/actions.api';
import type { MissionStatus } from '../api/missions.api';
import { useFieldActions } from '../hooks/useFieldActions';

function FieldActionCard({ action }: { action: FieldAction }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const dayTime = useDayTime();
  const [failed, setFailed] = useState(false);
  const url = action.attachment_download_url;

  const openAttachment = async (link: string) => {
    setFailed(false);
    setFailed(!(await openExternalUrl(link)));
  };

  return (
    <View testID="field-action-card" className="gap-2 rounded-lg border border-border bg-card p-4">
      <View className="flex-row items-start gap-3">
        <Text variant="body" weight={700} className="flex-1 text-start">
          {t('mobile:missions.action.title')}
        </Text>
        <Text variant="caption" style={{ color: tokens['text-secondary'] }}>
          {dayTime(action.submitted_at)}
        </Text>
      </View>
      <Text
        testID="field-action-text"
        variant="body"
        className="text-start"
        style={{ writingDirection: textDirection(action.action_taken) }}
      >
        {action.action_taken}
      </Text>
      <View className="mt-1 flex-row items-center gap-3 border-t border-border pt-3">
        <View className="flex-1 flex-row items-center gap-1.5">
          <User size={16} color={tokens['text-secondary']} strokeWidth={2} />
          <Text
            variant="caption"
            numberOfLines={1}
            className="flex-1 text-start"
            style={{ color: tokens['text-secondary'] }}
          >
            {action.submitted_by.full_name}
          </Text>
        </View>
        {url ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('mobile:missions.action.oneAttachment')}
            accessibilityHint={t('mobile:missions.detail.openExternalHint')}
            onPress={() => void openAttachment(url)}
            hitSlop={8}
            className="min-h-11 flex-row items-center gap-1.5"
          >
            <ImageIcon size={16} color={tokens['text-secondary']} strokeWidth={2} />
            <Text variant="caption" style={{ color: tokens['text-secondary'] }}>
              {t('mobile:missions.action.oneAttachment')}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {failed ? (
        <FormMessage tone="danger" message={t('mobile:missions.detail.attachmentFailed')} />
      ) : null}
    </View>
  );
}

export function FieldActionsBlock({
  assignmentId,
  status,
}: {
  assignmentId: string;
  status: MissionStatus;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const text = useMessageText();
  const actions = useFieldActions(assignmentId, true);

  if (actions.data) {
    if (actions.data.length === 0) {
      return status === 'mission_completed' ? (
        <Text
          variant="body"
          className="px-1 text-start"
          style={{ color: tokens['text-secondary'] }}
        >
          {t('mobile:missions.action.empty')}
        </Text>
      ) : null;
    }
    return (
      <View className="gap-3">
        {actions.data.map((action) => (
          <FieldActionCard key={action.id} action={action} />
        ))}
      </View>
    );
  }
  if (actions.isError) {
    const error = toFormErrors(actions.error, 'other').form;
    return (
      <View className="gap-3">
        <FormMessage
          tone="danger"
          title={t('mobile:missions.action.loadError')}
          message={text(error ?? { key: 'errors:unknown_error' })}
        />
        <Button
          variant="outline"
          label={t('common:retry')}
          onPress={() => void actions.refetch()}
        />
      </View>
    );
  }
  return null;
}
