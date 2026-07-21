import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { raw } from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { InMemoryObjectStorageAdapter } from '../../src/media/adapters/in-memory-object-storage.adapter';
import {
  DirectUploadController,
  MAX_DIRECT_UPLOAD_BYTES,
} from '../../src/media/direct-upload.controller';
import { OBJECT_STORAGE } from '../../src/media/ports/object-storage.port';

type DirectUploadStorage = InMemoryObjectStorageAdapter & {
  getObject(key: string): Promise<Buffer>;
  objectExists(key: string): Promise<boolean>;
  getSignedPutUrl(key: string, contentType: string, expiresSeconds: number): Promise<string>;
  consumeSignedPutToken(token: string): {
    key: string;
    contentType: string;
  };
};

describe('InMemoryObjectStorageAdapter direct uploads', () => {
  it('stores a signed upload that can be retrieved', async () => {
    const storage = new InMemoryObjectStorageAdapter() as DirectUploadStorage;
    const body = Buffer.from('audio bytes');
    const signedUrl = await storage.getSignedPutUrl('creator/demo.mp3', 'audio/mpeg', 60);
    const token = new URL(signedUrl).pathname.split('/').at(-1)!;
    const upload = storage.consumeSignedPutToken(token);

    await storage.putObject(upload.key, body, upload.contentType);

    await expect(storage.objectExists('creator/demo.mp3')).resolves.toBe(true);
    await expect(storage.getObject('creator/demo.mp3')).resolves.toEqual(body);
  });

  it('reports a missing object as absent', async () => {
    const storage = new InMemoryObjectStorageAdapter() as DirectUploadStorage;

    await expect(storage.objectExists('creator/missing.mp3')).resolves.toBe(false);
  });
});

describe('DirectUploadController', () => {
  let app: INestApplication | undefined;

  afterEach(async () => {
    await app?.close();
  });

  it('stores a body through a signed PUT URL', async () => {
    const storage = new InMemoryObjectStorageAdapter();
    const moduleRef = await Test.createTestingModule({
      controllers: [DirectUploadController],
      providers: [{ provide: OBJECT_STORAGE, useValue: storage }],
    }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('v1');
    app.use(raw({ type: '*/*', limit: MAX_DIRECT_UPLOAD_BYTES }));
    await app.init();

    const signedUrl = await storage.getSignedPutUrl('creator/direct.mp3', 'audio/mpeg', 60);
    const path = new URL(signedUrl).pathname;
    const body = Buffer.from('signed upload body');

    const response = await request(app.getHttpServer())
      .put(path)
      .set('Content-Type', 'audio/mpeg')
      .send(body);

    expect(response).toMatchObject({ status: 200, body: {} });

    await expect(storage.getObject('creator/direct.mp3')).resolves.toEqual(body);
  });
});
