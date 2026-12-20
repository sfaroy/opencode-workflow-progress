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
  const {snapshot:read,tool}=createWorkflow(async()=>{},()=>t,freshStore()),commands={}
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
        const value=await read(input)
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
  await tool.execute({title:"Live",stages:[{id:"1",name:"Resolve",status:"BLOCKED"}]},{sessionID:"a"})
  eventCallback({data:{sid:"a"}});await job
  assert.equal(draw()[0][0].text,"Live")
  assert.equal(draw()[2][2].style.color,"status-danger")
})

import {statusColor} from "./src/colors.js"
test("TUI uses nested feedback colors and theme-specific review hues",()=>{
  const feedback={info:{base:1},success:{base:2},warning:{base:3},error:{base:4}}
  const theme={text:{feedback,muted:5,base:6},hue:{purple:{400:7,700:8}}}
  assert.deepEqual(["Running","Completed","Waiting","Failed","Pending",null,"Reviewing"]
    .map(status=>statusColor(theme,true,status)),[1,2,3,4,5,6,7])
  assert.equal(statusColor(theme,false,"Reviewing"),8)
})

import {createWorkflow} from "./src/workflow.js"
const sample={title:"Analysis",stages:[{id:"s1",name:"Read",status:"RUNNING"}]}
const actor={sessionID:"first"}
function freshStore(){return {live:new Map(),preview:new Set()}}
const makeLive=()=>createWorkflow(async()=>{},()=>1000,freshStore())

test("tool exposes the exact direct name and acknowledges accepted pushes",async()=>{
  const events=[]
  const {tool}=createWorkflow(async sid=>events.push(sid),Date.now,freshStore())
  assert.equal(tool.name,"workflow_progress")
  assert.equal(tool.options.codemode,false)
  const result=await tool.execute(sample,actor)
  assert.deepEqual(result.output,{ok:true,stages:1})
  assert.deepEqual(JSON.parse(result.content),result.output)
  assert.deepEqual(events,["first"])
})
test("invalid snapshots never overwrite accepted data or emit a change",async()=>{
  const events=[]
  const {tool,snapshot}=createWorkflow(async sid=>events.push(sid),Date.now,freshStore())
  await tool.execute(sample,actor)
  const invalid=[{title:" "},{stages:[]},{stages:null},{finish:{activeRemainingMin:-1}},
    {finish:{expectedFinish:12}},{sid:"other"},...[
      {id:""},{name:" "},{status:"running"},{expectedMin:-1},{elapsedMin:"2"},
      {remainsMin:Infinity},{notes:5},{workers:[]}
    ].map(p=>({stages:[{...sample.stages[0],...p}]}))]
  for(const patch of invalid) await assert.rejects(tool.execute({...sample,...patch},actor))
  await assert.rejects(tool.execute({},actor))
  await assert.rejects(tool.execute(sample,{}))
  assert.deepEqual(events,["first"])
  assert.deepEqual((await snapshot({sid:"first"})).workflow,sample)
})
test("last complete push wins and sessions never share boards",async()=>{
  const {tool,snapshot}=makeLive()
  const other={title:"Other",stages:[...sample.stages,{id:"s2",name:"Final",status:"DONE"}],finish:{activeRemainingMin:0}}
  await tool.execute(other,actor)
  assert.equal((await snapshot({sid:"second"})).workflow,undefined)
  await tool.execute(other,{sessionID:"second"})
  await tool.execute(sample,actor)
  assert.deepEqual((await snapshot({sid:"first"})).workflow,sample)
  assert.deepEqual((await snapshot({sid:"second"})).workflow,other)
})
test("demo preview and reset preserve live state, a new push ends preview",async()=>{
  const {tool,snapshot}=makeLive()
  const read=action=>snapshot({sid:"first",action})
  await tool.execute(sample,actor)
  assert.equal(model(await read("demo"),1000).rows.length,5)
  assert.deepEqual((await read("reset")).workflow,sample)
  await read("demo")
  await tool.execute(sample,actor)
  assert.deepEqual((await read("refresh")).workflow,sample)
})
test("all seven live labels use the requested terminal palette",()=>{
  const statuses="PENDING RUNNING DONE DONE_WITH_CONCERNS NEEDS_CONTEXT BLOCKED WAITING_USER".split(" ")
  const stages=statuses.map((status,i)=>({status,id:String(i),name:"Stage "+i}))
  const board=model({workflow:{title:"Test",stages}},0)
  const rows=layout(board,config({}),100).slice(2,-1)
  const theme={text:{muted:"gray",feedback:{info:{base:"blue"},success:{base:"green"},
    warning:{base:"yellow"},error:{base:"red"}}},hue:{purple:{400:"purple"}}}
  assert.deepEqual(rows.map(r=>r[2].text.trim()),statuses)
  assert.deepEqual(rows.map(r=>statusColor(theme,true,r[2].status)),
    ["gray","blue","green","purple","purple","red","yellow"])
})
test("live totals and row minutes come only from the agent and honor column order",()=>{
  const workflow={...sample,stages:[{...sample.stages[0],expectedMin:15,elapsedMin:0,remainsMin:2.5,notes:"Reading"}],
    finish:{activeRemainingMin:12,expectedFinish:"14:37"}}
  const opts=config({columns:["eta","step","elapsed"]})
  const draw=()=>layout(model({workflow},999999),opts,80)
  assert.equal(draw()[0][0].text,"Analysis | 14:37")
  assert.deepEqual(draw()[2].map(c=>c.text.trim()),["2.5","Reading","0"])
  assert.equal(draw().at(-1)[0].text,"Total est. remaining: 12 min")
  delete workflow.finish
  assert.match(draw().at(-1)[0].text,/Unknown/)
})

