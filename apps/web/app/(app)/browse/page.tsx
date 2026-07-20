import { TrackCard } from '@/src/components/TrackBits';
import { EmptyState, FilterChip, PageHeader } from '@/src/components/PageChrome';
import { fetchCategories, fetchTracks } from '@/src/lib/api';

export const dynamic = 'force-dynamic';

type BrowseProps = {
  searchParams: Promise<{ q?: string; category?: string; lens?: string }>;
};

export default async function BrowsePage({ searchParams }: BrowseProps) {
  const params = await searchParams;
  const [categories, allTracks] = await Promise.all([
    fetchCategories(),
    fetchTracks({
      q: params.q,
      category: params.category,
      limit: 48,
    }),
  ]);

  const tracks =
    params.lens === 'commission'
      ? allTracks.filter((track) =>
          ['COMMISSION_ELIGIBLE', 'COMMISSIONED', 'COMMISSION_RELEASED'].includes(track.status),
        )
      : params.lens === 'partner'
        ? allTracks.filter((track) => Boolean(track.partner))
        : allTracks;

  function lensHref(lens?: string) {
    const search = new URLSearchParams();
    if (params.q) search.set('q', params.q);
    if (params.category) search.set('category', params.category);
    if (lens) search.set('lens', lens);
    const query = search.toString();
    return `/browse${query ? `?${query}` : ''}`;
  }

  return (
    <>
      <PageHeader
        title="Browse"
        hint={params.q ? `Results for “${params.q}”` : 'AI catalog with studio attribution'}
      />

      <div className="mb-3 flex flex-wrap gap-2">
        <FilterChip href={lensHref(undefined)} active={!params.lens}>
          All AI tracks
        </FilterChip>
        <FilterChip href={lensHref('commission')} active={params.lens === 'commission'}>
          Commission pipeline
        </FilterChip>
        <FilterChip href={lensHref('partner')} active={params.lens === 'partner'}>
          Partner studios
        </FilterChip>
      </div>

      <div className="mb-8 flex flex-wrap gap-2">
        <FilterChip
          href={
            params.q || params.lens
              ? `/browse?${new URLSearchParams({
                  ...(params.q ? { q: params.q } : {}),
                  ...(params.lens ? { lens: params.lens } : {}),
                }).toString()}`
              : '/browse'
          }
          active={!params.category}
        >
          All genres
        </FilterChip>
        {categories.map((category) => {
          const search = new URLSearchParams();
          search.set('category', category.slug);
          if (params.q) search.set('q', params.q);
          if (params.lens) search.set('lens', params.lens);
          return (
            <FilterChip
              key={category.id}
              href={`/browse?${search.toString()}`}
              active={params.category === category.slug}
            >
              {category.name}
            </FilterChip>
          );
        })}
      </div>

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
