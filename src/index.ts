import { Plugin } from "@opencode/plugin"
import { Lab } from "./rpc.ts"
import { makeReader } from "./demo.js"
export default Plugin.define({
  id: "workflowlab",
  async setup(ctx) {
    const read = makeReader()
    const registration = await ctx.rpc.register(Lab, {snapshot: async (input) => read(input)})
    return () => registration.dispose()
  }
})
