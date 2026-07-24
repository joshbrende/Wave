import { SetMetadata } from '@nestjs/common';

export const CACHE_RESPONSE = 'CACHE_RESPONSE';

export type CacheResponseMetadata = {
  ttlSec: number;
  tags: string[];
};

export const CacheResponse = (meta: CacheResponseMetadata) =>
  SetMetadata(CACHE_RESPONSE, meta);
