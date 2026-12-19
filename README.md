# Jev model routing for OpenCode

> [!WARNING]
> **Strictly for demo purposes.** This was built for a live talk demo. It is not
> production software: no tests, no benchmarks, no evaluation of routing quality,
> no support, no stability guarantees. The thresholds are illustrative, not tuned.
> It depends on undocumented or fast-moving parts of OpenCode and Jev and may break
> at any time. Every routed task costs real Zen credits. Use at your own risk.

A `router` agent asks Jev (OpenCode Zen, `jev-1.16`) which model should handle a task,
prints the decision with probabilities, then delegates to one of three subagents.

## What is where, and why

Everything lives in `.opencode/`, OpenCode's documented project-level directory.
OpenCode discovers `.opencode/agents/` and `.opencode/plugins/` automatically; no change
to `~/.config/opencode` is needed.

| File | Why |
|---|---|
| `.opencode/jev-route/route.ts` | The Jev call + decision logic. Plain function, no dependencies, also runnable from the command line. |
| `.opencode/plugins/jev-route.ts` | Thin plugin that registers the tool `jev_route` and calls `route()`. Auto-loaded from `.opencode/plugins/`. |
| `.opencode/agents/router.md` | Primary agent (`opencode/deepseek-v4.1-flash`). Permissions: deny everything, allow only `jev_route` and the subagents `fast`/`medium`/`hard`. |
| `.opencode/agents/fast.md` | Subagent → `opencode/deepseek-v4.1-flash` |
| `.opencode/agents/medium.md` | Subagent → `opencode/gemini-3.8-flash` |
| `.opencode/agents/hard.md` | Subagent → `opencode/gpt-6.2-sol` |
| `.opencode/package.json` | `@opencode/plugin` (for `Plugin.define`), installed into `.opencode/node_modules`. |

`route.ts` lives outside `plugins/` because every `.ts` file directly in `plugins/` is loaded as a plugin.

## Routing logic

One Jev request asks three questions: `route` (choice fast/medium/hard), `difficulty`
(score 0–4) and `risky` (noul). Pick the cheapest route whose cumulative probability
(fast → medium → hard) reaches 0.70; if `risky` ≥ 0.70 and the pick is `fast`, use `medium`.
If Jev fails: `medium`, labelled "Jev unavailable, fallback".

## Installation (per repo)

1. Copy the `.opencode/` folder into the root of the repo you want to demo in
   (if that repo already has `.opencode/`, copy the files into the matching subfolders).
2. Install the plugin dependency:
   ```sh
   cd <your-repo>/.opencode && npm install
   ```
3. Export your Zen API key in the shell you start OpenCode from (it is read from the environment, never from a file):
   ```fish
   set -x OPENCODE_API_KEY <your-key>   # fish
   ```
4. Start OpenCode in that repo and select the `router` agent.

## Test without OpenCode

```sh
bun .opencode/jev-route/route.ts "Fix the typo in the README heading"
```
