import { describe, it, expect } from "vitest";
import { isUuid, notFoundForInvalidIds } from "./route-ids";

const OK = "6fc75536-7e6c-4a18-bdd4-1c2169a96b14";

describe("route ids", () => {
  it("isUuid accepts uuids in any case and rejects everything else", () => {
    expect(isUuid(OK)).toBe(true);
    expect(isUuid(OK.toUpperCase())).toBe(true);
    for (const bad of ["junk", "", `${OK}x`, ` ${OK}`, "6fc75536-7e6c-4a18-bdd4", "../etc", "' or 1=1 --", undefined, null, 42]) {
      expect(isUuid(bad as unknown)).toBe(false);
    }
  });

  it("notFoundForInvalidIds is null when every id is a uuid, else a 404", async () => {
    expect(notFoundForInvalidIds(OK)).toBeNull();
    expect(notFoundForInvalidIds(OK, OK)).toBeNull();
    for (const args of [["junk"], [OK, "junk"], [null], [undefined]] as (string | null | undefined)[][]) {
      const res = notFoundForInvalidIds(...args)!;
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "Not found" });
    }
  });
});
