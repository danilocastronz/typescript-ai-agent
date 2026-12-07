# TypeScript AI Agent

A very simple AI agent in TypeScript, no framework. Just a loop, a model and two tools.

This is the code from the blog post [Build Your First AI Agent in TypeScript](https://www.welcomedeveloper.com/posts/build-your-first-ai-agent-typescript) on welcomedeveloper.com.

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

To ask something else, change the question at the bottom of `agent.ts`.

## Scripts

- `npm start` runs the agent
- `npm run typecheck` checks the types

## License

MIT
