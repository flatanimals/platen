import { promises as fs } from "fs";
import path from "path";
import type { StorageDriver, PutOptions } from "./interface";

export class LocalStorageDriver implements StorageDriver {
  private basePath: string;
  private baseUrl: string;

  constructor(basePath: string = ".storage", baseUrl: string = "/api/storage") {
    this.basePath = basePath;
    this.baseUrl = baseUrl;
  }

  private getFilePath(key: string): string {
    const sanitizedKey = key.replace(/\.\./g, "").replace(/^\//, "");
    return path.join(this.basePath, sanitizedKey);
  }

  async put(key: string, data: Buffer, _options?: PutOptions): Promise<void> {
    const filePath = this.getFilePath(key);
    const dir = path.dirname(filePath);

    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(filePath, data);
  }

  async get(key: string): Promise<Buffer | null> {
    const filePath = this.getFilePath(key);

    try {
      return await fs.readFile(filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        return null;
      }
      throw error;
    }
  }

  async getSignedUrl(key: string, _expiresInSeconds?: number): Promise<string> {
    const sanitizedKey = key.replace(/\.\./g, "").replace(/^\//, "");
    return `${this.baseUrl}/${sanitizedKey}`;
  }

  async delete(key: string): Promise<void> {
    const filePath = this.getFilePath(key);

    try {
      await fs.unlink(filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }
    }
  }

  async exists(key: string): Promise<boolean> {
    const filePath = this.getFilePath(key);

    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  async list(prefix: string): Promise<string[]> {
    const dirPath = this.getFilePath(prefix);
    const results: string[] = [];

    try {
      const entries = await fs.readdir(dirPath, { withFileTypes: true });

      for (const entry of entries) {
        const entryPath = path.join(prefix, entry.name);
        if (entry.isFile()) {
          results.push(entryPath);
        } else if (entry.isDirectory()) {
          const nested = await this.list(entryPath);
          results.push(...nested);
        }
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }
    }

    return results;
  }
}
