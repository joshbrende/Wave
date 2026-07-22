import { TrackCard } from '@/src/components/TrackBits';
import { EmptyState, FilterChip, PageHeader, SectionHeader } from '@/src/components/PageChrome';
import { fetchCategories, fetchTracks, groupCategories } from '@/src/lib/api';

export const dynamic = 'force-dynamic';

type BrowseProps = {
  searchParams: Promise<{ q?: string; category?: string; lens?: string }>;
};

export default async function BrowsePage({ searchParams }: BrowseProps) {
  const params = await searchParams;
  const isCommissionLens = params.lens === 'commission';
  const [categories, allTracks] = await Promise.all([
    fetchCategories().catch(() => []),
    fetchTracks({
      q: params.q,
      category: params.category,
      limit: 48,
    }).catch(() => []),
  ]);

  const tracks = isCommissionLens
    ? allTracks.filter((track) =>
        ['COMMISSION_ELIGIBLE', 'COMMISSIONED', 'COMMISSION_RELEASED'].includes(track.status),
      )
    : allTracks;

  const genreGroups = groupCategories(
    categories.filter((category) => category.source !== 'seed-legacy'),
  );
  const activeCategory = categories.find((category) => category.slug === params.category);

  function browseHref(next: { q?: string; category?: string; lens?: string }) {
    const search = new URLSearchParams();
    const q = next.q ?? params.q;
    const category = next.category;
    const lens = next.lens ?? (isCommissionLens ? 'commission' : undefined);
    if (q) search.set('q', q);
    if (category) search.set('category', category);
    if (lens) search.set('lens', lens);
    const query = search.toString();
    return `/browse${query ? `?${query}` : ''}`;
  }

  return (
    <>
      <PageHeader
        title="Browse"
        hint={
          activeCategory
            ? `${activeCategory.groupName ?? 'Genre'} · ${activeCategory.name}`
            : params.q
              ? `Results for “${params.q}”`
              : 'Browse the full genre catalog'
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <FilterChip href={browseHref({ lens: undefined, category: params.category })} active={!isCommissionLens}>
          All tracks
        </FilterChip>
        <FilterChip href={browseHref({ lens: 'commission', category: params.category })} active={isCommissionLens}>
          Commission pipeline
        </FilterChip>
      </div>

      <section className="mb-8 space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          <FilterChip href={browseHref({ category: undefined })} active={!params.category}>
            All genres
          </FilterChip>
          {activeCategory ? (
            <p className="text-sm text-muted-foreground">
              Showing <span className="font-medium text-foreground">{activeCategory.name}</span>
            </p>
          ) : null}
        </div>

        {genreGroups.map((group) => (
          <div key={group.groupSlug}>
            <SectionHeader title={group.groupName} hint={`${group.categories.length} genres`} />
            <div className="mt-3 flex flex-wrap gap-2">
              {group.categories.map((category) => (
                <FilterChip
                  key={category.id}
                  href={browseHref({ category: category.slug })}
                  active={params.category === category.slug}
                >
                  {category.name}
                </FilterChip>
              ))}
            </div>
          </div>
        ))}
      </section>

      {tracks.length === 0 ? (
        <EmptyState>No tracks match this filter.</EmptyState>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {tracks.map((track) => (
            <TrackCard key={track.id} track={track} queue={tracks} />
          ))}
        </div>
      )}
    </>
  );
}
