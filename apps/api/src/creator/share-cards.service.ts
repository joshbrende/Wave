import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import { CatalogService } from '../catalog/catalog.service';
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  METRIC_LABELS,
  milestoneTemplate,
  trackSpotlightTemplate,
  type ShareMetric,
} from './share-card-templates';

export type { ShareMetric } from './share-card-templates';
export type ShareScope = 'profile' | 'track';
export type ShareTemplate = 'milestone' | 'trackSpotlight';

export type ShareCardRequest = {
  scope: ShareScope;
  trackId?: string;
  metric: ShareMetric;
  template: ShareTemplate;
};

const FONT_FAMILY = 'Space Mono';
const FONT_FILE = 'SpaceMono-Regular.ttf';

@Injectable()
export class ShareCardsService {
  private fontData: Buffer | null = null;

  constructor(private readonly catalog: CatalogService) {}

  async render(userId: string, request: ShareCardRequest): Promise<Buffer> {
    const metric = this.assertMetric(request.metric);

    let title = 'Wave';

    if (request.scope === 'track') {
      if (!request.trackId) {
        throw new ForbiddenException('A trackId is required for track share cards');
      }
      // Ownership is enforced here: getCreatorTrack throws NotFound for tracks
      // the creator does not own. We surface that as 403 so we never leak the
      // existence of another creator's track.
      try {
        const track = await this.catalog.getCreatorTrack(userId, request.trackId);
        title = track.title ?? title;
      } catch (error) {
        if (error instanceof NotFoundException) {
          throw new ForbiddenException('You do not own this track');
        }
        throw error;
      }
    }

    const stats = await this.catalog.getCreatorStats(userId, request.trackId);
    // Honest zeros only — never inflate. Whatever the aggregate returns is what
    // the card prints.
    const value = Number(stats[metric] ?? 0);

    const node =
      request.template === 'trackSpotlight'
        ? trackSpotlightTemplate({ metric, value, title })
        : milestoneTemplate({ metric, value, title });

    const svg = await satori(node as never, {
      width: CARD_WIDTH,
      height: CARD_HEIGHT,
      fonts: [
        { name: FONT_FAMILY, data: this.loadFont(), weight: 400, style: 'normal' },
        { name: FONT_FAMILY, data: this.loadFont(), weight: 700, style: 'normal' },
      ],
    });

    const resvg = new Resvg(svg, {
      fitTo: { mode: 'width', value: CARD_WIDTH },
      background: '#0A0810',
    });

    return Buffer.from(resvg.render().asPng());
  }

  private assertMetric(metric: string): ShareMetric {
    if (metric in METRIC_LABELS) {
      return metric as ShareMetric;
    }
    throw new ForbiddenException('Unsupported metric');
  }

  private loadFont(): Buffer {
    if (this.fontData) {
      return this.fontData;
    }

    const candidates = [
      join(__dirname, 'fonts', FONT_FILE),
      join(process.cwd(), 'src', 'creator', 'fonts', FONT_FILE),
      join(process.cwd(), 'dist', 'creator', 'fonts', FONT_FILE),
    ];

    const found = candidates.find((candidate) => existsSync(candidate));
    if (!found) {
      throw new Error(`Share-card font not found. Looked in: ${candidates.join(', ')}`);
    }

    this.fontData = readFileSync(found);
    return this.fontData;
  }
}
