# Platen evals

Foundation-first eval harness for Platen’s catalog CSV importer and agent-facing MCP tools. Built so humans and local coding agents can iterate against a single command until green.

Fast, deterministic, and runnable **without** external API keys or a live database.

## Run

```bash
npm run eval
```

Useful flags:

```bash
npm run eval -- --list
npm run eval -- --suite csv
npm run eval -- --suite tool-use
npm run eval -- --case duplicate-skus
npm run eval -- --case dry-run-safety
npm run eval -- --json
```

Optional LLM-as-a-judge (CSV shelf-name rubric only; **not required** for CI or local green):

```bash
EVAL_LLM_JUDGE=1 OPENAI_API_KEY=sk-... npm run eval
# or EVAL_LLM_API_KEY=... ; set EVAL_LLM_JUDGE_STRICT=1 to fail on a low LLM score
```

Without keys, the offline rubric still runs and the LLM step is skipped.

## Suites

### CSV import (`--suite csv`)

```
golden CSV cases  →  real importer (previewPlatenCsv)
                              ↓
                   deterministic graders (binary)
                              ↓
                   rubric grader (soft; offline default)
                              ↓
                   optional LLM judge (flag + API key)
```

1. **Golden dataset** (`evals/cases.ts`) — synthetic beer-wholesale CSVs. Zero real customer data.
2. **Deterministic graders** (`evals/graders/deterministic.ts`) — schema validity, SKU fidelity, prices, duplicates, UPC, packages.
3. **Rubric grader** (`evals/graders/rubric.ts`) — shelf-tag name cleanliness; LLM optional.

### Tool-use / MCP (`--suite tool-use`)

In-process MCP client ↔ server over `InMemoryTransport`, backed by `MemoryPlatenStore` (no Postgres):

| Case | What it checks |
|------|----------------|
| `tool-schemas` | Five tools listed with descriptions + input schemas (`dryRun`, `accountId`) |
| `validate-messy-csv` | `validate_catalog_csv` on a messy distributor export |
| `dry-run-safety` | `import_catalog_csv` defaults to `dryRun: true` and does not mutate |
| `tenant-error-hints` | Structured `TENANT_MISMATCH` / invalid `accountId` with field + hint |
| `multi-step-flow` | validate → import → search → create project → generate PDF (stubbed) |

## Adding a production bug as a permanent case

1. Reproduce with **synthetic** brands/SKUs/UPCs (4-prefix local UPCs are fine).
2. Append a CSV `EvalCase` in `evals/cases.ts` or a tool-use case under `evals/tool-use/`.
3. Run `npm run eval -- --case your-id` until you understand the failure.
4. Fix the service layer / parser / MCP adapter.
5. Re-run `npm run eval` — keep the case forever so the bug can’t return.

## Agent loop

```text
edit service/MCP/case → npm run eval → read FAIL lines → fix → repeat until Score N/N
```

## What this harness does *not* cover yet

- Shopify CSV path (use `src/lib/shopify-csv.test.ts` / e2e for now)
- Live Postgres upsert / isolation (API + `*.db.test.ts`)
- Real Playwright PDF pixels (see `npm run test:pdf-regression`; tool-use PDF is stubbed)

Was/Now promo columns on Platen CSV are intentionally **ignored** today (case `was-now-extra-columns`).
