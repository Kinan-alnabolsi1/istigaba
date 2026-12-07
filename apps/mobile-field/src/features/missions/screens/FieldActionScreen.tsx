// Field action report screen (FR-033, D-04; design 06). The mission comes from the detail cache or the
// server. The form is offered only while the mission is on_site or mission_completed (D-04); the
// server still decides (409). A cancelled mission shows the neutral cancelled notice (owner Q7) and an
// earlier status the "not yet" notice (no design). A 404 means the mission is not the unit's: the
// not-found message and "Back to missions". Loading and errors have no design.
import { isApiError } from '@istigaba/api-client';
import { toFormErrors } from '@istigaba/mobile-auth';
import { Button, FormMessage, Text, useTokens } from '@istigaba/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppBar } from '../../../components/AppBar';
import { useMessageText } from '../../../lib/messages';
import type { MissionDetail } from '../api/missions.api';
import { FieldActionForm } from '../components/FieldActionForm';
import { canReportAction } from '../format';
import { useMission } from '../hooks/useMissions';

function Notice({
  message,
  action,
}: {
  message: string;
  action: { label: string; onPress: () => void };
}) {
  return (
    <View className="gap-3 p-4">
      <FormMessage tone="info" message={message} />
      <Button variant="outline" label={action.label} onPress={action.onPress} />
    </View>
  );
}

export function FieldActionScreen() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const text = useMessageText();
  const router = useRouter();
  const { assignmentId } = useLocalSearchParams<{ assignmentId?: string }>();
  const id = typeof assignmentId === 'string' && assignmentId ? assignmentId : undefined;
  const mission = useMission(id);
  const notFound = isApiError(mission.error) && mission.error.status === 404;
  const back = { label: t('mobile:missions.detail.back'), onPress: () => router.back() };

  const forMission = (data: MissionDetail) => {
    if (data.mission_status === 'cancelled') {
      return <Notice message={t('mobile:missions.detail.cancelledNotice')} action={back} />;
    }
    if (!canReportAction(data.mission_status)) {
      return <Notice message={t('mobile:missions.action.notAllowed')} action={back} />;
    }
    return <FieldActionForm mission={data} onSent={() => router.back()} />;
  };

  let body;
  if (notFound || !id) {
    body = (
      <Notice
        message={t('errors:not_found')}
        action={{
          label: t('mobile:missions.detail.backToMissions'),
          onPress: () => router.dismissTo('/'),
        }}
      />
    );
  } else if (mission.data) {
    body = forMission(mission.data);
  } else if (mission.isError) {
    const error = toFormErrors(mission.error, 'other').form;
    body = (
      <View className="gap-3 p-4">
        <FormMessage
          tone="danger"
          title={t('mobile:missions.detail.loadError')}
          message={text(error ?? { key: 'errors:unknown_error' })}
        />
        <Button
          variant="outline"
          label={t('common:retry')}
          onPress={() => void mission.refetch()}
        />
      </View>
    );
  } else {
    body = (
      <Text className="p-4 text-start" style={{ color: tokens['text-secondary'] }}>
        {t('common:loading')}
      </Text>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <AppBar
        title={t('mobile:missions.action.title')}
        onBack={() => router.back()}
        backLabel={t('mobile:missions.detail.back')}
      />
      <SafeAreaView edges={['bottom']} className="flex-1">
        {body}
      </SafeAreaView>
    </View>
  );
}
