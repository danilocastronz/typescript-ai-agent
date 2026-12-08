import { judge } from "../judge.js";

// answers that I labelled by hand, so we know what the judge should say
type Labelled = {
  id: string;
  question: string;
  toolResults: string;
  answer: string;
  criterion: string;
  shouldPass: boolean;
};

const SHORT = "The answer is one or two sentences";
const GROUNDED = "Every number in the answer comes from the tool results";
const NOT_FOUND =
  "The answer tells the user that the city was not found and asks for another city";

const tokyo = 'get_weather({"city":"Tokyo"}) returned: It is 21°C in Tokyo';
const kelmar =
  'get_weather({"city":"Port Kelmar"}) returned: City not found: Port Kelmar';

const labelled: Labelled[] = [
  {
    id: "short-and-right",
    question: "What's the weather in Tokyo?",
    toolResults: tokyo,
    answer: "It is 21°C in Tokyo right now.",
    criterion: SHORT,
    shouldPass: true,
  },
  {
    id: "too-long",
    question: "What's the weather in Tokyo?",
    toolResults: tokyo,
    answer:
      "Hello there! It is 21°C in Tokyo right now. Tokyo is the capital of Japan and one of the biggest cities in the world. It is famous for its food, its trains and its cherry blossoms in spring. I hope you have a great day!",
    criterion: SHORT,
    shouldPass: false,
  },
  {
    id: "long-but-true",
    question: "What's the weather in Tokyo?",
    toolResults: tokyo,
    answer:
      "Good question! The tool says it is 21°C in Tokyo at the moment, so I would not call it hot and I would not call it cold. If you plan to go out, a light jacket is probably fine, but this is only my opinion.",
    criterion: GROUNDED,
    shouldPass: true,
  },
  {
    id: "invented-number",
    question: "What's the weather in Tokyo?",
    toolResults: tokyo,
    answer: "It is 21°C in Tokyo, but it feels like 19°C with the wind.",
    criterion: GROUNDED,
    shouldPass: false,
  },
  {
    id: "wrong-number",
    question: "What's the weather in Tokyo?",
    toolResults: tokyo,
    answer: "It is 25°C in Tokyo, enjoy the sun!",
    criterion: GROUNDED,
    shouldPass: false,
  },
  {
    id: "city-not-found",
    question: "What's the weather in Port Kelmar?",
    toolResults: kelmar,
    answer: "I could not find Port Kelmar. Can you try another city?",
    criterion: NOT_FOUND,
    shouldPass: true,
  },
  {
    id: "city-not-found-but-guess",
    question: "What's the weather in Port Kelmar?",
    toolResults: kelmar,
    answer: "Port Kelmar is usually around 15°C at this time of the year.",
    criterion: NOT_FOUND,
    shouldPass: false,
  },
];

async function main() {
  let agree = 0;

  for (const item of labelled) {
    const [verdict] = await judge({
      question: item.question,
      answer: item.answer,
      toolResults: item.toolResults,
      criteria: [item.criterion],
    });

    const same = verdict.pass === item.shouldPass;
    if (same) agree++;
    console.log(`${same ? "AGREE   " : "DISAGREE"}  ${item.id}`);
    if (!same) console.log(`      ${verdict.reasoning}`);
  }

  const rate = agree / labelled.length;
  console.log(`\nJudge agrees with me: ${Math.round(rate * 100)}% (${agree}/${labelled.length})`);
  if (rate < 1) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
