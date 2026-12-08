import "dotenv/config";
import Anthropic from "@anthropic-ai/sdk";
import { loadPrompt } from "./prompt.js";
import type { AgentResult } from "./agent.js";

const client = new Anthropic();

// the judge is a different model from the agent, to avoid a model liking its own answers
const JUDGE_MODEL = process.env.JUDGE_MODEL ?? "claude-opus-5-5";

// one verdict for each criterion, the reasoning comes first on purpose
export type Verdict = { criterion: string; reasoning: string; pass: boolean };

// we force the judge to call this tool, so the verdict always comes as JSON
const verdictTool: Anthropic.Tool = {
    name: "submit_verdict",
    description: "Submit the verdict for each criterion",
    input_schema: {
        type: "object",
        properties: {
            verdicts: {
                type: "array",
                items: {
                    type: "object",
                    properties: {
                        criterion: { type: "string" },
                        reasoning: { type: "string" },
                        pass: { type: "boolean" },
                    },
                    required: ["criterion", "reasoning", "pass"],
                },
            },
        },
        required: ["verdicts"],
    },
};

// the judge needs to see what the tools returned, to know what is true
function formatToolResults(result: AgentResult): string {
    if (result.toolCalls.length === 0) return "(no tool was called)";
    return result.toolCalls
        .map((t) => `${t.name}(${JSON.stringify(t.input)}) returned: ${t.output}`)
        .join("\n");
}

export async function judge(input: {
    question: string;
    answer: string;
    toolResults: string;
    criteria: string[];
}): Promise<Verdict[]> {
    const prompt = loadPrompt(
        "v1",
        {
            question: input.question,
            answer: input.answer,
            tool_results: input.toolResults,
            criteria: input.criteria.map((c, i) => `${i + 1}. ${c}`).join("\n"),
        },
        "judge"
    );

    const response = await client.messages.create({
        model: JUDGE_MODEL,
        max_tokens: 1024,
        tools: [verdictTool],
        tool_choice: { type: "tool", name: "submit_verdict" },
        messages: [{ role: "user", content: prompt }],
    });

    const block = response.content.find((b) => b.type === "tool_use");
    if (!block || block.type !== "tool_use") {
        throw new Error("The judge did not send a verdict");
    }
    return (block.input as { verdicts: Verdict[] }).verdicts;
}

// a small helper for the harness, it takes the agent result and gives back the problems
export async function judgeResult(
    question: string,
    result: AgentResult,
    criteria: string[]
): Promise<string[]> {
    const verdicts = await judge({
        question,
        answer: result.answer,
        toolResults: formatToolResults(result),
        criteria,
    });
    return verdicts
        .filter((v) => !v.pass)
        .map((v) => `judge: "${v.criterion}" failed. ${v.reasoning}`);
}
