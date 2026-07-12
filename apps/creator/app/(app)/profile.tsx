import { StyleSheet, Text, View } from 'react-native';

import { tokens } from '../../src/theme/tokens';

export default function ProfileScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Profile</Text>
      <Text style={styles.copy}>Creator profile editing is intentionally deferred.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: tokens.colors.charcoal,
    flex: 1,
    gap: tokens.space.sm,
    padding: tokens.space.lg,
    paddingTop: tokens.space.xl,
  },
  copy: {
    color: tokens.colors.beige,
    fontSize: 16,
    lineHeight: 24,
  },
  title: {
    color: tokens.colors.white,
    fontSize: 32,
    fontWeight: '800',
  },
});