import {visible} from "./src/shared.js"
test("idle board is hidden by default and the title can be enabled per profile",()=>{
  const idle=model({start:null},0)
  const hint=config({profiles:{show:{idle:"title"}}},"show")
  assert.equal(visible(idle,config({})),false)
  assert.equal(visible(idle,config({idle:"invalid"})),false)
  assert.equal(visible(idle,hint),true)
  assert.match(idle.title,/progress-demo/)
  assert.equal(visible({rows:[],title:""},hint),false)
  assert.equal(visible(model({start:0},0),config({})),true)
  assert.equal(visible(model({workflow:sample},0),config({})),true)
})
test("server idle hint reaches combined plugins unless locally overridden",()=>{
  const board=model({start:null,idle:"title"},0)
  assert.equal(visible(board,config({})),true)
  assert.equal(visible(board,config({idle:"hidden"})),false)
  assert.equal(visible(board,config({idle:"title"})),true)
})

test("independent module loads share live pushes, replacement and demo preview",async t=>{
  const key=Symbol.for("opencode-workflow-progress.store.v1")
  const previous=globalThis[key]
  delete globalThis[key]
  t.after(()=>{if(previous===undefined) delete globalThis[key];else globalThis[key]=previous})
  const other=await import("./src/workflow.js?rpc")
  assert.notEqual(other.createWorkflow,createWorkflow)
  const rpc=other.createWorkflow(async()=>{})
  const sid="cross-instance"
  const observed=[]
  const writer=createWorkflow(async id=>observed.push((await rpc.snapshot({sid:id})).workflow))
  await writer.tool.execute(sample,{sessionID:sid})
  assert.deepEqual(observed,[sample])
  assert.equal((await rpc.snapshot({sid:"unrelated"})).workflow,undefined)
  await rpc.snapshot({sid,action:"demo"})
  const reload=(await import("./src/workflow.js?reload")).createWorkflow(async()=>{})
  assert.equal(model(await reload.snapshot({sid}),Date.now()).rows.length,5)
  const next={title:"Updated",stages:[{id:"new",name:"Verify",status:"DONE"}]}
  await writer.tool.execute(next,{sessionID:sid})
  assert.deepEqual(observed,[sample,next])
  assert.deepEqual((await reload.snapshot({sid})).workflow,next)
})

test("missing live data warns once per board, retries and recovers without an idle banner",async()=>{
  const options=config({})
  let pending,board,timer,error=false
  const idle={now:0,start:null,resume:null}
  let state=idle
  const client=connect(options,{
    now:()=>0,paint:b=>{board=b},run:f=>{pending=f()},
    read:async()=>{if(error) throw Error("offline");return state},
    after:(seconds,run)=>{timer={seconds,run};return ()=>{timer=null}}
  })
  await pending
  assert.equal(visible(board,options),false)
  client.notify(true)
  await pending
  for(const fail of [false,true]){
    assert.equal(visible(board,options),true)
    assert.equal(layout(board,options,60).length,1)
    assert.match(layout(board,options,60)[0][0].text,/retrying/)
    assert.equal(timer.seconds,5)
    error=fail
    timer.run()
    await pending
  }
  assert.equal(board.diagnostic,true)
  error=false
  state={...idle,workflow:sample}
  timer.run()
  await pending
  assert.equal(board.live,true)
  assert.equal(timer.seconds,120)
  client.close()
})
test("short live statuses preserve task names and long labels fit",()=>{
  const opts=config({})
  const draw=(status,options=opts)=>layout(model({workflow:{title:"Test",stages:[
    {id:"a",name:"Investigate inputs",status}
  ]}},0),options,58)[2]
  assert.equal(draw("DONE")[0].text.trim(),"Investigate inputs")
  assert.equal(draw("DONE")[2].text.length,7)
  assert.equal(draw("DONE_WITH_CONCERNS")[2].text.trim(),"DONE_WITH_CONCERNS")
  assert.equal(draw("DONE",config({widths:{status:14}}))[2].text.length,15)
  assert.equal(draw("RUNNING")[2].text.length,8)
})
