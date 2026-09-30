import { LocalStorageDriver } from "./local";
import { S3StorageDriver } from "./s3";
import { getStorageConfig, type StorageDriver, type StorageConfig } from "./interface";

export type { StorageDriver, PutOptions, StorageConfig } from "./interface";
export { LocalStorageDriver } from "./local";
export { S3StorageDriver } from "./s3";
export { tenantPrefix, tenantStorageKey, isKeyInTenant } from "./keys";

let storageInstance: StorageDriver | null = null;

export function createStorage(config?: StorageConfig): StorageDriver {
  const cfg = config || getStorageConfig();

  if (cfg.driver === "s3") {
    return new S3StorageDriver(cfg);
  }

  return new LocalStorageDriver(cfg.localBasePath, cfg.localBaseUrl);
}

export function getStorage(): StorageDriver {
  if (!storageInstance) {
    storageInstance = createStorage();
  }
  return storageInstance;
}

export function resetStorage(): void {
  storageInstance = null;
}
