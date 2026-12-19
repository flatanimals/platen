# Catalog import evals (starter harness)

Foundation-first eval harness for Platen’s **real** Platen-format CSV importer (`src/lib/platen-csv.ts`, same parser the `/api/import` route uses). Built so humans and local coding agents (Pi, Cursor, etc.) can iterate against a single command until green.

## Run

```bash
npm run eval
```

Useful flags:

```bash
npm run eval -- --list
npm run eval -- --case duplicate-skus
npm run eval -- --json
```

Optional LLM-as-a-judge (shelf-name rubric only; **not required** for CI or local green):

```bash
EVAL_LLM_JUDGE=1 OPENAI_API_KEY=sk-... npm run eval
# or EVAL_LLM_API_KEY=... ; set EVAL_LLM_JUDGE_STRICT=1 to fail on a low LLM score
```

Without keys, the offline rubric still runs and the LLM step is skipped.

## How the layers fit together

```
golden CSV cases  →  real importer (previewPlatenCsv)
                              ↓
                   deterministic graders (binary)
                              ↓
                   rubric grader (soft; offline default)
                              ↓
                   optional LLM judge (flag + API key)
```

1. **Golden dataset** (`evals/cases.ts`) — 15 synthetic beer-wholesale CSVs. Zero real customer data. Each case states expected SKUs, prices, duplicates, and error fields.
2. **Deterministic graders** (`evals/graders/deterministic.ts`) — schema validity, no dropped/invented SKUs, price normalization, duplicate handling, UPC fidelity, package/brand fields.
3. **Rubric grader** (`evals/graders/rubric.ts`) — shelf-tag name cleanliness via the same `itemIdentityLine` / `mapProjectItemToTagData` path PDF tags use. Heuristic scores always work offline; LLM is an optional hook.

## Adding a production bug as a permanent case

1. Reproduce the bad CSV with **synthetic** brands/SKUs/UPCs (4-prefix local UPCs are fine).
2. Append an `EvalCase` in `evals/cases.ts` with `expected` matching correct behavior (or today’s known-bad baseline if you’re measuring a bug).
3. Run `npm run eval -- --case your-id` until you understand the failure.
4. Fix the importer (usually `src/lib/platen-csv.ts` or `src/lib/price.ts`).
5. Re-run `npm run eval` — keep the case forever so the bug can’t return.

## Agent loop

```text
edit importer or case → npm run eval → read FAIL lines → fix → repeat until Score N/N
```

Deterministic failures name the check (`sku_fidelity`, `prices`, …) and the mismatch. Rubric failures name the SKU and criterion.

## What this harness does *not* cover yet

- Shopify CSV path (use `src/lib/shopify-csv.test.ts` / e2e for now)
- DB upsert / tenant isolation (API + `*.db.test.ts`)
- PDF pixel layout (see `npm run test:pdf-regression`)

Was/Now promo columns on Platen CSV are intentionally **ignored** today (case `was-now-extra-columns`); compare-at storage exists on the Shopify path, tag rendering is on hold.
