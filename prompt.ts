import { readFileSync } from "node:fs";

// we replace each {{name}} with its value, and we fail loud if a value is missing
export function renderPrompt(
    template: string,
    vars: Record<string, string>
): string {
    return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
        if (!(name in vars)) throw new Error(`Missing prompt variable: ${name}`);
        return vars[name];
    });
}

// the prompts live in files, one file for each version
export function loadPrompt(
    version: string,
    vars: Record<string, string>
): string {
    const template = readFileSync(`prompts/system.${version}.md`, "utf-8");
    return renderPrompt(template, vars);
}
