# OpenClaw Compatibility Patches

This fork adds two small fixes on top of upstream `claude-max-api-proxy@1.0.0`
so it can host an OpenClaw agent (or any client that follows Anthropic's
content-block message shape).

## Problem

OpenClaw (and other Anthropic-shaped clients) POST to `/v1/chat/completions`
with:

- `content` as an array of content blocks (`[{type:"text", text:"..."}]`),
  not a raw string.
- A large `role:"system"` message carrying agent instructions (including
  sentinels like `NO_REPLY` that the upstream stack interprets literally).

Upstream proxy:

1. Treats `content` as a string and stringifies the array when concatenating
   the prompt, so the actual user text is lost ("[object Object]" territory).
2. Wraps the system message as `<system>...</system>` text and feeds the
   whole thing to `claude -p` as one user prompt. Claude Code CLI already
   has its own built-in system prompt, so the injected agent rules land
   in *user content* and get followed literally — Claude dutifully
   outputs `NO_REPLY` for every turn.

Net effect on OpenClaw: every bot reply was either empty or surfaced as
the literal string `[object Object]` on the chat channel.

## Fix

Two small, surgical changes:

1. `dist/adapter/openai-to-cli.js` — add `normalizeContent()` that unwraps
   `[{type:"text", text:"..."}]` and similar block forms into plain strings.
   Add `messagesToSystemAndPrompt()` that returns `{system, prompt}`
   separately. `openaiToCli()` now returns `{prompt, system, model, sessionId}`.
2. `dist/subprocess/manager.js` — when `options.system` is non-empty,
   prepend `--system-prompt <sys>` to the spawned `claude` args. That
   replaces Claude Code's default system prompt with the caller's, so
   agent instructions are treated as real system content.
3. `dist/server/routes.js` — both the streaming and non-streaming handlers
   now pass `system: cliInput.system` through to `subprocess.start`.

Only `dist/` is changed (no TypeScript sources ship in this package), so
the fix lives right next to what npm ships.

## Installing this fork

```
npm i -g github:llmgc6/claude-max-api-proxy
```

Replace any existing global install of `claude-max-api-proxy`. The binary
name (`claude-max-api`) and HTTP surface (`127.0.0.1:3456/v1/...`) are
unchanged.
