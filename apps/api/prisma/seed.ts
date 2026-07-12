import { PrismaClient } from '@prisma/client';
import { DEFAULT_SPLITS } from '../src/billing/split-table.service';

const prisma = new PrismaClient();

async function main() {
  await Promise.all(
    Object.entries(DEFAULT_SPLITS).map(([name, rulesJson]) =>
      prisma.splitTable.upsert({
        where: {
          name,
        },
        update: {
          version: 1,
          active: true,
          rulesJson,
        },
        create: {
          name,
          version: 1,
          active: true,
          rulesJson,
        },
      }),
    ),
  );

  await prisma.chartDefinition.upsert({
    where: {
      slug: 'global',
    },
    update: {
      name: 'Global',
      windowDays: 7,
    },
    create: {
      slug: 'global',
      name: 'Global',
      windowDays: 7,
    },
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
