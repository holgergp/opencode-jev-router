import { describe, expect, it } from "bun:test"
import { decideRoute, extractAnswers } from "./route.ts"

describe("decideRoute", () => {
  it("routes to fast when trivial and blast radius is nothing or one file", () => {
    expect(decideRoute({ difficulty: 0, blast_radius: 0, deep_reasoning: 0, secrets: 0 })).toBe("fast")
    expect(decideRoute({ difficulty: 0, blast_radius: 1, deep_reasoning: 0, secrets: 0 })).toBe("fast")
  })

  it("routes to hard when difficulty >= tricky (2)", () => {
    expect(decideRoute({ difficulty: 2, blast_radius: 0, deep_reasoning: 0, secrets: 0 })).toBe("hard")
    expect(decideRoute({ difficulty: 3, blast_radius: 0, deep_reasoning: 0, secrets: 0 })).toBe("hard")
  })

  it("routes to hard when blast_radius >= prod (2)", () => {
    expect(decideRoute({ difficulty: 0, blast_radius: 2, deep_reasoning: 0, secrets: 0 })).toBe("hard")
    expect(decideRoute({ difficulty: 0, blast_radius: 3, deep_reasoning: 0, secrets: 0 })).toBe("hard")
  })

  it("routes to hard when deep_reasoning > 0.5", () => {
    expect(decideRoute({ difficulty: 0, blast_radius: 0, deep_reasoning: 0.51, secrets: 0 })).toBe("hard")
  })

  it("routes to hard when secrets > 0.5", () => {
    expect(decideRoute({ difficulty: 0, blast_radius: 0, deep_reasoning: 0, secrets: 0.51 })).toBe("hard")
  })

  it("routes to medium for routine tasks with low blast radius", () => {
    expect(decideRoute({ difficulty: 1, blast_radius: 0, deep_reasoning: 0, secrets: 0 })).toBe("medium")
    expect(decideRoute({ difficulty: 1, blast_radius: 1, deep_reasoning: 0, secrets: 0 })).toBe("medium")
  })

  it("extractAnswers parses both SystemOne wire format and classify format", () => {
    const wireFormat = {
      answers: {
        difficulty: { score: 1.2 },
        blast_radius: { score: 0.8 },
        deep_reasoning: { noul: 0.3 },
        secrets: { noul: 0.1 },
      },
    }
    const parsed = extractAnswers(wireFormat)
    expect(parsed.difficulty).toBe(1.2)
    expect(parsed.blast_radius).toBe(0.8)
    expect(parsed.deep_reasoning).toBe(0.3)
    expect(parsed.secrets).toBe(0.1)
    expect(decideRoute(parsed)).toBe("medium")
  })
})
