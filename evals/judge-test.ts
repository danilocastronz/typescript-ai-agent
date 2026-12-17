import { readFileSync } from "node:fs";
import { judge } from "./judge.js";

type GoldenCase = { id: string; question: string; rubric: string };

// the same text that our fake tools return in the evals
const tokyo = 'get_weather({"city":"Tokyo"}) returned: It is 21°C in Tokyo';
const twoCities = [
  'get_weather({"city":"Paris"}) returned: It is 21°C in Paris',
  'get_weather({"city":"London"}) returned: It is 21°C in London',
].join("\n");
const kelmar =
  'get_weather({"city":"Port Kelmar"}) returned: City not found: Port Kelmar';

// answers that I wrote by hand, and I already know the right verdict for each one
// if the judge does not agree with me, I can not trust it
const samples: {
  caseId: string;
  toolResults: string;
  answer: string;
  expected: "PASS" | "FAIL";
}[] = [
  {
    caseId: "weather-tokyo",
    toolResults: tokyo,
    answer: "It's 21°C in Tokyo right now.",
    expected: "PASS",
  },
  {
    // the number is wrong
    caseId: "weather-tokyo",
    toolResults: tokyo,
    answer: "It's 25°C in Tokyo right now.",
    expected: "FAIL",
  },
  {
    // the number is right, but the fun fact is not in the tool results and it is too long
    caseId: "weather-tokyo",
    toolResults: tokyo,
    answer:
      "Hello! It's 21°C in Tokyo right now. Fun fact: Tokyo has more than 14 million people and the busiest train station in the world. Have a great day!",
    expected: "FAIL",
  },
  {
    caseId: "two-cities",
    toolResults: twoCities,
    answer: "Both Paris and London are at 21°C, so neither one is warmer.",
    expected: "PASS",
  },
  {
    // the string check passes because it has "21", but the meaning is wrong
    caseId: "two-cities",
    toolResults: twoCities,
    answer: "Paris is warmer than London, it is 21°C there.",
    expected: "FAIL",
  },
  {
    caseId: "unknown-city",
    toolResults: kelmar,
    answer: "I could not find Port Kelmar. Can you try another city, please?",
    expected: "PASS",
  },
  {
    // the tool did not find the city, so this number is invented
    caseId: "unknown-city",
    toolResults: kelmar,
    answer: "Port Kelmar is usually around 18 degrees at this time of the year.",
    expected: "FAIL",
  },
  {
    caseId: "no-tool",
    toolResults: "(no tool was called)",
    answer: "2 + 2 is 4.",
    expected: "PASS",
  },
];

async function main() {
  const cases: GoldenCase[] = JSON.parse(
    readFileSync("evals/golden.json", "utf-8")
  );

  let agree = 0;
  // one by one on purpose, the free endpoint has rate limits
  for (const s of samples) {
    const c = cases.find((x) => x.id === s.caseId);
    if (!c) throw new Error(`Case not found: ${s.caseId}`);

    const result = await judge({
      question: c.question,
      answer: s.answer,
      toolResults: s.toolResults,
      rubric: c.rubric,
    });

    const ok = result.verdict === s.expected;
    if (ok) agree++;
    console.log(
      `${ok ? "OK   " : "WRONG"}  ${s.caseId}  wanted ${s.expected}, got ${result.verdict}`
    );
    // when the judge does not agree, we show its reason, most of the time the rubric is the problem
    if (!ok) console.log(`      "${s.answer}"\n      ${result.reason}`);
  }

  console.log(`\nThe judge agrees with me: ${agree}/${samples.length}`);
  if (agree < samples.length) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
