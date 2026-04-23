/**
 * Converts OpenAI chat request format to Claude CLI input
 */
const MODEL_MAP = {
    // Direct model names
    "claude-opus-4": "opus",
    "claude-sonnet-4": "sonnet",
    "claude-haiku-4": "haiku",
    // With provider prefix
    "claude-code-cli/claude-opus-4": "opus",
    "claude-code-cli/claude-sonnet-4": "sonnet",
    "claude-code-cli/claude-haiku-4": "haiku",
    // Aliases
    "opus": "opus",
    "sonnet": "sonnet",
    "haiku": "haiku",
};
/**
 * Extract Claude model alias from request model string
 */
export function extractModel(model) {
    // Try direct lookup
    if (MODEL_MAP[model]) {
        return MODEL_MAP[model];
    }
    // Try stripping provider prefix
    const stripped = model.replace(/^claude-code-cli\//, "");
    if (MODEL_MAP[stripped]) {
        return MODEL_MAP[stripped];
    }
    // Default to opus (Claude Max subscription)
    return "opus";
}
/**
 * Convert OpenAI messages array to a single prompt string for Claude CLI
 *
 * Claude Code CLI in --print mode expects a single prompt, not a conversation.
 * We format the messages into a readable format that preserves context.
 */
export function messagesToPrompt(messages) {
    const parts = [];
    for (const msg of messages) {
        switch (msg.role) {
            case "system":
                // System messages become context instructions
                parts.push(`<system>\n${msg.content}\n</system>\n`);
                break;
            case "user":
                // User messages are the main prompt
                parts.push(msg.content);
                break;
            case "assistant":
                // Previous assistant responses for context
                parts.push(`<previous_response>\n${msg.content}\n</previous_response>\n`);
                break;
        }
    }
    return parts.join("\n").trim();
}
/**
 * Normalize an OpenAI/Anthropic-style message content value into a plain
 * string. OpenAI accepts either a raw string or an array of content blocks
 * (e.g. [{type:"text", text:"..."}, {type:"image_url", ...}]). Clients such
 * as OpenClaw send the array form even through the /v1/chat/completions
 * endpoint, so we must unwrap them before handing the prompt to the CLI.
 */
function normalizeContent(content) {
    if (content == null) return "";
    if (typeof content === "string") return content;
    if (Array.isArray(content)) {
        const parts = [];
        for (const block of content) {
            if (block == null) continue;
            if (typeof block === "string") { parts.push(block); continue; }
            if (typeof block !== "object") { parts.push(String(block)); continue; }
            if (typeof block.text === "string") { parts.push(block.text); continue; }
            if (typeof block.content === "string") { parts.push(block.content); continue; }
            // image_url and similar non-text blocks: mark inline but don't stringify as [object Object]
            if (block.type === "image_url") { parts.push("[image omitted]"); continue; }
        }
        return parts.join("\n");
    }
    if (typeof content === "object" && typeof content.text === "string") return content.text;
    return String(content);
}
/**
 * Split messages into a system prompt (concat of role=system) and a
 * conversation prompt (user + assistant turns). This lets the caller pass
 * --system-prompt to the Claude CLI separately, so the model treats agent
 * instructions as a real system prompt instead of user content.
 */
export function messagesToSystemAndPrompt(messages) {
    const systemParts = [];
    const convoParts = [];
    for (const msg of messages) {
        const text = normalizeContent(msg.content);
        switch (msg.role) {
            case "system":
                if (text) systemParts.push(text);
                break;
            case "user":
                if (text) convoParts.push(text);
                break;
            case "assistant":
                if (text) convoParts.push(`<previous_response>\n${text}\n</previous_response>\n`);
                break;
        }
    }
    return {
        system: systemParts.join("\n\n").trim(),
        prompt: convoParts.join("\n").trim(),
    };
}
/**
 * Convert OpenAI chat request to CLI input format
 */
export function openaiToCli(request) {
    const { system, prompt } = messagesToSystemAndPrompt(request.messages);
    return {
        prompt: prompt || messagesToPrompt(request.messages),
        system: system || undefined,
        model: extractModel(request.model),
        sessionId: request.user, // Use OpenAI's user field for session mapping
    };
}
//# sourceMappingURL=openai-to-cli.js.map