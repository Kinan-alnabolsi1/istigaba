// Mission detail, read only (FR-031; designs 03, 04, 05, 07). Navy bar with back arrow, a title by
// status and the mission status chip. Active missions: summary with the reporter row, progress,
// location card and report attachments. Completed and cancelled missions: the compact summary and
// progress of design 07; a cancelled mission also shows the neutral notice of owner Q7 (no design).
// P3: the bottom bar with the next transition and the notified footnote (MissionActions, FR-032).
// P4 (FR-033, D-04): on_site and mission_completed missions list their field action reports and offer
// "Add field action report" (design 05) / "Add another action report" + "Back to missions" with the
// "unit's part is done" callout (design 07). Not here: realtime (P7). The mission refetches when the
// app returns to the foreground and after each transition answer; there is no polling.
// A 404 means the assignment is not (or no longer) the unit's: the not-found message is shown, the
// missions list is refreshed and "Back to missions" returns to it. Loading and errors: no design.
import { isApiError } from '@istigaba/api-client';
import { toFormErrors } from '@istigaba/mobile-auth';
import { Button, FormMessage, Pencil, Text, useTokens } from '@istigaba/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppBar } from '../../../components/AppBar';
import { useMessageText } from '../../../lib/messages';
import type { MissionDetail } from '../api/missions.api';
import { AttachmentsBlock } from '../components/AttachmentsBlock';
import { FieldActionsBlock } from '../components/FieldActionsBlock';
import { LocationCard } from '../components/LocationCard';
import { MissionActions } from '../components/MissionActions';
import { MissionStatusBadge } from '../components/MissionStatusBadge';
import { MissionStepper } from '../components/MissionStepper';
import { MissionSummaryCard } from '../components/MissionSummaryCard';
import { canReportAction, detailTitleKey, isTerminal } from '../format';
import { missionsKeys, useMission } from '../hooks/useMissions';

function MissionBody({ mission }: { mission: MissionDetail }) {
  const { t } = useTranslation();
  const terminal = isTerminal(mission.mission_status);
  return (
    <>
      {mission.mission_status === 'cancelled' ? (
        <FormMessage tone="info" message={t('mobile:missions.detail.cancelledNotice')} />
      ) : null}
      <MissionSummaryCard mission={mission} />
      <MissionStepper mission={mission} />
      {terminal ? null : (
        <>
          <LocationCard report={mission.report} />
          <AttachmentsBlock attachments={mission.attachments} />
        </>
      )}
      {canReportAction(mission.mission_status) ? (
        <FieldActionsBlock assignmentId={mission.id} status={mission.mission_status} />
      ) : null}
      {mission.mission_status === 'mission_completed' ? (
        <FormMessage tone="info" message={t('mobile:missions.action.doneNotice')} />
      ) : null}
    </>
  );
}

/** Field action buttons under the transition (designs 05, 07); none before on site or when cancelled. */
function ActionReportButtons({ mission }: { mission: MissionDetail }) {
  const { t } = useTranslation();
  const router = useRouter();
  const openForm = () =>
    router.push({
      pathname: '/missions/[assignmentId]/action',
      params: { assignmentId: mission.id },
    });
  if (mission.mission_status === 'on_site') {
    return (
      <Button
        variant="outline"
        icon={Pencil}
        label={t('mobile:missions.action.add')}
        onPress={openForm}
      />
    );
  }
  // TB-S7-3: another action report only while the report is not closed.
  return (
    <>
      {mission.report.status === 'closed' ? null : (
        <Button
          variant="outline"
          icon={Pencil}
          label={t('mobile:missions.action.addAnother')}
          onPress={openForm}
        />
      )}
      <Button
        label={t('mobile:missions.detail.backToMissions')}
        onPress={() => router.dismissTo('/')}
      />
    </>
  );
}

export function MissionDetailScreen() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const text = useMessageText();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { assignmentId } = useLocalSearchParams<{ assignmentId?: string }>();
  const id = typeof assignmentId === 'string' && assignmentId ? assignmentId : undefined;
  const mission = useMission(id);
  const notFound = isApiError(mission.error) && mission.error.status === 404;

  useEffect(() => {
    if (notFound) void queryClient.invalidateQueries({ queryKey: missionsKeys.lists });
  }, [notFound, queryClient]);

  let body;
  if (notFound || !id) {
    body = (
      <View className="gap-3">
        <FormMessage tone="info" message={t('errors:not_found')} />
        <Button
          variant="outline"
          label={t('mobile:missions.detail.backToMissions')}
          onPress={() => router.dismissTo('/')}
        />
      </View>
    );
  } else if (mission.data) {
    body = <MissionBody mission={mission.data} />;
  } else if (mission.isError) {
    const error = toFormErrors(mission.error, 'other').form;
    body = (
      <View className="gap-3">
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
      <Text className="text-start" style={{ color: tokens['text-secondary'] }}>
        {t('common:loading')}
      </Text>
    );
  }

  const data = notFound ? undefined : mission.data;
  return (
    <View className="flex-1 bg-background">
      <AppBar
        title={data ? t(detailTitleKey(data.mission_status)) : t('mobile:missions.title')}
        onBack={() => router.back()}
        backLabel={t('mobile:missions.detail.back')}
        action={data ? <MissionStatusBadge status={data.mission_status} /> : undefined}
      />
      <SafeAreaView edges={['bottom']} className="flex-1">
        <ScrollView testID="mission-detail" contentContainerClassName="grow gap-3 p-4">
          {body}
        </ScrollView>
        {data && id ? (
          <MissionActions
            assignmentId={id}
            status={data.mission_status}
            secondary={
              canReportAction(data.mission_status) ? (
                <ActionReportButtons mission={data} />
              ) : undefined
            }
          />
        ) : null}
      </SafeAreaView>
    </View>
  );
}
