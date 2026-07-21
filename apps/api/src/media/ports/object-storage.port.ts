export const OBJECT_STORAGE = Symbol('OBJECT_STORAGE');

export interface ObjectStoragePort {
  putObject(key: string, body: Buffer, contentType: string): Promise<void>;
  getObject(key: string): Promise<Buffer>;
  deleteObject(key: string): Promise<void>;
  objectExists(key: string): Promise<boolean>;
  getSignedGetUrl(key: string, expiresSeconds: number): Promise<string>;
  getSignedPutUrl(key: string, contentType: string, expiresSeconds: number): Promise<string>;
}
