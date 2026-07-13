import { StyleSheet, Text, View } from 'react-native';

export default function HomeScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.brand}>Wavelength</Text>
      <Text style={styles.copy}>Listener app coming online.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: {
    color: '#FFFFFF',
    fontSize: 48,
    fontWeight: '900',
    letterSpacing: -1.5,
  },
  container: {
    alignItems: 'center',
    backgroundColor: '#1A1A1A',
    flex: 1,
    gap: 12,
    justifyContent: 'center',
    padding: 24,
  },
  copy: {
    color: '#C4B59A',
    fontSize: 16,
  },
});
