import { runAgent } from "./agent.js";
import { loadPrompt } from "./prompt.js";

const system = loadPrompt("v1", {
    today: new Date().toISOString().slice(0, 10),
    default_city: "Christchurch",
});

runAgent("What's the weather and the time in Tokyo?", { system }).then(
    (result) => console.log(result.answer)
);
