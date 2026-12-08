// S8 P5 full-flow harness: the real AI assistant, voice, review and manual-form screens run one
// after another in one provider and one query cache (as in the app), driven by the in-memory router
// of ./ai-flow-router. Each route change mounts the next screen. The report detail and home are stubs
// (their own suites cover them): the flow ends when the app navigates there.
import { Text } from '@istigaba/ui';
import { AssistantScreen, DraftReviewScreen, VoiceMessageScreen } from '../src/features/ai-draft';
import { NewReportScreen } from '../src/features/reports';
import { useTop } from './ai-flow-router';

/** The screen of the top route; a new key per navigation remounts it, as a new stack screen. */
export function FlowScreens() {
  const { route, version: key } = useTop();
  switch (route?.pathname) {
    case '/ai-draft':
      return <AssistantScreen key={key} />;
    case '/ai-draft/voice':
      return <VoiceMessageScreen key={key} />;
    case '/ai-draft/[draftId]':
      return <DraftReviewScreen key={key} />;
    case '/reports/new':
      return <NewReportScreen key={key} />;
    case '/reports/[id]':
      return <Text testID="route-report">{route.params.id ?? ''}</Text>;
    case '/':
      return <Text testID="route-home">home</Text>;
    default:
      return <Text testID="route-unknown">{route?.pathname ?? 'none'}</Text>;
  }
}
