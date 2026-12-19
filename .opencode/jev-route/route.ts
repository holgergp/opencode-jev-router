import { readFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

const URL = process.env.JEV_URL ?? process.env.OPENCODE_API_URL ?? "https://opencode.ai/inference/systemone/v1/systemone"
const MODEL = "jev-1.16"

const ROUTES = ["fast", "medium", "hard"] as const // cheap → expensive
const THRESHOLD = 0.7
const SECRETS_THRESHOLD = 0.5 // lower: missing a credentials task costs more than over-routing

const QUESTIONS = {
  route: {
    type: "choice",
    instructions: "Which model tier should handle this coding task?",
    criteria: {
      fast: "Trivial or mechanical change: typo, rename, small obvious edit",
      medium: "Moderate feature or fix touching a few places, clear requirements",
      hard: "Deep reasoning needed: concurrency, subtle bugs, architecture, unclear root cause",
    },
  },
  risky: {
    type: "noul",
    instructions: "Could a subtle mistake in this task cause hard-to-notice bugs?",
    criteria: { true: "Yes, subtle mistakes could slip through unnoticed", false: "No, mistakes would be obvious or harmless" },
  },
  blast_radius: {
    type: "noul",
    instructions: "If this task goes wrong, could it break production, lose data or affect users?",
    criteria: { true: "Yes, it touches deploys, data, migrations or user-facing behaviour", false: "No, damage stays local and easy to revert" },
  },
  secrets: {
    type: "noul",
    instructions: "Does this task touch secrets or credentials?",
    criteria: { true: "Yes: API keys, tokens, passwords, auth or credential storage", false: "No" },
  },
}

const pct = (p: number) => `${Math.round(p * 100)}%`

export function getApiKey(): string | undefined {
  if (process.env.OPENCODE_API_KEY) return process.env.OPENCODE_API_KEY
  const dataHome = process.env.XDG_DATA_HOME || join(homedir(), ".local", "share")
  // account.json is the current store; auth.json is the legacy one and may hold a stale key
  try {
    const acc = JSON.parse(readFileSync(join(dataHome, "opencode", "account.json"), "utf8"))
    const activeId = acc?.active?.opencode
    const key = acc?.accounts?.[activeId]?.credential?.key
    if (key) return key
  } catch {}
  try {
    const auth = JSON.parse(readFileSync(join(dataHome, "opencode", "auth.json"), "utf8"))
    if (auth?.opencode?.key) return auth.opencode.key
  } catch {}
  return undefined
}

export interface Answers {
  probs: Record<string, number>
  risky: number
  blast_radius: number
  secrets: number
}

export function decideRoute({ probs, risky, blast_radius, secrets }: Answers): string {
  if (secrets >= SECRETS_THRESHOLD) return "hard"
  // cheapest tier whose cumulative probability reaches THRESHOLD
  let cum = 0
  let pick: string = "hard"
  for (const r of ROUTES) {
    cum += probs[r] ?? 0
    if (cum >= THRESHOLD) { pick = r; break }
  }
  // risky alone is over-cautious (74%+ for a variable rename), so a lift needs real consequences too
  if (risky >= THRESHOLD && blast_radius >= THRESHOLD && pick === "fast") pick = "medium"
  return pick
}

export async function route(task: string): Promise<{ route: string; line: string }> {
  const key = getApiKey()
  if (!key) return { route: "medium", line: "Jev unavailable, fallback (OpenCode API key not found) → medium" }
  try {
    const res = await fetch(URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({
        model: MODEL,
        state: `Coding task for an AI coding agent:\n${task}`,
        questions: QUESTIONS,
      }),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 200)}`)
    const { answers: a } = (await res.json()) as any
    const answers: Answers = {
      probs: a.route.probabilities,
      risky: a.risky.noul,
      blast_radius: a.blast_radius.noul,
      secrets: a.secrets.noul,
    }
    const pick = decideRoute(answers)
    const dist = ROUTES.map((r) => `${r} ${pct(answers.probs[r] ?? 0)}`).join(" · ")
    return {
      route: pick,
      line: `Jev: ${dist} | risky ${pct(answers.risky)} | blast ${pct(answers.blast_radius)} | secrets ${pct(answers.secrets)} → ${pick}`,
    }
  } catch (e) {
    return { route: "medium", line: `Jev unavailable, fallback (${(e as Error).message}) → medium` }
  }
}

if (import.meta.main) {
  for (const task of process.argv.slice(2)) console.log((await route(task)).line)
}
