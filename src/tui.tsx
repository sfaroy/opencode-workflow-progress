/** @jsxImportSource @opentui/solid */
import { Plugin } from "@opencode/plugin/tui"
import { createEffect, createSignal, onCleanup, For, Show } from "solid-js"
import { useTerminalDimensions } from "@opentui/solid"
import { Progress } from "./rpc.ts"
import * as model from "./shared.js"
import { statusColor } from "./colors.js"

export default Plugin.define({
  id:"workflow-progress.cli",
  setup(ctx) {
    const api=ctx.client.rpc(Progress)
    const settings=model.config(ctx.options,ctx.options.profile||"demo")
    function Board(props:{sid:string}) {
      const dimensions=useTerminalDimensions()
      const [board,paint]=createSignal({title:"Workflow Progress",rows:[]})
      let send=(_action:string)=>{}
      ctx.keymap.layer(()=>({
        mode:"global",
        enabled:()=>{
          const route=ctx.ui.router.current()
          return route.type==="session" && route.sessionID===props.sid
        },
        commands:["Demo","Continue","Refresh","Reset"].map(label=>({
          id:"progress."+props.sid+"."+label.toLowerCase(),title:"Workflow Progress: "+label,
          palette:true,slash:{name:"progress-"+label.toLowerCase()},
          run:()=>send(label.toLowerCase())
        }))
      }))
      createEffect(()=>{
        const sid=props.sid
        paint({title:"",rows:[]})
        const client=model.connect(settings,{
          read:action=>api.snapshot(action?{sid,action}:{sid}),
          now:Date.now,paint,run:f=>void f(),
          after:(seconds,f)=>{const t=setTimeout(f,Math.max(20,seconds*1000));return ()=>clearTimeout(t)}
        })
        send=client.request
        const off=api.events.on("changed",event=>{if(event.data.sid===sid)client.notify(event.data.live)})
        onCleanup(()=>{off();client.close()})
      })
      const color=status=>statusColor(ctx.theme,ctx.themeMode==="dark",status)
      return <Show when={model.visible(board(),settings)}>
        <box flexDirection="column" flexShrink={0}>
          <For each={model.layout(board(),settings,dimensions().width-(dimensions().width>=120?45:9))}>
            {line=><text><For each={line}>{cell=><span style={{fg:color(cell.status)}}>{cell.text}</span>}</For></text>}
          </For>
        </box>
      </Show>
    }
    return ctx.ui.slot({append:"session.composer.top",render:props=><Board sid={props.sessionID}/>})
  }
})
