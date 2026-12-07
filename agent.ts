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

// Open-Meteo need latitude and longitude, so first we find the city
// the result also bring the timezone, we use it for the time tool
async function findCity(city: string) {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`;
    const data = await fetch(url).then((r) => r.json());
    return data.results?.[0];
}

// here we run the real code for each tool
async function runTool(name: string, input: any): Promise<string> {
    console.log(`Calling ${name}`, input);

    const place = await findCity(input.city);
    if (!place) return `City not found: ${input.city}`;

    if (name === "get_weather") {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m`;
        const data = await fetch(url).then((r) => r.json());
        return `It is ${data.current.temperature_2m}°C in ${place.name}`;
    }

    if (name === "get_time") {
        const time = new Date().toLocaleTimeString("en-US", {
            timeZone: place.timezone,
            hour: "2-digit",
            minute: "2-digit",
        });
        return `It is ${time} in ${place.name}`;
    }

    return "Unknown tool";
}

async function runAgent(question: string) {
    const messages: Anthropic.MessageParam[] = [
        { role: "user", content: question },
    ];

    // we keep looping until the model don't need any tool anymore
    for (let step = 0; step < 5; step++) {
        const response = await client.messages.create({
            model: "claude-sonnet-5-5",
            max_tokens: 1024,
            tools,
            messages,
        });

        messages.push({ role: "assistant", content: response.content });

        // no tool asked, so the model has the final answer
        if (response.stop_reason !== "tool_use") {
            // uncomment this line to see the full conversation
            // console.log(JSON.stringify(messages, null, 2));
            const text = response.content.find((b) => b.type === "text");
            return text?.type === "text" ? text.text : "";
        }

        // the model asked for tools, so we run them and send back the results
        const results: Anthropic.ToolResultBlockParam[] = [];
        for (const block of response.content) {
            if (block.type === "tool_use") {
                results.push({
                    type: "tool_result",
                    tool_use_id: block.id,
                    content: await runTool(block.name, block.input),
                });
            }
        }

        messages.push({ role: "user", content: results });
    }

    return "Stopped: too many steps";
}

runAgent("What's the weather and the time in Tokyo?").then(console.log);