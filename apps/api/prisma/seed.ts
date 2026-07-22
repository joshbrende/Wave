import { OutputClass, PrismaClient, TrackStatus } from '@prisma/client';
import { createHash } from 'node:crypto';
import { DEFAULT_SPLITS } from '../src/billing/split-table.service';
import { GENRE_CATALOG } from './genre-catalog';

const prisma = new PrismaClient();

const generationPlatforms: Array<{
  slug: string;
  name: string;
  defaultOutputClass: OutputClass;
  sortOrder: number;
}> = [
  { slug: 'suno', name: 'Suno', defaultOutputClass: OutputClass.FULL_SONG, sortOrder: 1 },
  { slug: 'udio', name: 'Udio', defaultOutputClass: OutputClass.FULL_SONG, sortOrder: 2 },
  { slug: 'gemini-lyria', name: 'Gemini Lyria', defaultOutputClass: OutputClass.FULL_SONG, sortOrder: 3 },
  { slug: 'eleven-music', name: 'Eleven Music', defaultOutputClass: OutputClass.FULL_SONG, sortOrder: 4 },
  { slug: 'stable-audio', name: 'Stable Audio', defaultOutputClass: OutputClass.INSTRUMENTAL, sortOrder: 10 },
  { slug: 'soundraw', name: 'Soundraw', defaultOutputClass: OutputClass.INSTRUMENTAL, sortOrder: 11 },
  { slug: 'beatoven', name: 'Beatoven', defaultOutputClass: OutputClass.INSTRUMENTAL, sortOrder: 12 },
  { slug: 'aiva', name: 'AIVA', defaultOutputClass: OutputClass.INSTRUMENTAL, sortOrder: 13 },
  { slug: 'boomy', name: 'Boomy', defaultOutputClass: OutputClass.INSTRUMENTAL, sortOrder: 14 },
  { slug: 'landr-composer', name: 'LANDR Composer', defaultOutputClass: OutputClass.DAW_ASSISTED, sortOrder: 20 },
  { slug: 'roland-melody-flip', name: 'Roland Melody Flip', defaultOutputClass: OutputClass.DAW_ASSISTED, sortOrder: 21 },
  { slug: 'kg-studio', name: 'K.G.Studio', defaultOutputClass: OutputClass.DAW_ASSISTED, sortOrder: 22 },
  { slug: 'ai-music-workspace', name: 'AI Music Workspace', defaultOutputClass: OutputClass.DAW_ASSISTED, sortOrder: 23 },
  { slug: 'the-muse', name: 'The Muse', defaultOutputClass: OutputClass.OPEN_SOURCE, sortOrder: 30 },
  { slug: 'mcp-music-studio', name: 'MCP Music Studio', defaultOutputClass: OutputClass.OPEN_SOURCE, sortOrder: 31 },
  { slug: 'wave-seed', name: 'Wave Seed', defaultOutputClass: OutputClass.OPEN_SOURCE, sortOrder: 32 },
  { slug: 'wave-draft', name: 'Draft', defaultOutputClass: OutputClass.OPEN_SOURCE, sortOrder: 999 },
];

const demoTracks = [
  { title: 'Tempered Song', creator: 'Miaow', category: 'synth-pop', durationMs: 200_000 },
  { title: 'Spring Rain', creator: 'Lauren Cox', category: 'neon-soul', durationMs: 186_000 },
  { title: 'Listen Wind', creator: 'Lauren Cox', category: 'synth-fiction', durationMs: 214_000 },
  { title: 'Breaking Me', creator: 'Dan Doorack', category: 'vocal-forge', durationMs: 198_000 },
  { title: 'Little Town', creator: 'Chris Fox', category: 'synth-pop', durationMs: 176_000 },
  { title: 'CRT Lullaby', creator: 'Neon Archive', category: 'neon-soul', durationMs: 232_000 },
  { title: 'Magenta Highway', creator: 'Tape Ghost', category: 'synth-fiction', durationMs: 205_000 },
  { title: 'Beige Static', creator: 'VHS Kids', category: 'synth-pop', durationMs: 169_000 },
  { title: 'Orange Dial', creator: 'Signal Room', category: 'vocal-forge', durationMs: 221_000 },
  { title: 'Yellow Leader', creator: 'Chart Pulse', category: 'synth-pop', durationMs: 193_000 },
  { title: 'Red Overscan', creator: 'Scanline', category: 'neon-soul', durationMs: 248_000 },
  { title: 'Wavelength Warmup', creator: 'Studio Wavelength', category: 'synth-fiction', durationMs: 181_000 },
];

