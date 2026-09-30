import type { StorageDriver, PutOptions, StorageConfig } from "./interface";

type S3ClientType = any;
type S3ModuleType = any;
type PresignerModuleType = any;

export class S3StorageDriver implements StorageDriver {
  private bucket: string;
  private region: string;
  private endpoint: string | undefined;
  private accessKeyId: string;
  private secretAccessKey: string;
  private configured: boolean;

  constructor(config: StorageConfig) {
    this.bucket = config.s3Bucket || "";
    this.region = config.s3Region || "auto";
    this.endpoint = config.s3Endpoint;
    this.accessKeyId = config.s3AccessKeyId || "";
    this.secretAccessKey = config.s3SecretAccessKey || "";
    this.configured = !!(
      this.bucket &&
      this.accessKeyId &&
      this.secretAccessKey
    );
  }

  private checkConfigured(): void {
    if (!this.configured) {
      throw new Error(
        "S3 storage driver is not configured. Set S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY environment variables."
      );
    }
  }

  private async getClient(): Promise<S3ModuleType> {
    try {
      // Dynamic import to avoid requiring SDK at compile time
      const moduleName = "@aws-sdk/client-s3";
      return await import(/* webpackIgnore: true */ moduleName);
    } catch {
      throw new Error(
        "S3 SDK not installed. Run: npm install @aws-sdk/client-s3 @aws-sdk/s3-request-presigner"
      );
    }
  }

  private async getPresigner(): Promise<PresignerModuleType> {
    try {
      // Dynamic import to avoid requiring SDK at compile time
      const moduleName = "@aws-sdk/s3-request-presigner";
      return await import(/* webpackIgnore: true */ moduleName);
    } catch {
      throw new Error(
        "S3 SDK not installed. Run: npm install @aws-sdk/client-s3 @aws-sdk/s3-request-presigner"
      );
    }
  }

  private async createS3Client(): Promise<S3ClientType> {
    this.checkConfigured();
    const { S3Client } = await this.getClient();

    return new S3Client({
      region: this.region,
      endpoint: this.endpoint,
      credentials: {
        accessKeyId: this.accessKeyId,
        secretAccessKey: this.secretAccessKey,
      },
      forcePathStyle: !!this.endpoint,
    });
  }

  async put(key: string, data: Buffer, options?: PutOptions): Promise<void> {
    const { PutObjectCommand } = await this.getClient();
    const client = await this.createS3Client();

    await client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: data,
        ContentType: options?.contentType,
        Metadata: options?.metadata,
      })
    );
  }

  async get(key: string): Promise<Buffer | null> {
    const { GetObjectCommand } = await this.getClient();
    const client = await this.createS3Client();

    try {
      const response = await client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: key,
        })
      );

      if (!response.Body) {
        return null;
      }

      const chunks: Uint8Array[] = [];
      const stream = response.Body as AsyncIterable<Uint8Array>;
      for await (const chunk of stream) {
        chunks.push(chunk);
      }

      return Buffer.concat(chunks);
    } catch (error: any) {
      if (error.name === "NoSuchKey" || error.$metadata?.httpStatusCode === 404) {
        return null;
      }
      throw error;
    }
  }

  async getSignedUrl(
    key: string,
    expiresInSeconds: number = 3600
  ): Promise<string> {
    const { GetObjectCommand } = await this.getClient();
    const { getSignedUrl } = await this.getPresigner();
    const client = await this.createS3Client();

    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
    });

    return await getSignedUrl(client, command, { expiresIn: expiresInSeconds });
  }

  async delete(key: string): Promise<void> {
    const { DeleteObjectCommand } = await this.getClient();
    const client = await this.createS3Client();

    await client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      })
    );
  }

  async exists(key: string): Promise<boolean> {
    const { HeadObjectCommand } = await this.getClient();
    const client = await this.createS3Client();

    try {
      await client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: key,
        })
      );
      return true;
    } catch (error: any) {
      if (error.name === "NotFound" || error.$metadata?.httpStatusCode === 404) {
        return false;
      }
      throw error;
    }
  }

  async list(prefix: string): Promise<string[]> {
    const { ListObjectsV2Command } = await this.getClient();
    const client = await this.createS3Client();

    const results: string[] = [];
    let continuationToken: string | undefined;

    do {
      const response = await client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: prefix,
          ContinuationToken: continuationToken,
        })
      );

      for (const object of response.Contents || []) {
        if (object.Key) {
          results.push(object.Key);
        }
      }

      continuationToken = response.NextContinuationToken;
    } while (continuationToken);

    return results;
  }

  isConfigured(): boolean {
    return this.configured;
  }
}
