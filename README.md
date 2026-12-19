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

One Jev request evaluates four questions:
- `route` (choice: fast / medium / hard, each with a description)
- `risky` (could a subtle mistake cause hard-to-notice bugs?)
- `blast_radius` (could it break production, lose data or affect users?)
- `secrets` (does it touch secrets or credentials?)

Decision rule:
- `hard` if `secrets >= 50%`
- otherwise the cheapest tier whose cumulative probability reaches 70% (e.g. fast 50% + medium 30% → medium)
- `fast` is lifted to `medium` if `risky >= 70%` and `blast_radius >= 70%` (risky alone is over-cautious)
- If Jev fails: `medium`, labelled "Jev unavailable, fallback".

## Configuration

- **API key:** Automatically detected from OpenCode's stored auth credentials (`~/.local/share/opencode/auth.json` or `account.json`). Can also be overridden explicitly with `OPENCODE_API_KEY`.
- **URL:** Configurable via `JEV_URL` or `OPENCODE_API_URL` (defaults to `https://opencode.ai/inference/systemone/v1/systemone`).

## Installation

### Option A: Global (Recommended — easy updates across all repos)

Clone once, link into `~/.config/opencode/`. A single `git pull` updates everywhere:

```sh
git clone https://github.com/holgergp/opencode-jev-router.git ~/opencode-jev-router
cd ~/opencode-jev-router/.opencode && npm install

# Symlink agents and plugin globally
mkdir -p ~/.config/opencode/agents ~/.config/opencode/plugins
ln -s ~/opencode-jev-router/.opencode/agents/* ~/.config/opencode/agents/
ln -s ~/opencode-jev-router/.opencode/plugins/jev-route.ts ~/.config/opencode/plugins/jev-route.ts
```

To update: `cd ~/opencode-jev-router && git pull`.

### Option B: Per repo (copying)

1. Copy `.opencode/` into your target repository root.
2. Install dependencies:
   ```sh
   cd <your-repo>/.opencode && npm install
   ```
3. Start OpenCode in that repo and select the `router` agent.

## Test without OpenCode

```sh
bun .opencode/jev-route/route.ts "Fix the typo in the README heading"
bun test ./.opencode/jev-route/route.test.ts
```
