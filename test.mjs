import test from "node:test"
import assert from "node:assert/strict"
import {makeReader} from "./src/demo.js"
import vm from "node:vm"
import fs from "node:fs"
test("session isolation, waiting, refresh, resume and reset",()=>{
 let t=0
 const read=makeReader(()=>t)
 const act=(action,sid="a")=>read({sid,action}).lines[0]
 assert.match(act(),/idle/)
 assert.match(act("start"),/Running/)
 t=5000
 assert.match(act("continue"),/5\/25/)
 t=10000
 assert.match(act(),/Waiting 0s/)
 t=90000
 assert.match(act("refresh"),/Waiting 80s.*#4.*10\/25/)
 assert.match(act(undefined,"b"),/idle/)
 act("continue")
 t+=10000
 assert.match(act("continue"),/20\/25/)
 t+=5000
 assert.match(act(),/Done/)
 assert.match(act("reset"),/idle/)
})
for (const wrapped of [false,true]) test("GUI commands and shared strip/window, "+(wrapped?"wrapped":"unwrapped")+" RPC",async()=>{
 let t=0,board,slot,open=false,calls=0,routed={id:"a",serverId:"local",directory:"test"}
 let routeChange,loop,commandTask
 const read=makeReader(()=>t),commands={}
 const mod={}
 vm.runInNewContext(fs.readFileSync(new URL("gui/init.js",import.meta.url),"utf8"),{
 module:mod,require:()=>({defineWindow:f=>f,col:(_,x)=>x,text:x=>x}),
 task:{spawn:f=>{if(!loop)loop=f;else commandTask=f()},wait:()=>new Promise(()=>{})}})
 const services={
    Sessions:{Routed:()=>routed,RoutedChanged:{Connect(f){routeChange=f}}},
    Windows:{IsOpen:()=>open,Open(){open=true},Close(){open=false}},
    Server:{RpcAsync:async(id,method,input,opts)=>{
      assert.equal(id,"workflowlab");assert.equal(method,"snapshot")
      assert.equal(opts.directory,"test");assert.equal(opts.server,"local")
      calls++; const value=read(input)
      return {ok:true,status:200,json:wrapped?{output:value}:value}
    }}
 }
 mod.exports({GetService:n=>services[n],CreateSignal:()=>({Fire(){},Version:()=>0}),
 AddSlot:x=>slot=x,AddWindow:w=>board=w,AddCommand:c=>commands[c.id]=c.run})
 const view={Memo:(_,__,f)=>f()}
 async function act(a){commands[a]();await commandTask;return board.render(view)[0]}
 assert.match(await act("start"),/Running/)
 t=12000
 assert.match(await act("refresh"),/Waiting 2s/)
 assert.match(await act("continue"),/Running/)
 t+=15000
 assert.match(await act("refresh"),/Done/)
 let before=calls
 assert.deepEqual(Array.from(slot.render(view,{sessionId:"a"})),Array.from(board.render(view)))
 assert.equal(calls,before)
 commands.toggle();assert.equal(open,true)
 commands["strip-toggle"]();assert.equal(slot.render(view,{sessionId:"a"}),null)
 routed={...routed,id:"b"};routeChange();assert.match(await act("refresh"),/idle/)
 routed={...routed,id:"a"};routeChange();assert.match(await act("refresh"),/Done/)
 assert.match(await act("reset"),/idle/)
 commands.toggle();assert.equal(open,false)
})
