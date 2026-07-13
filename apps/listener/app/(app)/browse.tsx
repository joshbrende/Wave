import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useListenerApi, type CatalogCategory, type CatalogTrack } from '../../src/api/listener';
import { BrandHeader, TrackCard } from '../../src/components/listener';
import { tokens } from '../../src/theme/tokens';

export default function BrowseScreen() {
  const listenerApi = useListenerApi();
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [tracks, setTracks] = useState<CatalogTrack[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);

    Promise.all([
      listenerApi.listCategories(),
      listenerApi.listCatalogTracks({ category: selectedCategory, q }),
    ])
      .then(([nextCategories, nextTracks]) => {
        if (!active) {
          return;
        }
        setCategories(nextCategories);
        setTracks(nextTracks);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load catalog');
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [listenerApi, q, selectedCategory]);

  return (
    <ScrollView contentContainerStyle={styles.content} style={styles.container}>
      <BrandHeader
        copy="Search the public catalog or filter by seeded listener categories."
        eyebrow="Browse"
        title="Find your next AI track."
      />

      <TextInput
        autoCapitalize="none"
        onChangeText={setQ}
        placeholder="Search tracks"
        placeholderTextColor={tokens.colors.muted}
        style={styles.search}
        value={q}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips}>
        <Pressable
          onPress={() => setSelectedCategory(null)}
          style={({ pressed }) => [
            styles.chip,
            !selectedCategory && styles.chipSelected,
            pressed && styles.chipPressed,
          ]}
        >
          <Text style={[styles.chipText, !selectedCategory && styles.chipTextSelected]}>All</Text>
        </Pressable>
        {categories.map((category) => {
          const selected = selectedCategory === category.slug;
          return (
            <Pressable
              key={category.id}
              onPress={() => setSelectedCategory(selected ? null : category.slug)}
              style={({ pressed }) => [
                styles.chip,
                selected && styles.chipSelected,
                pressed && styles.chipPressed,
              ]}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{category.name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {loading ? <ActivityIndicator color={tokens.colors.magenta} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!loading && !error && tracks.length === 0 ? <Text style={styles.empty}>No tracks match this search.</Text> : null}
      {tracks.map((track) => (
        <TrackCard key={track.id} track={track} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  chip: {
    borderColor: tokens.colors.purple,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: tokens.space.sm,
    paddingHorizontal: tokens.space.md,
    paddingVertical: tokens.space.sm,
  },
  chipPressed: {
    transform: [{ scale: 0.98 }],
  },
  chipSelected: {
    backgroundColor: tokens.colors.magenta,
    borderColor: tokens.colors.magenta,
  },
  chipText: {
    color: tokens.colors.beige,
    fontFamily: tokens.fonts.body,
    fontSize: 13,
    fontWeight: '800',
  },
  chipTextSelected: {
    color: tokens.colors.white,
  },
  chips: {
    marginRight: -tokens.space.lg,
  },
  container: {
    backgroundColor: tokens.colors.charcoal,
    flex: 1,
    gap: tokens.space.md,
  },
  content: {
    gap: tokens.space.md,
    padding: tokens.space.lg,
    paddingBottom: tokens.space.xl,
  },
  empty: {
    color: tokens.colors.beige,
    fontFamily: tokens.fonts.body,
    fontSize: 15,
  },
  error: {
    color: tokens.colors.orange,
    fontFamily: tokens.fonts.body,
    fontSize: 15,
  },
  search: {
    backgroundColor: '#111111',
    borderColor: tokens.colors.purple,
    borderRadius: 16,
    borderWidth: 1,
    color: tokens.colors.white,
    fontFamily: tokens.fonts.body,
    fontSize: 16,
    paddingHorizontal: tokens.space.md,
    paddingVertical: tokens.space.md,
  },
});
