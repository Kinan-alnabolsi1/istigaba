// S10 screen harness: the real home, Alerts tab, alert detail and notification centre on the
// in-memory stack of ./chat-router (screens below the top stay mounted, lose focus and are hidden
// from queries, as in a native stack). Use with:
//   jest.mock('expo-router', () => require('./chat-router').routerMock);
import { Text } from '@istigaba/ui';
import { View } from 'react-native';
import { HomeScreen } from '../src/components/HomeScreen';
import { AreaAlertDetailScreen, AreaAlertsScreen } from '../src/features/area-alerts';
import { NotificationsScreen } from '../src/features/notifications';
import { RouteIndex, useStack, type Route } from './chat-router';

function ScreenFor({ route, withHome }: { route: Route; withHome: boolean }) {
  switch (route.pathname) {
    case '/':
      return withHome ? <HomeScreen /> : <Text testID="route-/">/</Text>;
    case '/alerts':
      return <AreaAlertsScreen />;
    case '/alerts/[alertId]':
      return <AreaAlertDetailScreen />;
    case '/notifications':
      return <NotificationsScreen />;
    default:
      return <Text testID={`route-${route.pathname}`}>{route.pathname}</Text>;
  }
}

/** Every screen of the stack; only the top one is visible to queries. */
export function AlertsFlowScreens({ withHome = false }: { withHome?: boolean }) {
  const stack = useStack();
  return (
    <>
      {stack.map((route, index) => {
        const top = index === stack.length - 1;
        return (
          <RouteIndex.Provider key={route.key} value={index}>
            <View
              style={top ? { flex: 1 } : { display: 'none' }}
              accessibilityElementsHidden={!top}
              importantForAccessibility={top ? 'auto' : 'no-hide-descendants'}
            >
              <ScreenFor route={route} withHome={withHome} />
            </View>
          </RouteIndex.Provider>
        );
      })}
    </>
  );
}
