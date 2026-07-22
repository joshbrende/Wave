import {
  BadRequestException,
  Controller,
  Headers,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  PayloadTooLargeException,
  Put,
  RawBodyRequest,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { DirectUploadToken } from './adapters/in-memory-object-storage.adapter';
import { OBJECT_STORAGE, ObjectStoragePort } from './ports/object-storage.port';

export const MAX_DIRECT_UPLOAD_BYTES = 52_428_800;

type DirectUploadStorage = ObjectStoragePort & {
  consumeSignedPutToken(token: string): DirectUploadToken | undefined;
};

@Controller()
export class DirectUploadController {
  constructor(@Inject(OBJECT_STORAGE) private readonly objectStorage: ObjectStoragePort) {}

  @Put('media/direct/:token')
  @HttpCode(200)
  async put(
    @Param('token') token: string,
    @Headers('content-type') contentType: string | undefined,
    @Req() req: RawBodyRequest<Request>,
  ): Promise<void> {
    const upload = this.consumeToken(token);
    if (!upload) {
      throw new NotFoundException('Upload token is invalid or expired');
    }

    if (!contentType || normalizeContentType(contentType) !== normalizeContentType(upload.contentType)) {
      throw new BadRequestException('Content-Type does not match the signed upload');
    }

    const body = req.rawBody ?? (Buffer.isBuffer(req.body) ? req.body : undefined);
    if (!body) {
      throw new BadRequestException('Missing raw request body');
    }
    if (body.byteLength > MAX_DIRECT_UPLOAD_BYTES) {
      throw new PayloadTooLargeException(`Upload exceeds ${MAX_DIRECT_UPLOAD_BYTES} bytes`);
    }

    await this.objectStorage.putObject(upload.key, body, upload.contentType);
  }

  private consumeToken(token: string): DirectUploadToken | undefined {
    const storage = this.objectStorage as Partial<DirectUploadStorage>;
    return storage.consumeSignedPutToken?.(token);
  }
}

function normalizeContentType(value: string): string {
  return value.split(';', 1)[0].trim().toLowerCase();
}
