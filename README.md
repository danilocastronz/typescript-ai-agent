# TypeScript AI Agent

A very simple AI agent in TypeScript, no framework. Just a loop, a model and two tools.

This is the code from two blog posts on welcomedeveloper.com:

- [How to Build an AI Agent in TypeScript](https://www.welcomedeveloper.com/posts/build-your-first-ai-agent-typescript), the agent itself (branch `build-your-first-ai-agent-typescript`)
- [How to Test an AI Agent in TypeScript](https://www.welcomedeveloper.com/posts/test-your-first-ai-agent-typescript), prompt templates and evals (branch `test-your-first-ai-agent-typescript`, same as `main`)

## What it does

You ask a question like "What's the weather and the time in Tokyo?". The model decides which tools it needs, the code runs them, and the model writes the final answer.

The agent has two tools:

- `get_weather` gets the current temperature from [Open-Meteo](https://open-meteo.com) (free, no API key needed)
- `get_time` gets the local time of the city using its timezone

## Requirements

- Node.js 20 or newer
- A Claude API key from [platform.claude.com](https://platform.claude.com) (Settings → API keys), saved in a `.env` file (see `.env.example`). An exported `ANTHROPIC_API_KEY` also works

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
npm run eval                      # 3 runs per case
RUNS=1 npm run eval               # faster and cheaper
PROMPT=v2 npm run eval            # test another prompt version from prompts/
```

The script exits with an error when the pass rate is below 90% (`THRESHOLD=0.9`).

## Scripts

- `npm start` runs the agent
- `npm run eval` runs the evals
- `npm run typecheck` checks the types

## License

MIT
