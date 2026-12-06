import { Bell, House, User, useTokens, type LucideIcon } from '@istigaba/ui';
import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View, type ColorValue } from 'react-native';

/** Tab icon with the design's 3 px indicator above the active tab (DESIGN_TOKENS.md tabbar-active). */
function tabIcon(Icon: LucideIcon) {
  function TabIcon({ focused, color }: { focused: boolean; color: ColorValue }) {
    return (
      <View className="items-center">
        {focused ? (
          <View
            className="absolute h-[3px] w-10 rounded-full"
            style={{ top: -9, backgroundColor: color }}
          />
        ) : null}
        <Icon size={24} color={color} strokeWidth={focused ? 2.25 : 1.75} />
      </View>
    );
  }
  return TabIcon;
}

export default function TabsLayout() {
  const { t } = useTranslation();
  const tokens = useTokens();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: tokens['tabbar-active'],
        tabBarInactiveTintColor: tokens['tabbar-inactive'],
        tabBarLabelStyle: { fontSize: 12 },
        tabBarStyle: { backgroundColor: tokens.tabbar, borderTopColor: tokens.border },
        sceneStyle: { backgroundColor: tokens.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: t('mobile:tabs.home'), tabBarIcon: tabIcon(House) }}
      />
      {/* S6 (owner Q1): Home, Notifications, Account; Missions and Unit replace Home in S7. */}
      <Tabs.Screen
        name="notifications"
        options={{ title: t('mobile:tabs.notifications'), tabBarIcon: tabIcon(Bell) }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: t('mobile:tabs.profile'), tabBarIcon: tabIcon(User) }}
      />
    </Tabs>
  );
}
