import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, FeatureStrip, PageHeader, SectionHeader } from '@/src/components/PageChrome';
import { fetchGenerationPlatforms, fetchTracks, outputClassLabel } from '@/src/lib/api';

export const dynamic = 'force-dynamic';

export default async function StudiosPage() {
  const [platforms, tracks] = await Promise.all([
    fetchGenerationPlatforms().catch(() => []),
    fetchTracks({ limit: 100 }).catch(() => []),
  ]);
  const trackCounts = new Map<string, number>();

  for (const track of tracks) {
    const slug = track.generationPlatform?.slug;
    if (!slug) continue;
    trackCounts.set(slug, (trackCounts.get(slug) ?? 0) + 1);
  }

  return (
    <>
      <PageHeader title="Studios" hint="Generation platforms represented in the Wave catalog" />

      <FeatureStrip
        items={[
          {
            title: 'Generation platforms',
            body: 'See the tools represented across the current catalog.',
          },
          {
            title: 'Output details',
            body: 'Each platform includes its default output class for discovery.',
          },
          {
            title: 'Catalog signals',
            body: 'Track counts reflect the loaded catalog sample, not the full archive.',
          },
        ]}
      />

      <section className="mb-8">
        <SectionHeader
          title="Platforms in this catalog"
          hint={`From loaded catalog · ${platforms.length} platforms`}
        />
        {platforms.length === 0 ? (
          <EmptyState>No generation platforms are available yet.</EmptyState>
        ) : (
          <div className="flex flex-col gap-2">
            {platforms.map((platform) => (
              <Card key={platform.slug}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div>
                    <p className="text-sm font-semibold">{platform.name}</p>
                    <p className="text-xs text-muted-foreground">{platform.slug}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="secondary">
                      {outputClassLabel(platform.defaultOutputClass) ?? platform.defaultOutputClass}
                    </Badge>
                    <Badge variant="outline">{trackCounts.get(platform.slug) ?? 0} tracks</Badge>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
