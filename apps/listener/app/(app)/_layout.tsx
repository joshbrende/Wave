import { useAuth } from '@clerk/clerk-expo';
import { Redirect, Tabs } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { tokens } from '../../src/theme/tokens';

export default function AppTabsLayout() {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={tokens.colors.magenta} />
      </View>
    );
  }

  if (!isSignedIn) {
    return <Redirect href="/sign-in" />;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: tokens.colors.magenta,
        tabBarInactiveTintColor: tokens.colors.beige,
        tabBarStyle: {
          backgroundColor: tokens.colors.charcoal,
          borderTopColor: tokens.colors.purple,
        },
      }}
    >
      <Tabs.Screen name="home" options={{ title: 'Home' }} />
      <Tabs.Screen name="browse" options={{ title: 'Browse' }} />
      <Tabs.Screen name="commission" options={{ title: 'Commission' }} />
      <Tabs.Screen name="charts" options={{ title: 'Charts' }} />
      <Tabs.Screen name="library" options={{ title: 'Library' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
      <Tabs.Screen name="track/[id]" options={{ href: null }} />
      <Tabs.Screen name="commission/[id]" options={{ href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  loading: {
    alignItems: 'center',
    backgroundColor: tokens.colors.charcoal,
    flex: 1,
    justifyContent: 'center',
  },
});
