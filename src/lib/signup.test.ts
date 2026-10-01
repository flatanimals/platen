import { describe, it, expect } from "vitest";
import { isSignupEnabled, SIGNUP_DISABLED_ERROR } from "./signup";

describe("isSignupEnabled", () => {
  describe("default (SIGNUP_ENABLED unset)", () => {
    it("is OFF in production (next start: prod and CI e2e)", () => {
      expect(isSignupEnabled({ NODE_ENV: "production" })).toBe(false);
    });
    it("is ON in development (next dev)", () => {
      expect(isSignupEnabled({ NODE_ENV: "development" })).toBe(true);
    });
    it("is ON in test", () => {
      expect(isSignupEnabled({ NODE_ENV: "test" })).toBe(true);
    });
    it("is ON when NODE_ENV is unset", () => {
      expect(isSignupEnabled({})).toBe(true);
    });
    it("treats an empty or whitespace value as unset", () => {
      expect(isSignupEnabled({ SIGNUP_ENABLED: "", NODE_ENV: "production" })).toBe(false);
      expect(isSignupEnabled({ SIGNUP_ENABLED: "  ", NODE_ENV: "development" })).toBe(true);
    });
  });

  describe("explicit value always wins", () => {
    it.each(["true", "TRUE", " True ", "1", "yes", "on"])("%j turns signup ON even in production", (v) => {
      expect(isSignupEnabled({ SIGNUP_ENABLED: v, NODE_ENV: "production" })).toBe(true);
    });
    it.each(["false", "FALSE", "0", "no", "off"])("%j turns signup OFF even in development", (v) => {
      expect(isSignupEnabled({ SIGNUP_ENABLED: v, NODE_ENV: "development" })).toBe(false);
    });
  });

  it("fails closed on an unrecognised value", () => {
    expect(isSignupEnabled({ SIGNUP_ENABLED: "ture", NODE_ENV: "development" })).toBe(false);
    expect(isSignupEnabled({ SIGNUP_ENABLED: "enabled", NODE_ENV: "production" })).toBe(false);
  });

  it("reads process.env by default", () => {
    const prev = process.env.SIGNUP_ENABLED;
    try {
      process.env.SIGNUP_ENABLED = "false";
      expect(isSignupEnabled()).toBe(false);
      process.env.SIGNUP_ENABLED = "true";
      expect(isSignupEnabled()).toBe(true);
    } finally {
      if (prev === undefined) delete process.env.SIGNUP_ENABLED;
      else process.env.SIGNUP_ENABLED = prev;
    }
  });
});

describe("SIGNUP_DISABLED_ERROR", () => {
  it("has a clear message and a stable code", () => {
    expect(SIGNUP_DISABLED_ERROR.code).toBe("signup_disabled");
    expect(SIGNUP_DISABLED_ERROR.error).toMatch(/invite-only/i);
  });
});
