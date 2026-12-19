#!/usr/bin/env tsx
/**
 * Starter eval runner for Platen catalog CSV import.
 *
 *   npm run eval
 *   npm run eval -- --case clean-distributor
 *   EVAL_LLM_JUDGE=1 OPENAI_API_KEY=... npm run eval   # optional LLM rubric
 */

import { EVAL_CASES } from "./cases";
import { runDeterministicGraders } from "./graders/deterministic";
import { gradeShelfNameRubric, maybeRunLlmJudge, type LlmJudgeStatus } from "./graders/rubric";
import type { CaseResult, EvalReport } from "./types";

function parseArgs(argv: string[]) {
  const only = new Set<string>();
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--case" && argv[i + 1]) {
      only.add(argv[++i]);
    } else if (argv[i] === "--json") {
      json = true;
    } else if (argv[i] === "--list") {
      for (const c of EVAL_CASES) console.log(`${c.id}\t${c.name}`);
      process.exit(0);
    } else if (argv[i] === "--help" || argv[i] === "-h") {
      console.log(`Usage: npm run eval [-- --case <id>] [--json] [--list]
Optional: EVAL_LLM_JUDGE=1 OPENAI_API_KEY=... npm run eval`);
      process.exit(0);
    }
  }
  return { only, json };
}

async function main() {
  const { only, json } = parseArgs(process.argv.slice(2));
  const cases = only.size ? EVAL_CASES.filter((c) => only.has(c.id)) : EVAL_CASES;
  if (only.size && cases.length === 0) {
    console.error(`No cases matched: ${Array.from(only).join(", ")}`);
    process.exit(2);
  }

  const llmEnabled = process.env.EVAL_LLM_JUDGE === "1";
  let llmJudge: LlmJudgeStatus = "skipped";
  const results: CaseResult[] = [];

  for (const evalCase of cases) {
    const { preview, checks } = runDeterministicGraders(evalCase);

    if (evalCase.rubricShelfName) {
      checks.push(gradeShelfNameRubric(preview.items));
      const llm = await maybeRunLlmJudge(preview.items, llmEnabled);
      llmJudge = llm.status === "skipped" ? llmJudge : llm.status;
      if (llm.check) checks.push(llm.check);
    }

    const pass = checks.every((c) => c.pass);
    results.push({ id: evalCase.id, name: evalCase.name, pass, checks });
  }

  const passed = results.filter((r) => r.pass).length;
  const failed = results.length - passed;
  const report: EvalReport = {
    passed,
    failed,
    total: results.length,
    score: results.length === 0 ? 0 : passed / results.length,
    cases: results,
    llmJudge,
  };

  if (json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    printHuman(report);
  }

  process.exit(failed > 0 ? 1 : 0);
}

function printHuman(report: EvalReport) {
  console.log("");
  console.log("Platen catalog import eval");
  console.log("==========================");
  console.log(`LLM judge: ${report.llmJudge}`);
  console.log("");

  for (const c of report.cases) {
    const mark = c.pass ? "PASS" : "FAIL";
    console.log(`${mark}  ${c.id} — ${c.name}`);
    for (const check of c.checks) {
      const m = check.pass ? "  ✓" : "  ✗";
      console.log(`${m} ${check.check}: ${check.detail}`);
    }
    console.log("");
  }

  const pct = (report.score * 100).toFixed(0);
  console.log("--------------------------");
  console.log(`Score: ${report.passed}/${report.total} (${pct}%)`);
  if (report.failed > 0) {
    console.log(`Failed: ${report.cases.filter((c) => !c.pass).map((c) => c.id).join(", ")}`);
  }
  console.log("");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
