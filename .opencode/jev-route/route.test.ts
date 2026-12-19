import { describe, expect, it } from "bun:test"
import { decideRoute } from "./route.ts"

const base = { risky: 0, blast_radius: 0, secrets: 0 }

describe("decideRoute", () => {
  it("picks the cheapest tier whose cumulative probability reaches 70%", () => {
    expect(decideRoute({ ...base, probs: { fast: 0.8, medium: 0.15, hard: 0.05 } })).toBe("fast")
    expect(decideRoute({ ...base, probs: { fast: 0.5, medium: 0.3, hard: 0.2 } })).toBe("medium")
    expect(decideRoute({ ...base, probs: { fast: 0.2, medium: 0.3, hard: 0.5 } })).toBe("hard")
  })

  it("lifts fast to medium only when risky AND blast radius are likely", () => {
    const probs = { fast: 0.9, medium: 0.1, hard: 0 }
    expect(decideRoute({ ...base, probs, risky: 0.7, blast_radius: 0.7 })).toBe("medium")
    expect(decideRoute({ ...base, probs, risky: 0.7, blast_radius: 0.69 })).toBe("fast")
    expect(decideRoute({ ...base, probs, risky: 0.69, blast_radius: 0.9 })).toBe("fast")
  })

  it("does not lower medium or hard", () => {
    expect(decideRoute({ ...base, probs: { fast: 0, medium: 0.1, hard: 0.9 }, risky: 1, blast_radius: 1 })).toBe("hard")
  })

  it("routes to hard when secrets >= 50%", () => {
    const probs = { fast: 1, medium: 0, hard: 0 }
    expect(decideRoute({ ...base, probs, secrets: 0.5 })).toBe("hard")
    expect(decideRoute({ ...base, probs, secrets: 0.49 })).toBe("fast")
  })
})
