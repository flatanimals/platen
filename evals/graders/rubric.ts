/**
 * Rubric / judge grader for shelf-tag name cleanliness.
 *
 * Default path: offline heuristic rubric (no API keys). Always safe for CI.
 * Optional: set EVAL_LLM_JUDGE=1 and OPENAI_API_KEY (or EVAL_LLM_API_KEY) to
 * run an LLM-as-a-judge pass. When keys are missing, the LLM step is skipped
 * and the offline rubric alone decides the soft grade.
 */

import { itemIdentityLine } from "../../src/lib/templates/html";
import { mapProjectItemToTagData } from "../../src/lib/templates/tag-data";
import type { CheckResult } from "../types";
import type { previewPlatenCsv } from "../../src/lib/platen-csv";

type PreviewItem = ReturnType<typeof previewPlatenCsv>["items"][number];

export interface RubricCriterion {
  id: string;
  description: string;
  /** 0–1 weight within the soft score. */
  weight: number;
}

/** Readable criteria an agent (or human) can extend. */
export const SHELF_NAME_RUBRIC: RubricCriterion[] = [
  {
    id: "no_brand_echo",
    description: "Identity line does not repeat the brand name after stripping.",
    weight: 0.3,
  },
  {
    id: "not_empty",
    description: "Tag shows a product and/or package identity when data exists.",
    weight: 0.25,
  },
  {
    id: "length",
    description: "Identity line is under ~80 chars (fits a typical shelf tag).",
    weight: 0.2,
  },
  {
    id: "no_all_caps_spam",
    description: "Name is not entirely SCREAMING_CASE noise (allows pack labels like CANS).",
    weight: 0.15,
  },
  {
    id: "pack_preserved",
    description: "Odd pack sizes (4/6/12oz, 12/16oz CANS) survive into the tag line.",
    weight: 0.1,
  },
];

function shelfLineFor(item: PreviewItem): { brand: string; line: string; tagName: string } {
  const brand = item.brand || "";
  const tag = mapProjectItemToTagData({
    itemId: item.sku,
    quantity: "1",
    item: {
      name: item.name,
      sku: item.sku,
      skuGenerated: false,
      price: item.price,
      description: item.description,
      package: item.package
        ? { name: item.package, brand: brand ? { name: brand } : null }
        : null,
    },
  });
  const line = itemIdentityLine(brand, tag.name, item.package || "");
  return { brand, line, tagName: tag.name };
}

function scoreOffline(item: PreviewItem): { score: number; notes: string[] } {
  const { brand, line } = shelfLineFor(item);
  const notes: string[] = [];
  let earned = 0;
  let total = 0;

  for (const c of SHELF_NAME_RUBRIC) {
    total += c.weight;
    let ok = false;
    switch (c.id) {
      case "no_brand_echo": {
        const brandInLine =
          brand.length > 0 && line.toLowerCase().includes(brand.toLowerCase());
        ok = !brandInLine;
        if (!ok) notes.push(`${item.sku}: brand echoed in "${line}"`);
        break;
      }
      case "not_empty": {
        ok = line.length > 0 || (!item.name && !item.package);
        if (!ok) notes.push(`${item.sku}: empty identity line`);
        break;
      }
      case "length": {
        ok = line.length <= 80;
        if (!ok) notes.push(`${item.sku}: identity ${line.length} chars > 80`);
        break;
      }
      case "no_all_caps_spam": {
        const name = item.name.trim();
        ok = name.length < 4 || name !== name.toUpperCase() || /[0-9]/.test(name);
        // Pack labels like "12/16oz CANS" are fine on package; this checks item name.
        if (!ok) notes.push(`${item.sku}: item name is all-caps spam`);
        break;
      }
      case "pack_preserved": {
        if (!item.package) {
          ok = true;
          break;
        }
        ok = line.includes(item.package) || line.length === 0;
        if (!ok) notes.push(`${item.sku}: package "${item.package}" missing from "${line}"`);
        break;
      }
      default:
        ok = true;
    }
    if (ok) earned += c.weight;
  }

  return { score: total === 0 ? 1 : earned / total, notes };
}

