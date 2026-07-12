import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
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
