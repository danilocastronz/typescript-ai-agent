// this loads the variables from the .env file, like NVIDIA_API_KEY
import "dotenv/config";

// the NVIDIA endpoint talks like the OpenAI API, so we only need fetch, no package
const BASE_URL =
    process.env.NVIDIA_BASE_URL ?? "https://integrate.api.nvidia.com/v1";

// when the model wants a tool, it gives us the name and the arguments as a JSON text
export type ToolCallRequest = {
    id: string;
    type: "function";
    function: { name: string; arguments: string };
};

export type AssistantMessage = {
    role: "assistant";
    content: string | null;
    tool_calls?: ToolCallRequest[];
};

// the conversation is a list of messages, the tool results have their own role
export type Message =
    | { role: "system" | "user"; content: string }
    | AssistantMessage
    | { role: "tool"; tool_call_id: string; content: string };

export type ToolDefinition = {
    type: "function";
    function: { name: string; description: string; parameters: object };
};

// a small helper to wait, we use it when the endpoint says we are too fast
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// one call to a model, the agent and the judge both use this function
export async function chat(options: {
    model: string;
    messages: Message[];
    tools?: ToolDefinition[];
    temperature?: number;
    maxTokens?: number;
}): Promise<AssistantMessage> {
    const apiKey = process.env.NVIDIA_API_KEY;
    if (!apiKey) {
        throw new Error("Missing NVIDIA_API_KEY, add it to your .env file");
    }

    for (let attempt = 1; attempt <= 3; attempt++) {
        const response = await fetch(`${BASE_URL}/chat/completions`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
                model: options.model,
                messages: options.messages,
                tools: options.tools,
                temperature: options.temperature,
                // the thinking of the model also uses tokens, so we give enough room
                max_tokens: options.maxTokens ?? 2048,
            }),
        });

        // too many requests, the free endpoint has limits, so we wait and we try again
        if (response.status === 429 && attempt < 3) {
            await sleep(attempt * 2000);
            continue;
        }

        if (!response.ok) {
            throw new Error(
                `NVIDIA request failed (${response.status}): ${await response.text()}`
            );
        }

        const data = await response.json();
        const choice = data.choices?.[0];
        if (!choice) throw new Error("The model gave no answer");

        return {
            role: "assistant",
            content: choice.message.content ?? null,
            // we keep tool_calls only when the model really asked for a tool
            tool_calls: choice.message.tool_calls?.length
                ? choice.message.tool_calls
                : undefined,
        };
    }

    throw new Error("Too many requests to the NVIDIA endpoint, try again later");
}
