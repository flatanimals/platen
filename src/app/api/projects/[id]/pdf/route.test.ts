/**
 * GET /api/projects/[id]/pdf: query-param validation, tenant scoping and the
 * response shape. PDF rendering itself is mocked (covered by the PDF
 * regression script); this pins the route's contract.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const authMock = vi.fn();
const loadProjectTags = vi.fn();
const generatePDF = vi.fn();
vi.mock("@/lib/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/projects/project-tags", () => ({ loadProjectTags: (...a: unknown[]) => loadProjectTags(...a) }));
vi.mock("@/lib/pdf", async (orig) => ({
  ...(await orig<typeof import("@/lib/pdf")>()),
  generatePDF: (...a: unknown[]) => generatePDF(...a),
}));

import { GET } from "./route";
import { COLOR_PRESETS } from "@/lib/templates/themes";

const PROJECT = "11111111-1111-4111-8111-111111111111";
const call = (qs = "") =>
  GET(new NextRequest(`http://localhost/api/projects/${PROJECT}/pdf${qs}`), { params: { id: PROJECT } });

const tag = { name: "Tag", price: "1.00", colors: { marker: "theme" } };
const loaded = (n = 1, name = "Weekly Sale") => ({
  project: { name, projectItems: Array.from({ length: n }, () => ({})) },
  tags: Array.from({ length: n }, () => ({ ...tag })),
});

beforeEach(() => {
  vi.clearAllMocks();
  authMock.mockResolvedValue({ user: { id: "u1", accountId: "acc-1" } });
  loadProjectTags.mockResolvedValue(loaded());
  generatePDF.mockResolvedValue(Buffer.from("%PDF-1.4 test"));
});

describe("GET /api/projects/[id]/pdf", () => {
  it("401 without a session, nothing loaded or rendered", async () => {
    authMock.mockResolvedValue(null);
    expect((await call()).status).toBe(401);
    expect(loadProjectTags).not.toHaveBeenCalled();
    expect(generatePDF).not.toHaveBeenCalled();
  });

  it("400 for an unknown template or theme, before touching the DB", async () => {
    const t = await call("?template=nope");
    expect(t.status).toBe(400);
    expect((await t.json()).error).toBe("Invalid template: nope");
    const th = await call("?theme=nope");
    expect(th.status).toBe(400);
    expect((await th.json()).error).toBe("Invalid theme: nope");
    expect(loadProjectTags).not.toHaveBeenCalled();
  });

  it.each(["template=__proto__", "template=constructor", "theme=toString", "theme=__proto__", "colorPreset=nope", "colorPreset=__proto__"])(
    "400 (not 500) for %s, nothing loaded or rendered",
    async (q) => {
      const res = await call(`?${q}`);
      expect(res.status).toBe(400);
      expect((await res.json()).error).toMatch(/^Invalid (template|theme|color preset): /);
      expect(loadProjectTags).not.toHaveBeenCalled();
      expect(generatePDF).not.toHaveBeenCalled();
    }
  );

  it("a header-injection colorPreset is a 400, never echoed into Content-Disposition", async () => {
    const res = await call(`?colorPreset=${encodeURIComponent('a"; filename=evil.html; x="')}`);
    expect(res.status).toBe(400);
    expect(res.headers.get("Content-Disposition")).toBeNull();
    expect(generatePDF).not.toHaveBeenCalled();
  });

  it("filename only ever holds [A-Za-z0-9_-] plus the .pdf dot", async () => {
    for (const preset of Object.keys(COLOR_PRESETS)) {
      const res = await call(`?colorPreset=${preset}`);
      const cd = res.headers.get("Content-Disposition")!;
      expect(cd).toMatch(/^attachment; filename="[A-Za-z0-9_-]+_tags\.pdf"$/);
    }
  });

  it("loads the project scoped to the session's account (tenant isolation)", async () => {
    await call();
    expect(loadProjectTags).toHaveBeenCalledWith(PROJECT, "acc-1");
  });

  it("404 when the project isn't in the caller's account", async () => {
    loadProjectTags.mockResolvedValue(null);
    const res = await call();
    expect(res.status).toBe(404);
    expect(generatePDF).not.toHaveBeenCalled();
  });

  it("400 for a project with no items, nothing rendered", async () => {
    loadProjectTags.mockResolvedValue(loaded(0));
    const res = await call();
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Project has no items");
    expect(generatePDF).not.toHaveBeenCalled();
  });

  it("defaults: shelf-300 / standard-split, theme colors kept, attachment filename", async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/pdf");
    expect(res.headers.get("Content-Disposition")).toBe(
      'attachment; filename="Weekly_Sale_shelf-300_standard-split_tags.pdf"'
    );
    const [tags, name, opts] = generatePDF.mock.calls[0];
    expect(name).toBe("Weekly Sale");
    expect(opts).toEqual({ templateId: "shelf-300", themeId: "standard-split" });
    expect(tags[0].colors).toEqual({ marker: "theme" });
    expect(Buffer.from(await res.arrayBuffer()).toString()).toBe("%PDF-1.4 test");
  });

  it("a color preset recolors every tag and is named in the filename", async () => {
    loadProjectTags.mockResolvedValue(loaded(2));
    const res = await call("?colorPreset=clearance");
    expect(res.status).toBe(200);
    const [tags] = generatePDF.mock.calls[0];
    expect(tags).toHaveLength(2);
    for (const t of tags) expect(t.colors).toEqual(COLOR_PRESETS.clearance.colors);
    expect(res.headers.get("Content-Disposition")).toContain("_clearance_tags.pdf");
  });

  it("project names are reduced to [A-Za-z0-9_] in the filename", async () => {
    loadProjectTags.mockResolvedValue(loaded(1, 'Sale "50%" / Oct'));
    const res = await call();
    expect(res.headers.get("Content-Disposition")).toBe(
      'attachment; filename="Sale__50_____Oct_shelf-300_standard-split_tags.pdf"'
    );
  });

  it("500 with a generic error when rendering fails", async () => {
    generatePDF.mockRejectedValue(new Error("chromium died"));
    const res = await call();
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Failed to generate PDF" });
  });
});
