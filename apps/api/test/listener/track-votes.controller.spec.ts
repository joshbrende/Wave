import 'reflect-metadata';
import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClerkAuthGuard } from '../../src/common/guards/clerk-auth.guard';
import { IdentityService } from '../../src/identity/identity.service';
import { TrackVotesController } from '../../src/listener/track-votes.controller';
import { TrackVotesService } from '../../src/listener/track-votes.service';

class TestAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<{ user?: { id: string } }>();
    req.user = { id: 'user-1' };
    return true;
  }
}

describe('TrackVotesController', () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    await app?.close();
  });

  it('casts a vote for the authenticated listener', async () => {
    const trackVotes = {
      cast: vi.fn().mockResolvedValue({ voteCount: 1, hasVoted: true }),
    };
    app = await createApp(trackVotes, TestAuthGuard);

    await request(app.getHttpServer())
      .post('/v1/listener/tracks/track-1/votes')
      .expect(201)
      .expect({ voteCount: 1, hasVoted: true });
    expect(trackVotes.cast).toHaveBeenCalledWith('track-1', 'user-1');
  });

  it('returns 401 when casting a vote without authentication', async () => {
    const trackVotes = { cast: vi.fn() };
    app = await createRealGuardApp(trackVotes);

    await request(app.getHttpServer())
      .post('/v1/listener/tracks/track-1/votes')
      .expect(401);
    expect(trackVotes.cast).not.toHaveBeenCalled();
  });

  it('returns vote status for an anonymous listener', async () => {
    const trackVotes = {
      getStatus: vi.fn().mockResolvedValue({ voteCount: 4, hasVoted: false }),
    };
    app = await createApp(trackVotes, TestAuthGuard);

    await request(app.getHttpServer())
      .get('/v1/listener/tracks/track-1/votes')
      .expect(200)
      .expect({ voteCount: 4, hasVoted: false });
  });
});

async function createApp(
  trackVotes: Partial<TrackVotesService>,
  guard: new (...args: never[]) => CanActivate,
) {
  const { OptionalClerkAuthGuard } = await import(
    '../../src/common/guards/optional-clerk-auth.guard'
  );
  const moduleRef = await Test.createTestingModule({
    controllers: [TrackVotesController],
    providers: [{ provide: TrackVotesService, useValue: trackVotes }],
  })
    .overrideGuard(ClerkAuthGuard)
    .useClass(guard)
    .overrideGuard(OptionalClerkAuthGuard)
    .useClass(guard)
    .compile();
  const app = moduleRef.createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.setGlobalPrefix('v1');
  await app.init();
  return app;
}

async function createRealGuardApp(trackVotes: Partial<TrackVotesService>) {
  const realGuard = new ClerkAuthGuard(
    { get: () => undefined } as unknown as ConfigService,
    {} as IdentityService,
  );
  const moduleRef = await Test.createTestingModule({
    controllers: [TrackVotesController],
    providers: [{ provide: TrackVotesService, useValue: trackVotes }],
  })
    .overrideGuard(ClerkAuthGuard)
    .useValue(realGuard)
    .compile();
  const app = moduleRef.createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.setGlobalPrefix('v1');
  await app.init();
  return app;
}
