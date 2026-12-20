/** @jsxImportSource @opentui/solid */
import { Plugin } from "@opencode/plugin/tui"
import { createEffect, createSignal, onCleanup, For } from "solid-js"
import { Lab } from "./rpc.ts"
export default Plugin.define({
  id: "workflowlab.cli",
  setup(ctx) {
    const api = ctx.client.rpc(Lab)
    const actions = ["Start","Continue","Refresh","Reset"]
    function Board(props: {sid:string}) {
      const [lines,setLines] = createSignal(["LAB loading"])
      let send = (_action:string) => {}
      // Slot instances can coexist; only the active session owns these commands.
      ctx.keymap.layer(() => ({
        mode:"global",
        enabled:()=> {
          const route=ctx.ui.router.current()
          return route.type==="session" && route.sessionID===props.sid
        },
        commands:actions.map(label=>({
          id:"workflowlab."+props.sid+"."+label.toLowerCase(),title:"Workflow Lab: "+label,
          palette:true,slash:{name:"lab-"+label.toLowerCase()},
          run:()=>send(label.toLowerCase())
        }))
      }))
      createEffect(() => {
        const sid = props.sid
        let active = true, busy=false
        const queue:string[]=[]
        let timer: ReturnType<typeof setTimeout> | undefined
        setLines(["LAB loading"])
        send = action=>{if(active){queue.push(action);void tick()}}
        async function tick() {
          if(!active || busy) return
          busy=true
          clearTimeout(timer)
          const action=queue.shift()
          try {
            const data = await api.snapshot(action ? {sid,action} : {sid})
            if (active) setLines(data.lines)
          } catch (error) {
            if (active) setLines(["LAB RPC unavailable: "+String(error).slice(0,120)])
          } finally {
            busy=false
            if (active) timer = setTimeout(()=>void tick(),queue.length?0:1000)
          }
        }
        void tick()
        onCleanup(() => {active=false;queue.length=0;clearTimeout(timer)})
      })
      return <box flexDirection="column" flexShrink={0}>
        <For each={lines()}>{line=><text>{line}</text>}</For>
      </box>
    }
    return ctx.ui.slot({append:"session.composer.top",
      render: props => <Board sid={props.sessionID}/>})
  }
})
