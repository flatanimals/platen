import { describe, it, expect } from "vitest";
import { checkOrigin, type OriginCheckInput } from "./origin-check";

const base: OriginCheckInput = {
  method: "POST",
  pathname: "/api/account/password",
  origin: "https://goplaten.com",
  secFetchSite: "same-origin",
  host: "goplaten.com",
  forwardedHost: null,
  configuredUrls: [],
};
const check = (o: Partial<OriginCheckInput>) => checkOrigin({ ...base, ...o });

describe("checkOrigin (CSRF)", () => {
  it("allows a same-origin browser POST", () => {
    expect(check({}).ok).toBe(true);
  });

  it("ignores safe methods even cross-site", () => {
    expect(check({ method: "GET", origin: "https://evil.example", secFetchSite: "cross-site" }).ok).toBe(true);
    expect(check({ method: "HEAD", origin: "https://evil.example" }).ok).toBe(true);
  });

  it.each(["POST", "PUT", "PATCH", "DELETE", "delete"])("refuses a cross-origin %s", (method) => {
    expect(check({ method, origin: "https://evil.example", secFetchSite: null }).ok).toBe(false);
  });

  it("refuses Sec-Fetch-Site: cross-site even without Origin", () => {
    expect(check({ origin: null, secFetchSite: "cross-site" }).ok).toBe(false);
  });

  it("refuses an opaque (null) or malformed origin", () => {
    expect(check({ origin: "null" }).ok).toBe(false);
    expect(check({ origin: "not a url" }).ok).toBe(false);
  });

  it("allows non-browser clients that send neither header (smoke script, curl)", () => {
    expect(check({ origin: null, secFetchSite: null }).ok).toBe(true);
  });

  it("matches host including port (localhost dev / CI)", () => {
    expect(check({ origin: "http://localhost:3847", host: "localhost:3847" }).ok).toBe(true);
    expect(check({ origin: "http://localhost:9999", host: "localhost:3847" }).ok).toBe(false);
  });

  it("accepts the forwarded host or a configured AUTH_URL behind a proxy", () => {
    expect(check({ host: "internal:8080", forwardedHost: "goplaten.com" }).ok).toBe(true);
    expect(check({ host: "internal:8080", configuredUrls: ["https://goplaten.com/"] }).ok).toBe(true);
    expect(check({ host: "internal:8080", configuredUrls: [undefined, "garbage"] }).ok).toBe(false);
  });

  it("refuses a sibling subdomain (same-site but cross-origin)", () => {
    expect(check({ origin: "https://evil.goplaten.com", secFetchSite: "same-site" }).ok).toBe(false);
  });
});
