import { Tabs } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useAuth } from '@/auth/AuthContext'
import { useNotifications } from '@/notifications/NotificationsContext'
import { colors } from '@/theme/colors'

type IconName = keyof typeof Ionicons.glyphMap

function tabIcon(active: IconName, inactive: IconName) {
  return ({ color, focused, size }: { color: unknown; focused: boolean; size: number }) => (
    <Ionicons
      name={focused ? active : inactive}
      size={size}
      color={typeof color === 'string' ? color : colors.white}
    />
  )
}

export default function TabsLayout() {
  const { canViewWebsiteAnalytics, can } = useAuth()
  const { unreadCount } = useNotifications()
  const insets = useSafeAreaInsets()

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.gold,
        tabBarInactiveTintColor: 'rgba(231,236,241,0.58)',
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          backgroundColor: colors.ink,
          borderTopColor: 'rgba(255,255,255,0.08)',
          height: 68 + insets.bottom,
          paddingTop: 8,
          paddingBottom: 10 + insets.bottom,
        },
        tabBarLabelStyle: {
          fontSize: 9,
          fontWeight: '800',
          letterSpacing: 0.5,
          textTransform: 'uppercase',
        },
        tabBarBadgeStyle: {
          backgroundColor: colors.gold,
          color: colors.ink,
          fontSize: 10,
          fontWeight: '900',
        },
        sceneStyle: { backgroundColor: colors.canvas },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: tabIcon('home', 'home-outline'),
        }}
      />
      <Tabs.Screen
        name="quotes"
        options={{
          title: 'Quotes',
          tabBarIcon: tabIcon('document-text', 'document-text-outline'),
        }}
      />
      <Tabs.Screen
        name="ads"
        options={{
          title: 'Ads',
          href: can('ads.manage') ? undefined : null,
          tabBarIcon: tabIcon('megaphone', 'megaphone-outline'),
        }}
      />
      <Tabs.Screen
        name="analytics"
        options={{
          title: 'Stats',
          href: canViewWebsiteAnalytics ? undefined : null,
          tabBarIcon: tabIcon('stats-chart', 'stats-chart-outline'),
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          title: 'Alerts',
          tabBarBadge: unreadCount > 0 ? (unreadCount > 99 ? '99+' : unreadCount) : undefined,
          tabBarIcon: tabIcon('notifications', 'notifications-outline'),
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: 'Account',
          tabBarIcon: tabIcon('person-circle', 'person-circle-outline'),
        }}
      />
    </Tabs>
  )
}
