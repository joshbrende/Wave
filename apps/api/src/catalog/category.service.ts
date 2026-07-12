import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CategoryService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.category.findMany({
      orderBy: {
        slug: 'asc',
      },
      select: {
        id: true,
        slug: true,
        name: true,
        source: true,
      },
    });
  }
}