function apiKeyHash(raw: string) {
  return createHash('sha256').update(raw).digest('hex');
}

async function main() {
  await Promise.all(
    generationPlatforms.map((platform) =>
      prisma.generationPlatform.upsert({
        where: { slug: platform.slug },
        update: {
          name: platform.name,
          defaultOutputClass: platform.defaultOutputClass,
          sortOrder: platform.sortOrder,
          active: true,
        },
        create: {
          slug: platform.slug,
          name: platform.name,
          defaultOutputClass: platform.defaultOutputClass,
          sortOrder: platform.sortOrder,
          active: true,
        },
      }),
    ),
  );

  const waveSeedPlatform = await prisma.generationPlatform.findUniqueOrThrow({
    where: { slug: 'wave-seed' },
  });

  await Promise.all(
    GENRE_CATALOG.map((category) =>
      prisma.category.upsert({
        where: { slug: category.slug },
        update: {
          name: category.name,
          source: category.source,
          groupSlug: category.groupSlug,
          groupName: category.groupName,
          groupSort: category.groupSort,
          sortOrder: category.sortOrder,
        },
        create: {
          slug: category.slug,
          name: category.name,
          source: category.source,
          groupSlug: category.groupSlug,
          groupName: category.groupName,
          groupSort: category.groupSort,
          sortOrder: category.sortOrder,
        },
      }),
    ),
  );

  await Promise.all(
    Object.entries(DEFAULT_SPLITS).map(([name, rulesJson]) =>
      prisma.splitTable.upsert({
        where: { name },
        update: { version: 1, active: true, rulesJson },
        create: { name, version: 1, active: true, rulesJson },
      }),
    ),
  );

  const chart = await prisma.chartDefinition.upsert({
    where: { slug: 'global' },
    update: { name: 'Global', windowDays: 7 },
    create: { slug: 'global', name: 'Global', windowDays: 7 },
  });

  const partner = await prisma.partner.upsert({
    where: { slug: 'wavelength-demo' },
    update: {
      name: 'Wavelength Demo',
      brandingName: 'Demo',
      apiKeyHash: apiKeyHash('demo-local-key'),
      defaultPlatformId: waveSeedPlatform.id,
    },
    create: {
      name: 'Wavelength Demo',
      slug: 'wavelength-demo',
      brandingName: 'Demo',
      apiKeyHash: apiKeyHash('demo-local-key'),
      defaultPlatformId: waveSeedPlatform.id,
    },
  });

  const demoOutputClass = OutputClass.FULL_SONG;
  const demoPlatformId = partner.defaultPlatformId ?? waveSeedPlatform.id;
  const categoryRows = await prisma.category.findMany();
  const categoryBySlug = new Map(categoryRows.map((row) => [row.slug, row]));

  const creatorByName = new Map<string, string>();
  for (const [index, name] of [...new Set(demoTracks.map((t) => t.creator))].entries()) {
    const clerkUserId = `seed-demo-creator-${index + 1}`;
    const user = await prisma.user.upsert({
      where: { clerkUserId },
      update: { displayName: name, email: `${clerkUserId}@demo.wavelength.local` },
      create: {
        clerkUserId,
        displayName: name,
        email: `${clerkUserId}@demo.wavelength.local`,
        roles: ['CREATOR', 'LISTENER'],
      },
    });

    const profile = await prisma.creatorProfile.upsert({
      where: { userId: user.id },
      update: { bio: 'Demo creator', verified: index < 3 },
      create: { userId: user.id, bio: 'Demo creator', verified: index < 3 },
    });
    creatorByName.set(name, profile.id);
  }

  const seededTrackIds: string[] = [];

  for (const [index, demo] of demoTracks.entries()) {
    const externalId = `demo-${String(index + 1).padStart(2, '0')}`;
    const category = categoryBySlug.get(demo.category);
    const track = await prisma.track.upsert({
      where: {
        partnerId_partnerExternalId: {
          partnerId: partner.id,
          partnerExternalId: externalId,
        },
      },
      update: {
        title: demo.title,
        status: TrackStatus.PUBLISHED,
        aiOrigin: true,
        outputClass: demoOutputClass,
        generationPlatformId: demoPlatformId,
        durationMs: demo.durationMs,
        creatorId: creatorByName.get(demo.creator),
        objectKey: `demo/${externalId}`,
      },
      create: {
        title: demo.title,
        status: TrackStatus.PUBLISHED,
        aiOrigin: true,
        outputClass: demoOutputClass,
        generationPlatformId: demoPlatformId,
        durationMs: demo.durationMs,
        partnerId: partner.id,
        partnerExternalId: externalId,
        creatorId: creatorByName.get(demo.creator),
        objectKey: `demo/${externalId}`,
      },    });

    seededTrackIds.push(track.id);

    if (category) {
      await prisma.trackCategory.upsert({
        where: {
          trackId_categoryId: {
            trackId: track.id,
            categoryId: category.id,
          },
        },
        update: {},
        create: {
          trackId: track.id,
          categoryId: category.id,
        },
      });
    }
  }

  const existingDemoSnapshot = await prisma.chartSnapshot.findFirst({
    where: {
      chartId: chart.id,
      entries: {
        some: {
          track: {
            partnerExternalId: { startsWith: 'demo-' },
          },
        },
      },
    },
    select: { id: true },
  });

  if (!existingDemoSnapshot && seededTrackIds.length) {
    await prisma.chartSnapshot.create({
      data: {
        chartId: chart.id,
        entries: {
          create: seededTrackIds.map((trackId, index) => ({
            trackId,
            rank: index + 1,
            score: 1000 - index * 37,
          })),
        },
      },
    });
  }

  // Demo commission surfaces for Wave web
  const voteTrackId = seededTrackIds[0];
  const tbaTrackId = seededTrackIds[1];
  const releasedTrackId = seededTrackIds[2];

  if (voteTrackId) {
    await prisma.track.update({
      where: { id: voteTrackId },
      data: { status: TrackStatus.COMMISSION_ELIGIBLE },
    });

    const existingVoteCampaign = await prisma.commissionCampaign.findFirst({
      where: { trackId: voteTrackId, status: 'voting_open' },
      select: { id: true },
    });

    if (!existingVoteCampaign) {
      await prisma.commissionCampaign.create({
        data: {
          trackId: voteTrackId,
          status: 'voting_open',
          votingClosesAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          shortlist: {
            create: [
              { displayName: 'Nova Vale', sortOrder: 0, preCommitted: true },
              { displayName: 'Iris Circuit', sortOrder: 1 },
              { displayName: 'Juno Flux', sortOrder: 2 },
              { displayName: 'Reed Static', sortOrder: 3 },
            ],
          },
        },
      });
    }
  }

  if (tbaTrackId) {
    await prisma.track.update({
      where: { id: tbaTrackId },
      data: { status: TrackStatus.COMMISSIONED },
    });

    const existingTba = await prisma.commissionCampaign.findFirst({
      where: { trackId: tbaTrackId, status: 'artist_confirmed' },
      include: { shortlist: true },
    });

    if (!existingTba) {
      const tba = await prisma.commissionCampaign.create({
        data: {
          trackId: tbaTrackId,
          status: 'artist_confirmed',
          shortlist: {
            create: [
              { displayName: 'Hidden Winner', sortOrder: 0 },
              { displayName: 'Runner Up', sortOrder: 1 },
              { displayName: 'Third Call', sortOrder: 2 },
            ],
          },
        },
        include: { shortlist: true },
      });
      const winner = tba.shortlist.find((entry) => entry.sortOrder === 0);
      if (winner) {
        await prisma.commissionCampaign.update({
          where: { id: tba.id },
          data: { winnerShortlistId: winner.id },
        });
      }
    }
  }

  if (releasedTrackId) {
    await prisma.track.update({
      where: { id: releasedTrackId },
      data: { status: TrackStatus.COMMISSION_RELEASED },
    });

    const existingReleased = await prisma.commissionCampaign.findFirst({
      where: { trackId: releasedTrackId, status: 'released' },
      include: { shortlist: true },
    });

    if (!existingReleased) {
      const released = await prisma.commissionCampaign.create({
        data: {
          trackId: releasedTrackId,
          status: 'released',
          shortlist: {
            create: [
              { displayName: 'Ava Lin', sortOrder: 0 },
              { displayName: 'Kai Morrow', sortOrder: 1 },
              { displayName: 'Sable Quinn', sortOrder: 2 },
            ],
          },
        },
        include: { shortlist: true },
      });
      const winner = released.shortlist.find((entry) => entry.sortOrder === 0);
      if (winner) {
        await prisma.commissionCampaign.update({
          where: { id: released.id },
          data: { winnerShortlistId: winner.id },
        });
      }

      const alreadyRelease = await prisma.release.findFirst({
        where: { trackId: releasedTrackId, kind: 'commissioned' },
      });
      if (!alreadyRelease) {
        await prisma.release.create({
          data: {
            trackId: releasedTrackId,
            kind: 'commissioned',
            title: 'Listen Wind — Commission Drop',
          },
        });
      }
    }
  }

  // Claim inbox: partner-ingested, no creator yet
  await prisma.track.upsert({
    where: {
      partnerId_partnerExternalId: {
        partnerId: partner.id,
        partnerExternalId: 'demo-unclaimed-01',
      },
    },
    update: {
      title: 'Unclaimed Signal',
      status: TrackStatus.UNCLAIMED,
      aiOrigin: true,
      outputClass: demoOutputClass,
      generationPlatformId: demoPlatformId,
      durationMs: 195_000,
      creatorId: null,
      objectKey: 'demo/demo-unclaimed-01',
    },
    create: {
      title: 'Unclaimed Signal',
      status: TrackStatus.UNCLAIMED,
      aiOrigin: true,
      outputClass: demoOutputClass,
      generationPlatformId: demoPlatformId,
      durationMs: 195_000,
      partnerId: partner.id,
      partnerExternalId: 'demo-unclaimed-01',
      creatorId: null,
      objectKey: 'demo/demo-unclaimed-01',
    },
  });

  const adminClerkId = process.env.SEED_ADMIN_CLERK_USER_ID?.trim();
  if (adminClerkId) {
    await prisma.user.upsert({
      where: { clerkUserId: adminClerkId },
      update: {
        roles: ['ADMIN', 'LISTENER', 'CREATOR'],
      },
      create: {
        clerkUserId: adminClerkId,
        displayName: 'Wave Admin',
        email: `${adminClerkId.replace(/[^a-zA-Z0-9_-]/g, '_')}@admin.wavelength.local`,
        roles: ['ADMIN', 'LISTENER', 'CREATOR'],
      },
    });
    console.log(`Seeded ADMIN role for clerkUserId=${adminClerkId}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
