// Jev routing decision. Standalone: bun ~/.config/opencode/jev-route/route.ts "<task>"
const URL = "https://opencode.ai/inference/systemone/v1/systemone"
const MODEL = "jev-1.16"
const ROUTES = ["fast", "medium", "hard"] as const // cheap → expensive
const THRESHOLD = 0.7

const pct = (p: number) => `${Math.round(p * 100)}%`

export async function route(task: string): Promise<{ route: string; line: string }> {
  const key = process.env.OPENCODE_API_KEY
  if (!key) return { route: "medium", line: "Jev unavailable, fallback (OPENCODE_API_KEY not set) → medium" }
  try {
    const res = await fetch(URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({
        model: MODEL,
        state: `Coding task for an AI coding agent:\n${task}`,
        questions: {
          route: {
            type: "choice",
            instructions: "Which model tier should handle this coding task?",
            criteria: {
              fast: "Trivial or mechanical change: typo, rename, small obvious edit",
              medium: "Moderate feature or fix touching a few places, clear requirements",
              hard: "Deep reasoning needed: concurrency, subtle bugs, architecture, unclear root cause",
            },
          },
          difficulty: {
            type: "score",
            instructions: "How difficult is this task for an experienced developer?",
            criteria: ["Trivial", "Easy", "Moderate", "Hard", "Very hard"],
          },
          risky: {
            type: "noul",
            instructions: "Could a subtle mistake in this task cause hard-to-notice bugs?",
            criteria: { true: "Yes, subtle mistakes could slip through unnoticed", false: "No, mistakes would be obvious or harmless" },
          },
        },
      }),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 200)}`)
    const { answers } = (await res.json()) as any
    const probs: Record<string, number> = answers.route.probabilities
    const difficulty: number = answers.difficulty.score
    const risky: number = answers.risky.noul

    let cum = 0
    let pick: string = "hard"
    for (const r of ROUTES) {
      cum += probs[r] ?? 0
      if (cum >= THRESHOLD) { pick = r; break }
    }
    if (risky >= THRESHOLD && pick === "fast") pick = "medium"

    const dist = ROUTES.map((r) => `${r} ${pct(probs[r] ?? 0)}`).join(" · ")
    return { route: pick, line: `Jev: ${dist} | difficulty ${difficulty.toFixed(1)}/4 | risky ${pct(risky)} → ${pick}` }
  } catch (e) {
    return { route: "medium", line: `Jev unavailable, fallback (${(e as Error).message}) → medium` }
  }
}

if (import.meta.main) {
  for (const task of process.argv.slice(2)) console.log((await route(task)).line)
}
