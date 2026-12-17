// this loads the variables from the .env file, like NVIDIA_API_KEY
import "dotenv/config";
import { chat } from "./nvidia.js";
import type { Message, ToolDefinition } from "./nvidia.js";

// the agent is a small open model from NVIDIA, you can change it in the .env file
const AGENT_MODEL = process.env.AGENT_MODEL ?? "nvidia/nemotron-3.5-bolt-e4b";

// now we have two tools, the model can use one, both or none
// the shape is a little different from the Anthropic one: "parameters" and not "input_schema"
const tools: ToolDefinition[] = [
    {
        type: "function",
        function: {
            name: "get_weather",
            description: "Get the current temperature for a city",
            parameters: {
                type: "object",
                properties: { city: { type: "string" } },
                required: ["city"],
            },
        },
    },
    {
        type: "function",
        function: {
            name: "get_time",
            description: "Get the current local time for a city",
            parameters: {
                type: "object",
                properties: { city: { type: "string" } },
                required: ["city"],
            },
        },
    },
];

// a tool runner receives the tool name and the input, and gives back text
export type ToolRunner = (name: string, input: any) => Promise<string>;

// this is what we keep about each tool the model asked for, now with the output too
// the judge needs the output to know what is true
export type ToolCall = { name: string; input: any; output: string };

// now the agent gives back more than the answer, we need this to test it
export type AgentResult = {
    answer: string;
    toolCalls: ToolCall[];
    steps: number;
    stoppedEarly: boolean;
};

// Open-Meteo need latitude and longitude, so first we find the city
// the result also bring the timezone, we use it for the time tool
async function findCity(city: string) {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`;
    const data = await fetch(url).then((r) => r.json());
    return data.results?.[0];
}

// this is the real runner, it talks to the internet
export const realRunTool: ToolRunner = async (name, input) => {
    console.log(`Calling ${name}`, input);

    // we check the tool name first, so we don't call the API for nothing
    if (name !== "get_weather" && name !== "get_time") return "Unknown tool";

    const place = await findCity(input.city);
    if (!place) return `City not found: ${input.city}`;

    if (name === "get_weather") {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m`;
        const data = await fetch(url).then((r) => r.json());
        return `It is ${data.current.temperature_2m}°C in ${place.name}`;
    }

    const time = new Date().toLocaleTimeString("en-US", {
        timeZone: place.timezone,
        hour: "2-digit",
        minute: "2-digit",
    });
    return `It is ${time} in ${place.name}`;
};

export async function runAgent(
    question: string,
    options: { system: string; runTool?: ToolRunner }
): Promise<AgentResult> {
    // in the tests we pass a fake runner, in real life we use the real one
    const runTool = options.runTool ?? realRunTool;

    // here the system prompt is the first message, it is not a separate field
    const messages: Message[] = [
        { role: "system", content: options.system },
        { role: "user", content: question },
    ];
    const toolCalls: ToolCall[] = [];

    // we keep looping until the model don't need any tool anymore
    for (let step = 1; step <= 5; step++) {
        const message = await chat({
            model: AGENT_MODEL,
            messages,
            tools,
        });

        messages.push(message);

        // no tool asked, so the model has the final answer
        if (!message.tool_calls) {
            // uncomment this line to see the full conversation
            // console.log(JSON.stringify(messages, null, 2));
            return {
                answer: message.content ?? "",
                toolCalls,
                steps: step,
                stoppedEarly: false,
            };
        }

        // the model asked for tools, so we save each call, run it and send the result back
        for (const call of message.tool_calls) {
            // the arguments come as a JSON text, so we need to parse it first
            let input: any = {};
            let output: string;
            try {
                input = JSON.parse(call.function.arguments);
                output = await runTool(call.function.name, input);
            } catch {
                // broken JSON from the model, we tell it and it can try again
                output = "The arguments of the tool are not valid";
            }

            toolCalls.push({ name: call.function.name, input, output });
            // each result is its own message, with the id of the call it answers
            messages.push({
                role: "tool",
                tool_call_id: call.id,
                content: output,
            });
        }
    }

    return { answer: "", toolCalls, steps: 5, stoppedEarly: true };
}
