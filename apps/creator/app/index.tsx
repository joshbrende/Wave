import { useAuth } from '@clerk/clerk-expo';
import { Redirect } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { tokens } from '../src/theme/tokens';

export default function IndexScreen() {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) {
    return (
      <View style={styles.container}>
        <ActivityIndicator color={tokens.colors.magenta} />
      </View>
    );
  }

  return <Redirect href={isSignedIn ? '/(app)/home' : '/sign-in'} />;
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    backgroundColor: tokens.colors.charcoal,
    flex: 1,
    justifyContent: 'center',
  },
});
