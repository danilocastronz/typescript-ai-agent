import { readFileSync } from "node:fs";
import { renderPrompt } from "../prompt.js";
import { chat } from "../nvidia.js";
import type { ToolCall } from "../agent.js";

export type Verdict = { verdict: "PASS" | "FAIL"; reason: string };

// the judge is a big open model, much bigger than the small model of the agent
const JUDGE_MODEL =
  process.env.JUDGE_MODEL ?? "nvidia/nemotron-3-ultra-550b-a55b";

// the judge must see what the tools returned, this is the only truth it can use
// we write each call in one line, like: get_weather({"city":"Tokyo"}) returned: It is 21°C in Tokyo
export function formatToolResults(toolCalls: ToolCall[]): string {
  if (toolCalls.length === 0) return "(no tool was called)";
  return toolCalls
    .map((t) => `${t.name}(${JSON.stringify(t.input)}) returned: ${t.output}`)
    .join("\n");
}

// a reasoning model can write its thinking before the answer
// so we remove it, and we keep only the JSON part
export function parseVerdict(text: string): Verdict {
  const clean = text.replace(/<think>[\s\S]*?<\/think>/g, "");
  const start = clean.indexOf("{");
  const end = clean.lastIndexOf("}");
  if (start === -1 || end <= start) {
    throw new Error(`No JSON in the judge answer: ${text}`);
  }

  const data = JSON.parse(clean.slice(start, end + 1));
  const verdict = String(data.verdict).toUpperCase();
  // a verdict that we don't understand can never become a pass
  if (verdict !== "PASS" && verdict !== "FAIL") {
    throw new Error(`The verdict is not PASS or FAIL: ${text}`);
  }
  return { verdict, reason: String(data.reason ?? "") };
}

// one call to the judge, we give a prompt and we get the text back
async function askModel(prompt: string): Promise<string> {
  const message = await chat({
    model: JUDGE_MODEL,
    messages: [{ role: "user", content: prompt }],
    // we want the same verdict every time, so no creativity here
    temperature: 0,
    // the thinking of the model also uses tokens, this is the same limit as the NVIDIA example
    maxTokens: 16384,
  });

  // the thinking comes in another field, the answer is always in content
  if (!message.content) {
    throw new Error(
      "The judge gave an empty answer, try a bigger maxTokens or another model"
    );
  }
  return message.content;
}

export async function judge(input: {
  question: string;
  answer: string;
  toolResults: string;
  rubric: string;
}): Promise<Verdict> {
  const template = readFileSync("prompts/judge.v1.md", "utf-8");
  const prompt = renderPrompt(template, {
    question: input.question,
    answer: input.answer,
    tool_results: input.toolResults,
    rubric: input.rubric,
  });

  // sometimes the model breaks the JSON, so we try one more time before we give up
  let lastError: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const text = await askModel(prompt);
    try {
      return parseVerdict(text);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}
