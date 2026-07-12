export const OBJECT_STORAGE = Symbol('OBJECT_STORAGE');

export interface ObjectStoragePort {
  putObject(key: string, body: Buffer, contentType: string): Promise<void>;
  getSignedGetUrl(key: string, expiresSeconds: number): Promise<string>;
}
