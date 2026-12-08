// this loads the variables from the .env file, like ANTHROPIC_API_KEY
import "dotenv/config";
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

// now we have two tools, the model can use one, both or none
const tools: Anthropic.Tool[] = [
    {
        name: "get_weather",
        description: "Get the current temperature for a city",
        input_schema: {
            type: "object",
            properties: { city: { type: "string" } },
            required: ["city"],
        },
    },
    {
        name: "get_time",
        description: "Get the current local time for a city",
        input_schema: {
            type: "object",
            properties: { city: { type: "string" } },
            required: ["city"],
        },
    },
];

// a tool runner receives the tool name and the input, and gives back text
export type ToolRunner = (name: string, input: any) => Promise<string>;

// this is what we keep about each tool the model asked for, now with the output too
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

    const messages: Anthropic.MessageParam[] = [
        { role: "user", content: question },
    ];
    const toolCalls: ToolCall[] = [];

    // we keep looping until the model don't need any tool anymore
    for (let step = 1; step <= 5; step++) {
        const response = await client.messages.create({
            model: "claude-sonnet-5-5",
            max_tokens: 1024,
            system: options.system,
            tools,
            messages,
        });

        messages.push({ role: "assistant", content: response.content });

        // no tool asked, so the model has the final answer
        if (response.stop_reason !== "tool_use") {
            // uncomment this line to see the full conversation
            // console.log(JSON.stringify(messages, null, 2));
            const text = response.content.find((b) => b.type === "text");
            return {
                answer: text?.type === "text" ? text.text : "",
                toolCalls,
                steps: step,
                stoppedEarly: false,
            };
        }

        // the model asked for tools, so we save each call, run it and send the result back
        const results: Anthropic.ToolResultBlockParam[] = [];
        for (const block of response.content) {
            if (block.type === "tool_use") {
                const output = await runTool(block.name, block.input);
                toolCalls.push({ name: block.name, input: block.input, output });
                results.push({
                    type: "tool_result",
                    tool_use_id: block.id,
                    content: output,
                });
            }
        }

        messages.push({ role: "user", content: results });
    }

    return { answer: "", toolCalls, steps: 5, stoppedEarly: true };
}
