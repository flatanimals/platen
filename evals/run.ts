#!/usr/bin/env tsx
/**
 * Platen eval runner — catalog CSV graders + MCP/tool-use suite.
 *
 *   npm run eval
 *   npm run eval -- --case clean-distributor
 *   npm run eval -- --suite csv
 *   npm run eval -- --suite tool-use
 *   EVAL_LLM_JUDGE=1 OPENAI_API_KEY=... npm run eval   # optional LLM rubric
 */

import { EVAL_CASES } from "./cases";
import { runDeterministicGraders } from "./graders/deterministic";
import { gradeShelfNameRubric, maybeRunLlmJudge, type LlmJudgeStatus } from "./graders/rubric";
import { runToolUseEvals, listToolUseCaseIds } from "./tool-use/run";
import { TOOL_USE_CASES } from "./tool-use/cases";
import type { CaseResult, EvalReport } from "./types";

function parseArgs(argv: string[]) {
  const only = new Set<string>();
  let json = false;
  let suite: "all" | "csv" | "tool-use" = "all";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--case" && argv[i + 1]) {
      only.add(argv[++i]);
    } else if (argv[i] === "--suite" && argv[i + 1]) {
      const value = argv[++i];
      if (value === "csv" || value === "tool-use" || value === "all") {
        suite = value;
      } else {
        console.error(`Unknown suite: ${value} (use all|csv|tool-use)`);
        process.exit(2);
      }
    } else if (argv[i] === "--json") {
      json = true;
    } else if (argv[i] === "--list") {
      console.log("csv suite:");
      for (const c of EVAL_CASES) console.log(`  ${c.id}\t${c.name}`);
      console.log("tool-use suite:");
      for (const c of TOOL_USE_CASES) console.log(`  ${c.id}\t${c.name}`);
      process.exit(0);
    } else if (argv[i] === "--help" || argv[i] === "-h") {
      console.log(`Usage: npm run eval [-- --case <id>] [--suite all|csv|tool-use] [--json] [--list]
Optional: EVAL_LLM_JUDGE=1 OPENAI_API_KEY=... npm run eval`);
      process.exit(0);
    }
  }
  return { only, json, suite };
}

async function main() {
  const { only, json, suite } = parseArgs(process.argv.slice(2));
  const llmEnabled = process.env.EVAL_LLM_JUDGE === "1";
  let llmJudge: LlmJudgeStatus = "skipped";
  const results: CaseResult[] = [];

  const runCsv = suite === "all" || suite === "csv";
  const runTools = suite === "all" || suite === "tool-use";

  if (runCsv) {
    const cases = only.size ? EVAL_CASES.filter((c) => only.has(c.id)) : EVAL_CASES;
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
  }

  if (runTools) {
    const toolOnly = only.size
      ? new Set(Array.from(only).filter((id) => listToolUseCaseIds().includes(id as never)))
      : undefined;
    // When --case filters to csv-only ids, skip tool-use entirely.
    if (!only.size || (toolOnly && toolOnly.size > 0)) {
      const toolResults = await runToolUseEvals(toolOnly);
      results.push(...toolResults);
    }
  }

  if (only.size && results.length === 0) {
    console.error(`No cases matched: ${Array.from(only).join(", ")}`);
    process.exit(2);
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
  console.log("Platen evals (CSV + tool-use)");
  console.log("=============================");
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
