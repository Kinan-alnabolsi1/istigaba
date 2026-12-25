// S8 P5 full-flow harness: the real AI assistant, voice, review and manual-form screens run one
// after another in one provider and one query cache (as in the app), driven by the in-memory router
// of ./ai-flow-router. Each route change mounts the next screen. The report detail and home are stubs
// (their own suites cover them): the flow ends when the app navigates there.
import { Text } from '@istigaba/ui';
import { View } from 'react-native';
import { AssistantScreen, DraftReviewScreen, VoiceMessageScreen } from '../src/features/ai-draft';
import { NewReportScreen } from '../src/features/reports';
import { RouteContext, screenId, useStack, useTop, type Route } from './ai-flow-router';

function RouteScreen({ route }: { route: Route | undefined }) {
  switch (route?.pathname) {
    case '/ai-draft':
      return <AssistantScreen />;
    case '/ai-draft/voice':
      return <VoiceMessageScreen />;
    case '/ai-draft/[draftId]':
      return <DraftReviewScreen />;
    case '/reports/new':
      return <NewReportScreen />;
    case '/reports/[id]':
      return <Text testID="route-report">{route.params.id ?? ''}</Text>;
    case '/':
      return <Text testID="route-home">home</Text>;
    default:
      return <Text testID="route-unknown">{route?.pathname ?? 'none'}</Text>;
  }
}

/** The screen of the top route; a new key per navigation remounts it, as a new stack screen. */
export function FlowScreens() {
  const { route, version: key } = useTop();
  return <RouteScreen key={key} route={route} />;
}

/**
 * The whole stack, as on a device: the screens below the top one stay mounted and keep their state
 * (the assistant under the review). Query the visible screen through `testID="stack-top"`.
 */
export function StackScreens() {
  const stack = useStack();
  return stack.map((route, index) => (
    <View key={screenId(route)} testID={index === stack.length - 1 ? 'stack-top' : 'stack-below'}>
      <RouteContext.Provider value={route}>
        <RouteScreen route={route} />
      </RouteContext.Provider>
    </View>
  ));
}
