import { Bell, Crosshair, FileText, User, useTokens, type LucideIcon } from '@istigaba/ui';
import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View, type ColorValue } from 'react-native';
import { UnitLocationUpdates } from '../../src/features/unit';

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
    <>
      {/* S7 P5a: foreground unit location every 60 s while on duty (owner Q10); stops on sign-out. */}
      <UnitLocationUpdates />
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
        {/* S7 (owner Q1): Missions, Unit, Notifications, Account (designs 02, 09, 10). */}
        <Tabs.Screen
          name="index"
          options={{ title: t('mobile:tabs.missions'), tabBarIcon: tabIcon(FileText) }}
        />
        <Tabs.Screen
          name="unit"
          options={{ title: t('mobile:tabs.unit'), tabBarIcon: tabIcon(Crosshair) }}
        />
        <Tabs.Screen
          name="notifications"
          options={{ title: t('mobile:tabs.notifications'), tabBarIcon: tabIcon(Bell) }}
        />
        <Tabs.Screen
          name="profile"
          options={{ title: t('mobile:tabs.profile'), tabBarIcon: tabIcon(User) }}
        />
      </Tabs>
    </>
  );
}
