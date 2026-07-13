import 'reflect-metadata';
import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClerkAuthGuard } from '../../src/common/guards/clerk-auth.guard';
import { ListenerController } from '../../src/listener/listener.controller';
import { ListenerService } from '../../src/listener/listener.service';

class TestAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<{ user?: { id: string } }>();
    request.user = { id: 'user-1' };
    return true;
  }
}

describe('ListenerController', () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    await app?.close();
  });

  it('toggles saves for the authenticated listener', async () => {
    const listener = {
      toggleSave: vi.fn().mockResolvedValue({ trackId: 'track-1', saved: true }),
    };
    app = await createListenerApp(listener);

    await request(app.getHttpServer())
      .post('/v1/listener/saves')
      .send({ trackId: 'track-1' })
      .expect(201)
      .expect({ trackId: 'track-1', saved: true });
    expect(listener.toggleSave).toHaveBeenCalledWith('user-1', 'track-1');
  });

  it('lists saves for the authenticated listener', async () => {
    const listener = {
      listSaves: vi.fn().mockResolvedValue([
        { id: 'save-1', userId: 'user-1', trackId: 'track-1' },
      ]),
    };
    app = await createListenerApp(listener);

    await request(app.getHttpServer())
      .get('/v1/listener/saves')
      .expect(200)
      .expect([{ id: 'save-1', userId: 'user-1', trackId: 'track-1' }]);
    expect(listener.listSaves).toHaveBeenCalledWith('user-1');
  });

  it('upserts valid ratings for the authenticated listener', async () => {
    const listener = {
      rateTrack: vi.fn().mockResolvedValue({ trackId: 'track-1', score: 4 }),
    };
    app = await createListenerApp(listener);

    await request(app.getHttpServer())
      .post('/v1/listener/ratings')
      .send({ trackId: 'track-1', score: 4 })
      .expect(201)
      .expect({ trackId: 'track-1', score: 4 });
    expect(listener.rateTrack).toHaveBeenCalledWith('user-1', 'track-1', 4);
  });

  it('rejects invalid rating scores before calling the service', async () => {
    const listener = {
      rateTrack: vi.fn(),
    };
    app = await createListenerApp(listener);

    await request(app.getHttpServer())
      .post('/v1/listener/ratings')
      .send({ trackId: 'track-1', score: 6 })
      .expect(400);
    expect(listener.rateTrack).not.toHaveBeenCalled();
  });

  it('toggles follows for the authenticated listener', async () => {
    const listener = {
      toggleFollow: vi
        .fn()
        .mockResolvedValue({ creatorProfileId: 'creator-1', following: true }),
    };
    app = await createListenerApp(listener);

    await request(app.getHttpServer())
      .post('/v1/listener/follows')
      .send({ creatorProfileId: 'creator-1' })
      .expect(201)
      .expect({ creatorProfileId: 'creator-1', following: true });
    expect(listener.toggleFollow).toHaveBeenCalledWith('user-1', 'creator-1');
  });

  it('lists follows for the authenticated listener', async () => {
    const listener = {
      listFollows: vi.fn().mockResolvedValue([
        { id: 'follow-1', userId: 'user-1', creatorProfileId: 'creator-1' },
      ]),
    };
    app = await createListenerApp(listener);

    await request(app.getHttpServer())
      .get('/v1/listener/follows')
      .expect(200)
      .expect([
        { id: 'follow-1', userId: 'user-1', creatorProfileId: 'creator-1' },
      ]);
    expect(listener.listFollows).toHaveBeenCalledWith('user-1');
  });
});

async function createListenerApp(listener: Partial<ListenerService>) {
  const moduleRef = await Test.createTestingModule({
    controllers: [ListenerController],
    providers: [{ provide: ListenerService, useValue: listener }],
  })
    .overrideGuard(ClerkAuthGuard)
    .useClass(TestAuthGuard)
    .compile();
  const app = moduleRef.createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.setGlobalPrefix('v1');
  await app.init();
  return app;
}
