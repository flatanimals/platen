export interface StorageDriver {
  put(key: string, data: Buffer, options?: PutOptions): Promise<void>;

  get(key: string): Promise<Buffer | null>;

  getSignedUrl(key: string, expiresInSeconds?: number): Promise<string>;

  delete(key: string): Promise<void>;

  exists(key: string): Promise<boolean>;

  list(prefix: string): Promise<string[]>;
}

export interface PutOptions {
  contentType?: string;
  metadata?: Record<string, string>;
}

export interface StorageConfig {
  driver: "local" | "s3";
  localBasePath?: string;
  localBaseUrl?: string;
  s3Bucket?: string;
  s3Region?: string;
  s3Endpoint?: string;
  s3AccessKeyId?: string;
  s3SecretAccessKey?: string;
}

export function getStorageConfig(): StorageConfig {
  const driver = (process.env.STORAGE_DRIVER || "local") as "local" | "s3";

  return {
    driver,
    localBasePath: process.env.STORAGE_LOCAL_PATH || ".storage",
    localBaseUrl: process.env.STORAGE_LOCAL_URL || "/api/storage",
    s3Bucket: process.env.S3_BUCKET,
    s3Region: process.env.S3_REGION || "auto",
    s3Endpoint: process.env.S3_ENDPOINT,
    s3AccessKeyId: process.env.S3_ACCESS_KEY_ID,
    s3SecretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
  };
}
