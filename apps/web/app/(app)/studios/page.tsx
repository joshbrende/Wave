import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, FeatureStrip, InfoPanel, PageHeader, SectionHeader } from '@/src/components/PageChrome';
import { fetchTracks } from '@/src/lib/api';

export const dynamic = 'force-dynamic';

export default async function StudiosPage() {
  const tracks = await fetchTracks({ limit: 48 }).catch(() => []);
  const partners = new Map<string, { name: string; count: number; slug: string }>();

  for (const track of tracks) {
    if (!track.partner) continue;
    const existing = partners.get(track.partner.id);
    if (existing) {
      existing.count += 1;
    } else {
      partners.set(track.partner.id, {
        name: track.partner.name,
        slug: track.partner.slug,
        count: 1,
      });
    }
  }

  const rows = [...partners.values()].sort((a, b) => b.count - a.count);

  return (
    <>
      <PageHeader title="AI studios" hint="Partner generation pipelines into Wave" />

      <FeatureStrip
        items={[
          {
            title: 'Partner ingest',
            body: 'Studios push catalog with attribution, rights, and quality scorecards back.',
          },
          {
            title: 'Creator claims',
            body: 'Human creators can claim AI-origin works with verified precedence.',
          },
          {
            title: 'Revenue splits',
            body: 'Streaming, boosts, and commission releases allocate via Wave ledger rules.',
          },
        ]}
      />

      <section className="mb-8">
        <SectionHeader title="Studios in this catalog" hint={`${rows.length} partners`} />
        {rows.length === 0 ? (
          <EmptyState>No partner-attributed tracks yet.</EmptyState>
        ) : (
          <div className="flex flex-col gap-2">
            {rows.map((partner) => (
              <Card key={partner.slug}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div>
                    <p className="text-sm font-semibold">{partner.name}</p>
                    <p className="text-xs text-muted-foreground">{partner.slug}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="secondary">Partner studio</Badge>
                    <Badge variant="outline">{partner.count} tracks</Badge>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      <InfoPanel title="Built for AI-first distribution">
        <p>
          Wave is built for AI-first distribution — not a legacy artist clone. Studios (Suno-class
          tools and beyond) get charts signal, co-branding, and commission economics.
        </p>
        <p>
          <Link href="/commission">See commission desk →</Link>
        </p>
      </InfoPanel>
    </>
  );
}
