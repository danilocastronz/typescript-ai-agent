import { readFileSync } from "node:fs";
import { runAgent } from "../agent.js";
import type { AgentResult, ToolRunner } from "../agent.js";
import { loadPrompt } from "../prompt.js";
import { judge, formatToolResults } from "./judge.js";

type Case = {
  id: string;
  question: string;
  expectedCalls: { name: string; city: string }[];
  mustInclude: string[];
  mustNotInclude: string[];
  maxSteps: number;
  rubric: string;
};

// how many times we run each case, the model can answer different each time
const RUNS = Number(process.env.RUNS ?? 3);
// below this pass rate the script exits with an error
const THRESHOLD = Number(process.env.THRESHOLD ?? 0.9);
// the judge is on by default, use JUDGE=0 to run only the cheap checks
const USE_JUDGE = process.env.JUDGE !== "0";

// the model can write "Tokyo" or "Tokyo, Japan", for us both are the same city
function normalizeCity(city: unknown): string {
  return String(city).split(",")[0].trim().toLowerCase();
}

// fake tools with fixed data, so the right answer never changes
const stubRunTool: ToolRunner = async (name, input) => {
  if (normalizeCity(input.city) === "port kelmar") {
    return `City not found: ${input.city}`;
  }
  if (name === "get_weather") return `It is 21°C in ${input.city}`;
  if (name === "get_time") return `It is 02:30 PM in ${input.city}`;
  return "Unknown tool";
};

// we use a fixed date too, so the prompt is always the same
const system = loadPrompt(process.env.PROMPT ?? "v1", {
  today: "2026-01-15",
  default_city: "Christchurch",
});

// we check one run, a list of problems is the result, empty list means it passed
function check(c: Case, result: AgentResult): string[] {
  const problems: string[] = [];

  const called = result.toolCalls
    .map((t) => `${t.name}(${normalizeCity(t.input.city)})`)
    .sort();
  const expected = c.expectedCalls
    .map((t) => `${t.name}(${normalizeCity(t.city)})`)
    .sort();
  if (called.join(", ") !== expected.join(", ")) {
    problems.push(
      `tools: wanted [${expected.join(", ")}] got [${called.join(", ")}]`
    );
  }

  for (const text of c.mustInclude) {
    if (!result.answer.includes(text))
      problems.push(`answer is missing "${text}"`);
  }
  for (const text of c.mustNotInclude) {
    if (result.answer.includes(text))
      problems.push(`answer should not have "${text}"`);
  }

  if (result.stoppedEarly || result.steps > c.maxSteps) {
    problems.push(`too many steps: ${result.steps}`);
  }

  return problems;
}

async function main() {
  const cases: Case[] = JSON.parse(readFileSync("evals/golden.json", "utf-8"));
  let passed = 0;
  let total = 0;

  for (const c of cases) {
    // all the runs of one case go at the same time
    const results = await Promise.all(
      Array.from({ length: RUNS }, () =>
        runAgent(c.question, { system, runTool: stubRunTool })
      )
    );

    // first the cheap checks, and then the judge, all the runs go at the same time
    const problemLists = await Promise.all(
      results.map(async (r) => {
        const problems = check(c, r);

        // we ask the judge only when the cheap checks passed, it is slower and it costs more
        if (problems.length === 0 && USE_JUDGE) {
          const verdict = await judge({
            question: c.question,
            answer: r.answer,
            toolResults: formatToolResults(r.toolCalls),
            rubric: c.rubric,
          });
          if (verdict.verdict === "FAIL") {
            problems.push(`judge: ${verdict.reason}`);
          }
        }
        return problems;
      })
    );
    const failures = problemLists.filter((p) => p.length > 0);
    const ok = RUNS - failures.length;
    passed += ok;
    total += RUNS;

    console.log(
      `${failures.length === 0 ? "PASS" : "FAIL"}  ${c.id}  ${ok}/${RUNS}`
    );
    // we show only the first problem, it is enough to start looking
    if (failures.length > 0) console.log(`      ${failures[0].join("; ")}`);
  }

  const rate = passed / total;
  console.log(`\nPass rate: ${Math.round(rate * 100)}% (${passed}/${total})`);
  if (rate < THRESHOLD) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
