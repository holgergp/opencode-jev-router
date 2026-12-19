import { readFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

const URL = process.env.JEV_URL ?? process.env.OPENCODE_API_URL ?? "https://opencode.ai/inference/systemone/v1/systemone"
const MODEL = "jev-1.16"

export const QUESTIONS = [
  {
    type: "score",
    name: "difficulty",
    instructions: "How hard is this coding task?",
    levels: [{ label: "trivial" }, { label: "routine" }, { label: "tricky" }, { label: "senior-only" }],
  },
  {
    type: "score",
    name: "blast_radius",
    instructions: "How much can break if this task goes wrong?",
    levels: [{ label: "nothing" }, { label: "one file" }, { label: "prod" }, { label: "my weekend" }],
  },
  {
    type: "predicate",
    name: "deep_reasoning",
    instructions: "Does this task need deep reasoning?",
  },
  {
    type: "predicate",
    name: "secrets",
    instructions: "Does this task touch secrets or credentials?",
  },
] as const

const pct = (p: number) => `${Math.round(p * 100)}%`

export function getApiKey(): string | undefined {
  if (process.env.OPENCODE_API_KEY) return process.env.OPENCODE_API_KEY
  const dataHome = process.env.XDG_DATA_HOME || join(homedir(), ".local", "share")
  try {
    const auth = JSON.parse(readFileSync(join(dataHome, "opencode", "auth.json"), "utf8"))
    if (auth?.opencode?.key) return auth.opencode.key
  } catch {}
  try {
    const acc = JSON.parse(readFileSync(join(dataHome, "opencode", "account.json"), "utf8"))
    const activeId = acc?.active?.opencode
    const key = acc?.accounts?.[activeId]?.credential?.key
    if (key) return key
  } catch {}
  return undefined
}

export function encodeQuestions(questions: readonly any[]): Record<string, any> {
  const encoded: Record<string, any> = {}
  for (const q of questions) {
    if (q.type === "predicate") {
      encoded[q.name] = { type: "noul", instructions: q.instructions }
    } else if (q.type === "score") {
      encoded[q.name] = {
        type: "score",
        instructions: q.instructions,
        criteria: q.levels.map((l: any) => l.description ? `${l.label}: ${l.description}` : l.label),
      }
    }
  }
  return encoded
}

export interface DecisionAnswers {
  difficulty: number
  blast_radius: number
  deep_reasoning: number
  secrets: number
}

export function extractAnswers(raw: any): DecisionAnswers {
  const a = raw?.answers ?? raw ?? {}
  const getScore = (k: string) => {
    const v = a[k]
    return typeof v === "number" ? v : typeof v?.score === "number" ? v.score : 0
  }
  const getProb = (k: string) => {
    const v = a[k]
    return typeof v === "number" ? v : typeof v?.probability === "number" ? v.probability : typeof v?.noul === "number" ? v.noul : 0
  }
  return {
    difficulty: getScore("difficulty"),
    blast_radius: getScore("blast_radius"),
    deep_reasoning: getProb("deep_reasoning"),
    secrets: getProb("secrets"),
  }
}

export function decideRoute(answers: DecisionAnswers): "fast" | "medium" | "hard" {
  // hard if difficulty>=tricky (2) or blast_radius>=prod (2) or deep_reasoning>0.5 or secrets>0.5
  if (
    answers.difficulty >= 2 ||
    answers.blast_radius >= 2 ||
    answers.deep_reasoning > 0.5 ||
    answers.secrets > 0.5
  ) {
    return "hard"
  }
  // fast if difficulty==trivial (<1) and blast_radius<=one file (<=1)
  if (answers.difficulty < 1 && answers.blast_radius <= 1) {
    return "fast"
  }
  return "medium"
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
        questions: encodeQuestions(QUESTIONS),
      }),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 200)}`)
    const answers = extractAnswers(await res.json())
    const pick = decideRoute(answers)

    return {
      route: pick,
      line: `Jev: difficulty ${answers.difficulty.toFixed(1)}/3 · blast ${answers.blast_radius.toFixed(1)}/3 · deep ${pct(answers.deep_reasoning)} · secrets ${pct(answers.secrets)} → ${pick}`,
    }
  } catch (e) {
    return { route: "medium", line: `Jev unavailable, fallback (${(e as Error).message}) → medium` }
  }
}

if (import.meta.main) {
  for (const task of process.argv.slice(2)) console.log((await route(task)).line)
}
