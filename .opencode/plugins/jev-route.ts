import { Plugin } from "@opencode/plugin"
import { route } from "../jev-route/route.ts"

export default Plugin.define({
  id: "jev-route",
  async setup(ctx) {
    await ctx.tool.transform((editor) => {
      editor.add({
        name: "jev_route",
        description:
          "Ask Jev which subagent (fast, medium, hard) should handle a coding task. Returns probabilities and the chosen route as the last word.",
        input: {
          type: "object",
          properties: { task: { type: "string", description: "The user's task, verbatim" } },
          required: ["task"],
          additionalProperties: false,
        },
        execute: async (input) => ({ content: (await route((input as { task: string }).task)).line }),
      })
    })
  },
})
