import { Plugin } from "@opencode/plugin"
import { Progress } from "./rpc.ts"
import { makeReader } from "./demo.js"
export default Plugin.define({
  id:"workflow-progress",
  async setup(ctx) {
    const read=makeReader()
    const registration=await ctx.rpc.register(Progress,{snapshot:async input=>{
      const result=read(input)
      if(input.action && input.action!=="refresh")
        await registration.events.emit("changed",{sid:input.sid}).catch(()=>{})
      return result
    }})
    return ()=>registration.dispose()
  }
})
