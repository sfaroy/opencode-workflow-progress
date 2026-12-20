import test from "node:test"
import assert from "node:assert/strict"
import {createRequire} from "node:module"
import {makeReader} from "./src/demo.js"
import {config,remaining,minutes,layout,model,connect} from "./src/shared.js"
import vm from "node:vm"
import fs from "node:fs"

test("parallel paths, blocked, unknown, cycles and old attempts",()=>{
  const a={id:"a",eta:10}, b={id:"b",eta:15}, c={id:"c",deps:["a","b"],eta:5}
  assert.equal(remaining([a,b,c]),20)
  assert.equal(remaining([a,{...b,status:"Reviewing"},c]),20)
  for(const status of ["Waiting","Failed"])assert.equal(remaining([a,{...b,status},c]),null)
  assert.equal(remaining([a,c]),null)
  assert.equal(remaining([{...a,deps:["c"]},b,c]),null)
  assert.equal(remaining([{...a,eta:undefined}]),null)
  assert.equal(remaining([{...a,status:"Completed"}]),0)
  assert.equal(minutes(90),"1.50")
})
test("demo transitions, revision of remaining time and session isolation",()=>{
  let t=0
  const read=makeReader(()=>t)
  const show=(action,sid="a")=>model(read({sid,action}),t)
  assert.equal(show("demo").total,25)
  t=6000
  assert.equal(show("continue").rows.filter(r=>r.status==="Running").length,2)
  t=20000
  assert.equal(show().total,null)
  assert.equal(show().rows[3].status,"Waiting")
  assert.equal(show("refresh","b").rows.length,0)
  assert.equal(show("continue").total,15)
  t+=11000
  assert.equal(show("continue").rows[4].status,"Reviewing")
  t+=4000
  assert.equal(show().total,0)
  assert.equal(show("reset").rows.length,0)
})
test("profile overrides, order, widths, labels and fallback",()=>{
  const opts=config({refreshSeconds:17,profiles:{demo:{columns:["status","name","name","bad"],widths:{name:15},labels:{name:"Job"}}}},"demo")
  assert.equal(opts.demoTick,17)
  assert.deepEqual(opts.columns.map(c=>c.id),["status","name"])
  assert.equal(opts.columns[1].label,"Job")
  assert.equal(opts.columns[1].width,15)
  assert.equal(config({columns:[],refreshSeconds:-9}).columns.length,5)
  assert.equal(config({refreshSeconds:-9}).tick,60)
  const board=model({start:0,resume:null},2000)
  for(const width of [32,48,70,100]){
    const lines=layout(board,config({}),width)
    assert.ok(lines.slice(1,-1).every(row=>row.map(c=>c.text).join("").length<=width))
    assert.match(lines.at(-1)[0].text,/Total est. remaining/)
  }
})
test("local ticks do not poll, manual refresh fetches, disposal rejects stale work",async()=>{
  let reads=0, time=0, latest, pending
  const timers=new Map()
  const client=connect(config({}),{
    now:()=>time,run:f=>{pending=f()},paint:b=>{latest=b},
    read:async()=>{reads++;return {now:time,start:0,resume:null}},
    after:(s,f)=>{timers.set(s,f);return ()=>timers.delete(s)}
  })
  await pending
  time=1000;timers.get(1)()
  assert.equal(latest.total,24)
  assert.equal(reads,1)
  client.request("refresh");await pending
  assert.equal(reads,2)
  client.request();client.close();await pending
  assert.equal(timers.size,0)
})
for(const dark of [true,false])test("Desktop commands, colors, routing and snapshots "+(dark?"dark":"light"),async()=>{
  let t=0,board,slot,open=false,routed={id:"a",serverId:"local",directory:"test"}
  let routeChange,job,eventCallback
  const read=makeReader(()=>t),commands={}
  const mod={}
  const local=createRequire(new URL("./gui/init.js",import.meta.url))
  const ui={col:(_,x)=>x,row:(_,x)=>x,text:(text,style)=>({text,style}),hex:x=>x}
  vm.runInNewContext(fs.readFileSync(new URL("gui/init.js",import.meta.url),"utf8"),{
    module:mod,require:id=>id==="@opencode/plugin"?{defineWindow:f=>f}:id==="@opencode/ui"?ui:local(id),
    task:{spawn:f=>{job=f()},delay:()=>1,cancel(){}}
  })
  const services={Theme:{IsDark:()=>dark},System:{Now:()=>t},
    Sessions:{Routed:()=>routed,RoutedChanged:{Connect(f){routeChange=f}}},
    Windows:{IsOpen:()=>open,Open(){open=true},Close(){open=false}},
    Server:{OnEvent:()=>({Connect:f=>{eventCallback=f}}),Connected:{Connect(){}},
      RpcAsync:async(id,method,input,opts)=>{
        assert.equal(id,"workflow-progress");assert.equal(method,"snapshot")
        assert.equal(opts.directory,"test");assert.equal(opts.server,"local")
        const value=read(input)
        return {ok:true,status:200,json:dark?{output:value}:value}
      }}
  }
  mod.exports({options:{},GetService:n=>services[n],CreateSignal:()=>({Fire(){},Version:()=>0}),
    AddSlot:x=>slot=x,AddWindow:w=>board=w,AddCommand:c=>commands[c.id]=c.run})
  await job
  const view={Memo:(_,__,f)=>f()}
  const draw=()=>board.render(view,{width:940})
  async function act(a){commands[a]();await job;return draw()[0][0].text}
  assert.match(await act("demo"),/Running/)
  assert.equal(draw()[2][2].style.color,"status-info")
  t=12000
  eventCallback({data:{sid:"a"}});await job
  assert.match(draw()[0][0].text,/Waiting/)
  assert.equal(draw()[5][2].style.color,"status-warning")
  assert.match(await act("continue"),/Running/)
  t+=11000;await act("refresh")
  assert.equal(draw()[6][2].style.color,dark?"#c4a7ff":"#6931ac")
  commands.window();assert.equal(open,true)
  commands.strip();assert.equal(slot.render(view,{sessionId:"a"}),null)
  routed={...routed,id:"b"};routeChange();await job
  assert.match(draw()[0][0].text,/progress-demo/)
  routed={...routed,id:"a"};routeChange();await job
  assert.match(await act("reset"),/progress-demo/)
})

import {statusColor} from "./src/colors.js"
test("TUI uses nested feedback colors and theme-specific review hues",()=>{
  const feedback={info:{base:1},success:{base:2},warning:{base:3},error:{base:4}}
  const theme={text:{feedback,muted:5,base:6},hue:{purple:{400:7,700:8}}}
  assert.deepEqual(["Running","Completed","Waiting","Failed","Pending",null,"Reviewing"]
    .map(status=>statusColor(theme,true,status)),[1,2,3,4,5,6,7])
  assert.equal(statusColor(theme,false,"Reviewing"),8)
})