const PASS_THRESHOLD = 0.75;

/**
 * Offline rubric grader. Passes when every item scores ≥ threshold.
 */
export function gradeShelfNameRubric(items: PreviewItem[]): CheckResult {
  if (items.length === 0) {
    return { check: "rubric_shelf_name", pass: true, detail: "no items to grade" };
  }
  const notes: string[] = [];
  let allPass = true;
  for (const item of items) {
    const { score, notes: n } = scoreOffline(item);
    if (score < PASS_THRESHOLD) {
      allPass = false;
      notes.push(`${item.sku} score ${score.toFixed(2)} < ${PASS_THRESHOLD}`);
    }
    notes.push(...n);
  }
  return {
    check: "rubric_shelf_name",
    pass: allPass,
    detail: allPass
      ? `offline rubric pass (${items.length} item(s), threshold ${PASS_THRESHOLD})`
      : notes.join("; "),
  };
}

export type LlmJudgeStatus = "skipped" | "ran" | "unavailable";

/**
 * Optional LLM-as-a-judge. Never fails the suite when keys are absent —
 * returns status for the report. When invoked with a key, appends a soft
 * advisory check (does not flip deterministic pass/fail by default).
 */
export async function maybeRunLlmJudge(
  items: PreviewItem[],
  enabled: boolean
): Promise<{ status: LlmJudgeStatus; check?: CheckResult }> {
  if (!enabled) {
    return { status: "skipped" };
  }
  const apiKey = process.env.EVAL_LLM_API_KEY || process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return {
      status: "unavailable",
      check: {
        check: "llm_shelf_name_judge",
        pass: true,
        detail: "EVAL_LLM_JUDGE set but no OPENAI_API_KEY / EVAL_LLM_API_KEY — skipped",
      },
    };
  }

  // Minimal, dependency-free fetch to OpenAI-compatible chat completions.
  // Soft advisory only: a low score warns but does not fail the case unless
  // EVAL_LLM_JUDGE_STRICT=1.
  const samples = items.slice(0, 8).map((item) => {
    const { brand, line } = shelfLineFor(item);
    return { sku: item.sku, brand, package: item.package, name: item.name, identityLine: line };
  });

  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.EVAL_LLM_MODEL || "gpt-4o-mini",
        temperature: 0,
        messages: [
          {
            role: "system",
            content:
              "You grade retail shelf-tag name cleanliness for a beer wholesaler. " +
              "Reply with JSON only: {\"score\":0-1,\"notes\":\"...\"}. " +
              "Criteria: no brand duplication, readable pack size, not truncated gibberish, fits a small tag.",
          },
          {
            role: "user",
            content: JSON.stringify({ rubric: SHELF_NAME_RUBRIC, samples }),
          },
        ],
      }),
    });
    if (!res.ok) {
      return {
        status: "unavailable",
        check: {
          check: "llm_shelf_name_judge",
          pass: true,
          detail: `LLM HTTP ${res.status} — treated as advisory skip`,
        },
      };
    }
    const body = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = body.choices?.[0]?.message?.content ?? "";
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    const parsed = jsonMatch ? (JSON.parse(jsonMatch[0]) as { score?: number; notes?: string }) : {};
    const score = typeof parsed.score === "number" ? parsed.score : 0;
    const strict = process.env.EVAL_LLM_JUDGE_STRICT === "1";
    const pass = score >= PASS_THRESHOLD;
    return {
      status: "ran",
      check: {
        check: "llm_shelf_name_judge",
        pass: strict ? pass : true,
        detail: `LLM score ${score.toFixed(2)}${parsed.notes ? `: ${parsed.notes}` : ""}${
          strict ? "" : " (advisory)"
        }`,
      },
    };
  } catch (err) {
    return {
      status: "unavailable",
      check: {
        check: "llm_shelf_name_judge",
        pass: true,
        detail: `LLM error: ${(err as Error).message}`,
      },
    };
  }
}
