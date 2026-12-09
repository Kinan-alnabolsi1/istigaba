// Chat with the operations room (FR-025), route /chat/[reportId] (owner Q2). Opened from report
// tracking (design 05) and "SOS sent" (design 07); Back returns to that screen.
//
// S9 P2 shell only: it checks the route's report id and wires the P1 data layer (report + thread),
// so loading, not found and load errors are handled. The thread, the header details, the anonymity
// banner and the composer of design 12 are P3 and are not built here.
// A missing or malformed id sends no request (plan §7 P2.2).
// No design (needs review): the invalid-link, loading, not-found and load-error states.
import { toFormErrors } from '@istigaba/mobile-auth';
import { Button, FormMessage, Text, useTokens } from '@istigaba/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { BackHeader } from '../../../components/BackHeader';
import { Screen } from '../../../components/Screen';
import { useMessageText } from '../../../lib/messages';
import { useChatMessages } from '../hooks/useChatMessages';
import { useChatReport } from '../hooks/useChatReport';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The route parameter as a report id, or undefined when it is missing or not a UUID. */
export function parseReportId(value: string | string[] | undefined): string | undefined {
  return typeof value === 'string' && UUID.test(value) ? value : undefined;
}

function ChatBody({ reportId }: { reportId: string }) {
  const { t } = useTranslation();
  const tokens = useTokens();
  const text = useMessageText();
  const { report } = useChatReport(reportId);
  const chat = useChatMessages(reportId);

  const notFound = chat.isNotFound || (report.error as { status?: number } | null)?.status === 404;
  if (notFound) return <FormMessage tone="info" message={t('mobile:chat.notFound')} />;

  const error = chat.query.isError && !chat.query.data ? chat.query.error : report.error;
  if ((chat.query.isError && !chat.query.data) || report.isError) {
    const message = toFormErrors(error, 'other').form ?? { key: 'errors:unknown_error' };
    return (
      <View className="gap-3">
        <FormMessage tone="danger" title={t('mobile:chat.loadError')} message={text(message)} />
        <Button
          variant="outline"
          label={t('mobile:chat.retry')}
          onPress={() => {
            if (chat.query.isError) void chat.query.refetch();
            if (report.isError) void report.refetch();
          }}
        />
      </View>
    );
  }

  if (!chat.query.data || !report.data) {
    return (
      <Text className="text-start" style={{ color: tokens['text-secondary'] }}>
        {t('mobile:chat.loading')}
      </Text>
    );
  }

  // P3 renders the thread and the composer of design 12 here.
  return <View testID="chat-ready" />;
}

export function ChatScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { reportId: param } = useLocalSearchParams<{ reportId?: string }>();
  const reportId = parseReportId(param);

  return (
    <View className="flex-1 bg-background">
      <BackHeader title={t('mobile:chat.title')} onBack={() => router.back()} />
      <Screen header>
        {reportId ? (
          <ChatBody reportId={reportId} />
        ) : (
          <FormMessage tone="info" message={t('mobile:chat.invalidLink')} />
        )}
      </Screen>
    </View>
  );
}
