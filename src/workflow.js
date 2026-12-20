import { makeReader } from "./demo.js"

const text={type:"string",minLength:1}
const min={type:"number",minimum:0}
const statuses=["PENDING","RUNNING","DONE","DONE_WITH_CONCERNS","NEEDS_CONTEXT","BLOCKED","WAITING_USER"]
const record=(properties,required=[])=>({type:"object",properties,required,additionalProperties:false})
const stage=record({
  id:text,name:text,status:{type:"string",enum:statuses},
  expectedMin:min,elapsedMin:min,remainsMin:min,notes:{type:"string"},workers:{type:"string"}
},["id","name","status"])
export const workflowSchema=record({
  title:text,stages:{type:"array",minItems:1,items:stage},
  finish:record({activeRemainingMin:min,expectedFinish:{type:"string"}})
},["title","stages"])

// Validate at the write boundary too, including calls from non-strict providers.
function validate(schema,value,path) {
  const fail=()=>{throw new Error("Invalid workflow_progress field "+path)}
  switch(schema.type) {
    case "object":
      if(!value || typeof value!=="object" || Array.isArray(value)) fail()
      for(const key of schema.required) if(!Object.hasOwn(value,key)) throw Error("Missing "+path+"."+key)
      for(const key of Object.keys(value)) {
        if(!Object.hasOwn(schema.properties,key)) fail()
        validate(schema.properties[key],value[key],path+"."+key)
      }
      break
    case "array":
      if(!Array.isArray(value) || value.length<schema.minItems) fail()
      value.forEach((item,i)=>validate(schema.items,item,path+"["+i+"]"))
      break
    case "number":
      if(!Number.isFinite(value) || value<schema.minimum) fail()
      break
    case "string":
      if(typeof value!=="string" || (schema.minLength && !value.trim()) ||
        (schema.enum && !schema.enum.includes(value))) fail()
  }
}

// Tool and RPC registrations can belong to different plugin loads in one runtime.
const storeKey=Symbol.for("opencode-workflow-progress.store.v1")
export function createWorkflow(changed,clock=Date.now,store) {
  const shared=store ?? (globalThis[storeKey] ??= {live:new Map(),preview:new Set()})
  const {live,preview}=shared
  // Keep the demo timestamps and preview flag together across hot reloads.
  const demo=makeReader(clock,shared.demos ??= new Map())
  const tool={
    name:"workflow_progress",
    options:{codemode:false},
    description:"Replace this session's progress board with the complete workflow, all stages and optional finish estimates. Times in minutes. Send the full state on every update.",
    input:workflowSchema,
    output:record({ok:{type:"boolean"},stages:{type:"integer"}},["ok","stages"]),
    async execute(input,{sessionID}) {
      if(!sessionID) throw Error("Missing invoking session")
      validate(workflowSchema,input,"workflow")
      const state=JSON.parse(JSON.stringify(input))
      live.set(sessionID,state)
      preview.delete(sessionID)
      await changed(sessionID,true)
      const output={ok:true,stages:state.stages.length}
      return {output,content:JSON.stringify(output)}
    }
  }
  async function snapshot(input) {
    const {sid,action}=input
    const state=demo(input)
    if(action==="demo") preview.add(sid)
    if(action==="reset") preview.delete(sid)
    if(action && action!=="refresh") await changed(sid)
    if(!preview.has(sid) && live.has(sid))
      return {now:clock(),start:null,resume:null,workflow:live.get(sid)}
    return state
  }
  return {tool,snapshot}
}
