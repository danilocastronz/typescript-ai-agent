# TypeScript AI Agent

A very simple AI agent in TypeScript, no framework. Just a loop, a model and two tools.

This is the code from three blog posts on welcomedeveloper.com:

- [How to Build an AI Agent in TypeScript](https://www.welcomedeveloper.com/posts/build-your-first-ai-agent-typescript), the agent itself, with Claude and the Anthropic SDK (branch `build-your-first-ai-agent-typescript`)
- [How to Test an AI Agent in TypeScript](https://www.welcomedeveloper.com/posts/test-your-first-ai-agent-typescript), prompt templates and evals (branch `test-your-first-ai-agent-typescript`)
- [How to Use an LLM as a Judge in TypeScript](https://www.welcomedeveloper.com/posts/llm-as-a-judge-typescript), the same agent on an open NVIDIA model, graded by a bigger open model (branch `llm-as-a-judge`, same as `main`)

## What it does

You ask a question like "What's the weather and the time in Tokyo?". The model decides which tools it needs, the code runs them, and the model writes the final answer.

The agent has two tools:

- `get_weather` gets the current temperature from [Open-Meteo](https://open-meteo.com) (free, no API key needed)
- `get_time` gets the local time of the city using its timezone

## The two models

Both models are open models from NVIDIA, called with plain `fetch` (no SDK, no framework). The endpoint speaks the same language as the OpenAI chat API.

- The agent is `nvidia/nemotron-3.5-bolt-e4b`, a small model. Change it with `AGENT_MODEL`
- The judge is `nvidia/nemotron-3-ultra-550b-a55b`, a big reasoning model. Change it with `JUDGE_MODEL`

The free endpoints on build.nvidia.com change often. If a model name fails, pick another one from the site and set the variable.

## Requirements

- Node.js 20 or newer
- A free NVIDIA API key from [build.nvidia.com](https://build.nvidia.com), saved in a `.env` file (see `.env.example`). An exported `NVIDIA_API_KEY` also works

## Getting started

```bash
git clone https://github.com/danilocastronz/typescript-ai-agent.git
cd typescript-ai-agent
npm install
cp .env.example .env   # then put your API key inside
npm start
```

You should see something like this:

```text
Calling get_weather { city: 'Tokyo' }
Calling get_time { city: 'Tokyo' }
It's currently 12°C in Tokyo and the local time is 11:05 AM.
```

To ask something else, change the question in `main.ts`.

## Evals

The agent is tested with a golden set of questions (`evals/golden.json`) and a small harness (`evals/run.ts`). The harness uses fake tools with fixed data, so only the model and the prompt can change the result.

```bash
npm run eval                      # 3 runs per case, checks and then the judge
RUNS=1 npm run eval               # faster
JUDGE=0 npm run eval              # only the cheap checks, no judge
PROMPT=v2 npm run eval            # a "friendlier" prompt: the checks pass, but the judge fails it
```

The script exits with an error when the pass rate is below 90% (`THRESHOLD=0.9`).

## LLM as a judge

After the cheap checks pass, the judge model reads each answer and compares it with the `rubric` of the case. The prompt of the judge is in `prompts/judge.v1.md`.

To know if we can trust the judge, we test it with answers that we graded by hand:

```bash
npm run judge:test
```

## Scripts

- `npm start` runs the agent
- `npm run eval` runs the evals
- `npm run judge:test` tests the judge with answers that we already know the verdict
- `npm run typecheck` checks the types

## License

MIT
