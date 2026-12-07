// Bottom action bar of the mission detail (FR-032; designs 03, 04, 05): the one next step of the chain
// and the note that the reporter and the operations room are notified (FR-038 is server side).
// "Mission completed" asks for confirmation first because it is terminal (owner Q5; the dialog has
// no design and uses the app's Alert pattern). En route and on site send at once, as designed.
// While a request runs the button is busy and disabled. A failure shows a localized callout above the
// button and keeps the last confirmed status. The callout also stays when the refetched mission has
// no next step (e.g. cancelled after a 409), so the reason is visible.
// P4: the optional `secondary` slot holds the field action buttons of designs 05 and 07 under the
// transition (FR-033). Not here: the location send after a transition (P5a).
import { toFormErrors } from '@istigaba/mobile-auth';
import {
  Button,
  Check,
  FormMessage,
  MapPin,
  Send,
  Text,
  useTokens,
  type LucideIcon,
} from '@istigaba/ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, View } from 'react-native';
import { useMessageText } from '../../../lib/messages';
import type { MissionStatus } from '../api/missions.api';
import { nextTransition, type MissionTransition } from '../format';
import { useMissionTransition } from '../hooks/useMissionTransition';

const BUTTON: Record<MissionTransition, { label: string; icon: LucideIcon }> = {
  markEnRoute: { label: 'mobile:missions.transition.enRoute', icon: Send },
  markOnSite: { label: 'mobile:missions.transition.onSite', icon: MapPin },
  // Design 05 draws this button green; there is no filled success-button token (Track A request).
  markMissionCompleted: { label: 'mobile:missions.transition.complete', icon: Check },
};

export function MissionActions({
  assignmentId,
  status,
  secondary,
}: {
  assignmentId: string;
  status: MissionStatus;
  secondary?: ReactNode;
}) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const text = useMessageText();
  const transition = useMissionTransition(assignmentId);
  const next = nextTransition(status);
  const error = transition.error ? toFormErrors(transition.error, 'other').form : null;

  if (!next && !error && !secondary) return null;

  const press = (step: MissionTransition) => {
    if (step !== 'markMissionCompleted') {
      transition.run(step);
      return;
    }
    Alert.alert(
      t('mobile:missions.transition.confirmCompleteTitle'),
      t('mobile:missions.transition.confirmCompleteBody'),
      [
        { text: t('mobile:missions.transition.confirmCancel'), style: 'cancel' },
        {
          text: t('mobile:missions.transition.confirmComplete'),
          onPress: () => transition.run(step),
        },
      ],
    );
  };

  return (
    <View
      testID="mission-actions"
      className="gap-2 border-t px-4 pb-2 pt-3"
      style={{ backgroundColor: tokens.card, borderColor: tokens.border }}
    >
      {error ? (
        <FormMessage
          tone="danger"
          title={t('mobile:missions.transition.failed')}
          message={text(error)}
        />
      ) : null}
      {next ? (
        <>
          <Button
            label={t(BUTTON[next].label)}
            icon={BUTTON[next].icon}
            loading={transition.isPending}
            onPress={() => press(next)}
          />
          <Text
            variant="caption"
            className="text-center"
            style={{ color: tokens['text-secondary'] }}
          >
            {t('mobile:missions.transition.footnote')}
          </Text>
        </>
      ) : null}
      {secondary}
    </View>
  );
}
