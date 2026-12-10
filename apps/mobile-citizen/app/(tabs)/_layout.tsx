import { FileText, House, TriangleAlert, User, useTokens, type LucideIcon } from '@istigaba/ui';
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
      <Tabs.Screen
        name="reports"
        options={{ title: t('mobile:tabs.reports'), tabBarIcon: tabIcon(FileText) }}
      />
      {/* S10 P1 (FR-012, owner Q10): 3rd of 4 tabs, no tab badge (designs 01, 04). */}
      <Tabs.Screen
        name="alerts"
        options={{ title: t('mobile:tabs.alerts'), tabBarIcon: tabIcon(TriangleAlert) }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: t('mobile:tabs.profile'), tabBarIcon: tabIcon(User) }}
      />
    </Tabs>
  );
}
