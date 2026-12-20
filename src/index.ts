import { Plugin } from "@opencode/plugin"
import { Progress } from "./rpc.ts"
import { createWorkflow } from "./workflow.js"

export default Plugin.define({
  id:"workflow-progress",
  async setup(ctx) {
    const workflow=createWorkflow((sid,live=false)=>rpc.events.emit("changed",{sid,live}))
    const rpc=await ctx.rpc.register(Progress,{snapshot:async input=>{
      const state=await workflow.snapshot(input)
      return ctx.options.idle==="title"?{...state,idle:"title"}:state
    }})
    try {
      const tools=await ctx.tool.transform(editor=>editor.add(workflow.tool))
      return async ()=>{try {await tools.dispose()} finally {await rpc.dispose()}}
    } catch(error) {
      await rpc.dispose()
      throw error
    }
  }
})
