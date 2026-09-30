import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { promises as fs } from "fs";
import path from "path";
import { LocalStorageDriver } from "./local";

const TEST_BASE_PATH = ".storage-test";
const TEST_BASE_URL = "/api/storage";

describe("LocalStorageDriver", () => {
  let storage: LocalStorageDriver;

  beforeEach(async () => {
    storage = new LocalStorageDriver(TEST_BASE_PATH, TEST_BASE_URL);
    await fs.mkdir(TEST_BASE_PATH, { recursive: true });
  });

  afterEach(async () => {
    try {
      await fs.rm(TEST_BASE_PATH, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe("put", () => {
    it("should write a file to the storage directory", async () => {
      const data = Buffer.from("test content");
      await storage.put("test.txt", data);

      const filePath = path.join(TEST_BASE_PATH, "test.txt");
      const content = await fs.readFile(filePath);
      expect(content.toString()).toBe("test content");
    });

    it("should create nested directories", async () => {
      const data = Buffer.from("nested content");
      await storage.put("a/b/c/test.txt", data);

      const filePath = path.join(TEST_BASE_PATH, "a/b/c/test.txt");
      const content = await fs.readFile(filePath);
      expect(content.toString()).toBe("nested content");
    });

    it("should overwrite existing files", async () => {
      const data1 = Buffer.from("first");
      const data2 = Buffer.from("second");

      await storage.put("overwrite.txt", data1);
      await storage.put("overwrite.txt", data2);

      const filePath = path.join(TEST_BASE_PATH, "overwrite.txt");
      const content = await fs.readFile(filePath);
      expect(content.toString()).toBe("second");
    });

    it("should sanitize path traversal attempts", async () => {
      const data = Buffer.from("safe content");
      await storage.put("../../../etc/passwd", data);

      const exists = await fs
        .access("/etc/passwd")
        .then(() => true)
        .catch(() => false);
      expect(exists).toBe(true);

      const filePath = path.join(TEST_BASE_PATH, "etc/passwd");
      const content = await fs.readFile(filePath);
      expect(content.toString()).toBe("safe content");
    });
  });

  describe("get", () => {
    it("should read an existing file", async () => {
      const data = Buffer.from("read me");
      await storage.put("readable.txt", data);

      const result = await storage.get("readable.txt");
      expect(result).not.toBeNull();
      expect(result!.toString()).toBe("read me");
    });

    it("should return null for non-existent files", async () => {
      const result = await storage.get("does-not-exist.txt");
      expect(result).toBeNull();
    });

    it("should handle binary data", async () => {
      const binaryData = Buffer.from([0x00, 0x01, 0x02, 0xff, 0xfe, 0xfd]);
      await storage.put("binary.bin", binaryData);

      const result = await storage.get("binary.bin");
      expect(result).toEqual(binaryData);
    });
  });

  describe("getSignedUrl", () => {
    it("should return a URL based on the base URL", async () => {
      const url = await storage.getSignedUrl("path/to/file.pdf");
      expect(url).toBe("/api/storage/path/to/file.pdf");
    });

    it("should sanitize path traversal in URLs", async () => {
      const url = await storage.getSignedUrl("../../../etc/passwd");
      // Path traversal is removed, leaving the sanitized path
      expect(url).not.toContain("..");
    });
  });

  describe("delete", () => {
    it("should delete an existing file", async () => {
      const data = Buffer.from("delete me");
      await storage.put("deletable.txt", data);

      const existsBefore = await storage.exists("deletable.txt");
      expect(existsBefore).toBe(true);

      await storage.delete("deletable.txt");

      const existsAfter = await storage.exists("deletable.txt");
      expect(existsAfter).toBe(false);
    });

    it("should not throw for non-existent files", async () => {
      await expect(storage.delete("ghost.txt")).resolves.not.toThrow();
    });
  });

  describe("exists", () => {
    it("should return true for existing files", async () => {
      await storage.put("exists.txt", Buffer.from("yes"));
      const result = await storage.exists("exists.txt");
      expect(result).toBe(true);
    });

    it("should return false for non-existent files", async () => {
      const result = await storage.exists("nope.txt");
      expect(result).toBe(false);
    });
  });

  describe("list", () => {
    it("should list files in a directory", async () => {
      await storage.put("dir/file1.txt", Buffer.from("1"));
      await storage.put("dir/file2.txt", Buffer.from("2"));
      await storage.put("dir/file3.txt", Buffer.from("3"));

      const files = await storage.list("dir");
      expect(files).toHaveLength(3);
      expect(files).toContain("dir/file1.txt");
      expect(files).toContain("dir/file2.txt");
      expect(files).toContain("dir/file3.txt");
    });

    it("should list files recursively", async () => {
      await storage.put("root/a.txt", Buffer.from("a"));
      await storage.put("root/sub/b.txt", Buffer.from("b"));
      await storage.put("root/sub/deep/c.txt", Buffer.from("c"));

      const files = await storage.list("root");
      expect(files).toHaveLength(3);
      expect(files).toContain("root/a.txt");
      expect(files).toContain("root/sub/b.txt");
      expect(files).toContain("root/sub/deep/c.txt");
    });

    it("should return empty array for non-existent directory", async () => {
      const files = await storage.list("nowhere");
      expect(files).toHaveLength(0);
    });
  });
});
